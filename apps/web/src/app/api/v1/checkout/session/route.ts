import { NextResponse } from "next/server";
import {
  PricingValidationError,
  STORE_DEFAULTS,
  buildXeroInvoicePayload,
  calculateProductQuote,
  canvasStateSchema,
  productConfigSelectionSchema,
  validateElementWithinZone,
  type PrintZone,
} from "@printforge/domain";
import {
  attachStripeCheckoutSession,
  createQuoteOrder,
  createSupabaseServiceClient,
  getSavedDesignById,
} from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import { getCatalogSnapshot } from "@/server/catalog";
import { StripeConfigurationError, getStripeClient } from "@/server/stripe";

const checkoutRequestSchema = z
  .object({
    productSlug: z.string().min(1),
    savedDesignId: z.string().uuid().nullable().optional(),
    config: productConfigSelectionSchema,
    canvasState: canvasStateSchema.nullable().optional(),
    uploadedAssetPath: z.string().min(1).nullable().optional(),
    csvUploadPath: z.string().min(1).nullable().optional(),
    csvRowCount: z.number().int().nonnegative().optional(),
    previewDataUrl: z.string().startsWith("data:image/png;base64,").optional(),
  })
  .refine(
    (val) =>
      Boolean(val.savedDesignId) ||
      Boolean(val.canvasState) ||
      Boolean(val.uploadedAssetPath),
    {
      message:
        "Checkout requires a saved design, canvas artwork, or an uploaded artwork file.",
    },
  );

function buildZonesForConfig(
  widthMm: number,
  heightMm: number,
  safeMarginMm: number,
  templateZones?: PrintZone[],
  shapeOverride?: "rect" | "rounded" | "circle",
): PrintZone[] {
  const baseZone = templateZones?.[0];
  return [
    {
      id: baseZone?.id ?? "main-print",
      label: baseZone?.label ?? "Printable Safe Zone",
      xMm: safeMarginMm,
      yMm: safeMarginMm,
      widthMm: Math.max(4, widthMm - safeMarginMm * 2),
      heightMm: Math.max(4, heightMm - safeMarginMm * 2),
      shape: shapeOverride ?? baseZone?.shape ?? "rect",
    },
  ];
}

export async function POST(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = checkoutRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid checkout payload.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const catalog = await getCatalogSnapshot();
  const product = catalog.products.find((p) => p.slug === parsed.data.productSlug);
  if (!product) {
    return NextResponse.json(
      { error: `Product "${parsed.data.productSlug}" not found.` },
      { status: 404 },
    );
  }

  const resolvedSavedDesignId = parsed.data.savedDesignId ?? null;
  let resolvedCanvas = parsed.data.canvasState ?? null;
  let resolvedUploadedAsset = parsed.data.uploadedAssetPath ?? null;
  let previewAssetPath: string | null = null;

  if (resolvedSavedDesignId) {
    const saved = await getSavedDesignById(resolvedSavedDesignId, workspace.orgId);
    if (!saved) {
      return NextResponse.json(
        { error: "Saved design not found in your workspace." },
        { status: 404 },
      );
    }
    resolvedCanvas =
      (saved.canvasStateJson as typeof resolvedCanvas) ?? resolvedCanvas;
    resolvedUploadedAsset = saved.uploadedAssetPath ?? resolvedUploadedAsset;
    previewAssetPath = saved.previewImagePath ?? null;
  }

  if (resolvedCanvas) {
    const zones = buildZonesForConfig(
      parsed.data.config.widthMm,
      parsed.data.config.heightMm,
      product.printSpec.safeMarginMm,
      product.templates[0]?.printZones,
      resolvedCanvas.zoneShape ?? "rect",
    );
    for (const el of resolvedCanvas.elements) {
      const check = validateElementWithinZone(el, zones);
      if (!check.valid) {
        return NextResponse.json(
          { error: check.reason ?? "Artwork extends outside printable zone." },
          { status: 400 },
        );
      }
    }
  }

  const configuredTaxRate = Number(
    process.env.STORE_TAX_RATE ?? product.taxRateOverride ?? STORE_DEFAULTS.taxRate,
  );
  const currency = process.env.STORE_CURRENCY ?? STORE_DEFAULTS.currency;
  const taxLabel = process.env.STORE_TAX_LABEL ?? STORE_DEFAULTS.taxLabel;

  let quote;
  try {
    quote = calculateProductQuote({
      pricingRules: product.pricingRules,
      printSpec: product.printSpec,
      selection: parsed.data.config,
      taxConfig: {
        currency,
        taxLabel,
        taxRate: product.taxRateOverride ?? configuredTaxRate,
      },
    });
  } catch (err) {
    if (err instanceof PricingValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  if (parsed.data.previewDataUrl && !previewAssetPath) {
    const base64 = parsed.data.previewDataUrl.replace(
      /^data:image\/png;base64,/,
      "",
    );
    const targetPath = `${workspace.userId}/order-preview-${Date.now()}.png`;
    try {
      const supabaseAdmin = createSupabaseServiceClient();
      const { error } = await supabaseAdmin.storage
        .from("proof-previews")
        .upload(targetPath, Buffer.from(base64, "base64"), {
          contentType: "image/png",
          upsert: false,
        });
      if (!error) {
        previewAssetPath = targetPath;
      }
    } catch {
    }
  }

  let stripe;
  try {
    stripe = getStripeClient();
  } catch (err) {
    if (err instanceof StripeConfigurationError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    throw err;
  }

  const tempOrderNumber = `PF-DRAFT-${Date.now()}`;
  const xeroDraft = buildXeroInvoicePayload({
    orderNumber: tempOrderNumber,
    isPaid: false,
    createdAt: new Date(),
    currency: quote.currency,
    taxRate: quote.taxRate,
    subtotalExTaxPaise: quote.subtotalExTaxPaise,
    taxAmountPaise: quote.taxAmountPaise,
    totalIncTaxPaise: quote.totalIncTaxPaise,
    customer: {
      name: workspace.fullName ?? workspace.orgName,
      email: workspace.email,
    },
    items: [
      {
        productName: product.name,
        specsSummary: `${parsed.data.config.widthMm}x${parsed.data.config.heightMm}mm · ${quote.materialName}`,
        quantity: quote.quantity,
        unitPriceExTaxPaise: quote.discountedUnitPriceExTaxPaise,
        volumeDiscountPct: quote.volumeDiscountPct,
        lineTotalExTaxPaise: quote.subtotalExTaxPaise,
      },
    ],
  });

  const { order } = await createQuoteOrder({
    orgId: workspace.orgId,
    userId: workspace.userId,
    productId: product.id,
    productSlug: product.slug,
    savedDesignId: resolvedSavedDesignId,
    currency: quote.currency,
    taxLabel: quote.taxLabel,
    taxRate: quote.taxRate,
    subtotalExTaxPaise: quote.subtotalExTaxPaise,
    discountTotalPaise: quote.discountTotalPaise,
    taxAmountPaise: quote.taxAmountPaise,
    totalIncTaxPaise: quote.totalIncTaxPaise,
    quantity: quote.quantity,
    unitPriceExTaxPaise: quote.discountedUnitPriceExTaxPaise,
    volumeDiscountPct: quote.volumeDiscountPct,
    configSnapshotJson: parsed.data.config,
    designSnapshotJson: resolvedCanvas,
    uploadedAssetPath: resolvedUploadedAsset,
    csvUploadPath: parsed.data.csvUploadPath ?? null,
    csvRowCount: parsed.data.csvRowCount ?? 0,
    previewAssetPath,
    xeroInvoicePayloadJson: {
      ...xeroDraft,
    },
  });

  const origin = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: workspace.email,
    metadata: {
      orderId: order.id,
      orderNumber: order.orderNumber,
      orgId: workspace.orgId,
      userId: workspace.userId,
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: quote.currency.toLowerCase(),
          unit_amount: quote.subtotalExTaxPaise,
          product_data: {
            name: product.name,
            description: `${parsed.data.config.widthMm}×${parsed.data.config.heightMm}mm · ${quote.materialName} · ${quote.quantity} units`,
          },
        },
      },
      {
        quantity: 1,
        price_data: {
          currency: quote.currency.toLowerCase(),
          unit_amount: quote.taxAmountPaise,
          product_data: {
            name: `${quote.taxLabel} (${Math.round(quote.taxRate * 100)}%)`,
            description: `Tax for ${order.orderNumber}`,
          },
        },
      },
    ],
    success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/checkout/cancel?order=${encodeURIComponent(order.orderNumber)}`,
  });

  await attachStripeCheckoutSession(order.id, session.id);

  return NextResponse.json(
    {
      sessionId: session.id,
      checkoutUrl: session.url,
      orderNumber: order.orderNumber,
      quote,
    },
    { status: 201 },
  );
}

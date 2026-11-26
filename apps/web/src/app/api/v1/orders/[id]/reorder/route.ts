import { NextResponse } from "next/server";
import {
  STORE_DEFAULTS,
  buildXeroInvoicePayload,
  calculateProductQuote,
  productConfigSelectionSchema,
} from "@printforge/domain";
import {
  attachStripeCheckoutSession,
  createQuoteOrder,
  getReorderPayloadForOrg,
} from "@printforge/db";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import { getCatalogSnapshot } from "@/server/catalog";
import { StripeConfigurationError, getStripeClient } from "@/server/stripe";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id: orderId } = await params;
  const source = await getReorderPayloadForOrg(orderId, workspace.orgId);
  if (!source) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const catalog = await getCatalogSnapshot();
  const product = catalog.products.find(
    (p) => p.slug === source.item.productSlug,
  );
  if (!product) {
    return NextResponse.json(
      { error: `Product "${source.item.productSlug}" is no longer available.` },
      { status: 404 },
    );
  }

  const config = productConfigSelectionSchema.parse(source.item.configSnapshotJson);
  const configuredTaxRate = Number(
    process.env.STORE_TAX_RATE ?? product.taxRateOverride ?? STORE_DEFAULTS.taxRate,
  );
  const currency = process.env.STORE_CURRENCY ?? STORE_DEFAULTS.currency;
  const taxLabel = process.env.STORE_TAX_LABEL ?? STORE_DEFAULTS.taxLabel;

  const quote = calculateProductQuote({
    pricingRules: product.pricingRules,
    printSpec: product.printSpec,
    selection: config,
    taxConfig: {
      currency,
      taxLabel,
      taxRate: product.taxRateOverride ?? configuredTaxRate,
    },
  });

  let stripe;
  try {
    stripe = getStripeClient();
  } catch (err) {
    if (err instanceof StripeConfigurationError) {
      const designRedirect = `/design/${product.slug}?w=${config.widthMm}&h=${config.heightMm}&m=${encodeURIComponent(config.materialId)}&o=${config.orientation}&q=${config.quantity}`;
      return NextResponse.json(
        {
          error: err.message,
          fallbackDesignerUrl: designRedirect,
        },
        { status: 503 },
      );
    }
    throw err;
  }

  const xeroDraft = buildXeroInvoicePayload({
    orderNumber: `PF-REORDER-${Date.now()}`,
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
        specsSummary: `${config.widthMm}x${config.heightMm}mm · ${quote.materialName}`,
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
    savedDesignId: source.item.savedDesignId,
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
    configSnapshotJson: config,
    designSnapshotJson: source.item.designSnapshotJson,
    uploadedAssetPath: source.item.uploadedAssetPath,
    csvUploadPath: source.item.csvUploadPath,
    csvRowCount: source.item.csvRowCount,
    xeroInvoicePayloadJson: { ...xeroDraft },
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
      reorderedFromOrderId: source.order.id,
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: quote.currency.toLowerCase(),
          unit_amount: quote.subtotalExTaxPaise,
          product_data: {
            name: `${product.name} (Reorder)`,
            description: `${config.widthMm}×${config.heightMm}mm · ${quote.materialName} · ${quote.quantity} units`,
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
    cancel_url: `${origin}/dashboard`,
  });

  await attachStripeCheckoutSession(order.id, session.id);

  return NextResponse.json(
    {
      orderNumber: order.orderNumber,
      sessionId: session.id,
      checkoutUrl: session.url,
    },
    { status: 201 },
  );
}

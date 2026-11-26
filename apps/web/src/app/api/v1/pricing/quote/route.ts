import { NextResponse } from "next/server";
import {
  PricingValidationError,
  STORE_DEFAULTS,
  calculateProductQuote,
  productConfigSelectionSchema,
} from "@printforge/domain";
import { z } from "zod";
import { getCatalogSnapshot } from "@/server/catalog";

const quoteRequestSchema = productConfigSelectionSchema.extend({
  productSlug: z.string().min(1),
});

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = quoteRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid configuration parameters.",
        issues: parsed.error.issues,
      },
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

  const configuredTaxRate = Number(
    process.env.STORE_TAX_RATE ?? product.taxRateOverride ?? STORE_DEFAULTS.taxRate,
  );

  try {
    const quote = calculateProductQuote({
      pricingRules: product.pricingRules,
      printSpec: product.printSpec,
      selection: {
        widthMm: parsed.data.widthMm,
        heightMm: parsed.data.heightMm,
        materialId: parsed.data.materialId,
        orientation: parsed.data.orientation,
        quantity: parsed.data.quantity,
      },
      taxConfig: {
        currency: process.env.STORE_CURRENCY ?? STORE_DEFAULTS.currency,
        taxLabel: process.env.STORE_TAX_LABEL ?? STORE_DEFAULTS.taxLabel,
        taxRate: product.taxRateOverride ?? configuredTaxRate,
      },
    });

    return NextResponse.json({
      productSlug: product.slug,
      productName: product.name,
      quote,
    });
  } catch (err) {
    if (err instanceof PricingValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}

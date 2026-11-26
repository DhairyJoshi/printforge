"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Ruler, Sparkles, Tag } from "lucide-react";
import {
  PricingValidationError,
  STORE_DEFAULTS,
  calculateProductQuote,
  type ProductQuoteResult,
} from "@printforge/domain";
import type { CatalogProduct } from "@/server/catalog";

interface ProductConfiguratorProps {
  products: CatalogProduct[];
  initialProductSlug?: string;
  lockProductSelector?: boolean;
  initialSelection?: {
    widthMm?: number;
    heightMm?: number;
    materialId?: string;
    orientation?: "portrait" | "landscape" | "square";
    quantity?: number;
  };
}

function getInitialQuantity(product: CatalogProduct): number {
  return Math.max(product.pricingRules.minQuantity, 25);
}

export function ProductConfigurator({
  products,
  initialProductSlug,
  lockProductSelector = false,
  initialSelection,
}: ProductConfiguratorProps) {
  const defaultProduct =
    products.find((p) => p.slug === initialProductSlug) ?? products[0]!;

  const [selectedSlug, setSelectedSlug] = useState<string>(defaultProduct.slug);

  const product = useMemo(
    () => products.find((p) => p.slug === selectedSlug) ?? defaultProduct,
    [products, selectedSlug, defaultProduct],
  );

  const [widthMm, setWidthMm] = useState<number>(
    initialSelection?.widthMm ?? product.printSpec.defaultWidthMm,
  );
  const [heightMm, setHeightMm] = useState<number>(
    initialSelection?.heightMm ?? product.printSpec.defaultHeightMm,
  );
  const [materialId, setMaterialId] = useState<string>(
    initialSelection?.materialId ?? product.pricingRules.materials[0]?.id ?? "",
  );
  const [orientation, setOrientation] = useState<"portrait" | "landscape" | "square">(
    initialSelection?.orientation ??
      product.pricingRules.orientations[0] ??
      "landscape",
  );
  const [quantity, setQuantity] = useState<number>(
    initialSelection?.quantity ?? getInitialQuantity(product),
  );

  const handleProductSwitch = (nextSlug: string) => {
    const nextProd = products.find((p) => p.slug === nextSlug);
    if (!nextProd) return;
    setSelectedSlug(nextProd.slug);
    setWidthMm(nextProd.printSpec.defaultWidthMm);
    setHeightMm(nextProd.printSpec.defaultHeightMm);
    setMaterialId(nextProd.pricingRules.materials[0]?.id ?? "");
    setOrientation(nextProd.pricingRules.orientations[0] ?? "landscape");
    setQuantity(getInitialQuantity(nextProd));
  };

  const quoteState = useMemo<{
    quote: ProductQuoteResult | null;
    error: string | null;
  }>(() => {
    try {
      const quote = calculateProductQuote({
        pricingRules: product.pricingRules,
        printSpec: product.printSpec,
        selection: {
          widthMm,
          heightMm,
          materialId,
          orientation,
          quantity,
        },
        taxConfig: {
          currency: STORE_DEFAULTS.currency,
          taxLabel: STORE_DEFAULTS.taxLabel,
          taxRate: product.taxRateOverride ?? STORE_DEFAULTS.taxRate,
        },
      });
      return { quote, error: null };
    } catch (err) {
      if (err instanceof PricingValidationError) {
        return { quote: null, error: err.message };
      }
      return { quote: null, error: "Enter valid dimensions and quantity." };
    }
  }, [product, widthMm, heightMm, materialId, orientation, quantity]);

  const blueprint = useMemo(() => {
    const bleed = product.printSpec.bleedMm;
    const safe = product.printSpec.safeMarginMm;
    const totalW = Math.max(1, widthMm + bleed * 2);
    const totalH = Math.max(1, heightMm + bleed * 2);
    const maxBox = 180;
    const scale = Math.min(maxBox / totalW, maxBox / totalH);
    const outerW = totalW * scale;
    const outerH = totalH * scale;
    const bleedPx = bleed * scale;
    const safePx = safe * scale;
    const trimW = widthMm * scale;
    const trimH = heightMm * scale;
    const safeW = Math.max(4, trimW - safePx * 2);
    const safeH = Math.max(4, trimH - safePx * 2);
    const offsetX = (220 - outerW) / 2;
    const offsetY = (210 - outerH) / 2;

    return {
      offsetX,
      offsetY,
      outerW,
      outerH,
      bleedPx,
      safePx,
      trimW,
      trimH,
      safeW,
      safeH,
    };
  }, [widthMm, heightMm, product.printSpec.bleedMm, product.printSpec.safeMarginMm]);

  const quickQuantities = useMemo(() => {
    const base = new Set<number>([
      product.pricingRules.minQuantity,
      ...product.pricingRules.volumeTiers.map((t) => t.minQty),
    ]);
    return [...base].sort((a, b) => a - b);
  }, [product]);

  const configureHref = `/configure/${product.slug}?w=${widthMm}&h=${heightMm}&m=${encodeURIComponent(materialId)}&o=${orientation}&q=${quantity}`;

  return (
    <div
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      data-testid="product-configurator"
    >
      {/* Left column: Parameter Controls */}
      <div className="space-y-6 rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-7 lg:col-span-7">
        {!lockProductSelector && (
          <div className="space-y-2">
            <label
              htmlFor="calculator-product-select"
              className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Product &amp; Division
            </label>
            <select
              id="calculator-product-select"
              value={product.slug}
              onChange={(e) => handleProductSwitch(e.target.value)}
              className="h-11 w-full cursor-pointer rounded-xl border border-input bg-muted/40 px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {products.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.divisionName} — {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-xl font-bold tracking-tight">
              {product.name}
            </h3>
            <span className="rounded-full bg-accent px-3 py-0.5 font-mono text-xs font-semibold text-accent-foreground">
              {product.printSpec.dpi} DPI · +{product.printSpec.bleedMm}mm Bleed
            </span>
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">{product.summary}</p>
        </div>

        {/* Dynamic Dimensions */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-border/70 bg-secondary/30 p-3.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="config-width-mm"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Width (mm)
              </label>
              <span className="font-mono text-[11px] text-muted-foreground">
                {product.printSpec.minWidthMm}–{product.printSpec.maxWidthMm} mm
              </span>
            </div>
            <input
              id="config-width-mm"
              type="number"
              min={product.printSpec.minWidthMm}
              max={product.printSpec.maxWidthMm}
              value={widthMm}
              onChange={(e) => setWidthMm(Number(e.target.value) || 0)}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <input
              aria-label="Width slider in mm"
              type="range"
              min={product.printSpec.minWidthMm}
              max={product.printSpec.maxWidthMm}
              value={Math.min(
                product.printSpec.maxWidthMm,
                Math.max(product.printSpec.minWidthMm, widthMm),
              )}
              onChange={(e) => setWidthMm(Number(e.target.value))}
              className="w-full cursor-pointer accent-primary"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-border/70 bg-secondary/30 p-3.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="config-height-mm"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Height (mm)
              </label>
              <span className="font-mono text-[11px] text-muted-foreground">
                {product.printSpec.minHeightMm}–{product.printSpec.maxHeightMm} mm
              </span>
            </div>
            <input
              id="config-height-mm"
              type="number"
              min={product.printSpec.minHeightMm}
              max={product.printSpec.maxHeightMm}
              value={heightMm}
              onChange={(e) => setHeightMm(Number(e.target.value) || 0)}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <input
              aria-label="Height slider in mm"
              type="range"
              min={product.printSpec.minHeightMm}
              max={product.printSpec.maxHeightMm}
              value={Math.min(
                product.printSpec.maxHeightMm,
                Math.max(product.printSpec.minHeightMm, heightMm),
              )}
              onChange={(e) => setHeightMm(Number(e.target.value))}
              className="w-full cursor-pointer accent-primary"
            />
          </div>
        </div>

        {/* Material Selector */}
        <div className="space-y-2.5">
          <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Material / Substrate
          </span>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {product.pricingRules.materials.map((mat) => {
              const active = mat.id === materialId;
              return (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => setMaterialId(mat.id)}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm transition-all ${
                    active
                      ? "border-primary bg-accent text-accent-foreground shadow-2xs"
                      : "border-border bg-background hover:border-foreground/30 hover:bg-secondary/40"
                  }`}
                >
                  <span className="font-medium">{mat.name}</span>
                  <span className="rounded-full bg-card px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                    ×{mat.priceMultiplier.toFixed(2)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Orientation & Quantity */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Orientation
            </span>
            <div className="flex flex-wrap gap-2">
              {product.pricingRules.orientations.map((ori) => (
                <button
                  key={ori}
                  type="button"
                  onClick={() => setOrientation(ori)}
                  className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-medium capitalize transition-colors ${
                    orientation === ori
                      ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                      : "border-border bg-background text-foreground hover:bg-secondary"
                  }`}
                >
                  {ori}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="config-quantity"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Quantity
              </label>
              <span className="font-mono text-[11px] text-muted-foreground">
                Min {product.pricingRules.minQuantity}
              </span>
            </div>
            <input
              id="config-quantity"
              type="number"
              min={product.pricingRules.minQuantity}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 0))}
              className="h-10 w-full rounded-xl border border-input bg-muted/40 px-3.5 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        {/* Volume Tier Quick Buttons */}
        <div className="space-y-2.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Tag className="h-3.5 w-3.5 text-primary" />
            Volume Discount Tiers
          </span>
          <div className="flex flex-wrap gap-2">
            {quickQuantities.map((qty) => {
              const tier = product.pricingRules.volumeTiers.find(
                (t) => t.minQty === qty,
              );
              const isSelected = quantity === qty;
              return (
                <button
                  key={qty}
                  type="button"
                  onClick={() => setQuantity(qty)}
                  className={`cursor-pointer rounded-full border px-3.5 py-1.5 font-mono text-xs transition-colors ${
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                      : "border-border bg-secondary/50 text-foreground hover:border-primary"
                  }`}
                >
                  {qty} units{tier ? ` (-${tier.discountPct}%)` : ""}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right column: Blueprint & Instant INR + 18% GST Quote */}
      <div className="flex flex-col justify-between gap-5 rounded-2xl border border-border/80 bg-card p-6 shadow-xs sm:p-7 lg:col-span-5">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-border/70 pb-3">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Ruler className="h-3.5 w-3.5 text-primary" />
              Live Canvas Spec
            </span>
            <span className="rounded-full bg-secondary px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground">
              {widthMm} × {heightMm} mm
            </span>
          </div>

          <div className="studio-desk-grid flex flex-col items-center rounded-xl border border-border/70 p-4">
            <svg
              viewBox="0 0 220 210"
              className="h-44 w-full max-w-60 drop-shadow-xs"
              role="img"
              aria-label={`Proportional blueprint preview ${widthMm} by ${heightMm} mm`}
            >
              {/* Bleed box */}
              <rect
                x={blueprint.offsetX}
                y={blueprint.offsetY}
                width={blueprint.outerW}
                height={blueprint.outerH}
                fill="#FFFFFF"
                stroke="#3D3BF3"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              {/* Trim box */}
              <rect
                x={blueprint.offsetX + blueprint.bleedPx}
                y={blueprint.offsetY + blueprint.bleedPx}
                width={blueprint.trimW}
                height={blueprint.trimH}
                fill="#FAFAF9"
                stroke="#18181B"
                strokeWidth="2"
              />
              {/* Safe zone */}
              <rect
                x={blueprint.offsetX + blueprint.bleedPx + blueprint.safePx}
                y={blueprint.offsetY + blueprint.bleedPx + blueprint.safePx}
                width={blueprint.safeW}
                height={blueprint.safeH}
                fill="none"
                stroke="#71717A"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <text
                x="110"
                y="108"
                textAnchor="middle"
                fill="#18181B"
                fontFamily="monospace"
                fontSize="11"
                fontWeight="700"
              >
                {widthMm} × {heightMm} mm
              </text>
            </svg>
            <div className="mt-2 flex flex-wrap justify-center gap-3 font-mono text-[10px] text-muted-foreground">
              <span className="text-primary">--- Bleed ({product.printSpec.bleedMm}mm)</span>
              <span className="text-foreground">── Trim Edge</span>
              <span>--- Safe ({product.printSpec.safeMarginMm}mm)</span>
            </div>
          </div>
        </div>

        {quoteState.error ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            {quoteState.error}
          </div>
        ) : (
          quoteState.quote && (
            <div className="space-y-4" data-testid="live-quote-breakdown">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Instant Price Breakdown
                </span>
                {quoteState.quote.volumeDiscountPct > 0 && (
                  <span
                    data-testid="volume-discount-badge"
                    className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 font-mono text-xs font-semibold text-primary"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {quoteState.quote.volumeDiscountPct}% Volume Discount
                  </span>
                )}
              </div>

              <dl className="space-y-2 border-y border-border/70 py-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Per Unit (ex-GST)</dt>
                  <dd
                    data-testid="quote-unit-price"
                    className="font-mono font-medium tabular-nums"
                  >
                    {quoteState.quote.formatted.unitPriceExTax}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">
                    Subtotal ({quoteState.quote.quantity} units)
                  </dt>
                  <dd className="font-mono font-medium tabular-nums">
                    {quoteState.quote.formatted.subtotalExTax}
                  </dd>
                </div>
                {quoteState.quote.discountTotalPaise > 0 && (
                  <div className="flex justify-between text-primary">
                    <dt>Volume Savings</dt>
                    <dd className="font-mono font-medium tabular-nums">
                      -{quoteState.quote.formatted.discountTotal}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">
                    {quoteState.quote.taxLabel} (
                    {Math.round(quoteState.quote.taxRate * 100)}%)
                  </dt>
                  <dd
                    data-testid="quote-tax-amount"
                    className="font-mono font-medium tabular-nums"
                  >
                    {quoteState.quote.formatted.taxAmount}
                  </dd>
                </div>
              </dl>

              <div className="flex items-baseline justify-between">
                <span className="font-heading text-base font-bold">
                  Total (incl. {quoteState.quote.taxLabel})
                </span>
                <span
                  data-testid="quote-total-inc-tax"
                  className="font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground"
                >
                  {quoteState.quote.formatted.totalIncTax}
                </span>
              </div>

              {quoteState.quote.nextVolumeTier && (
                <button
                  type="button"
                  onClick={() =>
                    setQuantity(quoteState.quote!.nextVolumeTier!.minQty)
                  }
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-primary/30 bg-accent/60 px-3.5 py-2.5 text-left text-xs transition-colors hover:border-primary"
                >
                  <span className="flex items-center gap-1.5 font-medium text-accent-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Add {quoteState.quote.nextVolumeTier.unitsRemaining} more units for{" "}
                    {quoteState.quote.nextVolumeTier.discountPct}% off
                  </span>
                  <span className="rounded-full bg-card px-2.5 py-0.5 font-mono font-semibold text-primary">
                    Set {quoteState.quote.nextVolumeTier.minQty}
                  </span>
                </button>
              )}

              {lockProductSelector ? (
                <Link
                  href={`/design/${product.slug}?w=${widthMm}&h=${heightMm}&m=${encodeURIComponent(materialId)}&o=${orientation}&q=${quantity}`}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  Open in Web-to-Print Designer
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <Link
                  href={configureHref}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  Open Full Configurator
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}

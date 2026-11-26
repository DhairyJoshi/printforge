"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, PenTool } from "lucide-react";
import { calculateProductQuote } from "@printforge/domain";
import type { CatalogDivision, CatalogProduct } from "@/server/catalog";

interface DivisionHubProps {
  divisions: CatalogDivision[];
  products: CatalogProduct[];
}

const OUTPUT_LABELS: Record<string, string> = {
  raster_print: "300 DPI Raster + CSV",
  vector_cut: "1:1 Vector Cut",
  hybrid_bleed: "Print + Contour Bleed",
};

export function DivisionHub({ divisions, products }: DivisionHubProps) {
  return (
    <section id="divisions" className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
            Explore What You Can Print
          </span>
          <h2 className="mt-3 font-heading text-2xl font-bold tracking-tight sm:text-3xl">
            Six Specialized Print Services
          </h2>
        </div>
        <p className="max-w-md text-sm text-muted-foreground">
          Pick a division to browse calibrated templates, tweak millimeter specs,
          or jump straight into the open canvas designer.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {divisions.map((division, idx) => {
          const leadProduct = products.find((p) => p.divisionSlug === division.slug);
          const startingQuote = leadProduct
            ? calculateProductQuote({
                pricingRules: leadProduct.pricingRules,
                printSpec: leadProduct.printSpec,
                selection: {
                  widthMm: leadProduct.printSpec.defaultWidthMm,
                  heightMm: leadProduct.printSpec.defaultHeightMm,
                  materialId: leadProduct.pricingRules.materials[0]?.id ?? "",
                  orientation: leadProduct.pricingRules.orientations[0] ?? "landscape",
                  quantity: Math.max(
                    leadProduct.pricingRules.minQuantity,
                    leadProduct.pricingRules.volumeTiers[0]?.minQty ??
                      leadProduct.pricingRules.minQuantity,
                  ),
                },
              })
            : null;

          return (
            <motion.article
              key={division.slug}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.25, delay: idx * 0.04 }}
              className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
              data-testid={`division-tile-${division.slug}`}
            >
              <div>
                <div className="mb-3.5 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                    0{division.sortOrder}
                  </span>
                  {leadProduct && (
                    <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground">
                      {OUTPUT_LABELS[leadProduct.outputProfile] ?? leadProduct.outputProfile}
                    </span>
                  )}
                </div>

                <Link
                  href={`/divisions/${division.slug}`}
                  className="mb-4 block cursor-pointer overflow-hidden rounded-xl border border-border/70 bg-muted/40"
                >
                  <img
                    src={division.heroImageUrl ?? `/gallery/${division.slug}.jpg`}
                    alt={`${division.name} production specimen`}
                    className="h-40 w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </Link>

                <h3 className="font-heading text-lg font-bold tracking-tight">
                  <Link
                    href={`/divisions/${division.slug}`}
                    className="cursor-pointer transition-colors hover:text-primary"
                  >
                    {division.name}
                  </Link>
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {division.tagline}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border/70 pt-4">
                <div>
                  {startingQuote ? (
                    <>
                      <span className="block text-[11px] text-muted-foreground">
                        From ({startingQuote.quantity}+ qty)
                      </span>
                      <span className="font-mono text-sm font-bold text-foreground">
                        {startingQuote.formatted.unitPriceExTax}
                        <span className="text-xs font-normal text-muted-foreground">/unit</span>
                      </span>
                    </>
                  ) : (
                    <span className="font-mono text-xs text-muted-foreground">
                      Custom specs
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/divisions/${division.slug}`}
                    className="inline-flex h-8 cursor-pointer items-center rounded-full border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                  >
                    Explore
                  </Link>
                  {leadProduct && (
                    <Link
                      href={`/design/${leadProduct.slug}`}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90"
                    >
                      <PenTool className="h-3 w-3" />
                      Design
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}

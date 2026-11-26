"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { CatalogDivision, CatalogGalleryItem } from "@/server/catalog";

interface WorkGalleryProps {
  divisions: CatalogDivision[];
  items: CatalogGalleryItem[];
  initialDivision?: string;
}

export function WorkGallery({
  divisions,
  items,
  initialDivision = "all",
}: WorkGalleryProps) {
  const [selectedDivision, setSelectedDivision] = useState<string>(initialDivision);

  const filteredItems = useMemo(() => {
    if (selectedDivision === "all") return items;
    return items.filter((item) => item.divisionSlug === selectedDivision);
  }, [items, selectedDivision]);

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
            Templates &amp; Real Print Output
          </span>
          <h2 className="mt-3 font-heading text-2xl font-bold tracking-tight sm:text-3xl">
            Live Work Gallery
          </h2>
        </div>
        <p className="max-w-md text-sm text-muted-foreground">
          Inspect finished production runs across all six divisions before
          customizing dimensions or opening the design studio.
        </p>
      </div>

      <div
        className="mb-8 flex flex-wrap gap-2"
        role="tablist"
        aria-label="Filter gallery by division"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedDivision === "all"}
          onClick={() => setSelectedDivision("all")}
          className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
            selectedDivision === "all"
              ? "border-primary bg-primary text-primary-foreground shadow-2xs"
              : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
          }`}
        >
          All Divisions ({items.length})
        </button>

        {divisions.map((div) => {
          const isActive = selectedDivision === div.slug;
          return (
            <button
              key={div.slug}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedDivision(div.slug)}
              className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                  : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              {div.name}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredItems.map((item) => (
          <article
            key={item.id}
            data-testid={`gallery-card-${item.divisionSlug}`}
            className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
          >
            <div>
              <div className="border-b border-border/70 bg-muted/40 p-2">
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-44 w-full rounded-xl object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </div>
              <div className="p-5">
                <span className="inline-flex rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground">
                  {item.divisionName}
                </span>
                <h3 className="mt-2 font-heading text-base font-bold tracking-tight">
                  {item.title}
                </h3>
                <p className="mt-1.5 font-mono text-xs text-muted-foreground">
                  {item.specsSummary}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-border/70 px-5 py-3.5">
              <Link
                href={
                  item.productSlug
                    ? `/configure/${item.productSlug}`
                    : `/divisions/${item.divisionSlug}`
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                Configure Similar
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              {item.productSlug && (
                <Link
                  href={`/design/${item.productSlug}`}
                  className="cursor-pointer text-xs font-semibold text-primary hover:underline"
                >
                  Open Studio
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

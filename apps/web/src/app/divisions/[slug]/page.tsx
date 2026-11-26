import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, PenTool, Sliders } from "lucide-react";
import { Footer } from "@/components/storefront/Footer";
import { Navbar } from "@/components/storefront/Navbar";
import { WorkGallery } from "@/components/storefront/WorkGallery";
import {
  getCatalogSnapshot,
  getFallbackCatalogSnapshot,
} from "@/server/catalog";

export async function generateStaticParams() {
  const fallback = getFallbackCatalogSnapshot();
  return fallback.divisions.map((d) => ({ slug: d.slug }));
}

async function DivisionContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, catalog] = await Promise.all([params, getCatalogSnapshot()]);
  const division = catalog.divisions.find((d) => d.slug === slug);
  if (!division) notFound();

  const divisionProducts = catalog.products.filter(
    (p) => p.divisionSlug === division.slug,
  );
  const divisionGallery = catalog.gallery.filter(
    (g) => g.divisionSlug === division.slug,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/"
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All Print Services
      </Link>

      <header className="studio-hero-gradient mt-5 rounded-3xl border border-border/70 p-7 shadow-xs sm:p-10">
        <span className="inline-flex rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
          Service Division 0{division.sortOrder}
        </span>
        <h1 className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
          {division.name}
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted-foreground">
          {division.description ?? division.tagline}
        </p>
      </header>

      <section className="py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-heading text-2xl font-bold tracking-tight">
              Templates &amp; Configurable Products
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose a format to size in millimeters or customize directly in
              the interactive print studio.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {divisionProducts.map((product) => (
            <article
              key={product.slug}
              className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-6 shadow-xs transition-all hover:border-primary/40 hover:shadow-md"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading text-xl font-bold">{product.name}</h3>
                  <span className="rounded-full bg-accent px-3 py-0.5 font-mono text-xs font-semibold text-accent-foreground">
                    {product.printSpec.dpi} DPI · +{product.printSpec.bleedMm}mm Bleed
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {product.summary}
                </p>
                <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-secondary/45 p-3.5 font-mono text-xs">
                  <div>
                    <dt className="text-muted-foreground">Size Range</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {product.printSpec.minWidthMm}–{product.printSpec.maxWidthMm} ×{" "}
                      {product.printSpec.minHeightMm}–{product.printSpec.maxHeightMm} mm
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Materials</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {product.pricingRules.materials.length} substrates
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link
                  href={`/design/${product.slug}`}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  Open Designer
                </Link>
                <Link
                  href={`/configure/${product.slug}`}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  Configure Specs
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {divisionGallery.length > 0 && (
        <div className="-mx-4 sm:-mx-6">
          <WorkGallery
            divisions={catalog.divisions}
            items={catalog.gallery}
            initialDivision={division.slug}
          />
        </div>
      )}
    </div>
  );
}

export default function DivisionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-4 py-12 font-mono text-sm text-muted-foreground sm:px-6">
              Loading division specifications...
            </div>
          }
        >
          <DivisionContent params={params} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

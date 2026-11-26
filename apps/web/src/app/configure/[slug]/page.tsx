import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import { ProductConfigurator } from "@/components/calculator/ProductConfigurator";
import { Footer } from "@/components/storefront/Footer";
import { Navbar } from "@/components/storefront/Navbar";
import {
  getCatalogSnapshot,
  getFallbackCatalogSnapshot,
} from "@/server/catalog";

export async function generateStaticParams() {
  const fallback = getFallbackCatalogSnapshot();
  return fallback.products.map((p) => ({ slug: p.slug }));
}

interface ConfigureSearchParams {
  w?: string;
  h?: string;
  m?: string;
  o?: string;
  q?: string;
}

async function ConfigureContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ConfigureSearchParams>;
}) {
  const [{ slug }, query, catalog] = await Promise.all([
    params,
    searchParams,
    getCatalogSnapshot(),
  ]);

  const product = catalog.products.find((p) => p.slug === slug);
  if (!product) notFound();

  const parsedW = query.w ? Number(query.w) : undefined;
  const parsedH = query.h ? Number(query.h) : undefined;
  const parsedQ = query.q ? Number(query.q) : undefined;
  const parsedO =
    query.o === "portrait" || query.o === "landscape" || query.o === "square"
      ? query.o
      : undefined;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/divisions/${product.divisionSlug}`}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {product.divisionName}
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          {product.divisionName} · Live INR + 18% GST
        </span>
      </div>

      <ProductConfigurator
        products={catalog.products}
        initialProductSlug={product.slug}
        lockProductSelector
        initialSelection={{
          widthMm: Number.isFinite(parsedW) ? parsedW : undefined,
          heightMm: Number.isFinite(parsedH) ? parsedH : undefined,
          materialId: query.m,
          orientation: parsedO,
          quantity: Number.isFinite(parsedQ) ? parsedQ : undefined,
        }}
      />
    </div>
  );
}

export default function ConfigureProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ConfigureSearchParams>;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-4 py-12 font-mono text-sm text-muted-foreground sm:px-6">
              Loading parameter configurator...
            </div>
          }
        >
          <ConfigureContent params={params} searchParams={searchParams} />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

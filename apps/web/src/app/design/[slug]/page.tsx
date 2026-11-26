import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { DesignerWorkspace } from "@/components/designer/DesignerWorkspace";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import {
  getCatalogSnapshot,
  getFallbackCatalogSnapshot,
} from "@/server/catalog";

export async function generateStaticParams() {
  const fallback = getFallbackCatalogSnapshot();
  return fallback.products.map((p) => ({ slug: p.slug }));
}

interface DesignSearchParams {
  w?: string;
  h?: string;
  m?: string;
  o?: string;
  q?: string;
}

async function DesignPageContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<DesignSearchParams>;
}) {
  await connection();

  const [{ slug }, query, catalog, workspace] = await Promise.all([
    params,
    searchParams,
    getCatalogSnapshot(),
    getAuthenticatedWorkspace().catch(() => null),
  ]);

  const product = catalog.products.find((p) => p.slug === slug);
  if (!product) notFound();

  const widthMm = Math.min(
    product.printSpec.maxWidthMm,
    Math.max(
      product.printSpec.minWidthMm,
      Number(query.w) || product.printSpec.defaultWidthMm,
    ),
  );
  const heightMm = Math.min(
    product.printSpec.maxHeightMm,
    Math.max(
      product.printSpec.minHeightMm,
      Number(query.h) || product.printSpec.defaultHeightMm,
    ),
  );
  const materialId =
    product.pricingRules.materials.find((m) => m.id === query.m)?.id ??
    product.pricingRules.materials[0]?.id ??
    "";
  const orientation =
    query.o === "portrait" || query.o === "landscape" || query.o === "square"
      ? query.o
      : product.pricingRules.orientations[0] ?? "landscape";
  const quantity = Math.max(
    product.pricingRules.minQuantity,
    Number(query.q) || Math.max(product.pricingRules.minQuantity, 25),
  );

  return (
    <DesignerWorkspace
      product={product}
      initialConfig={{ widthMm, heightMm, materialId, orientation, quantity }}
      isAuthenticated={Boolean(workspace)}
    />
  );
}

export default function DesignProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<DesignSearchParams>;
}) {
  return (
    <main className="min-h-screen bg-background">
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center gap-2.5 text-sm font-medium text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span>Loading...</span>
          </div>
        }
      >
        <DesignPageContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import {
  canvasStateSchema,
  productConfigSelectionSchema,
} from "@printforge/domain";
import {
  createSupabaseServiceClient,
  getSavedDesignById,
} from "@printforge/db";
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
  designId?: string;
  templateId?: string;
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

  const savedRecord =
    query.designId && workspace
      ? await getSavedDesignById(query.designId, workspace.orgId).catch(
          () => null,
        )
      : null;

  const matchedSaved =
    savedRecord && savedRecord.productId === product.id ? savedRecord : null;

  const parsedSavedConfig = matchedSaved
    ? productConfigSelectionSchema.safeParse(matchedSaved.configJson)
    : null;
  const savedConfig =
    parsedSavedConfig && parsedSavedConfig.success ? parsedSavedConfig.data : null;

  const parsedCanvas =
    matchedSaved && matchedSaved.canvasStateJson
      ? canvasStateSchema.safeParse(matchedSaved.canvasStateJson)
      : null;
  const savedCanvas =
    parsedCanvas && parsedCanvas.success ? parsedCanvas.data : null;

  const elementSignedUrls: Record<string, string> = {};
  if (savedCanvas) {
    const assetPaths = [
      ...new Set(
        savedCanvas.elements
          .map((el) => el.assetPath)
          .filter((p): p is string => Boolean(p && p.includes("/"))),
      ),
    ];
    if (assetPaths.length > 0) {
      try {
        const supabaseAdmin = createSupabaseServiceClient();
        const { data: signed } = await supabaseAdmin.storage
          .from("customer-uploads")
          .createSignedUrls(assetPaths, 3600);
        for (const entry of signed ?? []) {
          if (entry.path && entry.signedUrl) {
            elementSignedUrls[entry.path] = entry.signedUrl;
          }
        }
      } catch {
      }
    }
  }

  const widthMm = Math.min(
    product.printSpec.maxWidthMm,
    Math.max(
      product.printSpec.minWidthMm,
      Number(query.w) ||
        savedConfig?.widthMm ||
        product.printSpec.defaultWidthMm,
    ),
  );
  const heightMm = Math.min(
    product.printSpec.maxHeightMm,
    Math.max(
      product.printSpec.minHeightMm,
      Number(query.h) ||
        savedConfig?.heightMm ||
        product.printSpec.defaultHeightMm,
    ),
  );
  const requestedMaterial = query.m ?? savedConfig?.materialId;
  const materialId =
    product.pricingRules.materials.find((m) => m.id === requestedMaterial)?.id ??
    product.pricingRules.materials[0]?.id ??
    "";
  const requestedOrientation = query.o ?? savedConfig?.orientation;
  const orientation =
    requestedOrientation === "portrait" ||
    requestedOrientation === "landscape" ||
    requestedOrientation === "square"
      ? requestedOrientation
      : product.pricingRules.orientations[0] ?? "landscape";
  const quantity = Math.max(
    product.pricingRules.minQuantity,
    Number(query.q) ||
      savedConfig?.quantity ||
      Math.max(product.pricingRules.minQuantity, 25),
  );

  const initialDesign = matchedSaved
    ? {
        id: matchedSaved.id,
        name: matchedSaved.name,
        templateId: matchedSaved.templateId,
        canvasState: savedCanvas,
        uploadedAssetPath: matchedSaved.uploadedAssetPath,
        elementSignedUrls,
      }
    : null;

  return (
    <DesignerWorkspace
      product={product}
      initialConfig={{ widthMm, heightMm, materialId, orientation, quantity }}
      isAuthenticated={Boolean(workspace)}
      initialDesign={initialDesign}
      initialTemplateId={query.templateId ?? matchedSaved?.templateId ?? undefined}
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

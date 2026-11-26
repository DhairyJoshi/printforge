import { NextResponse } from "next/server";
import {
  PricingValidationError,
  calculateProductQuote,
  canvasStateSchema,
  productConfigSelectionSchema,
  validateElementWithinZone,
  type PrintZone,
} from "@printforge/domain";
import {
  createSavedDesign,
  createSupabaseServiceClient,
  listSavedDesignsForOrg,
  updateSavedDesign,
} from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import { getCatalogSnapshot } from "@/server/catalog";

const saveDesignPayloadSchema = z
  .object({
    designId: z.string().uuid().nullable().optional(),
    productSlug: z.string().min(1),
    templateId: z.string().uuid().nullable().optional(),
    name: z.string().min(2).max(120),
    config: productConfigSelectionSchema,
    canvasState: canvasStateSchema.nullable().optional(),
    uploadedAssetPath: z.string().min(1).nullable().optional(),
    previewDataUrl: z.string().startsWith("data:image/png;base64,").optional(),
  })
  .refine(
    (val) => Boolean(val.canvasState) || Boolean(val.uploadedAssetPath),
    { message: "Provide either an in-browser canvas design or an uploaded artwork file." },
  );

function buildEffectiveZones(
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

export async function GET() {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const designs = await listSavedDesignsForOrg(workspace.orgId);
  return NextResponse.json({ designs });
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

  const parsed = saveDesignPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid design payload.", issues: parsed.error.issues },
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

  try {
    calculateProductQuote({
      pricingRules: product.pricingRules,
      printSpec: product.printSpec,
      selection: parsed.data.config,
    });
  } catch (err) {
    if (err instanceof PricingValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  if (parsed.data.canvasState) {
    const explicitTemplate = parsed.data.templateId
      ? product.templates.find((t) => t.id === parsed.data.templateId)
      : undefined;

    const zones = buildEffectiveZones(
      parsed.data.config.widthMm,
      parsed.data.config.heightMm,
      product.printSpec.safeMarginMm,
      explicitTemplate?.printZones,
      parsed.data.canvasState.zoneShape ??
        explicitTemplate?.printZones[0]?.shape ??
        "rect",
    );

    for (const el of parsed.data.canvasState.elements) {
      const check = validateElementWithinZone(el, zones);
      if (!check.valid) {
        return NextResponse.json(
          { error: check.reason ?? "Artwork extends outside printable zone." },
          { status: 400 },
        );
      }
    }
  }

  let previewImagePath: string | null = null;
  if (parsed.data.previewDataUrl) {
    const base64 = parsed.data.previewDataUrl.replace(
      /^data:image\/png;base64,/,
      "",
    );
    const pngBuffer = Buffer.from(base64, "base64");
    const targetPath = `${workspace.userId}/preview-${Date.now()}.png`;
    try {
      const supabaseAdmin = createSupabaseServiceClient();
      const { error } = await supabaseAdmin.storage
        .from("proof-previews")
        .upload(targetPath, pngBuffer, {
          contentType: "image/png",
          upsert: false,
        });
      if (!error) {
        previewImagePath = targetPath;
      }
    } catch {
    }
  }

  if (parsed.data.designId) {
    const updated = await updateSavedDesign({
      id: parsed.data.designId,
      orgId: workspace.orgId,
      productId: product.id,
      templateId: parsed.data.templateId ?? null,
      name: parsed.data.name,
      configJson: parsed.data.config,
      canvasStateJson: parsed.data.canvasState ?? null,
      uploadedAssetPath: parsed.data.uploadedAssetPath ?? null,
      previewImagePath,
      preflightStatus: "ready",
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Saved design not found in your workspace." },
        { status: 404 },
      );
    }

    return NextResponse.json({ design: updated, updated: true }, { status: 200 });
  }

  const saved = await createSavedDesign({
    orgId: workspace.orgId,
    userId: workspace.userId,
    productId: product.id,
    templateId: parsed.data.templateId ?? null,
    name: parsed.data.name,
    configJson: parsed.data.config,
    canvasStateJson: parsed.data.canvasState ?? null,
    uploadedAssetPath: parsed.data.uploadedAssetPath ?? null,
    previewImagePath,
    preflightStatus: "ready",
  });

  return NextResponse.json({ design: saved, updated: false }, { status: 201 });
}

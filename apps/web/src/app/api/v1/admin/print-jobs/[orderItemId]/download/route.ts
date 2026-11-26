import { NextResponse } from "next/server";
import {
  hasPlatformPermission,
  isProductionUnlocked,
} from "@printforge/domain";
import {
  createSupabaseServiceClient,
  getOrderItemProductionContext,
} from "@printforge/db";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ orderItemId: string }> },
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!hasPlatformPermission(workspace.role, "download_production_files")) {
    return NextResponse.json(
      { error: "Administrator access required for production downloads." },
      { status: 403 },
    );
  }

  const { orderItemId } = await params;
  const context = await getOrderItemProductionContext(orderItemId);
  if (!context || !context.printJob) {
    return NextResponse.json({ error: "Print job not found." }, { status: 404 });
  }

  const gate = isProductionUnlocked(
    context.proofs.map((p) => ({
      id: p.id,
      version: p.version,
      status: p.status,
    })),
  );
  if (!gate.unlocked) {
    return NextResponse.json(
      { error: gate.reason ?? "Proof approval gate is still locked." },
      { status: 409 },
    );
  }

  if (context.printJob.status !== "completed" || !context.printJob.manifestJson) {
    return NextResponse.json(
      { error: "Print files have not been generated yet. Run the print job first." },
      { status: 409 },
    );
  }

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "pdf";
  const manifest = context.printJob.manifestJson as {
    zipPath?: string;
    files?: string[];
  };

  let targetPath: string | undefined;
  if (format === "zip") {
    targetPath = manifest.zipPath;
  } else {
    targetPath = manifest.files?.find((f) => f.endsWith(`.${format}`));
  }

  if (!targetPath) {
    return NextResponse.json(
      { error: `No "${format}" output available in print-job manifest.` },
      { status: 404 },
    );
  }

  const supabaseAdmin = createSupabaseServiceClient();
  const { data, error } = await supabaseAdmin.storage
    .from("production-outputs")
    .createSignedUrl(targetPath, 60, { download: true });

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { error: `Failed to sign download URL: ${error?.message ?? "unknown"}` },
      { status: 500 },
    );
  }

  return NextResponse.json({
    signedUrl: data.signedUrl,
    storagePath: targetPath,
    expiresInSeconds: 60,
  });
}

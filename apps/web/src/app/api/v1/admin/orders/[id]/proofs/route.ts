import { NextResponse } from "next/server";
import { hasPlatformPermission, nextProofVersion } from "@printforge/domain";
import {
  createNextProofVersion,
  getOrderItemProductionContext,
} from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

const createProofSchema = z.object({
  orderItemId: z.string().uuid(),
  previewAssetPath: z.string().min(1),
  designSnapshotJson: z.record(z.string(), z.unknown()).nullable().optional(),
});


export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!hasPlatformPermission(workspace.role, "view_admin_pipeline")) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createProofSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid proof payload.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { id: orderId } = await params;
  const context = await getOrderItemProductionContext(parsed.data.orderItemId);
  if (!context || context.item.orderId !== orderId) {
    return NextResponse.json({ error: "Order item not found." }, { status: 404 });
  }

  const version = nextProofVersion(
    context.proofs.map((p) => ({ version: p.version })),
  );

  const created = await createNextProofVersion({
    orderId,
    orderItemId: parsed.data.orderItemId,
    actorId: workspace.userId,
    previewAssetPath: parsed.data.previewAssetPath,
    nextVersion: version,
    designSnapshotJson: parsed.data.designSnapshotJson ?? null,
  });

  return NextResponse.json({ proof: created }, { status: 201 });
}

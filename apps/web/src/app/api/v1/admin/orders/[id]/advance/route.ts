import { NextResponse } from "next/server";
import {
  PIPELINE_STAGES,
  PipelineTransitionError,
  assertPipelineTransition,
  hasPlatformPermission,
} from "@printforge/domain";
import { advanceOrderPipelineAdmin } from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import { sendOrderCompletedEmail } from "@/server/notifications/email";

const advanceSchema = z.object({
  targetStatus: z.enum(PIPELINE_STAGES).optional(),
  currentStatus: z.enum(PIPELINE_STAGES).optional(),
  archive: z.boolean().optional(),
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

  const parsed = advanceSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid pipeline request." }, { status: 400 });
  }

  if (parsed.data.targetStatus && parsed.data.currentStatus) {
    try {
      assertPipelineTransition(
        parsed.data.currentStatus,
        parsed.data.targetStatus,
      );
    } catch (err) {
      if (err instanceof PipelineTransitionError) {
        return NextResponse.json({ error: err.message }, { status: 409 });
      }
      throw err;
    }
  }

  const { id: orderId } = await params;
  const result = await advanceOrderPipelineAdmin({
    orderId,
    actorId: workspace.userId,
    targetStatus: parsed.data.targetStatus,
    archive: parsed.data.archive,
  });

  if (!result) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (parsed.data.targetStatus === "completed") {
    await sendOrderCompletedEmail({
      toEmail: result.customerEmail,
      orderNumber: result.orderNumber,
    }).catch((err) => {
      console.error("Completion email failed:", err);
    });
  }

  return NextResponse.json({ order: result.order });
}

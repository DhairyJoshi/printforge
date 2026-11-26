import { NextResponse } from "next/server";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import {
  ApprovalGateLockedError,
  PrintJobNotFoundError,
  ProductionAccessDeniedError,
  executePrintJobForOrderItem,
} from "@/server/print-engine/job-runner";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ orderItemId: string }> },
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { orderItemId } = await params;

  try {
    const result = await executePrintJobForOrderItem({
      orderItemId,
      actorId: workspace.userId,
      actorRole: workspace.role,
    });
    return NextResponse.json({ job: result }, { status: 200 });
  } catch (err) {
    if (err instanceof ProductionAccessDeniedError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    if (err instanceof ApprovalGateLockedError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof PrintJobNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}

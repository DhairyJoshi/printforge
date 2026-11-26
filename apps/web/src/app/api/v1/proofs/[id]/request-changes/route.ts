import { NextResponse } from "next/server";
import { requestProofChangesForOrg } from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import { sendProofStatusEmail } from "@/server/notifications/email";

const requestChangesSchema = z.object({
  notes: z.string().trim().min(3, "Please describe the requested revision.").max(1000),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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

  const parsed = requestChangesSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid revision notes." },
      { status: 400 },
    );
  }

  const { id: proofId } = await params;
  const result = await requestProofChangesForOrg({
    proofId,
    orgId: workspace.orgId,
    userId: workspace.userId,
    notes: parsed.data.notes,
  });

  if (!result.found) {
    return NextResponse.json({ error: "Proof not found." }, { status: 404 });
  }

  if (result.invalidStatus) {
    return NextResponse.json(
      {
        error: `Revision can only be requested on a pending proof (current: "${result.invalidStatus}").`,
      },
      { status: 409 },
    );
  }

  await sendProofStatusEmail({
    toEmail: result.customerEmail,
    orderNumber: result.orderNumber,
    proofVersion: result.proof?.version ?? 1,
    status: "changes_requested",
    notes: parsed.data.notes,
  }).catch((err) => {
    console.error("Proof revision email failed:", err);
  });

  return NextResponse.json({
    proof: result.proof,
    orderNumber: result.orderNumber,
  });
}

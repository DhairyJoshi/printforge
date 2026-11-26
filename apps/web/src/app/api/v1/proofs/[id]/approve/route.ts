import { NextResponse } from "next/server";
import { approveProofForOrg } from "@printforge/db";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import { sendProofStatusEmail } from "@/server/notifications/email";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id: proofId } = await params;
  const result = await approveProofForOrg({
    proofId,
    orgId: workspace.orgId,
    userId: workspace.userId,
  });

  if (!result.found) {
    return NextResponse.json({ error: "Proof not found." }, { status: 404 });
  }

  if (result.invalidStatus) {
    return NextResponse.json(
      {
        error: `Proof cannot be approved while status is "${result.invalidStatus}".`,
      },
      { status: 409 },
    );
  }

  await sendProofStatusEmail({
    toEmail: result.customerEmail,
    orderNumber: result.orderNumber,
    proofVersion: result.proof?.version ?? 1,
    status: "approved",
  }).catch((err) => {
    console.error("Proof approval email failed:", err);
  });

  return NextResponse.json({
    proof: result.proof,
    orderNumber: result.orderNumber,
    productionUnlocked: true,
  });
}

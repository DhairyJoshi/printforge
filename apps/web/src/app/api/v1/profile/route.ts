import { NextResponse } from "next/server";
import { updateProfileAndWorkspace } from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(30).nullable().optional(),
  orgName: z.string().trim().min(2).max(120),
  gstin: z.string().trim().max(20).nullable().optional(),
});

export async function PATCH(request: Request) {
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

  const parsed = profileUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile data.", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  await updateProfileAndWorkspace({
    userId: workspace.userId,
    orgId: workspace.orgId,
    fullName: parsed.data.fullName,
    phone: parsed.data.phone ?? null,
    orgName: parsed.data.orgName,
    gstin: parsed.data.gstin ?? null,
  });

  return NextResponse.json({ updated: true });
}

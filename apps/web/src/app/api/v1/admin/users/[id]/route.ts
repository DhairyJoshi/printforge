import { NextResponse } from "next/server";
import { hasPlatformPermission } from "@printforge/domain";
import { updateUserRoleAdmin } from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

const updateRoleSchema = z.object({
  role: z.enum(["customer", "admin"]),
});

export async function PATCH(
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

  const rawBody = await request.json().catch(() => null);
  const parsed = updateRoleSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid role." }, { status: 400 });
  }

  const { id: userId } = await params;
  const updated = await updateUserRoleAdmin(userId, parsed.data.role);
  if (!updated) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  return NextResponse.json({ user: updated });
}

import { NextResponse } from "next/server";
import { hasPlatformPermission } from "@printforge/domain";
import { listAdminUsers } from "@printforge/db";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

export async function GET() {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!hasPlatformPermission(workspace.role, "view_admin_pipeline")) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  const users = await listAdminUsers();
  return NextResponse.json({ users });
}

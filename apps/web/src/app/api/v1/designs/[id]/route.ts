import { NextResponse } from "next/server";
import {
  createSupabaseServiceClient,
  deleteSavedDesignForOrg,
} from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

const uuidSchema = z.string().uuid();

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid design ID." }, { status: 400 });
  }

  const deleted = await deleteSavedDesignForOrg(id, workspace.orgId);
  if (!deleted) {
    return NextResponse.json(
      { error: "Saved design not found in your workspace." },
      { status: 404 },
    );
  }

  if (deleted.previewImagePath) {
    try {
      const supabaseAdmin = createSupabaseServiceClient();
      await supabaseAdmin.storage
        .from("proof-previews")
        .remove([deleted.previewImagePath]);
    } catch {
    }
  }

  return NextResponse.json({ deleted: true, id: deleted.id }, { status: 200 });
}

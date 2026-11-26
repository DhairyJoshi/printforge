import { NextResponse } from "next/server";
import { hasPlatformPermission } from "@printforge/domain";
import { updateProductAdmin } from "@printforge/db";
import { z } from "zod";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

const updateProductSchema = z.object({
  isActive: z.boolean().optional(),
  summary: z.string().trim().min(5).max(500).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!hasPlatformPermission(workspace.role, "manage_products")) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = updateProductSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid product payload." }, { status: 400 });
  }

  const { id: productId } = await params;
  const updated = await updateProductAdmin({
    productId,
    isActive: parsed.data.isActive,
    summary: parsed.data.summary,
  });

  if (!updated) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  return NextResponse.json({ product: updated });
}

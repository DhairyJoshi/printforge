import { NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@printforge/db";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";

const ALLOWED_EXTENSIONS = new Set(["pdf", "svg", "ai", "png"]);
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() ?? "") : "";
}

export async function POST(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing artwork file." }, { status: 400 });
  }

  const ext = getFileExtension(file.name);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return NextResponse.json(
      {
        error: `Unsupported file format ".${ext || "unknown"}". Allowed formats: PDF, SVG, AI, PNG.`,
      },
      { status: 400 },
    );
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File must be between 1 byte and 25 MB." },
      { status: 400 },
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let aiCompatibility: "not_applicable" | "pdf_compatible" | "staff_proof_required" =
    "not_applicable";

  if (ext === "ai") {
    const header = new TextDecoder().decode(bytes.slice(0, 8));
    aiCompatibility = header.startsWith("%PDF-")
      ? "pdf_compatible"
      : "staff_proof_required";
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${workspace.userId}/${Date.now()}-${safeName}`;

  const supabaseAdmin = createSupabaseServiceClient();
  const { error: uploadError } = await supabaseAdmin.storage
    .from("customer-uploads")
    .upload(storagePath, bytes, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { error: `Storage upload failed: ${uploadError.message}` },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      path: storagePath,
      fileName: file.name,
      format: ext,
      sizeBytes: file.size,
      aiCompatibility,
    },
    { status: 201 },
  );
}

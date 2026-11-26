import { NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@printforge/db";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import {
  CsvMergeValidationError,
  parseAndValidateCsv,
} from "@/server/print-engine/csv-merge";

const MAX_CSV_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing CSV file." }, { status: 400 });
  }

  if (!file.name.toLowerCase().endsWith(".csv")) {
    return NextResponse.json(
      { error: "Only .csv files are accepted for variable-data merge." },
      { status: 400 },
    );
  }

  if (file.size <= 0 || file.size > MAX_CSV_BYTES) {
    return NextResponse.json(
      { error: "CSV file must be between 1 byte and 5 MB." },
      { status: 400 },
    );
  }

  const csvText = await file.text();
  let parsedBatch;
  try {
    parsedBatch = parseAndValidateCsv(csvText);
  } catch (err) {
    if (err instanceof CsvMergeValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${workspace.userId}/csv-${Date.now()}-${safeName}`;

  const supabaseAdmin = createSupabaseServiceClient();
  const { error: uploadError } = await supabaseAdmin.storage
    .from("customer-uploads")
    .upload(storagePath, Buffer.from(csvText, "utf8"), {
      contentType: "text/csv",
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { error: `CSV upload failed: ${uploadError.message}` },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      path: storagePath,
      fileName: file.name,
      rowCount: parsedBatch.rowCount,
      headers: parsedBatch.headers,
      previewRow: parsedBatch.previewRow,
      worstCaseRow: parsedBatch.worstCaseRow,
    },
    { status: 201 },
  );
}

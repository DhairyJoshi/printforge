import { PassThrough } from "node:stream";
import { ZipArchive } from "archiver";
import Papa from "papaparse";

export class CsvMergeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvMergeValidationError";
  }
}

export interface ParsedCsvBatch {
  headers: string[];
  rows: Record<string, string>[];
  rowCount: number;
  previewRow: Record<string, string>;
  worstCaseRow: Record<string, string>;
}

export function parseAndValidateCsv(
  csvContent: string,
  requiredColumns: readonly string[] = [],
): ParsedCsvBatch {
  const result = Papa.parse<Record<string, string>>(csvContent, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim(),
  });

  if (result.errors.length > 0) {
    const firstErr = result.errors[0]!;
    throw new CsvMergeValidationError(
      `CSV parse error at row ${(firstErr.row ?? 0) + 1}: ${firstErr.message}`,
    );
  }

  const headers = (result.meta.fields ?? []).filter((h) => h.length > 0);
  if (headers.length === 0) {
    throw new CsvMergeValidationError("CSV file contains no header columns.");
  }

  for (const col of requiredColumns) {
    if (!headers.includes(col)) {
      throw new CsvMergeValidationError(
        `Missing required CSV column "${col}". Found: ${headers.join(", ")}`,
      );
    }
  }

  const rows = result.data.map((row) => {
    const clean: Record<string, string> = {};
    for (const h of headers) {
      clean[h] = (row[h] ?? "").toString().trim();
    }
    return clean;
  });

  if (rows.length === 0) {
    throw new CsvMergeValidationError("CSV file contains no data rows.");
  }

  let worstCaseRow = rows[0]!;
  let maxLength = 0;

  for (const row of rows) {
    const totalLen = Object.values(row).reduce((sum, val) => sum + val.length, 0);
    if (totalLen > maxLength) {
      maxLength = totalLen;
      worstCaseRow = row;
    }
  }

  return {
    headers,
    rows,
    rowCount: rows.length,
    previewRow: rows[0]!,
    worstCaseRow,
  };
}

export interface ZipBundleEntry {
  name: string;
  buffer: Buffer;
}

export function packageZipBundle(
  entries: readonly ZipBundleEntry[],
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const stream = new PassThrough();
    const chunks: Buffer[] = [];

    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
    archive.on("error", reject);

    archive.pipe(stream);
    for (const entry of entries) {
      archive.append(entry.buffer, { name: entry.name });
    }
    void archive.finalize();
  });
}

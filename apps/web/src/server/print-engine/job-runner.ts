import {
  buildOutputFolderName,
  canvasStateSchema,
  hasPlatformPermission,
  isProductionUnlocked,
  printSpecSchema,
  productConfigSelectionSchema,
  type UserRole,
} from "@printforge/domain";
import {
  createSupabaseServiceClient,
  getOrderItemProductionContext,
  updatePrintJobStatus,
} from "@printforge/db";
import { packageZipBundle, parseAndValidateCsv } from "./csv-merge";
import { renderPrintAssets } from "./renderer";

export class ProductionAccessDeniedError extends Error {
  constructor(message = "Administrator access required for production outputs.") {
    super(message);
    this.name = "ProductionAccessDeniedError";
  }
}

export class ApprovalGateLockedError extends Error {
  constructor(message = "Proof must be approved before generating print files.") {
    super(message);
    this.name = "ApprovalGateLockedError";
  }
}

export class PrintJobNotFoundError extends Error {
  constructor(message = "Order item or print job not found.") {
    super(message);
    this.name = "PrintJobNotFoundError";
  }
}

export interface PrintJobExecutionResult {
  printJobId: string;
  orderNumber: string;
  outputDirName: string;
  totalRows: number;
  files: string[];
  zipStoragePath: string | null;
}

export async function executePrintJobForOrderItem(input: {
  orderItemId: string;
  actorId: string;
  actorRole: UserRole;
}): Promise<PrintJobExecutionResult> {
  if (!hasPlatformPermission(input.actorRole, "download_production_files")) {
    throw new ProductionAccessDeniedError();
  }

  const context = await getOrderItemProductionContext(input.orderItemId);
  if (!context || !context.printJob) {
    throw new PrintJobNotFoundError();
  }

  const gate = isProductionUnlocked(
    context.proofs.map((p) => ({
      id: p.id,
      version: p.version,
      status: p.status,
    })),
  );
  if (!gate.unlocked) {
    throw new ApprovalGateLockedError(gate.reason);
  }

  const { item, printJob } = context;
  const outputDirName =
    printJob.outputDirName ||
    buildOutputFolderName(item.orderNumber, item.productSlug);

  const printSpec = printSpecSchema.parse(item.printSpecJson);
  const config = productConfigSelectionSchema.parse(item.configSnapshotJson);
  const canvasState = item.designSnapshotJson
    ? canvasStateSchema.parse(item.designSnapshotJson)
    : null;

  await updatePrintJobStatus({
    printJobId: printJob.id,
    orderId: item.orderId,
    actorId: input.actorId,
    status: "processing",
  });

  try {
    const supabaseAdmin = createSupabaseServiceClient();
    const zipEntries: { name: string; buffer: Buffer }[] = [];
    const uploadedPaths: string[] = [];

    if (item.csvUploadPath) {
      const { data: csvBlob, error: csvErr } = await supabaseAdmin.storage
        .from("customer-uploads")
        .download(item.csvUploadPath);
      if (csvErr || !csvBlob) {
        throw new Error(
          `Failed to download CSV source "${item.csvUploadPath}": ${csvErr?.message ?? "missing"}`,
        );
      }
      const csvText = await csvBlob.text();
      const batch = parseAndValidateCsv(csvText);

      for (let i = 0; i < batch.rows.length; i += 1) {
        const row = batch.rows[i]!;
        const rowPad = String(i + 1).padStart(4, "0");
        const rowAssets = await renderPrintAssets({
          orderNumber: item.orderNumber,
          productSlug: item.productSlug,
          config,
          printSpec,
          canvasState,
          variableRow: row,
          rowLabel: `row_${rowPad}`,
        });

        const pdfName = `${outputDirName}/row_${rowPad}_${item.productSlug}.pdf`;
        const pngName = `${outputDirName}/row_${rowPad}_${item.productSlug}.png`;
        zipEntries.push(
          { name: pdfName, buffer: rowAssets.pdfBuffer },
          { name: pngName, buffer: rowAssets.pngBuffer },
        );
      }

      const zipBuffer = await packageZipBundle(zipEntries);
      const zipPath = `${outputDirName}/${outputDirName}.zip`;
      const { error: uploadErr } = await supabaseAdmin.storage
        .from("production-outputs")
        .upload(zipPath, zipBuffer, {
          contentType: "application/zip",
          upsert: true,
        });
      if (uploadErr) {
        throw new Error(`Failed to upload ZIP output: ${uploadErr.message}`);
      }
      uploadedPaths.push(zipPath);

      await updatePrintJobStatus({
        printJobId: printJob.id,
        orderId: item.orderId,
        actorId: input.actorId,
        status: "completed",
        outputDirName,
        totalRows: batch.rowCount,
        processedRows: batch.rowCount,
        manifestJson: {
          mode: "csv_merge",
          dpi: printSpec.dpi,
          bleedMm: printSpec.bleedMm,
          zipPath,
          entries: zipEntries.map((e) => e.name),
        },
      });

      return {
        printJobId: printJob.id,
        orderNumber: item.orderNumber,
        outputDirName,
        totalRows: batch.rowCount,
        files: uploadedPaths,
        zipStoragePath: zipPath,
      };
    }

    // Single-design print output (high-res PDF + DPI PNG)
    const assets = await renderPrintAssets({
      orderNumber: item.orderNumber,
      productSlug: item.productSlug,
      config,
      printSpec,
      canvasState,
    });

    const pdfPath = `${outputDirName}/${outputDirName}.pdf`;
    const pngPath = `${outputDirName}/${outputDirName}.png`;

    const [pdfUpload, pngUpload] = await Promise.all([
      supabaseAdmin.storage
        .from("production-outputs")
        .upload(pdfPath, assets.pdfBuffer, {
          contentType: "application/pdf",
          upsert: true,
        }),
      supabaseAdmin.storage
        .from("production-outputs")
        .upload(pngPath, assets.pngBuffer, {
          contentType: "image/png",
          upsert: true,
        }),
    ]);

    if (pdfUpload.error || pngUpload.error) {
      throw new Error(
        `Storage upload failed: ${pdfUpload.error?.message ?? pngUpload.error?.message}`,
      );
    }

    uploadedPaths.push(pdfPath, pngPath);

    await updatePrintJobStatus({
      printJobId: printJob.id,
      orderId: item.orderId,
      actorId: input.actorId,
      status: "completed",
      outputDirName,
      totalRows: 1,
      processedRows: 1,
      manifestJson: {
        mode: "single_design",
        dpi: assets.dpi,
        bleedMm: printSpec.bleedMm,
        widthPx: assets.widthPx,
        heightPx: assets.heightPx,
        files: uploadedPaths,
      },
    });

    return {
      printJobId: printJob.id,
      orderNumber: item.orderNumber,
      outputDirName,
      totalRows: 1,
      files: uploadedPaths,
      zipStoragePath: null,
    };
  } catch (err) {
    await updatePrintJobStatus({
      printJobId: printJob.id,
      orderId: item.orderId,
      actorId: input.actorId,
      status: "failed",
      errorMessage: err instanceof Error ? err.message : "Unknown print job error",
    });
    throw err;
  }
}

import PDFDocument from "pdfkit";
import { PDFDocument as PdfLibDocument } from "pdf-lib";
import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import {
  fitTextToPlaceholder,
  getZoneCornerRadiusMm,
  mmToPt,
  type CanvasState,
  type PrintSpec,
  type ProductConfigSelection,
} from "@printforge/domain";
import {
  getBundledFontBuffer,
  getBundledFontFiles,
  getBundledFontMeasurer,
  normalizeFontFamily,
} from "./fonts";

export interface UploadedArtworkAsset {
  fileName: string;
  buffer: Buffer;
}

export interface RenderPrintAssetsInput {
  orderNumber: string;
  productSlug: string;
  config: ProductConfigSelection;
  printSpec: PrintSpec;
  canvasState: CanvasState | null;
  zoneShape?: "rect" | "rounded" | "circle";
  resolvedAssets?: Record<string, Buffer>;
  uploadedArtwork?: UploadedArtworkAsset | null;
  variableRow?: Record<string, string>;
  rowLabel?: string;
}

export interface RenderedPrintAssets {
  pdfBuffer: Buffer;
  pngBuffer: Buffer;
  dpi: number;
  widthPx: number;
  heightPx: number;
  pageWidthPt: number;
  pageHeightPt: number;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function resolveVariableText(
  rawText: string,
  elementId: string,
  variableRow?: Record<string, string>,
): string {
  if (!variableRow) return rawText;

  if (rawText.includes("{{")) {
    return rawText.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, key) => {
      return variableRow[key] ?? "";
    });
  }

  const normalizedId = elementId.replace(/^el-/, "");
  if (variableRow[elementId] !== undefined) {
    return variableRow[elementId];
  }
  if (variableRow[normalizedId] !== undefined) {
    return variableRow[normalizedId];
  }
  return rawText;
}

function drawCropMarks(
  doc: PDFKit.PDFDocument,
  trimWidthPt: number,
  trimHeightPt: number,
  bleedPt: number,
) {
  if (bleedPt <= 0) return;

  const markLen = Math.min(bleedPt * 0.75, 10);
  const gap = Math.max(1.5, bleedPt * 0.15);
  const x0 = bleedPt;
  const y0 = bleedPt;
  const x1 = bleedPt + trimWidthPt;
  const y1 = bleedPt + trimHeightPt;

  doc.save().lineWidth(0.5).strokeColor("#18181B");
  doc.moveTo(x0 - gap - markLen, y0).lineTo(x0 - gap, y0).stroke();
  doc.moveTo(x0, y0 - gap - markLen).lineTo(x0, y0 - gap).stroke();
  doc.moveTo(x1 + gap, y0).lineTo(x1 + gap + markLen, y0).stroke();
  doc.moveTo(x1, y0 - gap - markLen).lineTo(x1, y0 - gap).stroke();
  doc.moveTo(x0 - gap - markLen, y1).lineTo(x0 - gap, y1).stroke();
  doc.moveTo(x0, y1 + gap).lineTo(x0, y1 + gap + markLen).stroke();
  doc.moveTo(x1 + gap, y1).lineTo(x1 + gap + markLen, y1).stroke();
  doc.moveTo(x1, y1 + gap).lineTo(x1, y1 + gap + markLen).stroke();
  doc.restore();
}

function isSvgBuffer(buffer: Buffer, fileName?: string): boolean {
  if (fileName && fileName.toLowerCase().endsWith(".svg")) return true;
  const head = buffer.subarray(0, 256).toString("utf8").trimStart().toLowerCase();
  return head.startsWith("<svg") || head.startsWith("<?xml");
}

function isPdfBuffer(buffer: Buffer, fileName?: string): boolean {
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") return true;
  return Boolean(
    fileName &&
      fileName.toLowerCase().endsWith(".pdf") &&
      buffer.subarray(0, 5).toString("ascii") === "%PDF-",
  );
}

async function rasterizeAssetToPng(
  buffer: Buffer,
  fileName: string | undefined,
  targetWidthPx: number,
  fontFiles: string[],
): Promise<Buffer | null> {
  try {
    if (isSvgBuffer(buffer, fileName)) {
      const svgRenderer = new Resvg(buffer, {
        fitTo: { mode: "width", value: Math.max(300, Math.round(targetWidthPx)) },
        font: {
          fontFiles,
          loadSystemFonts: false,
          defaultFontFamily: "Space Grotesk",
        },
      });
      return Buffer.from(svgRenderer.render().asPng());
    }

    return await sharp(buffer).png().toBuffer();
  } catch {
    return null;
  }
}

async function buildBleedPdfFromUploadedPdf(input: {
  sourcePdfBuffer: Buffer;
  pageWidthPt: number;
  pageHeightPt: number;
  trimWidthPt: number;
  trimHeightPt: number;
  bleedPt: number;
}): Promise<Buffer> {
  const outDoc = await PdfLibDocument.create();
  const srcDoc = await PdfLibDocument.load(input.sourcePdfBuffer, {
    ignoreEncryption: true,
  });
  const firstPage = srcDoc.getPages()[0];
  const outPage = outDoc.addPage([input.pageWidthPt, input.pageHeightPt]);

  if (firstPage) {
    const embedded = await outDoc.embedPage(firstPage);
    const scale = Math.min(
      input.trimWidthPt / Math.max(1, embedded.width),
      input.trimHeightPt / Math.max(1, embedded.height),
    );
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;
    const drawX = input.bleedPt + (input.trimWidthPt - drawW) / 2;
    const drawY = input.bleedPt + (input.trimHeightPt - drawH) / 2;
    outPage.drawPage(embedded, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });
  }

  return Buffer.from(await outDoc.save());
}

export async function renderPrintAssets(
  input: RenderPrintAssetsInput,
): Promise<RenderedPrintAssets> {
  const {
    config,
    printSpec,
    canvasState,
    resolvedAssets,
    uploadedArtwork,
    variableRow,
  } = input;
  const effectiveShape =
    input.zoneShape ?? canvasState?.zoneShape ?? "rect";
  const bleedMm = printSpec.bleedMm;
  const safeMm = printSpec.safeMarginMm;
  const totalWidthMm = config.widthMm + bleedMm * 2;
  const totalHeightMm = config.heightMm + bleedMm * 2;

  const trimWidthPt = mmToPt(config.widthMm);
  const trimHeightPt = mmToPt(config.heightMm);
  const bleedPt = mmToPt(bleedMm);
  const safePt = mmToPt(safeMm);
  const pageWidthPt = trimWidthPt + bleedPt * 2;
  const pageHeightPt = trimHeightPt + bleedPt * 2;

  const fontFiles = getBundledFontFiles();
  const elements = canvasState?.elements ?? [];
  const targetWidthPx = Math.max(
    1,
    Math.round((totalWidthMm / 25.4) * printSpec.dpi),
  );

  // Path A: Direct Uploaded Artwork (when customer uploaded PDF / SVG / AI / PNG instead of composing canvas layers)
  if (uploadedArtwork && elements.length === 0) {
    const uploadedIsPdf = isPdfBuffer(
      uploadedArtwork.buffer,
      uploadedArtwork.fileName,
    );
    const uploadedIsBinaryAi =
      uploadedArtwork.fileName.toLowerCase().endsWith(".ai") && !uploadedIsPdf;

    if (uploadedIsPdf) {
      const pdfBuffer = await buildBleedPdfFromUploadedPdf({
        sourcePdfBuffer: uploadedArtwork.buffer,
        pageWidthPt,
        pageHeightPt,
        trimWidthPt,
        trimHeightPt,
        bleedPt,
      });

      const noticeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidthMm} ${totalHeightMm}" width="${totalWidthMm}mm" height="${totalHeightMm}mm">
        <rect width="${totalWidthMm}" height="${totalHeightMm}" fill="#FFFFFF"/>
        <rect x="${bleedMm}" y="${bleedMm}" width="${config.widthMm}" height="${config.heightMm}" fill="#F8FAFC" stroke="#18181B" stroke-width="0.6"/>
        <text x="${totalWidthMm / 2}" y="${totalHeightMm / 2 - 4}" fill="#18181B" font-family="Space Grotesk" font-weight="700" font-size="6" text-anchor="middle">VECTOR PDF ARTWORK EMBEDDED</text>
        <text x="${totalWidthMm / 2}" y="${totalHeightMm / 2 + 4}" fill="#3D3BF3" font-family="JetBrains Mono" font-weight="700" font-size="4" text-anchor="middle">${escapeXml(uploadedArtwork.fileName.split("/").pop() ?? "artwork.pdf")}</text>
      </svg>`;

      const resvg = new Resvg(noticeSvg, {
        fitTo: { mode: "width", value: targetWidthPx },
        font: {
          fontFiles,
          loadSystemFonts: false,
          defaultFontFamily: "Space Grotesk",
        },
      });
      const pngBuffer = await sharp(resvg.render().asPng())
        .withMetadata({ density: printSpec.dpi })
        .png({ compressionLevel: 6 })
        .toBuffer();
      const metadata = await sharp(pngBuffer).metadata();

      return {
        pdfBuffer,
        pngBuffer,
        dpi: printSpec.dpi,
        widthPx: metadata.width ?? targetWidthPx,
        heightPx:
          metadata.height ?? Math.round((totalHeightMm / 25.4) * printSpec.dpi),
        pageWidthPt: Number(pageWidthPt.toFixed(2)),
        pageHeightPt: Number(pageHeightPt.toFixed(2)),
      };
    }

    const rasterPng = !uploadedIsBinaryAi
      ? await rasterizeAssetToPng(
          uploadedArtwork.buffer,
          uploadedArtwork.fileName,
          targetWidthPx,
          fontFiles,
        )
      : null;

    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: [pageWidthPt, pageHeightPt],
        margin: 0,
        autoFirstPage: true,
        info: {
          Title: `${input.orderNumber}_${input.productSlug}`,
          Producer: "PrintForge Print Engine",
        },
      });

      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      doc.rect(0, 0, pageWidthPt, pageHeightPt).fill("#FFFFFF");
      drawCropMarks(doc, trimWidthPt, trimHeightPt, bleedPt);

      if (rasterPng) {
        doc.image(rasterPng, bleedPt, bleedPt, {
          fit: [trimWidthPt, trimHeightPt],
          align: "center",
          valign: "center",
        });
      } else {
        const fontBuf = getBundledFontBuffer("JetBrains Mono");
        if (fontBuf) doc.font(fontBuf);
        doc
          .fontSize(10)
          .fillColor("#18181B")
          .text(
            `Legacy AI binary uploaded: ${uploadedArtwork.fileName.split("/").pop() ?? "artwork.ai"}`,
            bleedPt + safePt,
            bleedPt + trimHeightPt / 2 - 8,
            { width: Math.max(20, trimWidthPt - safePt * 2), align: "center" },
          );
      }

      doc.end();
    });

    let pngBuffer: Buffer;
    if (rasterPng) {
      const svgDoc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidthMm} ${totalHeightMm}" width="${totalWidthMm}mm" height="${totalHeightMm}mm">
        <rect width="${totalWidthMm}" height="${totalHeightMm}" fill="#FFFFFF"/>
        <image x="${bleedMm}" y="${bleedMm}" width="${config.widthMm}" height="${config.heightMm}" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${rasterPng.toString("base64")}"/>
      </svg>`;
      const resvg = new Resvg(svgDoc, {
        fitTo: { mode: "width", value: targetWidthPx },
        font: {
          fontFiles,
          loadSystemFonts: false,
          defaultFontFamily: "Space Grotesk",
        },
      });
      pngBuffer = await sharp(resvg.render().asPng())
        .withMetadata({ density: printSpec.dpi })
        .png({ compressionLevel: 6 })
        .toBuffer();
    } else {
      const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidthMm} ${totalHeightMm}" width="${totalWidthMm}mm" height="${totalHeightMm}mm">
        <rect width="${totalWidthMm}" height="${totalHeightMm}" fill="#FFFFFF"/>
        <text x="${totalWidthMm / 2}" y="${totalHeightMm / 2}" fill="#18181B" font-family="JetBrains Mono" font-weight="700" font-size="4.5" text-anchor="middle">${escapeXml(uploadedArtwork.fileName.split("/").pop() ?? "artwork.ai")}</text>
      </svg>`;
      const resvg = new Resvg(fallbackSvg, {
        fitTo: { mode: "width", value: targetWidthPx },
        font: {
          fontFiles,
          loadSystemFonts: false,
          defaultFontFamily: "JetBrains Mono",
        },
      });
      pngBuffer = await sharp(resvg.render().asPng())
        .withMetadata({ density: printSpec.dpi })
        .png({ compressionLevel: 6 })
        .toBuffer();
    }

    const metadata = await sharp(pngBuffer).metadata();
    return {
      pdfBuffer,
      pngBuffer,
      dpi: printSpec.dpi,
      widthPx: metadata.width ?? targetWidthPx,
      heightPx:
        metadata.height ?? Math.round((totalHeightMm / 25.4) * printSpec.dpi),
      pageWidthPt: Number(pageWidthPt.toFixed(2)),
      pageHeightPt: Number(pageHeightPt.toFixed(2)),
    };
  }

  // Pre-rasterize any canvas image elements once so both PDF & PNG share identical decoded assets
  const normalizedImagesByKey = new Map<string, Buffer>();
  for (const el of elements) {
    if (el.kind !== "image" || !el.assetPath) continue;
    if (normalizedImagesByKey.has(el.assetPath)) continue;
    const rawBuf = resolvedAssets?.[el.assetPath];
    if (!rawBuf) continue;
    const elWidthPx = Math.max(
      200,
      Math.round((el.widthMm / 25.4) * printSpec.dpi),
    );
    const pngBuf = await rasterizeAssetToPng(
      rawBuf,
      el.assetPath,
      elWidthPx,
      fontFiles,
    );
    if (pngBuf) {
      normalizedImagesByKey.set(el.assetPath, pngBuf);
    }
  }

  const safeZoneXMm = safeMm;
  const safeZoneYMm = safeMm;
  const safeZoneWMm = Math.max(4, config.widthMm - safeMm * 2);
  const safeZoneHMm = Math.max(4, config.heightMm - safeMm * 2);
  const cornerRadiusMm =
    effectiveShape === "rounded"
      ? getZoneCornerRadiusMm({
          widthMm: safeZoneWMm,
          heightMm: safeZoneHMm,
          shape: "rounded",
        })
      : 0;

  const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: [pageWidthPt, pageHeightPt],
      margin: 0,
      autoFirstPage: true,
      info: {
        Title: `${input.orderNumber}_${input.productSlug}${
          input.rowLabel ? `_${input.rowLabel}` : ""
        }`,
        Producer: "PrintForge Print Engine",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.rect(0, 0, pageWidthPt, pageHeightPt).fill("#FFFFFF");

    drawCropMarks(doc, trimWidthPt, trimHeightPt, bleedPt);

    doc.save();
    const safeXPt = bleedPt + safePt;
    const safeYPt = bleedPt + safePt;
    const safeWPt = Math.max(4, trimWidthPt - safePt * 2);
    const safeHPt = Math.max(4, trimHeightPt - safePt * 2);

    if (effectiveShape === "circle") {
      doc
        .ellipse(
          safeXPt + safeWPt / 2,
          safeYPt + safeHPt / 2,
          safeWPt / 2,
          safeHPt / 2,
        )
        .clip();
    } else if (effectiveShape === "rounded" && cornerRadiusMm > 0) {
      doc
        .roundedRect(safeXPt, safeYPt, safeWPt, safeHPt, mmToPt(cornerRadiusMm))
        .clip();
    } else {
      doc.rect(safeXPt, safeYPt, safeWPt, safeHPt).clip();
    }

    for (const el of elements) {
      const elXPt = bleedPt + mmToPt(el.xMm);
      const elYPt = bleedPt + mmToPt(el.yMm);
      const elWPt = mmToPt(el.widthMm);
      const elHPt = mmToPt(el.heightMm);

      doc.save();
      if (el.rotationDeg) {
        doc.rotate(el.rotationDeg, {
          origin: [elXPt + elWPt / 2, elYPt + elHPt / 2],
        });
      }

      if (el.kind === "text") {
        const resolved = resolveVariableText(
          el.text ?? "",
          el.id,
          variableRow,
        );
        const measurer = getBundledFontMeasurer(el.fontFamily);
        const fitted = fitTextToPlaceholder({
          text: resolved,
          placeholder: {
            widthMm: el.widthMm,
            heightMm: el.heightMm,
            minFontPt: el.minFontPt ?? 6,
            maxFontPt: el.fontSizePt ?? el.maxFontPt ?? 24,
            minTracking: el.minTracking ?? -25,
            shrinkToFit: el.shrinkToFit ?? true,
          },
          measurer,
        });

        const bundledFontBuf = getBundledFontBuffer(el.fontFamily);
        const yOffset = Math.max(0, (elHPt - fitted.fittedFontPt) / 2);

        if (bundledFontBuf) {
          doc.font(bundledFontBuf);
        } else {
          const fallbackFont = el.fontFamily?.toLowerCase().includes("mono")
            ? "Courier-Bold"
            : "Helvetica-Bold";
          doc.font(fallbackFont);
        }

        doc
          .fontSize(fitted.fittedFontPt)
          .fillColor(el.colorHex ?? "#18181B")
          .text(resolved, elXPt, elYPt + yOffset, {
            width: elWPt,
            align: el.align ?? "center",
            characterSpacing: (fitted.tracking / 1000) * fitted.fittedFontPt,
            lineBreak: false,
          });
      } else {
        const pngBuf = el.assetPath
          ? normalizedImagesByKey.get(el.assetPath)
          : undefined;
        if (pngBuf) {
          doc.image(pngBuf, elXPt, elYPt, {
            width: elWPt,
            height: elHPt,
          });
        } else {
          doc
            .lineWidth(0.75)
            .strokeColor("#71717A")
            .rect(elXPt, elYPt, elWPt, elHPt)
            .stroke();
        }
      }
      doc.restore();
    }

    doc.restore();
    doc.end();
  });

  const svgElements = elements
    .map((el) => {
      const cx = bleedMm + el.xMm + el.widthMm / 2;
      const cy = bleedMm + el.yMm + el.heightMm / 2;
      const transform = el.rotationDeg
        ? ` transform="rotate(${el.rotationDeg} ${cx} ${cy})"`
        : "";

      if (el.kind === "text") {
        const resolved = resolveVariableText(
          el.text ?? "",
          el.id,
          variableRow,
        );
        const measurer = getBundledFontMeasurer(el.fontFamily);
        const fitted = fitTextToPlaceholder({
          text: resolved,
          placeholder: {
            widthMm: el.widthMm,
            heightMm: el.heightMm,
            minFontPt: el.minFontPt ?? 6,
            maxFontPt: el.fontSizePt ?? el.maxFontPt ?? 24,
            minTracking: el.minTracking ?? -25,
            shrinkToFit: el.shrinkToFit ?? true,
          },
          measurer,
        });
        const fontSizeMm = fitted.fittedFontPt / (72 / 25.4);
        const color = escapeXml(el.colorHex ?? "#18181B");
        const fontName = escapeXml(normalizeFontFamily(el.fontFamily));
        const alignAnchor =
          el.align === "left"
            ? "start"
            : el.align === "right"
              ? "end"
              : "middle";
        const textX =
          el.align === "left"
            ? bleedMm + el.xMm
            : el.align === "right"
              ? bleedMm + el.xMm + el.widthMm
              : cx;
        const letterSpacingAttr =
          fitted.tracking !== 0
            ? ` letter-spacing="${(fitted.tracking / 1000).toFixed(4)}em"`
            : "";

        return `<text x="${textX}" y="${cy}" fill="${color}" font-family="${fontName}" font-weight="700" font-size="${fontSizeMm.toFixed(2)}" text-anchor="${alignAnchor}" dominant-baseline="central"${letterSpacingAttr}${transform}>${escapeXml(resolved)}</text>`;
      }

      const pngBuf = el.assetPath
        ? normalizedImagesByKey.get(el.assetPath)
        : undefined;
      if (pngBuf) {
        return `<image x="${bleedMm + el.xMm}" y="${bleedMm + el.yMm}" width="${el.widthMm}" height="${el.heightMm}" preserveAspectRatio="none" href="data:image/png;base64,${pngBuf.toString("base64")}"${transform}/>`;
      }

      return `<rect x="${bleedMm + el.xMm}" y="${bleedMm + el.yMm}" width="${el.widthMm}" height="${el.heightMm}" fill="none" stroke="#71717A" stroke-width="0.5"${transform}/>`;
    })
    .join("\n");

  const svgClipShape =
    effectiveShape === "circle"
      ? `<ellipse cx="${bleedMm + safeZoneXMm + safeZoneWMm / 2}" cy="${bleedMm + safeZoneYMm + safeZoneHMm / 2}" rx="${safeZoneWMm / 2}" ry="${safeZoneHMm / 2}"/>`
      : effectiveShape === "rounded" && cornerRadiusMm > 0
        ? `<rect x="${bleedMm + safeZoneXMm}" y="${bleedMm + safeZoneYMm}" width="${safeZoneWMm}" height="${safeZoneHMm}" rx="${cornerRadiusMm}" ry="${cornerRadiusMm}"/>`
        : `<rect x="${bleedMm + safeZoneXMm}" y="${bleedMm + safeZoneYMm}" width="${safeZoneWMm}" height="${safeZoneHMm}"/>`;

  const svgDoc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidthMm} ${totalHeightMm}" width="${totalWidthMm}mm" height="${totalHeightMm}mm">
    <rect width="${totalWidthMm}" height="${totalHeightMm}" fill="#FFFFFF"/>
    <defs>
      <clipPath id="safe-zone">
        ${svgClipShape}
      </clipPath>
    </defs>
    <g clip-path="url(#safe-zone)">
      ${svgElements}
    </g>
  </svg>`;

  const resvg = new Resvg(svgDoc, {
    fitTo: { mode: "width", value: targetWidthPx },
    font: {
      fontFiles,
      loadSystemFonts: false,
      defaultFontFamily: "Space Grotesk",
    },
  });
  const rawPng = resvg.render().asPng();

  const finalImage = sharp(rawPng).withMetadata({ density: printSpec.dpi }).png({
    compressionLevel: 6,
  });
  const pngBuffer = await finalImage.toBuffer();
  const metadata = await sharp(pngBuffer).metadata();

  return {
    pdfBuffer,
    pngBuffer,
    dpi: printSpec.dpi,
    widthPx: metadata.width ?? targetWidthPx,
    heightPx: metadata.height ?? Math.round((totalHeightMm / 25.4) * printSpec.dpi),
    pageWidthPt: Number(pageWidthPt.toFixed(2)),
    pageHeightPt: Number(pageHeightPt.toFixed(2)),
  };
}

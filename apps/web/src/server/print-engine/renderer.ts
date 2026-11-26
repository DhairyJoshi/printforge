import PDFDocument from "pdfkit";
import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import {
  createProportionalMeasurer,
  fitTextToPlaceholder,
  mmToPt,
  type CanvasState,
  type PrintSpec,
  type ProductConfigSelection,
} from "@printforge/domain";

export interface RenderPrintAssetsInput {
  orderNumber: string;
  productSlug: string;
  config: ProductConfigSelection;
  printSpec: PrintSpec;
  canvasState: CanvasState | null;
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

export async function renderPrintAssets(
  input: RenderPrintAssetsInput,
): Promise<RenderedPrintAssets> {
  const { config, printSpec, canvasState, variableRow } = input;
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

  const measurer = createProportionalMeasurer();
  const elements = canvasState?.elements ?? [];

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
    doc
      .rect(
        bleedPt + safePt,
        bleedPt + safePt,
        Math.max(4, trimWidthPt - safePt * 2),
        Math.max(4, trimHeightPt - safePt * 2),
      )
      .clip();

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
        const fitted = fitTextToPlaceholder({
          text: resolved,
          placeholder: {
            widthMm: el.widthMm,
            heightMm: el.heightMm,
            minFontPt: 6,
            maxFontPt: el.fontSizePt ?? 24,
            minTracking: -25,
            shrinkToFit: true,
          },
          measurer,
        });

        const fontName = el.fontFamily?.toLowerCase().includes("mono")
          ? "Courier-Bold"
          : "Helvetica-Bold";
        const yOffset = Math.max(0, (elHPt - fitted.fittedFontPt) / 2);

        doc
          .font(fontName)
          .fontSize(fitted.fittedFontPt)
          .fillColor(el.colorHex ?? "#18181B")
          .text(resolved, elXPt, elYPt + yOffset, {
            width: elWPt,
            align: "center",
            characterSpacing: (fitted.tracking / 1000) * fitted.fittedFontPt,
            lineBreak: false,
          });
      } else {
        doc
          .lineWidth(0.75)
          .strokeColor("#71717A")
          .rect(elXPt, elYPt, elWPt, elHPt)
          .stroke();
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
        const fitted = fitTextToPlaceholder({
          text: resolved,
          placeholder: {
            widthMm: el.widthMm,
            heightMm: el.heightMm,
            minFontPt: 6,
            maxFontPt: el.fontSizePt ?? 24,
            minTracking: -25,
            shrinkToFit: true,
          },
          measurer,
        });
        const fontSizeMm = fitted.fittedFontPt / (72 / 25.4);
        const color = escapeXml(el.colorHex ?? "#18181B");
        return `<text x="${cx}" y="${cy}" fill="${color}" font-family="sans-serif" font-weight="700" font-size="${fontSizeMm.toFixed(2)}" text-anchor="middle" dominant-baseline="central"${transform}>${escapeXml(resolved)}</text>`;
      }

      return `<rect x="${bleedMm + el.xMm}" y="${bleedMm + el.yMm}" width="${el.widthMm}" height="${el.heightMm}" fill="none" stroke="#71717A" stroke-width="0.5"${transform}/>`;
    })
    .join("\n");

  const svgDoc = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidthMm} ${totalHeightMm}" width="${totalWidthMm}mm" height="${totalHeightMm}mm">
    <rect width="${totalWidthMm}" height="${totalHeightMm}" fill="#FFFFFF"/>
    <defs>
      <clipPath id="safe-zone">
        <rect x="${bleedMm + safeMm}" y="${bleedMm + safeMm}" width="${Math.max(2, config.widthMm - safeMm * 2)}" height="${Math.max(2, config.heightMm - safeMm * 2)}"/>
      </clipPath>
    </defs>
    <g clip-path="url(#safe-zone)">
      ${svgElements}
    </g>
  </svg>`;

  const targetWidthPx = Math.max(
    1,
    Math.round((totalWidthMm / 25.4) * printSpec.dpi),
  );
  const resvg = new Resvg(svgDoc, {
    fitTo: { mode: "width", value: targetWidthPx },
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

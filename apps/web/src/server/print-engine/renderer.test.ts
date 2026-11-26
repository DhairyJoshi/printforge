import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  packageZipBundle,
  parseAndValidateCsv,
} from "./csv-merge";
import { getBundledFontFiles, getBundledFontMeasurer } from "./fonts";
import { renderPrintAssets, resolveVariableText } from "./renderer";

describe("Phase 5 Server Print-File & CSV Merge Engine", () => {
  it("generates a real bleed-sized PDF and 300 DPI PNG from a canvas snapshot", async () => {
    const assets = await renderPrintAssets({
      orderNumber: "PF-2026-000101",
      productSlug: "tyvek-race-bib",
      config: {
        widthMm: 210,
        heightMm: 148,
        materialId: "tyvek-105",
        orientation: "landscape",
        quantity: 100,
      },
      printSpec: {
        bleedMm: 3,
        safeMarginMm: 6,
        dpi: 300,
        allowCustomSize: true,
        minWidthMm: 140,
        maxWidthMm: 260,
        minHeightMm: 100,
        maxHeightMm: 210,
        defaultWidthMm: 210,
        defaultHeightMm: 148,
      },
      canvasState: {
        version: 1,
        widthMm: 210,
        heightMm: 148,
        elements: [
          {
            id: "el-bib",
            kind: "text",
            zoneId: "main-print",
            xMm: 20,
            yMm: 25,
            widthMm: 170,
            heightMm: 60,
            rotationDeg: 0,
            text: "{{bib_number}}",
            fontFamily: "Space Grotesk",
            fontSizePt: 72,
            colorHex: "#18181B",
          },
          {
            id: "el-name",
            kind: "text",
            zoneId: "main-print",
            xMm: 20,
            yMm: 95,
            widthMm: 170,
            heightMm: 25,
            rotationDeg: 0,
            text: "{{athlete_name}}",
            fontFamily: "IBM Plex Sans",
            fontSizePt: 22,
            colorHex: "#EA580C",
          },
        ],
      },
      variableRow: {
        bib_number: "4092",
        athlete_name: "AARAV VISHWANATHAN",
      },
      rowLabel: "row_0001",
    });

    expect(assets.pdfBuffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(assets.pageWidthPt).toBeCloseTo((216 * 72) / 25.4, 1);
    expect(assets.pageHeightPt).toBeCloseTo((154 * 72) / 25.4, 1);

    const pngMeta = await sharp(assets.pngBuffer).metadata();
    expect(pngMeta.format).toBe("png");
    expect(pngMeta.density).toBe(300);
    expect(pngMeta.width).toBe(Math.round((216 / 25.4) * 300));
  }, 15_000);

  it("parses CSV variable data, identifies worst-case row, and builds a valid ZIP archive", async () => {
    const csv = [
      "bib_number,athlete_name",
      "101,ROHAN RAO",
      "102,AARAV VISHWANATHAN-KULKARNI",
      "103,MEERA",
    ].join("\n");

    const parsed = parseAndValidateCsv(csv, ["bib_number", "athlete_name"]);
    expect(parsed.rowCount).toBe(3);
    expect(parsed.previewRow).toEqual({
      bib_number: "101",
      athlete_name: "ROHAN RAO",
    });
    expect(parsed.worstCaseRow).toEqual({
      bib_number: "102",
      athlete_name: "AARAV VISHWANATHAN-KULKARNI",
    });

    expect(
      resolveVariableText("{{athlete_name}}", "el-name", parsed.worstCaseRow),
    ).toBe("AARAV VISHWANATHAN-KULKARNI");

    const zip = await packageZipBundle([
      { name: "PF-2026_test/row_0001.txt", buffer: Buffer.from("row 1") },
      { name: "PF-2026_test/row_0002.txt", buffer: Buffer.from("row 2") },
    ]);
    expect(zip.subarray(0, 2).toString("ascii")).toBe("PK");
    expect(zip.length).toBeGreaterThan(40);
  });

  it("loads bundled TTF fonts via opentype.js and embeds canvas image logos inside circular zones", async () => {
    expect(getBundledFontFiles().length).toBe(3);
    const spaceWidth = getBundledFontMeasurer("Space Grotesk").measureWidthPt(
      "VOLT",
      24,
      0,
    );
    const monoWidth = getBundledFontMeasurer("JetBrains Mono").measureWidthPt(
      "VOLT",
      24,
      0,
    );
    expect(spaceWidth).toBeGreaterThan(10);
    expect(monoWidth).toBeGreaterThan(10);
    expect(spaceWidth).not.toBeCloseTo(monoWidth, 2);

    const solidCobaltPng = await sharp({
      create: {
        width: 120,
        height: 120,
        channels: 4,
        background: { r: 61, g: 59, b: 243, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const assets = await renderPrintAssets({
      orderNumber: "PF-2026-000202",
      productSlug: "custom-vinyl-sticker",
      config: {
        widthMm: 80,
        heightMm: 80,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 50,
      },
      printSpec: {
        bleedMm: 3,
        safeMarginMm: 3,
        dpi: 300,
        allowCustomSize: true,
        minWidthMm: 25,
        maxWidthMm: 300,
        minHeightMm: 25,
        maxHeightMm: 300,
        defaultWidthMm: 80,
        defaultHeightMm: 80,
      },
      canvasState: {
        version: 1,
        widthMm: 80,
        heightMm: 80,
        zoneShape: "circle",
        elements: [
          {
            id: "el-logo",
            kind: "image",
            zoneId: "main-print",
            xMm: 25,
            yMm: 25,
            widthMm: 30,
            heightMm: 30,
            rotationDeg: 0,
            assetPath: "user-1/logo.png",
          },
        ],
      },
      resolvedAssets: {
        "user-1/logo.png": solidCobaltPng,
      },
    });

    expect(assets.pdfBuffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const stats = await sharp(assets.pngBuffer).stats();
    expect(stats.channels[0]!.min).toBeLessThan(100);
    expect(stats.channels[2]!.max).toBeGreaterThan(200);
  }, 15_000);

  it("embeds finished uploaded PDF and PNG artwork into bleed-sized print outputs", async () => {
    const srcPdf = await PDFDocument.create();
    const page = srcPdf.addPage([200, 200]);
    page.drawText("UPLOADED ART", { x: 20, y: 100 });
    const uploadedPdfBuf = Buffer.from(await srcPdf.save());

    const pdfResult = await renderPrintAssets({
      orderNumber: "PF-2026-000303",
      productSlug: "custom-vinyl-sticker",
      config: {
        widthMm: 80,
        heightMm: 80,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 25,
      },
      printSpec: {
        bleedMm: 3,
        safeMarginMm: 3,
        dpi: 300,
        allowCustomSize: true,
        minWidthMm: 25,
        maxWidthMm: 300,
        minHeightMm: 25,
        maxHeightMm: 300,
        defaultWidthMm: 80,
        defaultHeightMm: 80,
      },
      canvasState: null,
      uploadedArtwork: {
        fileName: "user-1/finished-card.pdf",
        buffer: uploadedPdfBuf,
      },
    });

    expect(pdfResult.pdfBuffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const pngMeta = await sharp(pdfResult.pngBuffer).metadata();
    expect(pngMeta.density).toBe(300);
  }, 15_000);
});

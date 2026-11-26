import opentype from "opentype.js";
import { describe, expect, it } from "vitest";
import {
  createOpentypeMeasurer,
  fitTextToPlaceholder,
  mmToPt,
  validateElementWithinZone,
  type PlaceholderRule,
  type PrintZone,
} from "./index";

function createTestOpentypeFont(): opentype.Font {
  const notdefGlyph = new opentype.Glyph({
    index: 0,
    name: ".notdef",
    unicode: 0,
    advanceWidth: 600,
    path: new opentype.Path(),
  });

  const glyphs: opentype.Glyph[] = [notdefGlyph];
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 -";
  chars.split("").forEach((ch, idx) => {
    glyphs.push(
      new opentype.Glyph({
        index: idx + 1,
        name: ch === " " ? "space" : ch,
        unicode: ch.charCodeAt(0),
        advanceWidth: ch === " " ? 300 : 600,
        path: new opentype.Path(),
      }),
    );
  });

  const font = new opentype.Font({
    familyName: "PrintForgeTestSans",
    styleName: "Regular",
    unitsPerEm: 1000,
    ascender: 800,
    descender: -200,
    glyphs,
  });
  font.kerningPairs = {};
  return font;
}

const basePlaceholder: Pick<
  PlaceholderRule,
  "widthMm" | "heightMm" | "minFontPt" | "maxFontPt" | "minTracking" | "shrinkToFit"
> = {
  widthMm: 50,
  heightMm: 20,
  minFontPt: 8,
  maxFontPt: 36,
  minTracking: -40,
  shrinkToFit: true,
};

describe("fitTextToPlaceholder with opentype.js", () => {
  const font = createTestOpentypeFont();
  const measurer = createOpentypeMeasurer(font);

  it("uses max font size when short text fits easily", () => {
    const result = fitTextToPlaceholder({
      text: "104",
      placeholder: basePlaceholder,
      measurer,
    });

    expect(result.overflows).toBe(false);
    expect(result.tracking).toBe(0);
    expect(result.fittedFontPt).toBe(36);
    expect(result.measuredWidthPt).toBeLessThanOrEqual(mmToPt(50));
  });

  it("shrinks font size cleanly to fit long athlete names", () => {
    const result = fitTextToPlaceholder({
      text: "AARAV VISHWANATHAN",
      placeholder: basePlaceholder,
      measurer,
    });

    expect(result.overflows).toBe(false);
    expect(result.fittedFontPt).toBeLessThan(36);
    expect(result.fittedFontPt).toBeGreaterThanOrEqual(8);
    expect(result.measuredWidthPt).toBeLessThanOrEqual(mmToPt(50));
  });

  it("applies negative tracking when text reaches minFontPt and still slightly exceeds width", () => {
    const tightBox = {
      ...basePlaceholder,
      widthMm: 22,
      minFontPt: 8,
      maxFontPt: 20,
      minTracking: -100,
    };
    const result = fitTextToPlaceholder({
      text: "LONG EVENT BIB",
      placeholder: tightBox,
      measurer,
    });

    expect(result.fittedFontPt).toBe(8);
    expect(result.tracking).toBeLessThan(0);
    expect(result.overflows).toBe(false);
  });

  it("flags unprintable overflow with a clear warning if string exceeds min font and min tracking", () => {
    const tinyBox = {
      ...basePlaceholder,
      widthMm: 10,
      minFontPt: 8,
      minTracking: -20,
    };
    const result = fitTextToPlaceholder({
      text: "EXTREMELY LONG UNFITTABLE HEADER STRING",
      placeholder: tinyBox,
      measurer,
    });

    expect(result.overflows).toBe(true);
    expect(result.warning).toContain("exceeds 10mm");
  });
});

describe("validateElementWithinZone", () => {
  const zones: PrintZone[] = [
    {
      id: "safe-1",
      label: "Safe Zone",
      xMm: 5,
      yMm: 5,
      widthMm: 90,
      heightMm: 50,
      shape: "rect",
    },
  ];

  it("accepts elements contained within the printable zone", () => {
    const res = validateElementWithinZone(
      { id: "el-1", zoneId: "safe-1", xMm: 10, yMm: 10, widthMm: 40, heightMm: 20 },
      zones,
    );
    expect(res.valid).toBe(true);
  });

  it("rejects elements crossing outside the printable boundary", () => {
    const res = validateElementWithinZone(
      { id: "el-2", zoneId: "safe-1", xMm: 60, yMm: 10, widthMm: 40, heightMm: 20 },
      zones,
    );
    expect(res.valid).toBe(false);
    expect(res.reason).toContain("outside printable zone");
  });

  it("enforces circular zone geometry for die-cut circle templates", () => {
    const circleZones: PrintZone[] = [
      {
        id: "circle-zone",
        label: "Circular Safe Zone",
        xMm: 3,
        yMm: 3,
        widthMm: 74,
        heightMm: 74,
        shape: "circle",
      },
    ];

    const inscribed = validateElementWithinZone(
      { id: "el-ok", zoneId: "circle-zone", xMm: 16, yMm: 24, widthMm: 48, heightMm: 32 },
      circleZones,
    );
    expect(inscribed.valid).toBe(true);

    const cornerOverflow = validateElementWithinZone(
      { id: "el-corner", zoneId: "circle-zone", xMm: 4, yMm: 4, widthMm: 72, heightMm: 72 },
      circleZones,
    );
    expect(cornerOverflow.valid).toBe(false);
    expect(cornerOverflow.reason).toContain("outside circle printable zone");
  });
});

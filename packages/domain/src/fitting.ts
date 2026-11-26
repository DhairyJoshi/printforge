import type opentype from "opentype.js";
import type { PlaceholderRule, PrintZone } from "./schemas";

export const PT_PER_MM = 72 / 25.4;

export function mmToPt(mm: number): number {
  return mm * PT_PER_MM;
}

export function ptToMm(pt: number): number {
  return pt / PT_PER_MM;
}

export interface TextMeasurer {
  measureWidthPt(text: string, fontSizePt: number, tracking: number): number;
}

export function createOpentypeMeasurer(font: opentype.Font): TextMeasurer {
  const supportsKerning = Boolean(font.kerningPairs);
  return {
    measureWidthPt(text: string, fontSizePt: number, tracking: number): number {
      if (!text) return 0;
      return font.getAdvanceWidth(text, fontSizePt, {
        kerning: supportsKerning,
        tracking,
      });
    },
  };
}

export function createProportionalMeasurer(avgGlyphWidthEm = 0.56): TextMeasurer {
  return {
    measureWidthPt(text: string, fontSizePt: number, tracking: number): number {
      if (!text) return 0;
      const trackingEm = tracking / 1000;
      const charCount = text.length;
      const totalTrackingPt = Math.max(0, charCount - 1) * trackingEm * fontSizePt;
      return Math.max(0, charCount * avgGlyphWidthEm * fontSizePt + totalTrackingPt);
    },
  };
}

export interface FitTextInput {
  text: string;
  placeholder: Pick<
    PlaceholderRule,
    | "widthMm"
    | "heightMm"
    | "minFontPt"
    | "maxFontPt"
    | "minTracking"
    | "shrinkToFit"
  >;
  measurer: TextMeasurer;
}

export interface FitTextResult {
  fittedFontPt: number;
  tracking: number;
  measuredWidthPt: number;
  boxWidthPt: number;
  boxHeightPt: number;
  overflows: boolean;
  warning: string | null;
}

export function fitTextToPlaceholder(input: FitTextInput): FitTextResult {
  const { text, placeholder, measurer } = input;
  const boxWidthPt = mmToPt(placeholder.widthMm);
  const boxHeightPt = mmToPt(placeholder.heightMm);

  const heightCappedMaxPt = Math.min(placeholder.maxFontPt, boxHeightPt * 0.9);
  const minFontPt = Math.min(placeholder.minFontPt, heightCappedMaxPt);
  const effectiveMaxPt = Math.max(minFontPt, heightCappedMaxPt);

  if (!text.trim()) {
    return {
      fittedFontPt: effectiveMaxPt,
      tracking: 0,
      measuredWidthPt: 0,
      boxWidthPt,
      boxHeightPt,
      overflows: false,
      warning: null,
    };
  }

  let fittedFontPt = effectiveMaxPt;
  let tracking = 0;

  const fitsAt = (fontPt: number, tr: number) =>
    measurer.measureWidthPt(text, fontPt, tr) <= boxWidthPt;

  if (!fitsAt(fittedFontPt, 0) && placeholder.shrinkToFit) {
    let lowSteps = Math.ceil(minFontPt * 2);
    let highSteps = Math.floor(effectiveMaxPt * 2);
    let bestSteps = lowSteps;

    while (lowSteps <= highSteps) {
      const midSteps = Math.floor((lowSteps + highSteps) / 2);
      const candidatePt = midSteps / 2;
      if (fitsAt(candidatePt, 0)) {
        bestSteps = midSteps;
        lowSteps = midSteps + 1;
      } else {
        highSteps = midSteps - 1;
      }
    }
    fittedFontPt = Math.max(minFontPt, bestSteps / 2);
  }

  if (!fitsAt(fittedFontPt, 0) && placeholder.minTracking < 0) {
    const step = 5;
    for (let tr = -step; tr >= placeholder.minTracking; tr -= step) {
      tracking = tr;
      if (fitsAt(fittedFontPt, tr)) {
        break;
      }
    }
  }

  const measuredWidthPt = measurer.measureWidthPt(text, fittedFontPt, tracking);
  const overflows = measuredWidthPt > boxWidthPt + 0.01;

  return {
    fittedFontPt,
    tracking,
    measuredWidthPt: Number(measuredWidthPt.toFixed(2)),
    boxWidthPt: Number(boxWidthPt.toFixed(2)),
    boxHeightPt: Number(boxHeightPt.toFixed(2)),
    overflows,
    warning: overflows
      ? `Text exceeds ${placeholder.widthMm}mm printable zone even at ${fittedFontPt}pt and ${tracking} tracking.`
      : null,
  };
}

export interface ZoneBoundsElement {
  id: string;
  zoneId: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface ZoneBoundsValidation {
  valid: boolean;
  reason?: string;
}

export function getZoneCornerRadiusMm(zone: Pick<PrintZone, "widthMm" | "heightMm" | "shape">): number {
  if (zone.shape !== "rounded") return 0;
  return Number((Math.min(zone.widthMm, zone.heightMm) * 0.08).toFixed(2));
}

export function isPointInsideZone(
  px: number,
  py: number,
  zone: PrintZone,
  eps: number = 0.05,
): boolean {
  const withinBox =
    px >= zone.xMm - eps &&
    py >= zone.yMm - eps &&
    px <= zone.xMm + zone.widthMm + eps &&
    py <= zone.yMm + zone.heightMm + eps;

  if (!withinBox) return false;
  if (zone.shape === "rect") return true;

  if (zone.shape === "circle") {
    const rx = zone.widthMm / 2;
    const ry = zone.heightMm / 2;
    const cx = zone.xMm + rx;
    const cy = zone.yMm + ry;
    if (rx <= 0 || ry <= 0) return false;
    const nx = (px - cx) / rx;
    const ny = (py - cy) / ry;
    return nx * nx + ny * ny <= 1 + 0.015;
  }

  const r = getZoneCornerRadiusMm(zone);
  if (r <= 0) return true;
  const left = zone.xMm + r;
  const right = zone.xMm + zone.widthMm - r;
  const top = zone.yMm + r;
  const bottom = zone.yMm + zone.heightMm - r;

  const arcCenterX = px < left ? left : px > right ? right : null;
  const arcCenterY = py < top ? top : py > bottom ? bottom : null;
  if (arcCenterX === null || arcCenterY === null) return true;

  const dx = px - arcCenterX;
  const dy = py - arcCenterY;
  return dx * dx + dy * dy <= (r + eps) * (r + eps);
}

export function validateElementWithinZone(
  element: ZoneBoundsElement,
  zones: readonly PrintZone[],
): ZoneBoundsValidation {
  const zone = zones.find((z) => z.id === element.zoneId);
  if (!zone) {
    return { valid: false, reason: `Unknown print zone "${element.zoneId}".` };
  }

  const eps = 0.01;
  const withinLeft = element.xMm >= zone.xMm - eps;
  const withinTop = element.yMm >= zone.yMm - eps;
  const withinRight = element.xMm + element.widthMm <= zone.xMm + zone.widthMm + eps;
  const withinBottom = element.yMm + element.heightMm <= zone.yMm + zone.heightMm + eps;

  if (!withinLeft || !withinTop || !withinRight || !withinBottom) {
    return {
      valid: false,
      reason: `Element "${element.id}" extends outside printable zone "${zone.label}".`,
    };
  }

  if (zone.shape === "circle" || zone.shape === "rounded") {
    const corners: [number, number][] = [
      [element.xMm, element.yMm],
      [element.xMm + element.widthMm, element.yMm],
      [element.xMm, element.yMm + element.heightMm],
      [element.xMm + element.widthMm, element.yMm + element.heightMm],
    ];
    for (const [cx, cy] of corners) {
      if (!isPointInsideZone(cx, cy, zone)) {
        return {
          valid: false,
          reason: `Element "${element.id}" extends outside ${zone.shape} printable zone "${zone.label}".`,
        };
      }
    }
  }

  return { valid: true };
}

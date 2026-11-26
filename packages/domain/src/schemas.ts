import { z } from "zod";
import {
  DIVISION_SLUGS,
  OUTPUT_PROFILES,
  PIPELINE_STAGES,
  PRINT_JOB_STATUSES,
  PROOF_STATUSES,
  STORE_DEFAULTS,
} from "./constants";

export const divisionSlugSchema = z.enum(DIVISION_SLUGS);
export const pipelineStageSchema = z.enum(PIPELINE_STAGES);
export const proofStatusSchema = z.enum(PROOF_STATUSES);
export const printJobStatusSchema = z.enum(PRINT_JOB_STATUSES);
export const outputProfileSchema = z.enum(OUTPUT_PROFILES);

export const storeTaxConfigSchema = z.object({
  currency: z.string().min(3).max(3).default(STORE_DEFAULTS.currency),
  taxLabel: z.string().min(1).max(16).default(STORE_DEFAULTS.taxLabel),
  taxRate: z.coerce.number().min(0).max(1).default(STORE_DEFAULTS.taxRate),
});
export type StoreTaxConfig = z.infer<typeof storeTaxConfigSchema>;

export const materialOptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  priceMultiplier: z.number().positive(),
  notes: z.string().optional(),
});

export const volumeTierSchema = z.object({
  minQty: z.number().int().positive(),
  discountPct: z.number().min(0).max(90),
});

export const pricingRulesSchema = z.object({
  baseSetupFeePaise: z.number().int().nonnegative(),
  areaRatePerCm2Paise: z.number().nonnegative(),
  minQuantity: z.number().int().positive().default(1),
  materials: z.array(materialOptionSchema).min(1),
  orientations: z.array(z.enum(["portrait", "landscape", "square"])).min(1),
  volumeTiers: z.array(volumeTierSchema).default([]),
});
export type PricingRules = z.infer<typeof pricingRulesSchema>;

export const printSpecSchema = z.object({
  bleedMm: z.number().nonnegative().default(3),
  safeMarginMm: z.number().nonnegative().default(3),
  dpi: z.number().int().min(72).max(1200).default(300),
  allowCustomSize: z.boolean().default(true),
  minWidthMm: z.number().positive(),
  maxWidthMm: z.number().positive(),
  minHeightMm: z.number().positive(),
  maxHeightMm: z.number().positive(),
  defaultWidthMm: z.number().positive(),
  defaultHeightMm: z.number().positive(),
});
export type PrintSpec = z.infer<typeof printSpecSchema>;

export const printZoneSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  xMm: z.number().nonnegative(),
  yMm: z.number().nonnegative(),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  shape: z.enum(["rect", "rounded", "circle"]).default("rect"),
});
export type PrintZone = z.infer<typeof printZoneSchema>;

export const placeholderRuleSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(["text", "image", "csv_field"]).default("text"),
  zoneId: z.string().min(1),
  xMm: z.number().nonnegative(),
  yMm: z.number().nonnegative(),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  minFontPt: z.number().positive().default(6),
  maxFontPt: z.number().positive().default(72),
  minTracking: z.number().min(-100).max(0).default(-25),
  shrinkToFit: z.boolean().default(true),
  fontFamily: z.string().min(1).default("Space Grotesk"),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#111827"),
  align: z.enum(["left", "center", "right"]).default("center"),
  defaultText: z.string().optional(),
});
export type PlaceholderRule = z.infer<typeof placeholderRuleSchema>;

export const productConfigSelectionSchema = z.object({
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  materialId: z.string().min(1),
  orientation: z.enum(["portrait", "landscape", "square"]),
  quantity: z.number().int().positive(),
});
export type ProductConfigSelection = z.infer<typeof productConfigSelectionSchema>;

export const canvasElementSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["text", "image"]),
  zoneId: z.string().min(1),
  xMm: z.number(),
  yMm: z.number(),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  rotationDeg: z.number().min(-360).max(360).default(0),
  text: z.string().optional(),
  fontFamily: z.string().optional(),
  fontSizePt: z.number().positive().optional(),
  minFontPt: z.number().positive().optional(),
  maxFontPt: z.number().positive().optional(),
  minTracking: z.number().min(-100).max(0).optional(),
  shrinkToFit: z.boolean().optional(),
  align: z.enum(["left", "center", "right"]).optional(),
  colorHex: z.string().optional(),
  assetPath: z.string().optional(),
});

export const canvasStateSchema = z.object({
  version: z.literal(1).default(1),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  zoneShape: z.enum(["rect", "rounded", "circle"]).optional(),
  elements: z.array(canvasElementSchema).default([]),
});
export type CanvasState = z.infer<typeof canvasStateSchema>;

export function formatInrFromPaise(amountPaise: number): string {
  return new Intl.NumberFormat(STORE_DEFAULTS.locale, {
    style: "currency",
    currency: STORE_DEFAULTS.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountPaise / 100);
}

export function buildOutputFolderName(
  orderNumber: string,
  productTypeSlug: string,
  date: Date = new Date(),
): string {
  const safeOrder = orderNumber.replace(/[^a-zA-Z0-9-]/g, "");
  const safeType = productTypeSlug.replace(/[^a-zA-Z0-9-]/g, "");
  const isoDate = date.toISOString().slice(0, 10);
  return `${safeOrder}_${safeType}_${isoDate}_Output`;
}

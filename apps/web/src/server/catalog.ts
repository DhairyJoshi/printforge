import {
  DIVISIONS,
  placeholderRuleSchema,
  printSpecSchema,
  printZoneSchema,
  pricingRulesSchema,
  type DivisionSlug,
  type OutputProfile,
  type PlaceholderRule,
  type PricingRules,
  type PrintSpec,
  type PrintZone,
} from "@printforge/domain";
import { fetchActiveCatalogRows } from "@printforge/db";

export interface CatalogTemplate {
  id: string;
  name: string;
  printZones: PrintZone[];
  placeholders: PlaceholderRule[];
}

export interface CatalogDivision {
  id: string;
  slug: DivisionSlug | string;
  name: string;
  tagline: string;
  description: string | null;
  heroImageUrl: string | null;
  sortOrder: number;
}

export interface CatalogProduct {
  id: string;
  divisionId: string;
  divisionSlug: string;
  divisionName: string;
  slug: string;
  name: string;
  summary: string;
  outputProfile: OutputProfile;
  printSpec: PrintSpec;
  pricingRules: PricingRules;
  taxRateOverride: number | null;
  templates: CatalogTemplate[];
}

export interface CatalogGalleryItem {
  id: string;
  divisionId: string;
  divisionSlug: string;
  divisionName: string;
  productId: string | null;
  productSlug: string | null;
  title: string;
  specsSummary: string;
  imageUrl: string;
  sortOrder: number;
}

export interface CatalogSnapshot {
  divisions: CatalogDivision[];
  products: CatalogProduct[];
  gallery: CatalogGalleryItem[];
  source: "database" | "fallback";
}

const FALLBACK_DIVISIONS: CatalogDivision[] = DIVISIONS.map((d) => ({
  id: `fallback-div-${d.slug}`,
  slug: d.slug,
  name: d.name,
  tagline: d.tagline,
  description: d.tagline,
  heroImageUrl: `/gallery/${d.slug}.jpg`,
  sortOrder: d.sortOrder,
}));

const FALLBACK_PRODUCTS: Omit<CatalogProduct, "templates">[] = [
  {
    id: "fallback-prod-custom-vinyl-sticker",
    divisionId: "fallback-div-labels-stickers",
    divisionSlug: "labels-stickers",
    divisionName: "Labels & Stickers",
    slug: "custom-vinyl-sticker",
    name: "Custom Die-Cut Vinyl Stickers",
    summary:
      "Weatherproof polymeric vinyl stickers priced dynamically by dimension & volume.",
    outputProfile: "hybrid_bleed",
    printSpec: printSpecSchema.parse({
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
    }),
    pricingRules: pricingRulesSchema.parse({
      baseSetupFeePaise: 25000,
      areaRatePerCm2Paise: 45,
      minQuantity: 25,
      orientations: ["square", "landscape", "portrait"],
      materials: [
        { id: "matte-vinyl", name: "Matte Waterproof Vinyl", priceMultiplier: 1.0 },
        { id: "gloss-vinyl", name: "High-Gloss UV Vinyl", priceMultiplier: 1.08 },
        { id: "metallic-chrome", name: "Brushed Metallic Film", priceMultiplier: 1.35 },
      ],
      volumeTiers: [
        { minQty: 50, discountPct: 10 },
        { minQty: 100, discountPct: 18 },
        { minQty: 500, discountPct: 30 },
      ],
    }),
    taxRateOverride: null,
  },
  {
    id: "fallback-prod-tyvek-race-bib",
    divisionId: "fallback-div-race-event-numbers",
    divisionSlug: "race-event-numbers",
    divisionName: "Race & Event Numbers",
    slug: "tyvek-race-bib",
    name: "Variable-Data Event Race Bibs",
    summary:
      "Waterproof Tyvek race numbers with CSV variable-data merge and auto-fit typography.",
    outputProfile: "raster_print",
    printSpec: printSpecSchema.parse({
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
    }),
    pricingRules: pricingRulesSchema.parse({
      baseSetupFeePaise: 40000,
      areaRatePerCm2Paise: 18,
      minQuantity: 25,
      orientations: ["landscape", "portrait"],
      materials: [
        { id: "tyvek-105", name: "DuPont Tyvek 105gsm", priceMultiplier: 1.0 },
        { id: "synthetic-hd", name: "Tearproof Synthetic 180gsm", priceMultiplier: 1.2 },
      ],
      volumeTiers: [
        { minQty: 100, discountPct: 15 },
        { minQty: 250, discountPct: 24 },
        { minQty: 1000, discountPct: 35 },
      ],
    }),
    taxRateOverride: null,
  },
  {
    id: "fallback-prod-mtb-handlebar-plate",
    divisionId: "fallback-div-mtb-boards",
    divisionSlug: "mtb-boards",
    divisionName: "MTB Boards",
    slug: "mtb-handlebar-plate",
    name: "Enduro & DH MTB Number Board",
    summary:
      "Rigid polypropylene handlebar number plates with CSV rider number support.",
    outputProfile: "hybrid_bleed",
    printSpec: printSpecSchema.parse({
      bleedMm: 3,
      safeMarginMm: 8,
      dpi: 300,
      allowCustomSize: true,
      minWidthMm: 150,
      maxWidthMm: 240,
      minHeightMm: 140,
      maxHeightMm: 220,
      defaultWidthMm: 195,
      defaultHeightMm: 180,
    }),
    pricingRules: pricingRulesSchema.parse({
      baseSetupFeePaise: 50000,
      areaRatePerCm2Paise: 32,
      minQuantity: 10,
      orientations: ["portrait", "square"],
      materials: [
        { id: "pp-08mm", name: "0.8mm Rigid Polypropylene", priceMultiplier: 1.0 },
        { id: "pp-12mm", name: "1.2mm Pro Enduro Plate", priceMultiplier: 1.25 },
      ],
      volumeTiers: [
        { minQty: 50, discountPct: 12 },
        { minQty: 100, discountPct: 20 },
        { minQty: 300, discountPct: 28 },
      ],
    }),
    taxRateOverride: null,
  },
  {
    id: "fallback-prod-self-inking-workshop-stamp",
    divisionId: "fallback-div-stamps",
    divisionSlug: "stamps",
    divisionName: "Stamps",
    slug: "self-inking-workshop-stamp",
    name: "Custom Self-Inking Stamp",
    summary:
      "High-precision laser-engraved rubber die mounted in a refillable housing.",
    outputProfile: "vector_cut",
    printSpec: printSpecSchema.parse({
      bleedMm: 0,
      safeMarginMm: 2,
      dpi: 600,
      allowCustomSize: true,
      minWidthMm: 20,
      maxWidthMm: 100,
      minHeightMm: 12,
      maxHeightMm: 70,
      defaultWidthMm: 58,
      defaultHeightMm: 22,
    }),
    pricingRules: pricingRulesSchema.parse({
      baseSetupFeePaise: 15000,
      areaRatePerCm2Paise: 180,
      minQuantity: 1,
      orientations: ["landscape", "square"],
      materials: [
        { id: "black-ink", name: "Trodat Housing (Black Ink)", priceMultiplier: 1.0 },
        { id: "red-ink", name: "Trodat Housing (Signal Red)", priceMultiplier: 1.05 },
        { id: "wood-mount", name: "Solid Teak Handle + Pad", priceMultiplier: 0.9 },
      ],
      volumeTiers: [
        { minQty: 10, discountPct: 10 },
        { minQty: 50, discountPct: 20 },
      ],
    }),
    taxRateOverride: null,
  },
  {
    id: "fallback-prod-custom-acrylic-award",
    divisionId: "fallback-div-trophies",
    divisionSlug: "trophies",
    divisionName: "Trophies",
    slug: "custom-acrylic-award",
    name: "Laser-Engraved Cast Acrylic Trophy",
    summary:
      "Freestanding diamond-polished acrylic award with custom winner text or CSV batching.",
    outputProfile: "vector_cut",
    printSpec: printSpecSchema.parse({
      bleedMm: 0,
      safeMarginMm: 10,
      dpi: 300,
      allowCustomSize: true,
      minWidthMm: 80,
      maxWidthMm: 220,
      minHeightMm: 120,
      maxHeightMm: 300,
      defaultWidthMm: 130,
      defaultHeightMm: 200,
    }),
    pricingRules: pricingRulesSchema.parse({
      baseSetupFeePaise: 60000,
      areaRatePerCm2Paise: 140,
      minQuantity: 1,
      orientations: ["portrait", "square"],
      materials: [
        { id: "clear-10mm", name: "10mm Cast Clear Acrylic", priceMultiplier: 1.0 },
        { id: "smoked-12mm", name: "12mm Smoked Graphite Acrylic", priceMultiplier: 1.25 },
        { id: "walnut-combo", name: "Acrylic + Walnut Base", priceMultiplier: 1.4 },
      ],
      volumeTiers: [
        { minQty: 10, discountPct: 8 },
        { minQty: 50, discountPct: 16 },
        { minQty: 100, discountPct: 22 },
      ],
    }),
    taxRateOverride: null,
  },
  {
    id: "fallback-prod-custom-laser-cut-plate",
    divisionId: "fallback-div-laser-cut-work",
    divisionSlug: "laser-cut-work",
    divisionName: "Laser-Cut Work",
    slug: "custom-laser-cut-plate",
    name: "Precision Laser-Cut Plate & Stencil",
    summary:
      "1:1 vector cut and engraved panels, machine tags, and architectural signage.",
    outputProfile: "vector_cut",
    printSpec: printSpecSchema.parse({
      bleedMm: 0,
      safeMarginMm: 4,
      dpi: 300,
      allowCustomSize: true,
      minWidthMm: 30,
      maxWidthMm: 600,
      minHeightMm: 30,
      maxHeightMm: 450,
      defaultWidthMm: 200,
      defaultHeightMm: 100,
    }),
    pricingRules: pricingRulesSchema.parse({
      baseSetupFeePaise: 35000,
      areaRatePerCm2Paise: 65,
      minQuantity: 1,
      orientations: ["landscape", "portrait", "square"],
      materials: [
        { id: "acrylic-3mm", name: "3mm Matte Black Acrylic", priceMultiplier: 1.0 },
        { id: "birch-4mm", name: "4mm Baltic Birch Ply", priceMultiplier: 0.92 },
        { id: "anodized-alu", name: "1.5mm Anodized Aluminum", priceMultiplier: 1.55 },
      ],
      volumeTiers: [
        { minQty: 25, discountPct: 10 },
        { minQty: 100, discountPct: 20 },
        { minQty: 250, discountPct: 28 },
      ],
    }),
    taxRateOverride: null,
  },
];

const FALLBACK_GALLERY: CatalogGalleryItem[] = [
  {
    id: "fallback-gal-1",
    divisionId: "fallback-div-labels-stickers",
    divisionSlug: "labels-stickers",
    divisionName: "Labels & Stickers",
    productId: "fallback-prod-custom-vinyl-sticker",
    productSlug: "custom-vinyl-sticker",
    title: "Volt-Labs Weatherproof Equipment Decals",
    specsSummary: "80 × 80 mm · Matte Vinyl · +3mm Bleed · 300 DPI",
    imageUrl: "/gallery/labels-stickers.jpg",
    sortOrder: 1,
  },
  {
    id: "fallback-gal-2",
    divisionId: "fallback-div-race-event-numbers",
    divisionSlug: "race-event-numbers",
    divisionName: "Race & Event Numbers",
    productId: "fallback-prod-tyvek-race-bib",
    productSlug: "tyvek-race-bib",
    title: "Sahyadri Ultra 50K Runner Bib Series",
    specsSummary: "210 × 148 mm · DuPont Tyvek 105gsm · CSV Variable Merge",
    imageUrl: "/gallery/race-event-numbers.jpg",
    sortOrder: 2,
  },
  {
    id: "fallback-gal-3",
    divisionId: "fallback-div-mtb-boards",
    divisionSlug: "mtb-boards",
    divisionName: "MTB Boards",
    productId: "fallback-prod-mtb-handlebar-plate",
    productSlug: "mtb-handlebar-plate",
    title: "Enduro Pro Elite Handlebar Plate",
    specsSummary: "195 × 180 mm · 1.2mm Rigid PP · Bar-Tie Cutouts",
    imageUrl: "/gallery/mtb-boards.jpg",
    sortOrder: 3,
  },
  {
    id: "fallback-gal-4",
    divisionId: "fallback-div-stamps",
    divisionSlug: "stamps",
    divisionName: "Stamps",
    productId: "fallback-prod-self-inking-workshop-stamp",
    productSlug: "self-inking-workshop-stamp",
    title: "ISO 9001 Batch Inspection Workshop Stamp",
    specsSummary: "58 × 22 mm · Signal Red Self-Inking · 600 DPI Vector Die",
    imageUrl: "/gallery/stamps.jpg",
    sortOrder: 4,
  },
  {
    id: "fallback-gal-5",
    divisionId: "fallback-div-trophies",
    divisionSlug: "trophies",
    divisionName: "Trophies",
    productId: "fallback-prod-custom-acrylic-award",
    productSlug: "custom-acrylic-award",
    title: "Western Ghats Gravel Podium Award",
    specsSummary: "130 × 200 mm · 10mm Cast Clear Acrylic + Walnut Base",
    imageUrl: "/gallery/trophies.jpg",
    sortOrder: 5,
  },
  {
    id: "fallback-gal-6",
    divisionId: "fallback-div-laser-cut-work",
    divisionSlug: "laser-cut-work",
    divisionName: "Laser-Cut Work",
    productId: "fallback-prod-custom-laser-cut-plate",
    productSlug: "custom-laser-cut-plate",
    title: "Axis Control Unit Anodized Front Panel",
    specsSummary: "200 × 100 mm · 1.5mm Anodized Aluminum · 1:1 Vector Cut",
    imageUrl: "/gallery/laser-cut-work.jpg",
    sortOrder: 6,
  },
];

function buildFallbackTemplates(
  productSlug: string,
  printSpec: PrintSpec,
): CatalogTemplate[] {
  const safe = printSpec.safeMarginMm;
  const zoneW = Math.max(10, printSpec.defaultWidthMm - safe * 2);
  const zoneH = Math.max(10, printSpec.defaultHeightMm - safe * 2);

  const presets: Record<string, CatalogTemplate[]> = {
    "custom-vinyl-sticker": [
      {
        id: "default-tpl-vinyl-square",
        name: "Standard Die-Cut Vinyl Sticker",
        printZones: [
          {
            id: "main-print",
            label: "Printable Safe Zone",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "rect",
          },
        ],
        placeholders: [
          {
            key: "brand_mark",
            label: "VOLT LABS",
            kind: "text",
            zoneId: "main-print",
            xMm: Number((safe + 4).toFixed(1)),
            yMm: Number((safe + zoneH * 0.25).toFixed(1)),
            widthMm: Number(Math.max(8, zoneW - 8).toFixed(1)),
            heightMm: Number((zoneH * 0.28).toFixed(1)),
            minFontPt: 10,
            maxFontPt: 24,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#18181B",
            align: "center",
          },
          {
            key: "sub_badge",
            label: "WEATHERPROOF 300 DPI",
            kind: "text",
            zoneId: "main-print",
            xMm: Number((safe + 6).toFixed(1)),
            yMm: Number((safe + zoneH * 0.58).toFixed(1)),
            widthMm: Number(Math.max(8, zoneW - 12).toFixed(1)),
            heightMm: Number((zoneH * 0.18).toFixed(1)),
            minFontPt: 6,
            maxFontPt: 11,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "JetBrains Mono",
            colorHex: "#3D3BF3",
            align: "center",
          },
        ],
      },
      {
        id: "default-tpl-vinyl-circle",
        name: "Die-Cut Circle Badge Sticker",
        printZones: [
          {
            id: "main-print",
            label: "Circular Safe Zone",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "circle",
          },
        ],
        placeholders: [
          {
            key: "brand_mark",
            label: "VOLT LABS",
            kind: "text",
            zoneId: "main-print",
            xMm: Number((safe + zoneW * 0.18).toFixed(1)),
            yMm: Number((safe + zoneH * 0.25).toFixed(1)),
            widthMm: Number((zoneW * 0.64).toFixed(1)),
            heightMm: Number((zoneH * 0.27).toFixed(1)),
            minFontPt: 10,
            maxFontPt: 22,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#18181B",
            align: "center",
          },
          {
            key: "sub_badge",
            label: "WEATHERPROOF 300 DPI",
            kind: "text",
            zoneId: "main-print",
            xMm: Number((safe + zoneW * 0.2).toFixed(1)),
            yMm: Number((safe + zoneH * 0.56).toFixed(1)),
            widthMm: Number((zoneW * 0.6).toFixed(1)),
            heightMm: Number((zoneH * 0.16).toFixed(1)),
            minFontPt: 6,
            maxFontPt: 10,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "JetBrains Mono",
            colorHex: "#3D3BF3",
            align: "center",
          },
        ],
      },
      {
        id: "default-tpl-vinyl-rounded",
        name: "Rounded Corner Product Label",
        printZones: [
          {
            id: "main-print",
            label: "Rounded Safe Zone",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "rounded",
          },
        ],
        placeholders: [
          {
            key: "brand_title",
            label: "PRINTFORGE STUDIO",
            kind: "text",
            zoneId: "main-print",
            xMm: Number((safe + zoneW * 0.1).toFixed(1)),
            yMm: Number((safe + zoneH * 0.24).toFixed(1)),
            widthMm: Number((zoneW * 0.8).toFixed(1)),
            heightMm: Number((zoneH * 0.28).toFixed(1)),
            minFontPt: 10,
            maxFontPt: 22,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#18181B",
            align: "center",
          },
          {
            key: "batch_note",
            label: "MATTE VINYL SEAL",
            kind: "text",
            zoneId: "main-print",
            xMm: Number((safe + zoneW * 0.14).toFixed(1)),
            yMm: Number((safe + zoneH * 0.58).toFixed(1)),
            widthMm: Number((zoneW * 0.72).toFixed(1)),
            heightMm: Number((zoneH * 0.18).toFixed(1)),
            minFontPt: 7,
            maxFontPt: 12,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "IBM Plex Sans",
            colorHex: "#3D3BF3",
            align: "center",
          },
        ],
      },
    ],
    "tyvek-race-bib": [
      {
        id: "default-tpl-bib-standard",
        name: "Standard Marathon Bib (Number + Runner Name)",
        printZones: [
          {
            id: "main-print",
            label: "Printable Safe Zone",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "rect",
          },
        ],
        placeholders: [
          {
            key: "bib_number",
            label: "{{bib_number}}",
            kind: "csv_field",
            zoneId: "main-print",
            xMm: 16,
            yMm: 24,
            widthMm: 178,
            heightMm: 64,
            minFontPt: 28,
            maxFontPt: 110,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#0F172A",
            align: "center",
          },
          {
            key: "athlete_name",
            label: "{{athlete_name}}",
            kind: "csv_field",
            zoneId: "main-print",
            xMm: 20,
            yMm: 96,
            widthMm: 170,
            heightMm: 24,
            minFontPt: 10,
            maxFontPt: 28,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "IBM Plex Sans",
            colorHex: "#EA580C",
            align: "center",
          },
        ],
      },
      {
        id: "default-tpl-bib-ultra",
        name: "Trail Ultra Bib (Header + CSV Number)",
        printZones: [
          {
            id: "main-print",
            label: "Printable Safe Zone",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "rounded",
          },
        ],
        placeholders: [
          {
            key: "event_header",
            label: "TRAIL ULTRA 50K",
            kind: "text",
            zoneId: "main-print",
            xMm: 20,
            yMm: 14,
            widthMm: 170,
            heightMm: 18,
            minFontPt: 10,
            maxFontPt: 18,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "JetBrains Mono",
            colorHex: "#3D3BF3",
            align: "center",
          },
          {
            key: "bib_number",
            label: "{{bib_number}}",
            kind: "csv_field",
            zoneId: "main-print",
            xMm: 18,
            yMm: 38,
            widthMm: 174,
            heightMm: 62,
            minFontPt: 28,
            maxFontPt: 92,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#18181B",
            align: "center",
          },
          {
            key: "athlete_name",
            label: "{{athlete_name}}",
            kind: "csv_field",
            zoneId: "main-print",
            xMm: 20,
            yMm: 106,
            widthMm: 170,
            heightMm: 22,
            minFontPt: 10,
            maxFontPt: 22,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "IBM Plex Sans",
            colorHex: "#18181B",
            align: "center",
          },
        ],
      },
    ],
    "mtb-handlebar-plate": [
      {
        id: "default-tpl-mtb-plate",
        name: "Enduro Race Number Plate",
        printZones: [
          {
            id: "main-print",
            label: "Handlebar Safe Zone",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "rounded",
          },
        ],
        placeholders: [
          {
            key: "series_tag",
            label: "ENDURO SERIES",
            kind: "text",
            zoneId: "main-print",
            xMm: 24,
            yMm: 18,
            widthMm: 147,
            heightMm: 20,
            minFontPt: 10,
            maxFontPt: 18,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "JetBrains Mono",
            colorHex: "#3D3BF3",
            align: "center",
          },
          {
            key: "rider_number",
            label: "{{bib_number}}",
            kind: "csv_field",
            zoneId: "main-print",
            xMm: 20,
            yMm: 46,
            widthMm: 155,
            heightMm: 82,
            minFontPt: 32,
            maxFontPt: 96,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#18181B",
            align: "center",
          },
          {
            key: "rider_category",
            label: "ELITE MEN · PRO",
            kind: "text",
            zoneId: "main-print",
            xMm: 24,
            yMm: 136,
            widthMm: 147,
            heightMm: 20,
            minFontPt: 10,
            maxFontPt: 18,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "IBM Plex Sans",
            colorHex: "#18181B",
            align: "center",
          },
        ],
      },
    ],
    "self-inking-workshop-stamp": [
      {
        id: "default-tpl-stamp-qa",
        name: "QA Inspection Workshop Seal",
        printZones: [
          {
            id: "main-print",
            label: "Rubber Die Safe Area",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "rect",
          },
        ],
        placeholders: [
          {
            key: "stamp_title",
            label: "QC PASSED",
            kind: "text",
            zoneId: "main-print",
            xMm: 4,
            yMm: 3,
            widthMm: 50,
            heightMm: 9,
            minFontPt: 7,
            maxFontPt: 16,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#18181B",
            align: "center",
          },
          {
            key: "stamp_code",
            label: "ISO-9001 · VERIFIED",
            kind: "text",
            zoneId: "main-print",
            xMm: 4,
            yMm: 12,
            widthMm: 50,
            heightMm: 6,
            minFontPt: 6,
            maxFontPt: 9,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "JetBrains Mono",
            colorHex: "#DC2626",
            align: "center",
          },
        ],
      },
    ],
    "custom-acrylic-award": [
      {
        id: "default-tpl-trophy-podium",
        name: "Podium Winner Acrylic Plaque",
        printZones: [
          {
            id: "main-print",
            label: "Engrave Safe Zone",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "rounded",
          },
        ],
        placeholders: [
          {
            key: "award_event",
            label: "ANNUAL CHAMPIONSHIP",
            kind: "text",
            zoneId: "main-print",
            xMm: 18,
            yMm: 28,
            widthMm: 94,
            heightMm: 20,
            minFontPt: 9,
            maxFontPt: 14,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "JetBrains Mono",
            colorHex: "#3D3BF3",
            align: "center",
          },
          {
            key: "winner_name",
            label: "FIRST PLACE",
            kind: "csv_field",
            zoneId: "main-print",
            xMm: 16,
            yMm: 72,
            widthMm: 98,
            heightMm: 38,
            minFontPt: 12,
            maxFontPt: 28,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#18181B",
            align: "center",
          },
          {
            key: "award_year",
            label: "2026 EDITION",
            kind: "text",
            zoneId: "main-print",
            xMm: 20,
            yMm: 128,
            widthMm: 90,
            heightMm: 18,
            minFontPt: 8,
            maxFontPt: 13,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "IBM Plex Sans",
            colorHex: "#18181B",
            align: "center",
          },
        ],
      },
    ],
    "custom-laser-cut-plate": [
      {
        id: "default-tpl-laser-panel",
        name: "Industrial Control Faceplate",
        printZones: [
          {
            id: "main-print",
            label: "1:1 Vector Etch Zone",
            xMm: safe,
            yMm: safe,
            widthMm: zoneW,
            heightMm: zoneH,
            shape: "rect",
          },
        ],
        placeholders: [
          {
            key: "panel_name",
            label: "AXIS CONTROL UNIT",
            kind: "text",
            zoneId: "main-print",
            xMm: 16,
            yMm: 22,
            widthMm: 168,
            heightMm: 28,
            minFontPt: 10,
            maxFontPt: 24,
            minTracking: -20,
            shrinkToFit: true,
            fontFamily: "Space Grotesk",
            colorHex: "#18181B",
            align: "center",
          },
          {
            key: "serial_line",
            label: "24V DC · REV 2.4",
            kind: "text",
            zoneId: "main-print",
            xMm: 24,
            yMm: 58,
            widthMm: 152,
            heightMm: 18,
            minFontPt: 7,
            maxFontPt: 13,
            minTracking: -15,
            shrinkToFit: true,
            fontFamily: "JetBrains Mono",
            colorHex: "#3D3BF3",
            align: "center",
          },
        ],
      },
    ],
  };

  if (presets[productSlug]) {
    return presets[productSlug];
  }

  return [
    {
      id: `default-tpl-${productSlug}`,
      name: "Standard Producible Layout",
      printZones: [
        {
          id: "main-print",
          label: "Printable Safe Zone",
          xMm: safe,
          yMm: safe,
          widthMm: zoneW,
          heightMm: zoneH,
          shape: "rect",
        },
      ],
      placeholders: [
        {
          key: "headline",
          label: "PRINTFORGE",
          kind: "text",
          zoneId: "main-print",
          xMm: safe + 4,
          yMm: safe + Math.round(zoneH * 0.28),
          widthMm: Math.max(8, zoneW - 8),
          heightMm: Math.max(6, Math.round(zoneH * 0.3)),
          minFontPt: 8,
          maxFontPt: 48,
          minTracking: -20,
          shrinkToFit: true,
          fontFamily: "Space Grotesk",
          colorHex: "#18181B",
          align: "center",
        },
      ],
    },
  ];
}

export function getFallbackCatalogSnapshot(): CatalogSnapshot {
  return {
    divisions: FALLBACK_DIVISIONS,
    products: FALLBACK_PRODUCTS.map((p) => ({
      ...p,
      templates: buildFallbackTemplates(p.slug, p.printSpec),
    })),
    gallery: FALLBACK_GALLERY,
    source: "fallback",
  };
}

export async function getCatalogSnapshot(): Promise<CatalogSnapshot> {
  if (!process.env.DATABASE_URL) {
    return getFallbackCatalogSnapshot();
  }

  try {
    const {
      divisionRows: divRows,
      productRows: prodRows,
      templateRows: tplRows,
      galleryRows: galRows,
    } = await fetchActiveCatalogRows();

    if (divRows.length === 0 || prodRows.length === 0) {
      return getFallbackCatalogSnapshot();
    }

    const divisionMap = new Map(divRows.map((d) => [d.id, d]));
    const productMap = new Map(prodRows.map((p) => [p.id, p]));
    const templatesByProductId = new Map<string, CatalogTemplate[]>();

    for (const tpl of tplRows) {
      const parsedZones = Array.isArray(tpl.printZonesJson)
        ? tpl.printZonesJson.map((z) => printZoneSchema.parse(z))
        : [];
      const parsedPlaceholders = Array.isArray(tpl.placeholdersJson)
        ? tpl.placeholdersJson.map((ph) => placeholderRuleSchema.parse(ph))
        : [];
      const list = templatesByProductId.get(tpl.productId) ?? [];
      list.push({
        id: tpl.id,
        name: tpl.name,
        printZones: parsedZones,
        placeholders: parsedPlaceholders,
      });
      templatesByProductId.set(tpl.productId, list);
    }

    const mappedDivisions: CatalogDivision[] = divRows.map((d) => ({
      id: d.id,
      slug: d.slug,
      name: d.name,
      tagline: d.tagline,
      description: d.description,
      heroImageUrl:
        d.heroImageUrl && !d.heroImageUrl.endsWith(".svg")
          ? d.heroImageUrl
          : `/gallery/${d.slug}.jpg`,
      sortOrder: d.sortOrder,
    }));

    const mappedProducts: CatalogProduct[] = prodRows.map((p) => {
      const div = divisionMap.get(p.divisionId);
      const printSpec = printSpecSchema.parse(p.printSpecJson);
      const dbTemplates = templatesByProductId.get(p.id);
      return {
        id: p.id,
        divisionId: p.divisionId,
        divisionSlug: div?.slug ?? "unknown",
        divisionName: div?.name ?? "Print Division",
        slug: p.slug,
        name: p.name,
        summary: p.summary,
        outputProfile: p.outputProfile,
        printSpec,
        pricingRules: pricingRulesSchema.parse(p.pricingRulesJson),
        taxRateOverride: p.taxRateOverride ? Number(p.taxRateOverride) : null,
        templates:
          dbTemplates && dbTemplates.length > 0
            ? dbTemplates
            : buildFallbackTemplates(p.slug, printSpec),
      };
    });

    const mappedGallery: CatalogGalleryItem[] =
      galRows.length > 0
        ? galRows.map((g) => {
            const div = divisionMap.get(g.divisionId);
            const prod = g.productId ? productMap.get(g.productId) : undefined;
            const divisionSlug = div?.slug ?? "unknown";
            const resolvedImageUrl = g.imageUrl.startsWith("/gallery/")
              ? g.imageUrl.replace(/\.svg$/i, ".jpg")
              : g.imageUrl;
            return {
              id: g.id,
              divisionId: g.divisionId,
              divisionSlug,
              divisionName: div?.name ?? "Print Division",
              productId: g.productId,
              productSlug: prod?.slug ?? null,
              title: g.title,
              specsSummary: g.specsSummary,
              imageUrl: resolvedImageUrl,
              sortOrder: g.sortOrder,
            };
          })
        : FALLBACK_GALLERY;

    return {
      divisions: mappedDivisions,
      products: mappedProducts,
      gallery: mappedGallery,
      source: "database",
    };
  } catch (error) {
    console.warn("Catalog DB query failed, falling back to defaults:", error);
    return getFallbackCatalogSnapshot();
  }
}

import { and, eq } from "drizzle-orm";
import { closeDb, getDb } from "./client";
import { loadDatabaseEnvIfMissing } from "./env";
import { divisions, galleryItems, productTemplates, products } from "./schema";

const DIVISION_SEEDS = [
  {
    slug: "labels-stickers",
    name: "Labels & Stickers",
    tagline: "Die-cut vinyl, roll labels & weatherproof industrial decals.",
    description:
      "Custom waterproof vinyl stickers and product labels with dynamic sizing, matte/gloss laminates, and precision contour bleed.",
    sortOrder: 1,
  },
  {
    slug: "race-event-numbers",
    name: "Race & Event Numbers",
    tagline: "Variable-data bib runs with automated CSV merge & fitting.",
    description:
      "Tear-resistant Tyvek and synthetic event bibs with automated CSV numbering, sponsor slots, and per-row print output.",
    sortOrder: 2,
  },
  {
    slug: "mtb-boards",
    name: "MTB Boards",
    tagline: "High-impact handlebar number plates built for muddy trails.",
    description:
      "Rigid PP and heavy-duty vinyl mountain bike race boards engineered for clear rider numbers and bar-tie mounting.",
    sortOrder: 3,
  },
  {
    slug: "stamps",
    name: "Stamps",
    tagline: "Precision laser-engraved rubber & self-inking workshop stamps.",
    description:
      "Crisp high-contrast vector stamps sized dynamically for packaging, inspection marks, and official seals.",
    sortOrder: 4,
  },
  {
    slug: "trophies",
    name: "Trophies",
    tagline: "Custom engraved acrylic, timber & metal event awards.",
    description:
      "Precision laser-engraved and UV-printed trophies with variable winner plates and clean safe-zone templates.",
    sortOrder: 5,
  },
  {
    slug: "laser-cut-work",
    name: "Laser-Cut Work",
    tagline: "1:1 vector-accurate panels, stencils, tags & custom fabrication.",
    description:
      "Exact-millimeter acrylic, ply, and anodized aluminum laser-cut plates, industrial tags, and signage.",
    sortOrder: 6,
  },
] as const;

const PRODUCT_TEMPLATE_SEEDS: Record<
  string,
  {
    name: string;
    printZones: Record<string, unknown>[];
    placeholders: Record<string, unknown>[];
  }[]
> = {
  "custom-vinyl-sticker": [
    {
      name: "Standard Die-Cut Vinyl Sticker",
      printZones: [
        {
          id: "main-print",
          label: "Printable Safe Zone",
          xMm: 3,
          yMm: 3,
          widthMm: 74,
          heightMm: 74,
          shape: "rect",
        },
      ],
      placeholders: [
        {
          key: "brand_mark",
          label: "Brand Heading",
          defaultText: "VOLT LABS",
          kind: "text",
          zoneId: "main-print",
          xMm: 7,
          yMm: 21,
          widthMm: 66,
          heightMm: 21,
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
          label: "Subtitle Tag",
          defaultText: "WEATHERPROOF 300 DPI",
          kind: "text",
          zoneId: "main-print",
          xMm: 9,
          yMm: 46,
          widthMm: 62,
          heightMm: 13,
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
      name: "Die-Cut Circle Badge Sticker",
      printZones: [
        {
          id: "main-print",
          label: "Circular Safe Zone",
          xMm: 3,
          yMm: 3,
          widthMm: 74,
          heightMm: 74,
          shape: "circle",
        },
      ],
      placeholders: [
        {
          key: "brand_mark",
          label: "Brand Heading",
          kind: "text",
          zoneId: "main-print",
          xMm: 16,
          yMm: 22,
          widthMm: 48,
          heightMm: 20,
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
          label: "Subtitle Tag",
          kind: "text",
          zoneId: "main-print",
          xMm: 18,
          yMm: 45,
          widthMm: 44,
          heightMm: 12,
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
      name: "Rounded Corner Product Label",
      printZones: [
        {
          id: "main-print",
          label: "Rounded Safe Zone",
          xMm: 3,
          yMm: 3,
          widthMm: 74,
          heightMm: 74,
          shape: "rounded",
        },
      ],
      placeholders: [
        {
          key: "brand_title",
          label: "Product Title",
          kind: "text",
          zoneId: "main-print",
          xMm: 10,
          yMm: 20,
          widthMm: 60,
          heightMm: 22,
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
          label: "Spec Note",
          kind: "text",
          zoneId: "main-print",
          xMm: 12,
          yMm: 46,
          widthMm: 56,
          heightMm: 14,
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
      name: "Standard Marathon Bib (Number + Runner Name)",
      printZones: [
        {
          id: "main-print",
          label: "Printable Safe Zone",
          xMm: 6,
          yMm: 6,
          widthMm: 198,
          heightMm: 136,
          shape: "rect",
        },
      ],
      placeholders: [
        {
          key: "bib_number",
          label: "Bib Number",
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
          label: "Athlete Name",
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
      name: "Trail Ultra Bib (Header + CSV Number)",
      printZones: [
        {
          id: "main-print",
          label: "Printable Safe Zone",
          xMm: 6,
          yMm: 6,
          widthMm: 198,
          heightMm: 136,
          shape: "rounded",
        },
      ],
      placeholders: [
        {
          key: "event_header",
          label: "Event Header",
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
          label: "Bib Number",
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
          label: "Runner Name",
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
      name: "Enduro Race Number Plate",
      printZones: [
        {
          id: "main-print",
          label: "Handlebar Safe Zone",
          xMm: 8,
          yMm: 8,
          widthMm: 179,
          heightMm: 164,
          shape: "rounded",
        },
      ],
      placeholders: [
        {
          key: "series_tag",
          label: "Series Title",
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
          label: "Rider Number",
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
          label: "Category Tag",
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
      name: "QA Inspection Workshop Seal",
      printZones: [
        {
          id: "main-print",
          label: "Rubber Die Safe Area",
          xMm: 2,
          yMm: 2,
          widthMm: 54,
          heightMm: 18,
          shape: "rect",
        },
      ],
      placeholders: [
        {
          key: "stamp_title",
          label: "Primary Stamp Mark",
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
          label: "Batch / ISO Code",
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
      name: "Podium Winner Acrylic Plaque",
      printZones: [
        {
          id: "main-print",
          label: "Engrave Safe Zone",
          xMm: 10,
          yMm: 10,
          widthMm: 110,
          heightMm: 180,
          shape: "rounded",
        },
      ],
      placeholders: [
        {
          key: "award_event",
          label: "Event Name",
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
          label: "Winner / Title",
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
          label: "Edition Subtitle",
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
      name: "Industrial Control Faceplate",
      printZones: [
        {
          id: "main-print",
          label: "1:1 Vector Etch Zone",
          xMm: 4,
          yMm: 4,
          widthMm: 192,
          heightMm: 92,
          shape: "rect",
        },
      ],
      placeholders: [
        {
          key: "panel_name",
          label: "Equipment Label",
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
          label: "Spec / Serial Line",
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

async function seed() {
  loadDatabaseEnvIfMissing();
  const db = getDb();
  console.log("Seeding PrintForge 6 divisions and parameter-driven products (INR / 18% GST)...");

  const divisionIdBySlug = new Map<string, string>();

  for (const div of DIVISION_SEEDS) {
    const [row] = await db
      .insert(divisions)
      .values(div)
      .onConflictDoUpdate({
        target: divisions.slug,
        set: {
          name: div.name,
          tagline: div.tagline,
          description: div.description,
          sortOrder: div.sortOrder,
          isActive: true,
        },
      })
      .returning({ id: divisions.id, slug: divisions.slug });

    if (row) {
      divisionIdBySlug.set(row.slug, row.id);
    }
  }

  const productSeeds = [
    {
      divisionSlug: "labels-stickers",
      slug: "custom-vinyl-sticker",
      name: "Custom Die-Cut Vinyl Stickers",
      summary: "Weatherproof polymeric vinyl stickers priced dynamically by dimension & volume.",
      outputProfile: "hybrid_bleed" as const,
      printSpecJson: {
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
      pricingRulesJson: {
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
      },
    },
    {
      divisionSlug: "race-event-numbers",
      slug: "tyvek-race-bib",
      name: "Variable-Data Event Race Bibs",
      summary: "Waterproof Tyvek race numbers with CSV variable-data merge and auto-fit typography.",
      outputProfile: "raster_print" as const,
      printSpecJson: {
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
      pricingRulesJson: {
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
      },
    },
    {
      divisionSlug: "mtb-boards",
      slug: "mtb-handlebar-plate",
      name: "Enduro & DH MTB Number Board",
      summary: "Rigid polypropylene handlebar number plates with CSV rider number support.",
      outputProfile: "hybrid_bleed" as const,
      printSpecJson: {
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
      },
      pricingRulesJson: {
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
      },
    },
    {
      divisionSlug: "stamps",
      slug: "self-inking-workshop-stamp",
      name: "Custom Self-Inking Stamp",
      summary: "High-precision laser-engraved rubber die mounted in a refillable housing.",
      outputProfile: "vector_cut" as const,
      printSpecJson: {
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
      },
      pricingRulesJson: {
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
      },
    },
    {
      divisionSlug: "trophies",
      slug: "custom-acrylic-award",
      name: "Laser-Engraved Cast Acrylic Trophy",
      summary: "Freestanding diamond-polished acrylic award with custom winner text or CSV batching.",
      outputProfile: "vector_cut" as const,
      printSpecJson: {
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
      },
      pricingRulesJson: {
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
      },
    },
    {
      divisionSlug: "laser-cut-work",
      slug: "custom-laser-cut-plate",
      name: "Precision Laser-Cut Plate & Stencil",
      summary: "1:1 vector cut and engraved panels, machine tags, and architectural signage.",
      outputProfile: "vector_cut" as const,
      printSpecJson: {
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
      },
      pricingRulesJson: {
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
      },
    },
  ];

  for (const item of productSeeds) {
    const divisionId = divisionIdBySlug.get(item.divisionSlug);
    if (!divisionId) continue;

    const [productRow] = await db
      .insert(products)
      .values({
        divisionId,
        slug: item.slug,
        name: item.name,
        summary: item.summary,
        outputProfile: item.outputProfile,
        printSpecJson: item.printSpecJson,
        pricingRulesJson: item.pricingRulesJson,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: products.slug,
        set: {
          name: item.name,
          summary: item.summary,
          outputProfile: item.outputProfile,
          printSpecJson: item.printSpecJson,
          pricingRulesJson: item.pricingRulesJson,
          isActive: true,
        },
      })
      .returning({ id: products.id, slug: products.slug });

    if (productRow) {
      const templatesForProduct = PRODUCT_TEMPLATE_SEEDS[item.slug] ?? [];
      for (const tpl of templatesForProduct) {
        const existingTemplates = await db
          .select({ id: productTemplates.id })
          .from(productTemplates)
          .where(
            and(
              eq(productTemplates.productId, productRow.id),
              eq(productTemplates.name, tpl.name),
            ),
          )
          .limit(1);

        if (existingTemplates.length === 0) {
          await db.insert(productTemplates).values({
            productId: productRow.id,
            name: tpl.name,
            printZonesJson: tpl.printZones,
            placeholdersJson: tpl.placeholders,
            isActive: true,
          });
        }
      }
    }
  }

  const productIdBySlug = new Map<string, string>();
  const seededProducts = await db.select({ id: products.id, slug: products.slug }).from(products);
  for (const p of seededProducts) {
    productIdBySlug.set(p.slug, p.id);
  }

  const gallerySeeds = [
    {
      divisionSlug: "labels-stickers",
      productSlug: "custom-vinyl-sticker",
      title: "Volt-Labs Weatherproof Equipment Decals",
      specsSummary: "80 × 80 mm · Matte Vinyl · +3mm Bleed · 300 DPI",
      imageUrl: "/gallery/labels-stickers.jpg",
      sortOrder: 1,
    },
    {
      divisionSlug: "race-event-numbers",
      productSlug: "tyvek-race-bib",
      title: "Sahyadri Ultra 50K Runner Bib Series",
      specsSummary: "210 × 148 mm · DuPont Tyvek 105gsm · CSV Variable Merge",
      imageUrl: "/gallery/race-event-numbers.jpg",
      sortOrder: 2,
    },
    {
      divisionSlug: "mtb-boards",
      productSlug: "mtb-handlebar-plate",
      title: "Enduro Pro Elite Handlebar Plate",
      specsSummary: "195 × 180 mm · 1.2mm Rigid PP · Bar-Tie Cutouts",
      imageUrl: "/gallery/mtb-boards.jpg",
      sortOrder: 3,
    },
    {
      divisionSlug: "stamps",
      productSlug: "self-inking-workshop-stamp",
      title: "ISO 9001 Batch Inspection Workshop Stamp",
      specsSummary: "58 × 22 mm · Signal Red Self-Inking · 600 DPI Vector Die",
      imageUrl: "/gallery/stamps.jpg",
      sortOrder: 4,
    },
    {
      divisionSlug: "trophies",
      productSlug: "custom-acrylic-award",
      title: "Western Ghats Gravel Podium Award",
      specsSummary: "130 × 200 mm · 10mm Cast Clear Acrylic + Walnut Base",
      imageUrl: "/gallery/trophies.jpg",
      sortOrder: 5,
    },
    {
      divisionSlug: "laser-cut-work",
      productSlug: "custom-laser-cut-plate",
      title: "Axis Control Unit Anodized Front Panel",
      specsSummary: "200 × 100 mm · 1.5mm Anodized Aluminum · 1:1 Vector Cut",
      imageUrl: "/gallery/laser-cut-work.jpg",
      sortOrder: 6,
    },
  ];

  for (const g of gallerySeeds) {
    const divisionId = divisionIdBySlug.get(g.divisionSlug);
    if (!divisionId) continue;

    const existingGallery = await db
      .select({ id: galleryItems.id })
      .from(galleryItems)
      .where(eq(galleryItems.title, g.title))
      .limit(1);

    if (existingGallery.length === 0) {
      await db.insert(galleryItems).values({
        divisionId,
        productId: productIdBySlug.get(g.productSlug) ?? null,
        title: g.title,
        specsSummary: g.specsSummary,
        imageUrl: g.imageUrl,
        isPublished: true,
        sortOrder: g.sortOrder,
      });
    }
  }

  console.log("Seed completed successfully.");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });

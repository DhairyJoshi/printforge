import { STORE_DEFAULTS } from "./constants";
import {
  formatInrFromPaise,
  productConfigSelectionSchema,
  storeTaxConfigSchema,
  type PricingRules,
  type PrintSpec,
  type ProductConfigSelection,
  type StoreTaxConfig,
} from "./schemas";

export class PricingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingValidationError";
  }
}

export interface ProductQuoteInput {
  pricingRules: PricingRules;
  printSpec: PrintSpec;
  selection: ProductConfigSelection;
  taxConfig?: Partial<StoreTaxConfig>;
}

export interface NextVolumeTierHint {
  minQty: number;
  discountPct: number;
  unitsRemaining: number;
}

export interface ProductQuoteResult {
  currency: string;
  taxLabel: string;
  taxRate: number;
  quantity: number;
  areaCm2: number;
  materialName: string;
  materialMultiplier: number;
  rawUnitPriceExTaxPaise: number;
  volumeDiscountPct: number;
  discountedUnitPriceExTaxPaise: number;
  subtotalExTaxPaise: number;
  discountTotalPaise: number;
  taxAmountPaise: number;
  totalIncTaxPaise: number;
  nextVolumeTier: NextVolumeTierHint | null;
  formatted: {
    unitPriceExTax: string;
    subtotalExTax: string;
    discountTotal: string;
    taxAmount: string;
    totalIncTax: string;
  };
}

export function calculateProductQuote(input: ProductQuoteInput): ProductQuoteResult {
  const { pricingRules, printSpec } = input;
  const selection = productConfigSelectionSchema.parse(input.selection);
  const tax = storeTaxConfigSchema.parse({
    currency: input.taxConfig?.currency ?? STORE_DEFAULTS.currency,
    taxLabel: input.taxConfig?.taxLabel ?? STORE_DEFAULTS.taxLabel,
    taxRate: input.taxConfig?.taxRate ?? STORE_DEFAULTS.taxRate,
  });

  if (
    selection.widthMm < printSpec.minWidthMm ||
    selection.widthMm > printSpec.maxWidthMm
  ) {
    throw new PricingValidationError(
      `Width ${selection.widthMm}mm must be between ${printSpec.minWidthMm}mm and ${printSpec.maxWidthMm}mm.`,
    );
  }

  if (
    selection.heightMm < printSpec.minHeightMm ||
    selection.heightMm > printSpec.maxHeightMm
  ) {
    throw new PricingValidationError(
      `Height ${selection.heightMm}mm must be between ${printSpec.minHeightMm}mm and ${printSpec.maxHeightMm}mm.`,
    );
  }

  if (selection.quantity < pricingRules.minQuantity) {
    throw new PricingValidationError(
      `Minimum order quantity is ${pricingRules.minQuantity} units.`,
    );
  }

  if (!pricingRules.orientations.includes(selection.orientation)) {
    throw new PricingValidationError(
      `Orientation "${selection.orientation}" is not supported for this product.`,
    );
  }

  const material = pricingRules.materials.find((m) => m.id === selection.materialId);
  if (!material) {
    throw new PricingValidationError(
      `Material "${selection.materialId}" is not available for this product.`,
    );
  }

  const areaCm2 = Number(((selection.widthMm * selection.heightMm) / 100).toFixed(4));
  const materialUnitPaise =
    areaCm2 * pricingRules.areaRatePerCm2Paise * material.priceMultiplier;
  const setupPerUnitPaise = pricingRules.baseSetupFeePaise / selection.quantity;

  const rawUnitPriceExTaxPaise = Math.max(
    1,
    Math.round(setupPerUnitPaise + materialUnitPaise),
  );

  const sortedTiers = [...pricingRules.volumeTiers].sort(
    (a, b) => a.minQty - b.minQty,
  );

  let appliedTierDiscountPct = 0;
  let nextVolumeTier: NextVolumeTierHint | null = null;

  for (const tier of sortedTiers) {
    if (selection.quantity >= tier.minQty) {
      appliedTierDiscountPct = tier.discountPct;
    } else if (!nextVolumeTier) {
      nextVolumeTier = {
        minQty: tier.minQty,
        discountPct: tier.discountPct,
        unitsRemaining: tier.minQty - selection.quantity,
      };
    }
  }

  const discountedUnitPriceExTaxPaise = Math.max(
    1,
    Math.round(rawUnitPriceExTaxPaise * (1 - appliedTierDiscountPct / 100)),
  );

  const rawSubtotalPaise = rawUnitPriceExTaxPaise * selection.quantity;
  const subtotalExTaxPaise = discountedUnitPriceExTaxPaise * selection.quantity;
  const discountTotalPaise = Math.max(0, rawSubtotalPaise - subtotalExTaxPaise);
  const taxAmountPaise = Math.round(subtotalExTaxPaise * tax.taxRate);
  const totalIncTaxPaise = subtotalExTaxPaise + taxAmountPaise;

  return {
    currency: tax.currency,
    taxLabel: tax.taxLabel,
    taxRate: tax.taxRate,
    quantity: selection.quantity,
    areaCm2,
    materialName: material.name,
    materialMultiplier: material.priceMultiplier,
    rawUnitPriceExTaxPaise,
    volumeDiscountPct: appliedTierDiscountPct,
    discountedUnitPriceExTaxPaise,
    subtotalExTaxPaise,
    discountTotalPaise,
    taxAmountPaise,
    totalIncTaxPaise,
    nextVolumeTier,
    formatted: {
      unitPriceExTax: formatInrFromPaise(discountedUnitPriceExTaxPaise),
      subtotalExTax: formatInrFromPaise(subtotalExTaxPaise),
      discountTotal: formatInrFromPaise(discountTotalPaise),
      taxAmount: formatInrFromPaise(taxAmountPaise),
      totalIncTax: formatInrFromPaise(totalIncTaxPaise),
    },
  };
}

export interface OrderLineAmount {
  lineTotalExTaxPaise: number;
  discountTotalPaise: number;
}

export interface OrderTotalsSummary {
  currency: string;
  taxLabel: string;
  taxRate: number;
  subtotalExTaxPaise: number;
  discountTotalPaise: number;
  taxAmountPaise: number;
  totalIncTaxPaise: number;
}

export function calculateOrderTotals(
  lines: readonly OrderLineAmount[],
  taxConfig?: Partial<StoreTaxConfig>,
): OrderTotalsSummary {
  const tax = storeTaxConfigSchema.parse({
    currency: taxConfig?.currency ?? STORE_DEFAULTS.currency,
    taxLabel: taxConfig?.taxLabel ?? STORE_DEFAULTS.taxLabel,
    taxRate: taxConfig?.taxRate ?? STORE_DEFAULTS.taxRate,
  });

  const subtotalExTaxPaise = lines.reduce(
    (sum, line) => sum + line.lineTotalExTaxPaise,
    0,
  );
  const discountTotalPaise = lines.reduce(
    (sum, line) => sum + line.discountTotalPaise,
    0,
  );
  const taxAmountPaise = Math.round(subtotalExTaxPaise * tax.taxRate);
  const totalIncTaxPaise = subtotalExTaxPaise + taxAmountPaise;

  return {
    currency: tax.currency,
    taxLabel: tax.taxLabel,
    taxRate: tax.taxRate,
    subtotalExTaxPaise,
    discountTotalPaise,
    taxAmountPaise,
    totalIncTaxPaise,
  };
}

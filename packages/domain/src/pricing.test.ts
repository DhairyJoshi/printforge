import { describe, expect, it } from "vitest";
import {
  PricingValidationError,
  calculateOrderTotals,
  calculateProductQuote,
  type PricingRules,
  type PrintSpec,
} from "./index";

const stickerSpec: PrintSpec = {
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
};

const stickerPricing: PricingRules = {
  baseSetupFeePaise: 25000,
  areaRatePerCm2Paise: 45,
  minQuantity: 25,
  orientations: ["square", "landscape", "portrait"],
  materials: [
    { id: "matte-vinyl", name: "Matte Waterproof Vinyl", priceMultiplier: 1.0 },
    { id: "metallic-chrome", name: "Brushed Metallic Film", priceMultiplier: 1.35 },
  ],
  volumeTiers: [
    { minQty: 50, discountPct: 10 },
    { minQty: 100, discountPct: 18 },
    { minQty: 500, discountPct: 30 },
  ],
};

describe("calculateProductQuote", () => {
  it("calculates base INR pricing and 18% GST below the first discount tier", () => {
    const quote = calculateProductQuote({
      pricingRules: stickerPricing,
      printSpec: stickerSpec,
      selection: {
        widthMm: 80,
        heightMm: 80,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 25,
      },
    });

    expect(quote.areaCm2).toBe(64);
    expect(quote.volumeDiscountPct).toBe(0);
    expect(quote.rawUnitPriceExTaxPaise).toBe(3880);
    expect(quote.discountedUnitPriceExTaxPaise).toBe(3880);
    expect(quote.subtotalExTaxPaise).toBe(97000);
    expect(quote.taxAmountPaise).toBe(Math.round(97000 * 0.18));
    expect(quote.totalIncTaxPaise).toBe(97000 + quote.taxAmountPaise);
    expect(quote.nextVolumeTier).toEqual({
      minQty: 50,
      discountPct: 10,
      unitsRemaining: 25,
    });
  });

  it("applies the highest matching volume tier discount automatically at boundary quantities", () => {
    const at99 = calculateProductQuote({
      pricingRules: stickerPricing,
      printSpec: stickerSpec,
      selection: {
        widthMm: 80,
        heightMm: 80,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 99,
      },
    });
    expect(at99.volumeDiscountPct).toBe(10);
    expect(at99.nextVolumeTier?.minQty).toBe(100);
    expect(at99.nextVolumeTier?.unitsRemaining).toBe(1);

    const at100 = calculateProductQuote({
      pricingRules: stickerPricing,
      printSpec: stickerSpec,
      selection: {
        widthMm: 80,
        heightMm: 80,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 100,
      },
    });
    expect(at100.volumeDiscountPct).toBe(18);
    expect(at100.discountTotalPaise).toBeGreaterThan(0);
    expect(at100.nextVolumeTier?.minQty).toBe(500);
  });

  it("applies material price multiplier and integer-paise rounding", () => {
    const matte = calculateProductQuote({
      pricingRules: stickerPricing,
      printSpec: stickerSpec,
      selection: {
        widthMm: 100,
        heightMm: 100,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 50,
      },
    });
    const metallic = calculateProductQuote({
      pricingRules: stickerPricing,
      printSpec: stickerSpec,
      selection: {
        widthMm: 100,
        heightMm: 100,
        materialId: "metallic-chrome",
        orientation: "square",
        quantity: 50,
      },
    });

    expect(metallic.subtotalExTaxPaise).toBeGreaterThan(matte.subtotalExTaxPaise);
    expect(Number.isInteger(metallic.totalIncTaxPaise)).toBe(true);
  });

  it("rejects out-of-range dimensions, quantities below minimum, and invalid materials", () => {
    expect(() =>
      calculateProductQuote({
        pricingRules: stickerPricing,
        printSpec: stickerSpec,
        selection: {
          widthMm: 10,
          heightMm: 80,
          materialId: "matte-vinyl",
          orientation: "square",
          quantity: 50,
        },
      }),
    ).toThrow(PricingValidationError);

    expect(() =>
      calculateProductQuote({
        pricingRules: stickerPricing,
        printSpec: stickerSpec,
        selection: {
          widthMm: 80,
          heightMm: 80,
          materialId: "matte-vinyl",
          orientation: "square",
          quantity: 10,
        },
      }),
    ).toThrow(PricingValidationError);

    expect(() =>
      calculateProductQuote({
        pricingRules: stickerPricing,
        printSpec: stickerSpec,
        selection: {
          widthMm: 80,
          heightMm: 80,
          materialId: "unknown-material",
          orientation: "square",
          quantity: 50,
        },
      }),
    ).toThrow(PricingValidationError);
  });
});

describe("calculateOrderTotals", () => {
  it("aggregates multiple order lines cleanly with INR 18% GST", () => {
    const totals = calculateOrderTotals([
      { lineTotalExTaxPaise: 100000, discountTotalPaise: 10000 },
      { lineTotalExTaxPaise: 50000, discountTotalPaise: 0 },
    ]);

    expect(totals.currency).toBe("INR");
    expect(totals.taxLabel).toBe("GST");
    expect(totals.subtotalExTaxPaise).toBe(150000);
    expect(totals.discountTotalPaise).toBe(10000);
    expect(totals.taxAmountPaise).toBe(27000);
    expect(totals.totalIncTaxPaise).toBe(177000);
  });
});

import { describe, expect, it } from "vitest";
import {
  DIVISIONS,
  PIPELINE_STAGES,
  STORE_DEFAULTS,
  buildOutputFolderName,
  formatInrFromPaise,
  storeTaxConfigSchema,
} from "./index";

describe("@printforge/domain Phase 0 smoke checks", () => {
  it("defines all 6 PRD print divisions in order", () => {
    expect(DIVISIONS).toHaveLength(6);
    expect(DIVISIONS.map((d) => d.slug)).toEqual([
      "labels-stickers",
      "race-event-numbers",
      "mtb-boards",
      "stamps",
      "trophies",
      "laser-cut-work",
    ]);
  });

  it("defines the production pipeline ending in completed", () => {
    expect(PIPELINE_STAGES).toEqual([
      "quote",
      "order",
      "artwork",
      "proof",
      "production",
      "completed",
    ]);
  });

  it("defaults to INR currency with 18% GST", () => {
    const config = storeTaxConfigSchema.parse({});
    expect(config.currency).toBe("INR");
    expect(config.taxLabel).toBe("GST");
    expect(config.taxRate).toBe(0.18);
    expect(STORE_DEFAULTS.currencySymbol).toBe("₹");
    expect(formatInrFromPaise(118000)).toContain("1,180.00");
  });

  it("formats print-file output directory per PRD §07 convention", () => {
    const folder = buildOutputFolderName(
      "PF-2026-0042",
      "race-event-numbers",
      new Date("2026-11-26T00:00:00.000Z"),
    );
    expect(folder).toBe("PF-2026-0042_race-event-numbers_2026-11-26_Output");
  });
});

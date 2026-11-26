import { describe, expect, it } from "vitest";
import {
  PipelineTransitionError,
  assertPipelineTransition,
  canReviewProof,
  canTransitionPipeline,
  hasPlatformPermission,
  isProductionUnlocked,
  nextProofVersion,
} from "./index";

describe("Pipeline transitions", () => {
  it("enforces valid forward and revision transitions", () => {
    expect(canTransitionPipeline("quote", "order")).toBe(true);
    expect(canTransitionPipeline("order", "artwork")).toBe(true);
    expect(canTransitionPipeline("artwork", "proof")).toBe(true);
    expect(canTransitionPipeline("proof", "artwork")).toBe(true);
    expect(canTransitionPipeline("proof", "production")).toBe(true);
    expect(canTransitionPipeline("production", "completed")).toBe(true);
  });

  it("blocks skipping proof approval straight to production or backwards from completed", () => {
    expect(canTransitionPipeline("order", "production")).toBe(false);
    expect(canTransitionPipeline("completed", "production")).toBe(false);
    expect(() => assertPipelineTransition("artwork", "production")).toThrow(
      PipelineTransitionError,
    );
  });
});

describe("Proof versioning & approval gate", () => {
  it("increments proof versions starting from v1", () => {
    expect(nextProofVersion([])).toBe(1);
    expect(nextProofVersion([{ version: 1 }, { version: 2 }])).toBe(3);
  });

  it("keeps production locked until the latest proof is approved", () => {
    expect(isProductionUnlocked([]).unlocked).toBe(false);

    expect(
      isProductionUnlocked([{ id: "p1", version: 1, status: "pending" }]).unlocked,
    ).toBe(false);

    expect(
      isProductionUnlocked([
        { id: "p1", version: 1, status: "approved" },
        { id: "p2", version: 2, status: "pending" },
      ]).unlocked,
    ).toBe(false);

    const unlocked = isProductionUnlocked([
      { id: "p1", version: 1, status: "superseded" },
      { id: "p2", version: 2, status: "approved" },
    ]);
    expect(unlocked.unlocked).toBe(true);
    expect(unlocked.approvedProofId).toBe("p2");
  });

  it("allows customer review only while a proof is pending", () => {
    expect(canReviewProof("pending")).toBe(true);
    expect(canReviewProof("approved")).toBe(false);
    expect(canReviewProof("changes_requested")).toBe(false);
  });
});

describe("Role permissions (PRD §03 & §10)", () => {
  it("grants calculator to public, proof/reorder to customer, and blocks customer from production downloads", () => {
    expect(hasPlatformPermission("public", "calculate_price")).toBe(true);
    expect(hasPlatformPermission("public", "place_order")).toBe(false);

    expect(hasPlatformPermission("customer", "review_proof")).toBe(true);
    expect(hasPlatformPermission("customer", "reorder")).toBe(true);
    expect(hasPlatformPermission("customer", "download_production_files")).toBe(false);
    expect(hasPlatformPermission("customer", "view_admin_pipeline")).toBe(false);

    expect(hasPlatformPermission("admin", "download_production_files")).toBe(true);
    expect(hasPlatformPermission("admin", "view_reports")).toBe(true);
  });
});

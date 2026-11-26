import type { PipelineStage, ProofStatus, UserRole } from "./constants";

export class PipelineTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PipelineTransitionError";
  }
}

const ALLOWED_PIPELINE_TRANSITIONS: Record<PipelineStage, readonly PipelineStage[]> = {
  quote: ["order"],
  order: ["artwork"],
  artwork: ["proof"],
  proof: ["artwork", "production"],
  production: ["completed"],
  completed: [],
};

export function canTransitionPipeline(
  from: PipelineStage,
  to: PipelineStage,
): boolean {
  return ALLOWED_PIPELINE_TRANSITIONS[from].includes(to);
}

export function assertPipelineTransition(
  from: PipelineStage,
  to: PipelineStage,
): void {
  if (!canTransitionPipeline(from, to)) {
    throw new PipelineTransitionError(
      `Invalid pipeline transition from "${from}" to "${to}".`,
    );
  }
}

export interface ProofRecordSummary {
  id: string;
  version: number;
  status: ProofStatus;
}

export function nextProofVersion(
  existingProofs: readonly Pick<ProofRecordSummary, "version">[],
): number {
  if (existingProofs.length === 0) return 1;
  return Math.max(...existingProofs.map((p) => p.version)) + 1;
}

export function canReviewProof(status: ProofStatus): boolean {
  return status === "pending";
}

export interface ProductionGateResult {
  unlocked: boolean;
  approvedProofId: string | null;
  reason?: string;
}

export function isProductionUnlocked(
  proofs: readonly ProofRecordSummary[],
): ProductionGateResult {
  if (proofs.length === 0) {
    return {
      unlocked: false,
      approvedProofId: null,
      reason: "No proof has been generated for this item.",
    };
  }

  const sorted = [...proofs].sort((a, b) => b.version - a.version);
  const latest = sorted[0];
  if (!latest) {
    return {
      unlocked: false,
      approvedProofId: null,
      reason: "No proof found.",
    };
  }

  if (latest.status !== "approved") {
    return {
      unlocked: false,
      approvedProofId: null,
      reason: `Latest proof v${latest.version} is "${latest.status}", not "approved".`,
    };
  }

  return {
    unlocked: true,
    approvedProofId: latest.id,
  };
}

export type PlatformPermission =
  | "view_catalog"
  | "calculate_price"
  | "save_design"
  | "place_order"
  | "review_proof"
  | "reorder"
  | "view_admin_pipeline"
  | "download_production_files"
  | "manage_products"
  | "view_reports";

const ROLE_PERMISSIONS: Record<UserRole, readonly PlatformPermission[]> = {
  public: ["view_catalog", "calculate_price"],
  customer: [
    "view_catalog",
    "calculate_price",
    "save_design",
    "place_order",
    "review_proof",
    "reorder",
  ],
  admin: [
    "view_catalog",
    "calculate_price",
    "save_design",
    "place_order",
    "review_proof",
    "reorder",
    "view_admin_pipeline",
    "download_production_files",
    "manage_products",
    "view_reports",
  ],
};

export function hasPlatformPermission(
  role: UserRole,
  permission: PlatformPermission,
): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

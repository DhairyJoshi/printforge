export const USER_ROLES = ["public", "customer", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ORG_ROLES = ["owner", "buyer", "viewer"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const DIVISION_SLUGS = [
  "labels-stickers",
  "race-event-numbers",
  "mtb-boards",
  "stamps",
  "trophies",
  "laser-cut-work",
] as const;
export type DivisionSlug = (typeof DIVISION_SLUGS)[number];

export interface DivisionMeta {
  slug: DivisionSlug;
  name: string;
  tagline: string;
  sortOrder: number;
}

export const DIVISIONS: readonly DivisionMeta[] = [
  {
    slug: "labels-stickers",
    name: "Labels & Stickers",
    tagline: "Die-cut vinyl, roll labels & weatherproof industrial decals.",
    sortOrder: 1,
  },
  {
    slug: "race-event-numbers",
    name: "Race & Event Numbers",
    tagline: "Variable-data bib runs with automated CSV merge & fitting.",
    sortOrder: 2,
  },
  {
    slug: "mtb-boards",
    name: "MTB Boards",
    tagline: "High-impact handlebar number plates built for muddy trails.",
    sortOrder: 3,
  },
  {
    slug: "stamps",
    name: "Stamps",
    tagline: "Precision laser-engraved rubber & self-inking workshop stamps.",
    sortOrder: 4,
  },
  {
    slug: "trophies",
    name: "Trophies",
    tagline: "Custom engraved acrylic, timber & metal event awards.",
    sortOrder: 5,
  },
  {
    slug: "laser-cut-work",
    name: "Laser-Cut Work",
    tagline: "1:1 vector-accurate panels, stencils, tags & custom fabrication.",
    sortOrder: 6,
  },
] as const;

export const PIPELINE_STAGES = [
  "quote",
  "order",
  "artwork",
  "proof",
  "production",
  "completed",
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const PROOF_STATUSES = [
  "pending",
  "changes_requested",
  "approved",
  "superseded",
] as const;
export type ProofStatus = (typeof PROOF_STATUSES)[number];

export const PRINT_JOB_STATUSES = [
  "locked",
  "queued",
  "processing",
  "completed",
  "failed",
] as const;
export type PrintJobStatus = (typeof PRINT_JOB_STATUSES)[number];

export const OUTPUT_PROFILES = [
  "raster_print",
  "vector_cut",
  "hybrid_bleed",
] as const;
export type OutputProfile = (typeof OUTPUT_PROFILES)[number];

export const STORE_DEFAULTS = {
  currency: "INR",
  currencySymbol: "₹",
  locale: "en-IN",
  taxLabel: "GST",
  taxRate: 0.18,
} as const;

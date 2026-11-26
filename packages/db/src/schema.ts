import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["public", "customer", "admin"]);
export const orgRoleEnum = pgEnum("org_role", ["owner", "buyer", "viewer"]);
export const pipelineStatusEnum = pgEnum("pipeline_status", [
  "quote",
  "order",
  "artwork",
  "proof",
  "production",
  "completed",
]);
export const proofStatusEnum = pgEnum("proof_status", [
  "pending",
  "changes_requested",
  "approved",
  "superseded",
]);
export const printJobStatusEnum = pgEnum("print_job_status", [
  "locked",
  "queued",
  "processing",
  "completed",
  "failed",
]);
export const outputProfileEnum = pgEnum("output_profile", [
  "raster_print",
  "vector_cut",
  "hybrid_bleed",
]);

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  fullName: text("full_name"),
  phone: text("phone"),
  role: userRoleEnum("role").notNull().default("customer"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  billingEmail: text("billing_email").notNull(),
  gstin: text("gstin"),
  xeroContactId: text("xero_contact_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const organizationMembers = pgTable(
  "organization_members",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    orgRole: orgRoleEnum("org_role").notNull().default("owner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.userId] })],
);

export const divisions = pgTable("divisions", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  tagline: text("tagline").notNull(),
  description: text("description"),
  heroImageUrl: text("hero_image_url"),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const products = pgTable("products", {
  id: uuid("id").defaultRandom().primaryKey(),
  divisionId: uuid("division_id")
    .notNull()
    .references(() => divisions.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  summary: text("summary").notNull(),
  outputProfile: outputProfileEnum("output_profile").notNull().default("raster_print"),
  printSpecJson: jsonb("print_spec_json").$type<Record<string, unknown>>().notNull(),
  pricingRulesJson: jsonb("pricing_rules_json").$type<Record<string, unknown>>().notNull(),
  taxRateOverride: numeric("tax_rate_override", { precision: 5, scale: 4 }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const productTemplates = pgTable("product_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  previewImageUrl: text("preview_image_url"),
  printZonesJson: jsonb("print_zones_json").$type<unknown[]>().notNull(),
  placeholdersJson: jsonb("placeholders_json").$type<unknown[]>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const galleryItems = pgTable("gallery_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  divisionId: uuid("division_id")
    .notNull()
    .references(() => divisions.id, { onDelete: "cascade" }),
  productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  specsSummary: text("specs_summary").notNull(),
  imageUrl: text("image_url").notNull(),
  isPublished: boolean("is_published").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const savedDesigns = pgTable("saved_designs", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  templateId: uuid("template_id").references(() => productTemplates.id, {
    onDelete: "set null",
  }),
  name: text("name").notNull(),
  configJson: jsonb("config_json").$type<Record<string, unknown>>().notNull(),
  canvasStateJson: jsonb("canvas_state_json").$type<Record<string, unknown>>(),
  uploadedAssetPath: text("uploaded_asset_path"),
  previewImagePath: text("preview_image_path"),
  preflightStatus: text("preflight_status").notNull().default("ready"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const orders = pgTable("orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderNumber: text("order_number").notNull().unique(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "restrict" }),
  pipelineStatus: pipelineStatusEnum("pipeline_status").notNull().default("quote"),
  currency: text("currency").notNull().default("INR"),
  taxLabel: text("tax_label").notNull().default("GST"),
  taxRate: numeric("tax_rate", { precision: 5, scale: 4 }).notNull().default("0.1800"),
  subtotalExTaxPaise: integer("subtotal_ex_tax_paise").notNull(),
  discountTotalPaise: integer("discount_total_paise").notNull().default(0),
  taxAmountPaise: integer("tax_amount_paise").notNull(),
  totalIncTaxPaise: integer("total_inc_tax_paise").notNull(),
  stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  xeroInvoicePayloadJson: jsonb("xero_invoice_payload_json").$type<Record<string, unknown>>(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const orderItems = pgTable("order_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  savedDesignId: uuid("saved_design_id").references(() => savedDesigns.id, {
    onDelete: "set null",
  }),
  configSnapshotJson: jsonb("config_snapshot_json").$type<Record<string, unknown>>().notNull(),
  designSnapshotJson: jsonb("design_snapshot_json").$type<Record<string, unknown>>(),
  uploadedAssetPath: text("uploaded_asset_path"),
  csvUploadPath: text("csv_upload_path"),
  csvRowCount: integer("csv_row_count").notNull().default(0),
  quantity: integer("quantity").notNull(),
  unitPriceExTaxPaise: integer("unit_price_ex_tax_paise").notNull(),
  volumeDiscountPct: numeric("volume_discount_pct", { precision: 5, scale: 2 })
    .notNull()
    .default("0.00"),
  lineTotalExTaxPaise: integer("line_total_ex_tax_paise").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const proofs = pgTable("proofs", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderItemId: uuid("order_item_id")
    .notNull()
    .references(() => orderItems.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  previewAssetPath: text("preview_asset_path").notNull(),
  status: proofStatusEnum("status").notNull().default("pending"),
  customerNotes: text("customer_notes"),
  approvedBy: uuid("approved_by").references(() => profiles.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const printJobs = pgTable("print_jobs", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderItemId: uuid("order_item_id")
    .notNull()
    .references(() => orderItems.id, { onDelete: "cascade" }),
  proofId: uuid("proof_id").references(() => proofs.id, { onDelete: "set null" }),
  status: printJobStatusEnum("status").notNull().default("locked"),
  outputDirName: text("output_dir_name").notNull(),
  manifestJson: jsonb("manifest_json").$type<Record<string, unknown>>(),
  totalRows: integer("total_rows").notNull().default(1),
  processedRows: integer("processed_rows").notNull().default(0),
  errorMessage: text("error_message"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const orderEvents = pgTable("order_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => profiles.id, { onDelete: "set null" }),
  eventType: text("event_type").notNull(),
  payloadJson: jsonb("payload_json").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

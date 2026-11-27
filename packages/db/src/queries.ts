import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "./client";
import {
  divisions,
  galleryItems,
  orderEvents,
  orderItems,
  orders,
  organizationMembers,
  organizations,
  printJobs,
  productTemplates,
  products,
  profiles,
  proofs,
  savedDesigns,
} from "./schema";

export async function fetchActiveCatalogRows() {
  const db = getDb();
  const [divisionRows, productRows, templateRows, galleryRows] = await Promise.all([
    db
      .select()
      .from(divisions)
      .where(eq(divisions.isActive, true))
      .orderBy(asc(divisions.sortOrder)),
    db
      .select()
      .from(products)
      .where(eq(products.isActive, true))
      .orderBy(asc(products.name)),
    db
      .select()
      .from(productTemplates)
      .where(eq(productTemplates.isActive, true))
      .orderBy(asc(productTemplates.name)),
    db
      .select()
      .from(galleryItems)
      .where(eq(galleryItems.isPublished, true))
      .orderBy(asc(galleryItems.sortOrder)),
  ]);

  return { divisionRows, productRows, templateRows, galleryRows };
}

export interface UserWorkspaceContext {
  userId: string;
  email: string;
  fullName: string | null;
  role: "public" | "customer" | "admin";
  orgId: string;
  orgName: string;
}

export async function ensureProfileAndWorkspace(input: {
  userId: string;
  email: string;
  fullName?: string | null;
}): Promise<UserWorkspaceContext> {
  const db = getDb();
  const displayName =
    input.fullName?.trim() || input.email.split("@")[0] || "PrintForge User";

  await db
    .insert(profiles)
    .values({
      id: input.userId,
      email: input.email,
      fullName: displayName,
      role: "customer",
    })
    .onConflictDoNothing();

  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, input.userId))
    .limit(1);

  const existingMembership = await db
    .select({
      orgId: organizations.id,
      orgName: organizations.name,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizationMembers.orgId, organizations.id))
    .where(eq(organizationMembers.userId, input.userId))
    .limit(1);

  if (existingMembership[0]) {
    return {
      userId: input.userId,
      email: profile?.email ?? input.email,
      fullName: profile?.fullName ?? displayName,
      role: profile?.role ?? "customer",
      orgId: existingMembership[0].orgId,
      orgName: existingMembership[0].orgName,
    };
  }

  const [newOrg] = await db
    .insert(organizations)
    .values({
      name: `${displayName} Workspace`,
      billingEmail: input.email,
    })
    .returning({ id: organizations.id, name: organizations.name });

  if (!newOrg) {
    throw new Error("Failed to provision customer workspace.");
  }

  await db
    .insert(organizationMembers)
    .values({
      orgId: newOrg.id,
      userId: input.userId,
      orgRole: "owner",
    })
    .onConflictDoNothing();

  return {
    userId: input.userId,
    email: profile?.email ?? input.email,
    fullName: profile?.fullName ?? displayName,
    role: profile?.role ?? "customer",
    orgId: newOrg.id,
    orgName: newOrg.name,
  };
}

export async function listSavedDesignsForOrg(orgId: string) {
  const db = getDb();
  return db
    .select({
      id: savedDesigns.id,
      name: savedDesigns.name,
      productId: savedDesigns.productId,
      productSlug: products.slug,
      productName: products.name,
      templateId: savedDesigns.templateId,
      configJson: savedDesigns.configJson,
      canvasStateJson: savedDesigns.canvasStateJson,
      uploadedAssetPath: savedDesigns.uploadedAssetPath,
      previewImagePath: savedDesigns.previewImagePath,
      preflightStatus: savedDesigns.preflightStatus,
      createdAt: savedDesigns.createdAt,
      updatedAt: savedDesigns.updatedAt,
    })
    .from(savedDesigns)
    .innerJoin(products, eq(savedDesigns.productId, products.id))
    .where(eq(savedDesigns.orgId, orgId))
    .orderBy(desc(savedDesigns.updatedAt));
}

export async function getSavedDesignById(id: string, orgId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(savedDesigns)
    .where(and(eq(savedDesigns.id, id), eq(savedDesigns.orgId, orgId)))
    .limit(1);
  return row ?? null;
}

export async function createSavedDesign(input: {
  orgId: string;
  userId: string;
  productId: string;
  templateId?: string | null;
  name: string;
  configJson: Record<string, unknown>;
  canvasStateJson?: Record<string, unknown> | null;
  uploadedAssetPath?: string | null;
  previewImagePath?: string | null;
  preflightStatus?: string;
}) {
  const db = getDb();
  const [inserted] = await db
    .insert(savedDesigns)
    .values({
      orgId: input.orgId,
      userId: input.userId,
      productId: input.productId,
      templateId: input.templateId ?? null,
      name: input.name,
      configJson: input.configJson,
      canvasStateJson: input.canvasStateJson ?? null,
      uploadedAssetPath: input.uploadedAssetPath ?? null,
      previewImagePath: input.previewImagePath ?? null,
      preflightStatus: input.preflightStatus ?? "ready",
    })
    .returning();
  return inserted;
}

export async function updateSavedDesign(input: {
  id: string;
  orgId: string;
  productId: string;
  templateId?: string | null;
  name: string;
  configJson: Record<string, unknown>;
  canvasStateJson?: Record<string, unknown> | null;
  uploadedAssetPath?: string | null;
  previewImagePath?: string | null;
  preflightStatus?: string;
}) {
  const db = getDb();
  const [updated] = await db
    .update(savedDesigns)
    .set({
      productId: input.productId,
      templateId: input.templateId ?? null,
      name: input.name,
      configJson: input.configJson,
      canvasStateJson: input.canvasStateJson ?? null,
      uploadedAssetPath: input.uploadedAssetPath ?? null,
      ...(input.previewImagePath ? { previewImagePath: input.previewImagePath } : {}),
      preflightStatus: input.preflightStatus ?? "ready",
      updatedAt: new Date(),
    })
    .where(and(eq(savedDesigns.id, input.id), eq(savedDesigns.orgId, input.orgId)))
    .returning();
  return updated ?? null;
}

export async function deleteSavedDesignForOrg(id: string, orgId: string) {
  const db = getDb();
  const [deleted] = await db
    .delete(savedDesigns)
    .where(and(eq(savedDesigns.id, id), eq(savedDesigns.orgId, orgId)))
    .returning({
      id: savedDesigns.id,
      name: savedDesigns.name,
      previewImagePath: savedDesigns.previewImagePath,
    });
  return deleted ?? null;
}

export function generateOrderNumber(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const suffix = String(Math.floor(100000 + Math.random() * 900000));
  return `PF-${year}-${suffix}`;
}

export interface CreateQuoteOrderInput {
  orgId: string;
  userId: string;
  productId: string;
  productSlug: string;
  savedDesignId?: string | null;
  currency: string;
  taxLabel: string;
  taxRate: number;
  subtotalExTaxPaise: number;
  discountTotalPaise: number;
  taxAmountPaise: number;
  totalIncTaxPaise: number;
  quantity: number;
  unitPriceExTaxPaise: number;
  volumeDiscountPct: number;
  configSnapshotJson: Record<string, unknown>;
  designSnapshotJson?: Record<string, unknown> | null;
  uploadedAssetPath?: string | null;
  csvUploadPath?: string | null;
  csvRowCount?: number;
  previewAssetPath?: string | null;
  xeroInvoicePayloadJson: Record<string, unknown>;
}

export async function createQuoteOrder(input: CreateQuoteOrderInput) {
  const db = getDb();
  const orderNumber = generateOrderNumber();

  return db.transaction(async (tx) => {
    const [order] = await tx
      .insert(orders)
      .values({
        orderNumber,
        orgId: input.orgId,
        userId: input.userId,
        pipelineStatus: "quote",
        currency: input.currency,
        taxLabel: input.taxLabel,
        taxRate: input.taxRate.toFixed(4),
        subtotalExTaxPaise: input.subtotalExTaxPaise,
        discountTotalPaise: input.discountTotalPaise,
        taxAmountPaise: input.taxAmountPaise,
        totalIncTaxPaise: input.totalIncTaxPaise,
        xeroInvoicePayloadJson: input.xeroInvoicePayloadJson,
      })
      .returning();

    if (!order) {
      throw new Error("Failed to insert quote order.");
    }

    const [item] = await tx
      .insert(orderItems)
      .values({
        orderId: order.id,
        productId: input.productId,
        savedDesignId: input.savedDesignId ?? null,
        configSnapshotJson: input.configSnapshotJson,
        designSnapshotJson: input.designSnapshotJson ?? null,
        uploadedAssetPath: input.uploadedAssetPath ?? null,
        csvUploadPath: input.csvUploadPath ?? null,
        csvRowCount: input.csvRowCount ?? 0,
        quantity: input.quantity,
        unitPriceExTaxPaise: input.unitPriceExTaxPaise,
        volumeDiscountPct: input.volumeDiscountPct.toFixed(2),
        lineTotalExTaxPaise: input.subtotalExTaxPaise,
      })
      .returning();

    await tx.insert(orderEvents).values({
      orderId: order.id,
      actorId: input.userId,
      eventType: "quote_created",
      payloadJson: {
        orderNumber,
        productSlug: input.productSlug,
        quantity: input.quantity,
        previewAssetPath: input.previewAssetPath ?? null,
      },
    });

    return { order, orderItem: item };
  });
}

export async function attachStripeCheckoutSession(
  orderId: string,
  sessionId: string,
) {
  const db = getDb();
  await db
    .update(orders)
    .set({
      stripeCheckoutSessionId: sessionId,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, orderId));
}

export async function capturePaidOrderFromStripe(input: {
  orderId: string;
  stripeSessionId: string;
  stripePaymentIntentId: string | null;
  outputDirNameBuilder: (orderNumber: string, productSlug: string, paidAt: Date) => string;
  xeroStatusAuthorisedUpdater?: (
    existingPayload: Record<string, unknown> | null,
  ) => Record<string, unknown> | null;
}) {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [existingOrder] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .limit(1);

    if (!existingOrder) {
      return { found: false as const, alreadyCaptured: false as const };
    }

    if (existingOrder.paidAt) {
      return {
        found: true as const,
        alreadyCaptured: true as const,
        order: existingOrder,
      };
    }

    const paidAt = new Date();
    const updatedXero = input.xeroStatusAuthorisedUpdater
      ? input.xeroStatusAuthorisedUpdater(existingOrder.xeroInvoicePayloadJson)
      : existingOrder.xeroInvoicePayloadJson;

    const [updatedOrder] = await tx
      .update(orders)
      .set({
        pipelineStatus: "proof",
        stripeCheckoutSessionId: input.stripeSessionId,
        stripePaymentIntentId: input.stripePaymentIntentId,
        paidAt,
        xeroInvoicePayloadJson: updatedXero,
        updatedAt: paidAt,
      })
      .where(eq(orders.id, existingOrder.id))
      .returning();

    const items = await tx
      .select({
        id: orderItems.id,
        productId: orderItems.productId,
        productSlug: products.slug,
        productName: products.name,
        quantity: orderItems.quantity,
        uploadedAssetPath: orderItems.uploadedAssetPath,
        savedDesignId: orderItems.savedDesignId,
        csvRowCount: orderItems.csvRowCount,
      })
      .from(orderItems)
      .innerJoin(products, eq(orderItems.productId, products.id))
      .where(eq(orderItems.orderId, existingOrder.id));

    const [customerProfile] = await tx
      .select({ email: profiles.email, fullName: profiles.fullName })
      .from(profiles)
      .where(eq(profiles.id, existingOrder.userId))
      .limit(1);

    for (const item of items) {
      let previewPath = item.uploadedAssetPath ?? `pending-proof/${existingOrder.orderNumber}/v1.png`;
      if (item.savedDesignId) {
        const [designRow] = await tx
          .select({ previewImagePath: savedDesigns.previewImagePath })
          .from(savedDesigns)
          .where(eq(savedDesigns.id, item.savedDesignId))
          .limit(1);
        if (designRow?.previewImagePath) {
          previewPath = designRow.previewImagePath;
        }
      }

      const [proof] = await tx
        .insert(proofs)
        .values({
          orderItemId: item.id,
          version: 1,
          previewAssetPath: previewPath,
          status: "pending",
        })
        .returning({ id: proofs.id });

      await tx.insert(printJobs).values({
        orderItemId: item.id,
        proofId: proof?.id ?? null,
        status: "locked",
        outputDirName: input.outputDirNameBuilder(
          existingOrder.orderNumber,
          item.productSlug,
          paidAt,
        ),
        totalRows: Math.max(1, item.csvRowCount || 1),
        processedRows: 0,
      });
    }

    await tx.insert(orderEvents).values([
      {
        orderId: existingOrder.id,
        actorId: existingOrder.userId,
        eventType: "payment_captured",
        payloadJson: {
          stripeSessionId: input.stripeSessionId,
          stripePaymentIntentId: input.stripePaymentIntentId,
          totalIncTaxPaise: existingOrder.totalIncTaxPaise,
        },
      },
      {
        orderId: existingOrder.id,
        actorId: existingOrder.userId,
        eventType: "proof_v1_created",
        payloadJson: { version: 1 },
      },
    ]);

    return {
      found: true as const,
      alreadyCaptured: false as const,
      order: updatedOrder ?? existingOrder,
      items,
      customer: customerProfile ?? null,
    };
  });
}

export async function getOrderByStripeSessionForOrg(
  sessionId: string,
  orgId: string,
) {
  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.stripeCheckoutSessionId, sessionId), eq(orders.orgId, orgId)))
    .limit(1);

  if (!order) return null;

  const items = await db
    .select({
      id: orderItems.id,
      productName: products.name,
      quantity: orderItems.quantity,
      lineTotalExTaxPaise: orderItems.lineTotalExTaxPaise,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.orderId, order.id));

  return { order, items };
}

export async function approveProofForOrg(input: {
  proofId: string;
  orgId: string;
  userId: string;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        proofId: proofs.id,
        version: proofs.version,
        status: proofs.status,
        orderItemId: orderItems.id,
        orderId: orders.id,
        orderNumber: orders.orderNumber,
        orgId: orders.orgId,
        customerEmail: profiles.email,
      })
      .from(proofs)
      .innerJoin(orderItems, eq(proofs.orderItemId, orderItems.id))
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .innerJoin(profiles, eq(orders.userId, profiles.id))
      .where(and(eq(proofs.id, input.proofId), eq(orders.orgId, input.orgId)))
      .limit(1);

    if (!row) {
      return { found: false as const };
    }
    if (row.status !== "pending") {
      return {
        found: true as const,
        invalidStatus: row.status,
      };
    }

    const now = new Date();
    const [updatedProof] = await tx
      .update(proofs)
      .set({
        status: "approved",
        approvedBy: input.userId,
        approvedAt: now,
      })
      .where(eq(proofs.id, row.proofId))
      .returning();

    await tx
      .update(orders)
      .set({ pipelineStatus: "production", updatedAt: now })
      .where(eq(orders.id, row.orderId));

    await tx
      .update(printJobs)
      .set({ status: "queued", proofId: row.proofId })
      .where(eq(printJobs.orderItemId, row.orderItemId));

    await tx.insert(orderEvents).values({
      orderId: row.orderId,
      actorId: input.userId,
      eventType: "proof_approved",
      payloadJson: {
        proofId: row.proofId,
        version: row.version,
        approvedAt: now.toISOString(),
      },
    });

    return {
      found: true as const,
      invalidStatus: null,
      proof: updatedProof,
      orderId: row.orderId,
      orderNumber: row.orderNumber,
      orderItemId: row.orderItemId,
      customerEmail: row.customerEmail,
    };
  });
}

export async function requestProofChangesForOrg(input: {
  proofId: string;
  orgId: string;
  userId: string;
  notes: string;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        proofId: proofs.id,
        version: proofs.version,
        status: proofs.status,
        orderItemId: orderItems.id,
        orderId: orders.id,
        orderNumber: orders.orderNumber,
        customerEmail: profiles.email,
      })
      .from(proofs)
      .innerJoin(orderItems, eq(proofs.orderItemId, orderItems.id))
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .innerJoin(profiles, eq(orders.userId, profiles.id))
      .where(and(eq(proofs.id, input.proofId), eq(orders.orgId, input.orgId)))
      .limit(1);

    if (!row) {
      return { found: false as const };
    }
    if (row.status !== "pending") {
      return {
        found: true as const,
        invalidStatus: row.status,
      };
    }

    const now = new Date();
    const [updatedProof] = await tx
      .update(proofs)
      .set({
        status: "changes_requested",
        customerNotes: input.notes,
      })
      .where(eq(proofs.id, row.proofId))
      .returning();

    await tx
      .update(orders)
      .set({ pipelineStatus: "artwork", updatedAt: now })
      .where(eq(orders.id, row.orderId));

    await tx.insert(orderEvents).values({
      orderId: row.orderId,
      actorId: input.userId,
      eventType: "proof_changes_requested",
      payloadJson: {
        proofId: row.proofId,
        version: row.version,
        notes: input.notes,
      },
    });

    return {
      found: true as const,
      invalidStatus: null,
      proof: updatedProof,
      orderId: row.orderId,
      orderNumber: row.orderNumber,
      customerEmail: row.customerEmail,
    };
  });
}

export async function createNextProofVersion(input: {
  orderId: string;
  orderItemId: string;
  actorId: string;
  previewAssetPath: string;
  nextVersion: number;
  designSnapshotJson?: Record<string, unknown> | null;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .update(proofs)
      .set({ status: "superseded" })
      .where(eq(proofs.orderItemId, input.orderItemId));

    const [created] = await tx
      .insert(proofs)
      .values({
        orderItemId: input.orderItemId,
        version: input.nextVersion,
        previewAssetPath: input.previewAssetPath,
        status: "pending",
      })
      .returning();

    if (input.designSnapshotJson) {
      await tx
        .update(orderItems)
        .set({ designSnapshotJson: input.designSnapshotJson })
        .where(eq(orderItems.id, input.orderItemId));
    }

    await tx
      .update(orders)
      .set({ pipelineStatus: "proof", updatedAt: now })
      .where(eq(orders.id, input.orderId));

    await tx
      .update(printJobs)
      .set({ status: "locked", proofId: created?.id ?? null })
      .where(eq(printJobs.orderItemId, input.orderItemId));

    await tx.insert(orderEvents).values({
      orderId: input.orderId,
      actorId: input.actorId,
      eventType: "proof_version_created",
      payloadJson: {
        proofId: created?.id,
        version: input.nextVersion,
        previewAssetPath: input.previewAssetPath,
      },
    });

    return created;
  });
}

export async function getOrderItemProductionContext(orderItemId: string) {
  const db = getDb();
  const [item] = await db
    .select({
      orderItemId: orderItems.id,
      orderId: orders.id,
      orderNumber: orders.orderNumber,
      pipelineStatus: orders.pipelineStatus,
      productId: products.id,
      productSlug: products.slug,
      productName: products.name,
      printSpecJson: products.printSpecJson,
      configSnapshotJson: orderItems.configSnapshotJson,
      designSnapshotJson: orderItems.designSnapshotJson,
      uploadedAssetPath: orderItems.uploadedAssetPath,
      csvUploadPath: orderItems.csvUploadPath,
      csvRowCount: orderItems.csvRowCount,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.id, orderItemId))
    .limit(1);

  if (!item) return null;

  const [itemProofs, itemJobs] = await Promise.all([
    db
      .select()
      .from(proofs)
      .where(eq(proofs.orderItemId, orderItemId))
      .orderBy(desc(proofs.version)),
    db
      .select()
      .from(printJobs)
      .where(eq(printJobs.orderItemId, orderItemId))
      .limit(1),
  ]);

  return {
    item,
    proofs: itemProofs,
    printJob: itemJobs[0] ?? null,
  };
}

export async function updatePrintJobStatus(input: {
  printJobId: string;
  orderId: string;
  actorId: string;
  status: "locked" | "queued" | "processing" | "completed" | "failed";
  outputDirName?: string;
  manifestJson?: Record<string, unknown> | null;
  totalRows?: number;
  processedRows?: number;
  errorMessage?: string | null;
}) {
  const db = getDb();
  const now = new Date();
  const [updated] = await db
    .update(printJobs)
    .set({
      status: input.status,
      ...(input.outputDirName ? { outputDirName: input.outputDirName } : {}),
      ...(input.manifestJson !== undefined
        ? { manifestJson: input.manifestJson }
        : {}),
      ...(input.totalRows !== undefined ? { totalRows: input.totalRows } : {}),
      ...(input.processedRows !== undefined
        ? { processedRows: input.processedRows }
        : {}),
      errorMessage: input.errorMessage ?? null,
      completedAt: input.status === "completed" ? now : null,
    })
    .where(eq(printJobs.id, input.printJobId))
    .returning();

  await db.insert(orderEvents).values({
    orderId: input.orderId,
    actorId: input.actorId,
    eventType: `print_job_${input.status}`,
    payloadJson: {
      printJobId: input.printJobId,
      processedRows: input.processedRows,
      errorMessage: input.errorMessage ?? null,
    },
  });

  return updated;
}

export async function getCustomerDashboardData(orgId: string, userId: string) {
  const db = getDb();
  const [profileRows, orgRows, orgOrders, designs] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.id, userId)).limit(1),
    db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1),
    db
      .select()
      .from(orders)
      .where(eq(orders.orgId, orgId))
      .orderBy(desc(orders.createdAt)),
    listSavedDesignsForOrg(orgId),
  ]);

  const orderIds = orgOrders.map((o) => o.id);
  const items =
    orderIds.length > 0
      ? await db
          .select({
            id: orderItems.id,
            orderId: orderItems.orderId,
            productId: orderItems.productId,
            productSlug: products.slug,
            productName: products.name,
            quantity: orderItems.quantity,
            configSnapshotJson: orderItems.configSnapshotJson,
            lineTotalExTaxPaise: orderItems.lineTotalExTaxPaise,
            csvRowCount: orderItems.csvRowCount,
          })
          .from(orderItems)
          .innerJoin(products, eq(orderItems.productId, products.id))
          .where(inArray(orderItems.orderId, orderIds))
      : [];

  const itemIds = items.map((i) => i.id);
  const itemProofs =
    itemIds.length > 0
      ? await db
          .select({
            id: proofs.id,
            orderItemId: proofs.orderItemId,
            version: proofs.version,
            status: proofs.status,
            customerNotes: proofs.customerNotes,
            approvedAt: proofs.approvedAt,
            createdAt: proofs.createdAt,
          })
          .from(proofs)
          .where(inArray(proofs.orderItemId, itemIds))
          .orderBy(desc(proofs.version))
      : [];

  return {
    profile: profileRows[0] ?? null,
    organization: orgRows[0] ?? null,
    orders: orgOrders.map((order) => {
      const orderLineItems = items
        .filter((i) => i.orderId === order.id)
        .map((i) => ({
          ...i,
          proofs: itemProofs.filter((p) => p.orderItemId === i.id),
        }));
      return {
        ...order,
        items: orderLineItems,
      };
    }),
    savedDesigns: designs,
  };
}

export async function updateProfileAndWorkspace(input: {
  userId: string;
  orgId: string;
  fullName: string;
  phone?: string | null;
  orgName: string;
  gstin?: string | null;
}) {
  const db = getDb();
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(profiles)
      .set({
        fullName: input.fullName,
        phone: input.phone ?? null,
        updatedAt: now,
      })
      .where(eq(profiles.id, input.userId));

    await tx
      .update(organizations)
      .set({
        name: input.orgName,
        gstin: input.gstin ?? null,
      })
      .where(eq(organizations.id, input.orgId));
  });
}

export async function getOrderInvoiceForOrg(orderId: string, orgId: string) {
  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.orgId, orgId)))
    .limit(1);

  if (!order) return null;

  const [orgRows, profileRows, items] = await Promise.all([
    db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1),
    db.select().from(profiles).where(eq(profiles.id, order.userId)).limit(1),
    db
      .select({
        id: orderItems.id,
        productName: products.name,
        configSnapshotJson: orderItems.configSnapshotJson,
        quantity: orderItems.quantity,
        unitPriceExTaxPaise: orderItems.unitPriceExTaxPaise,
        volumeDiscountPct: orderItems.volumeDiscountPct,
        lineTotalExTaxPaise: orderItems.lineTotalExTaxPaise,
      })
      .from(orderItems)
      .innerJoin(products, eq(orderItems.productId, products.id))
      .where(eq(orderItems.orderId, order.id)),
  ]);

  return {
    order,
    organization: orgRows[0] ?? null,
    customer: profileRows[0] ?? null,
    items,
  };
}

export async function getReorderPayloadForOrg(orderId: string, orgId: string) {
  const db = getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.orgId, orgId)))
    .limit(1);

  if (!order) return null;

  const [item] = await db
    .select({
      orderItemId: orderItems.id,
      productId: orderItems.productId,
      productSlug: products.slug,
      savedDesignId: orderItems.savedDesignId,
      configSnapshotJson: orderItems.configSnapshotJson,
      designSnapshotJson: orderItems.designSnapshotJson,
      uploadedAssetPath: orderItems.uploadedAssetPath,
      csvUploadPath: orderItems.csvUploadPath,
      csvRowCount: orderItems.csvRowCount,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.orderId, order.id))
    .limit(1);

  if (!item) return null;

  return { order, item };
}

export async function listAdminJobs() {
  const db = getDb();
  const [allOrders, allItems, allProofs, allJobs] = await Promise.all([
    db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        pipelineStatus: orders.pipelineStatus,
        currency: orders.currency,
        taxLabel: orders.taxLabel,
        subtotalExTaxPaise: orders.subtotalExTaxPaise,
        taxAmountPaise: orders.taxAmountPaise,
        totalIncTaxPaise: orders.totalIncTaxPaise,
        paidAt: orders.paidAt,
        archivedAt: orders.archivedAt,
        createdAt: orders.createdAt,
        customerEmail: profiles.email,
        customerName: profiles.fullName,
        orgName: organizations.name,
      })
      .from(orders)
      .innerJoin(profiles, eq(orders.userId, profiles.id))
      .innerJoin(organizations, eq(orders.orgId, organizations.id))
      .orderBy(desc(orders.createdAt)),
    db
      .select({
        id: orderItems.id,
        orderId: orderItems.orderId,
        productId: orderItems.productId,
        productSlug: products.slug,
        productName: products.name,
        divisionSlug: divisions.slug,
        divisionName: divisions.name,
        quantity: orderItems.quantity,
        csvUploadPath: orderItems.csvUploadPath,
        csvRowCount: orderItems.csvRowCount,
        configSnapshotJson: orderItems.configSnapshotJson,
      })
      .from(orderItems)
      .innerJoin(products, eq(orderItems.productId, products.id))
      .innerJoin(divisions, eq(products.divisionId, divisions.id)),
    db
      .select()
      .from(proofs)
      .orderBy(desc(proofs.version)),
    db.select().from(printJobs),
  ]);

  return allOrders.map((order) => {
    const items = allItems
      .filter((i) => i.orderId === order.id)
      .map((i) => ({
        ...i,
        proofs: allProofs.filter((p) => p.orderItemId === i.id),
        printJob: allJobs.find((j) => j.orderItemId === i.id) ?? null,
      }));
    return {
      ...order,
      items,
    };
  });
}

export async function advanceOrderPipelineAdmin(input: {
  orderId: string;
  actorId: string;
  targetStatus?: "quote" | "order" | "artwork" | "proof" | "production" | "completed";
  archive?: boolean;
}) {
  const db = getDb();
  const now = new Date();
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        pipelineStatus: orders.pipelineStatus,
        archivedAt: orders.archivedAt,
        customerEmail: profiles.email,
      })
      .from(orders)
      .innerJoin(profiles, eq(orders.userId, profiles.id))
      .where(eq(orders.id, input.orderId))
      .limit(1);

    if (!existing) return null;

    const [updated] = await tx
      .update(orders)
      .set({
        ...(input.targetStatus ? { pipelineStatus: input.targetStatus } : {}),
        ...(input.archive !== undefined
          ? { archivedAt: input.archive ? now : null }
          : {}),
        updatedAt: now,
      })
      .where(eq(orders.id, existing.id))
      .returning();

    await tx.insert(orderEvents).values({
      orderId: existing.id,
      actorId: input.actorId,
      eventType: input.archive ? "order_archived" : "pipeline_stage_updated",
      payloadJson: {
        fromStatus: existing.pipelineStatus,
        toStatus: input.targetStatus ?? existing.pipelineStatus,
        archived: input.archive ?? Boolean(existing.archivedAt),
      },
    });

    return {
      order: updated,
      customerEmail: existing.customerEmail,
      orderNumber: existing.orderNumber,
    };
  });
}

export async function listAdminUsers() {
  const db = getDb();
  return db
    .select({
      id: profiles.id,
      email: profiles.email,
      fullName: profiles.fullName,
      role: profiles.role,
      createdAt: profiles.createdAt,
    })
    .from(profiles)
    .orderBy(desc(profiles.createdAt));
}

export async function updateUserRoleAdmin(
  userId: string,
  role: "customer" | "admin",
) {
  const db = getDb();
  const [updated] = await db
    .update(profiles)
    .set({ role, updatedAt: new Date() })
    .where(eq(profiles.id, userId))
    .returning();
  return updated ?? null;
}

export async function listAdminProducts() {
  const db = getDb();
  return db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      summary: products.summary,
      outputProfile: products.outputProfile,
      isActive: products.isActive,
      divisionName: divisions.name,
      divisionSlug: divisions.slug,
      pricingRulesJson: products.pricingRulesJson,
    })
    .from(products)
    .innerJoin(divisions, eq(products.divisionId, divisions.id))
    .orderBy(asc(divisions.sortOrder), asc(products.name));
}

export async function updateProductAdmin(input: {
  productId: string;
  isActive?: boolean;
  summary?: string;
}) {
  const db = getDb();
  const [updated] = await db
    .update(products)
    .set({
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.summary !== undefined ? { summary: input.summary } : {}),
      updatedAt: new Date(),
    })
    .where(eq(products.id, input.productId))
    .returning();
  return updated ?? null;
}

import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuth = vi.fn();
const mockGetProductionContext = vi.fn();
const mockUpdatePrintJobStatus = vi.fn();
const mockStorageUpload = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthenticatedWorkspace: () => mockGetAuth(),
}));

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    getOrderItemProductionContext: (...args: unknown[]) =>
      mockGetProductionContext(...args),
    updatePrintJobStatus: (...args: unknown[]) =>
      mockUpdatePrintJobStatus(...args),
    createSupabaseServiceClient: () => ({
      storage: {
        from: () => ({
          upload: (...args: unknown[]) => mockStorageUpload(...args),
        }),
      },
    }),
  };
});

import { POST } from "./route";

function buildRunUrl(orderItemId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  }
  return new URL(`/api/v1/admin/print-jobs/${orderItemId}/run`, baseUrl).toString();
}

describe("Phase 5 POST /api/v1/admin/print-jobs/[orderItemId]/run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdatePrintJobStatus.mockResolvedValue({});
    mockStorageUpload.mockResolvedValue({ error: null });
  });

  it("blocks non-admin customers with 403", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "cust-1",
      role: "customer",
      orgId: "org-1",
    });

    const res = await POST(
      new Request(buildRunUrl("item-1"), { method: "POST" }),
      { params: Promise.resolve({ orderItemId: "item-1" }) },
    );
    expect(res.status).toBe(403);
  });

  it("blocks print-file generation with 409 when proof is not approved (Approval Gate)", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "admin-1",
      role: "admin",
      orgId: "org-admin",
    });

    mockGetProductionContext.mockResolvedValue({
      item: {
        orderItemId: "item-1",
        orderId: "ord-1",
        orderNumber: "PF-2026-000101",
        productSlug: "custom-vinyl-sticker",
      },
      proofs: [{ id: "proof-1", version: 1, status: "pending" }],
      printJob: {
        id: "job-1",
        outputDirName: "PF-2026-000101_custom-vinyl-sticker_2026-11-26_Output",
      },
    });

    const res = await POST(
      new Request(buildRunUrl("item-1"), { method: "POST" }),
      { params: Promise.resolve({ orderItemId: "item-1" }) },
    );
    expect(res.status).toBe(409);
    expect(mockStorageUpload).not.toHaveBeenCalled();
  });

  it("generates and uploads PDF + 300 DPI PNG once proof is approved", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "admin-1",
      role: "admin",
      orgId: "org-admin",
    });

    mockGetProductionContext.mockResolvedValue({
      item: {
        orderItemId: "item-1",
        orderId: "ord-1",
        orderNumber: "PF-2026-000101",
        productSlug: "custom-vinyl-sticker",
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
        configSnapshotJson: {
          widthMm: 80,
          heightMm: 80,
          materialId: "matte-vinyl",
          orientation: "square",
          quantity: 50,
        },
        designSnapshotJson: {
          version: 1,
          widthMm: 80,
          heightMm: 80,
          elements: [
            {
              id: "el-1",
              kind: "text",
              zoneId: "main-print",
              xMm: 10,
              yMm: 30,
              widthMm: 60,
              heightMm: 20,
              rotationDeg: 0,
              text: "APPROVED",
            },
          ],
        },
        csvUploadPath: null,
        csvRowCount: 0,
        quantity: 50,
      },
      proofs: [{ id: "proof-1", version: 1, status: "approved" }],
      printJob: {
        id: "job-1",
        outputDirName: "PF-2026-000101_custom-vinyl-sticker_2026-11-26_Output",
      },
    });

    const res = await POST(
      new Request(buildRunUrl("item-1"), { method: "POST" }),
      { params: Promise.resolve({ orderItemId: "item-1" }) },
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.job.totalRows).toBe(1);
    expect(json.job.files).toEqual([
      "PF-2026-000101_custom-vinyl-sticker_2026-11-26_Output/PF-2026-000101_custom-vinyl-sticker_2026-11-26_Output.pdf",
      "PF-2026-000101_custom-vinyl-sticker_2026-11-26_Output/PF-2026-000101_custom-vinyl-sticker_2026-11-26_Output.png",
    ]);
    expect(mockStorageUpload).toHaveBeenCalledTimes(2);
  });
});

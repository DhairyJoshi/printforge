import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuth = vi.fn();
const mockGetProductionContext = vi.fn();
const mockCreateSignedUrl = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthenticatedWorkspace: () => mockGetAuth(),
}));

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    getOrderItemProductionContext: (...args: unknown[]) =>
      mockGetProductionContext(...args),
    createSupabaseServiceClient: () => ({
      storage: {
        from: () => ({
          createSignedUrl: (...args: unknown[]) => mockCreateSignedUrl(...args),
        }),
      },
    }),
  };
});

import { GET } from "./route";

function buildDownloadUrl(orderItemId: string, format = "pdf"): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  return new URL(
    `/api/v1/admin/print-jobs/${orderItemId}/download?format=${format}`,
    baseUrl,
  ).toString();
}

describe("Phase 6 GET /api/v1/admin/print-jobs/[orderItemId]/download", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks customers from ever accessing production files (403, PRD §10)", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "cust-1",
      orgId: "org-1",
      role: "customer",
    });

    const res = await GET(new Request(buildDownloadUrl("item-1")), {
      params: Promise.resolve({ orderItemId: "item-1" }),
    });
    expect(res.status).toBe(403);
    expect(mockCreateSignedUrl).not.toHaveBeenCalled();
  });

  it("issues a 60s signed URL from production-outputs for admin after approval & job completion", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "admin-1",
      orgId: "org-admin",
      role: "admin",
    });

    mockGetProductionContext.mockResolvedValue({
      proofs: [{ id: "proof-1", version: 1, status: "approved" }],
      printJob: {
        id: "job-1",
        status: "completed",
        manifestJson: {
          files: ["PF-2026_Output/PF-2026_Output.pdf", "PF-2026_Output/PF-2026_Output.png"],
        },
      },
    });

    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://example.supabase.co/storage/v1/object/sign/production-outputs/file.pdf?token=abc" },
      error: null,
    });

    const res = await GET(new Request(buildDownloadUrl("item-1", "pdf")), {
      params: Promise.resolve({ orderItemId: "item-1" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.storagePath).toBe("PF-2026_Output/PF-2026_Output.pdf");
    expect(json.expiresInSeconds).toBe(60);
  });
});

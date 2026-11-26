import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuth = vi.fn();
const mockApproveProof = vi.fn();
const mockSendProofEmail = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthenticatedWorkspace: () => mockGetAuth(),
}));

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    approveProofForOrg: (...args: unknown[]) => mockApproveProof(...args),
  };
});

vi.mock("@/server/notifications/email", () => ({
  sendProofStatusEmail: (...args: unknown[]) => mockSendProofEmail(...args),
}));

import { POST } from "./route";

function buildApproveUrl(proofId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  }
  return new URL(`/api/v1/proofs/${proofId}/approve`, baseUrl).toString();
}

describe("Phase 5 POST /api/v1/proofs/[id]/approve", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendProofEmail.mockResolvedValue({ sent: true });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuth.mockResolvedValue(null);
    const res = await POST(
      new Request(buildApproveUrl("proof-1"), { method: "POST" }),
      { params: Promise.resolve({ id: "proof-1" }) },
    );
    expect(res.status).toBe(401);
  });

  it("returns 409 if the proof is not pending", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "u1",
      orgId: "org-1",
      role: "customer",
    });
    mockApproveProof.mockResolvedValue({
      found: true,
      invalidStatus: "approved",
    });

    const res = await POST(
      new Request(buildApproveUrl("proof-1"), { method: "POST" }),
      { params: Promise.resolve({ id: "proof-1" }) },
    );
    expect(res.status).toBe(409);
  });

  it("unlocks production and dispatches email on pending proof approval", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "u1",
      orgId: "org-1",
      role: "customer",
    });
    mockApproveProof.mockResolvedValue({
      found: true,
      invalidStatus: null,
      proof: { id: "proof-1", version: 1, status: "approved" },
      orderNumber: "PF-2026-000101",
      customerEmail: "buyer@printforge.in",
    });

    const res = await POST(
      new Request(buildApproveUrl("proof-1"), { method: "POST" }),
      { params: Promise.resolve({ id: "proof-1" }) },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.productionUnlocked).toBe(true);
    expect(mockSendProofEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        orderNumber: "PF-2026-000101",
        status: "approved",
      }),
    );
  });
});

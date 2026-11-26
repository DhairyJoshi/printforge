import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuth = vi.fn();
const mockGetReorderPayload = vi.fn();
const mockCreateQuoteOrder = vi.fn();
const mockAttachSession = vi.fn();
const mockGetStripeClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthenticatedWorkspace: () => mockGetAuth(),
}));

vi.mock("@/server/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/stripe")>();
  return {
    ...actual,
    getStripeClient: () => mockGetStripeClient(),
  };
});

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    getReorderPayloadForOrg: (...args: unknown[]) => mockGetReorderPayload(...args),
    createQuoteOrder: (...args: unknown[]) => mockCreateQuoteOrder(...args),
    attachStripeCheckoutSession: (...args: unknown[]) => mockAttachSession(...args),
  };
});

import { POST } from "./route";

function buildReorderUrl(orderId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  return new URL(`/api/v1/orders/${orderId}/reorder`, baseUrl).toString();
}

describe("Phase 6 POST /api/v1/orders/[id]/reorder", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    vi.clearAllMocks();
  });

  it("creates a fresh quote order and Stripe Checkout session from past order snapshot", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "u1",
      orgId: "org-1",
      orgName: "Trail Club",
      fullName: "Aarav",
      email: "buyer@printforge.in",
      role: "customer",
    });

    mockGetReorderPayload.mockResolvedValue({
      order: { id: "ord-old" },
      item: {
        orderItemId: "item-old",
        productId: "prod-1",
        productSlug: "custom-vinyl-sticker",
        savedDesignId: "design-1",
        configSnapshotJson: {
          widthMm: 80,
          heightMm: 80,
          materialId: "matte-vinyl",
          orientation: "square",
          quantity: 100,
        },
        designSnapshotJson: { version: 1, widthMm: 80, heightMm: 80, elements: [] },
        uploadedAssetPath: null,
        csvUploadPath: null,
        csvRowCount: 0,
      },
    });

    mockCreateQuoteOrder.mockResolvedValue({
      order: { id: "ord-new", orderNumber: "PF-2026-222222" },
    });

    const mockCreate = vi.fn().mockResolvedValue({
      id: "cs_reorder_123",
      url: "https://checkout.stripe.com/c/pay/cs_reorder_123",
    });
    mockGetStripeClient.mockReturnValue({
      checkout: { sessions: { create: mockCreate } },
    });

    const res = await POST(
      new Request(buildReorderUrl("ord-old"), { method: "POST" }),
      { params: Promise.resolve({ id: "ord-old" }) },
    );

    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.orderNumber).toBe("PF-2026-222222");
    expect(json.sessionId).toBe("cs_reorder_123");
    expect(mockAttachSession).toHaveBeenCalledWith("ord-new", "cs_reorder_123");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { StripeConfigurationError } from "@/server/stripe";

const mockGetAuth = vi.fn();
const mockGetStripeClient = vi.fn();
const mockCreateQuoteOrder = vi.fn();
const mockAttachSession = vi.fn();
const mockGetSavedDesign = vi.fn();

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
    createQuoteOrder: (...args: unknown[]) => mockCreateQuoteOrder(...args),
    attachStripeCheckoutSession: (...args: unknown[]) =>
      mockAttachSession(...args),
    getSavedDesignById: (...args: unknown[]) => mockGetSavedDesign(...args),
  };
});

import { POST } from "./route";

function buildCheckoutEndpoint(): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  }
  return new URL("/api/v1/checkout/session", baseUrl).toString();
}

describe("Phase 4 POST /api/v1/checkout/session", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuth.mockResolvedValue(null);
    const res = await POST(
      new Request(buildCheckoutEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("returns 503 when Stripe keys are not configured", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "u1",
      email: "buyer@printforge.in",
      fullName: "Buyer",
      role: "customer",
      orgId: "org-1",
      orgName: "Buyer Studio",
    });
    mockGetStripeClient.mockImplementation(() => {
      throw new StripeConfigurationError("Stripe is not configured.");
    });

    const res = await POST(
      new Request(buildCheckoutEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSlug: "custom-vinyl-sticker",
          config: {
            widthMm: 80,
            heightMm: 80,
            materialId: "matte-vinyl",
            orientation: "square",
            quantity: 100,
          },
          canvasState: {
            version: 1,
            widthMm: 80,
            heightMm: 80,
            elements: [
              {
                id: "el-1",
                kind: "text",
                zoneId: "main-print",
                xMm: 10,
                yMm: 10,
                widthMm: 40,
                heightMm: 15,
                rotationDeg: 0,
                text: "HELLO",
              },
            ],
          },
        }),
      }),
    );

    expect(res.status).toBe(503);
  });

  it("calculates authoritative INR + 18% GST totals and creates Stripe Checkout session", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "u1",
      email: "buyer@printforge.in",
      fullName: "Buyer",
      role: "customer",
      orgId: "org-1",
      orgName: "Buyer Studio",
    });

    const mockSessionsCreate = vi.fn().mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/c/pay/cs_test_123",
    });
    mockGetStripeClient.mockReturnValue({
      checkout: { sessions: { create: mockSessionsCreate } },
    });

    mockCreateQuoteOrder.mockResolvedValue({
      order: { id: "ord-uuid-1", orderNumber: "PF-2026-100001" },
      orderItem: { id: "item-1" },
    });

    const res = await POST(
      new Request(buildCheckoutEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSlug: "custom-vinyl-sticker",
          config: {
            widthMm: 80,
            heightMm: 80,
            materialId: "matte-vinyl",
            orientation: "square",
            quantity: 100,
          },
          canvasState: {
            version: 1,
            widthMm: 80,
            heightMm: 80,
            elements: [
              {
                id: "el-1",
                kind: "text",
                zoneId: "main-print",
                xMm: 10,
                yMm: 10,
                widthMm: 40,
                heightMm: 15,
                rotationDeg: 0,
                text: "PRINTFORGE",
              },
            ],
          },
        }),
      }),
    );

    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.sessionId).toBe("cs_test_123");
    expect(json.orderNumber).toBe("PF-2026-100001");
    expect(json.quote.currency).toBe("INR");
    expect(json.quote.volumeDiscountPct).toBe(18);
    expect(mockSessionsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "payment",
        customer_email: "buyer@printforge.in",
      }),
    );
    expect(mockAttachSession).toHaveBeenCalledWith("ord-uuid-1", "cs_test_123");
  });
});

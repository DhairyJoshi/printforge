import { beforeEach, describe, expect, it, vi } from "vitest";

const mockConstructEvent = vi.fn();
const mockCapturePaidOrder = vi.fn();
const mockSendOrderEmail = vi.fn();

vi.mock("@/server/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/stripe")>();
  return {
    ...actual,
    getStripeClient: () => ({
      webhooks: {
        constructEvent: (...args: unknown[]) => mockConstructEvent(...args),
      },
    }),
    getStripeWebhookSecret: () => "whsec_test_123",
  };
});

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    capturePaidOrderFromStripe: (...args: unknown[]) =>
      mockCapturePaidOrder(...args),
  };
});

vi.mock("@/server/notifications/email", () => ({
  sendOrderConfirmationEmail: (...args: unknown[]) =>
    mockSendOrderEmail(...args),
}));

import { POST } from "./route";

function buildWebhookEndpoint(): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  }
  return new URL("/api/webhooks/stripe", baseUrl).toString();
}

describe("Phase 4 POST /api/webhooks/stripe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSendOrderEmail.mockResolvedValue({ sent: true, id: "email-1" });
  });

  it("rejects requests without stripe-signature or with invalid signature", async () => {
    const missingSigRes = await POST(
      new Request(buildWebhookEndpoint(), { method: "POST", body: "{}" }),
    );
    expect(missingSigRes.status).toBe(400);

    mockConstructEvent.mockImplementation(() => {
      throw new Error("Signature mismatch");
    });

    const badSigRes = await POST(
      new Request(buildWebhookEndpoint(), {
        method: "POST",
        headers: { "stripe-signature": "t=1,v1=tampered" },
        body: "{}",
      }),
    );
    expect(badSigRes.status).toBe(400);
  });

  it("captures paid order, queues v1 proof, and dispatches confirmation email once", async () => {
    mockConstructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_999",
          payment_intent: "pi_test_999",
          metadata: { orderId: "ord-999" },
          customer_details: { email: "buyer@printforge.in" },
        },
      },
    });

    mockCapturePaidOrder.mockResolvedValueOnce({
      found: true,
      alreadyCaptured: false,
      order: {
        id: "ord-999",
        orderNumber: "PF-2026-999000",
        totalIncTaxPaise: 118000,
        taxLabel: "GST",
      },
      items: [{ productName: "Custom Die-Cut Vinyl Stickers", quantity: 100 }],
      customer: { email: "buyer@printforge.in", fullName: "Aarav" },
    });

    const res1 = await POST(
      new Request(buildWebhookEndpoint(), {
        method: "POST",
        headers: { "stripe-signature": "t=1,v1=valid" },
        body: '{"id":"evt_1"}',
      }),
    );
    expect(res1.status).toBe(200);
    expect(mockCapturePaidOrder).toHaveBeenCalledOnce();
    expect(mockSendOrderEmail).toHaveBeenCalledOnce();

    // Duplicate webhook replay should be idempotent and not resend email
    mockCapturePaidOrder.mockResolvedValueOnce({
      found: true,
      alreadyCaptured: true,
      order: { id: "ord-999", orderNumber: "PF-2026-999000" },
    });

    const res2 = await POST(
      new Request(buildWebhookEndpoint(), {
        method: "POST",
        headers: { "stripe-signature": "t=1,v1=valid" },
        body: '{"id":"evt_1"}',
      }),
    );
    expect(res2.status).toBe(200);
    expect(mockSendOrderEmail).toHaveBeenCalledTimes(1);
  });
});

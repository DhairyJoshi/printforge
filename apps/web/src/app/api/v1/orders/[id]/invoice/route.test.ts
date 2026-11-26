import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuth = vi.fn();
const mockGetOrderInvoice = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthenticatedWorkspace: () => mockGetAuth(),
}));

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    getOrderInvoiceForOrg: (...args: unknown[]) => mockGetOrderInvoice(...args),
  };
});

import { GET } from "./route";

function buildInvoiceUrl(orderId: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  return new URL(`/api/v1/orders/${orderId}/invoice`, baseUrl).toString();
}

describe("Phase 6 GET /api/v1/orders/[id]/invoice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated and 404 when order belongs to another org", async () => {
    mockGetAuth.mockResolvedValueOnce(null);
    const unauthRes = await GET(new Request(buildInvoiceUrl("ord-1")), {
      params: Promise.resolve({ id: "ord-1" }),
    });
    expect(unauthRes.status).toBe(401);

    mockGetAuth.mockResolvedValueOnce({
      userId: "u2",
      orgId: "org-2",
      email: "other@printforge.in",
    });
    mockGetOrderInvoice.mockResolvedValueOnce(null);
    const notFoundRes = await GET(new Request(buildInvoiceUrl("ord-1")), {
      params: Promise.resolve({ id: "ord-1" }),
    });
    expect(notFoundRes.status).toBe(404);
  });

  it("generates a real INR + GST tax invoice PDF for the owning workspace", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "u1",
      orgId: "org-1",
      email: "buyer@printforge.in",
    });
    mockGetOrderInvoice.mockResolvedValue({
      order: {
        id: "ord-1",
        orderNumber: "PF-2026-000101",
        createdAt: new Date("2026-11-26T00:00:00.000Z"),
        paidAt: new Date("2026-11-26T00:05:00.000Z"),
        currency: "INR",
        taxLabel: "GST",
        taxRate: "0.1800",
        subtotalExTaxPaise: 100000,
        discountTotalPaise: 10000,
        taxAmountPaise: 18000,
        totalIncTaxPaise: 118000,
      },
      organization: {
        name: "Trail Blazers Club",
        gstin: "29ABCDE1234F1Z5",
      },
      customer: {
        fullName: "Aarav",
        email: "buyer@printforge.in",
      },
      items: [
        {
          productName: "Variable-Data Event Race Bibs",
          quantity: 100,
          unitPriceExTaxPaise: 1000,
          volumeDiscountPct: "15.00",
          lineTotalExTaxPaise: 100000,
          configSnapshotJson: {
            widthMm: 210,
            heightMm: 148,
            materialId: "tyvek-105",
          },
        },
      ],
    });

    const res = await GET(new Request(buildInvoiceUrl("ord-1")), {
      params: Promise.resolve({ id: "ord-1" }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});

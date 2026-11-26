import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as getCatalog } from "./../../catalog/route";
import { POST as postQuote } from "./route";

function getQuoteEndpoint(): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    throw new Error(
      "NEXT_PUBLIC_APP_URL must be configured in apps/web/.env.local or .env.example.",
    );
  }
  return new URL("/api/v1/pricing/quote", baseUrl).toString();
}

describe("Phase 2 Public REST Endpoints", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    if (originalDbUrl) {
      process.env.DATABASE_URL = originalDbUrl;
    } else {
      delete process.env.DATABASE_URL;
    }
  });

  it("GET /api/v1/catalog returns all 6 divisions, products, and gallery items", async () => {
    const res = await getCatalog();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.divisions).toHaveLength(6);
    expect(body.products).toHaveLength(6);
    expect(body.gallery).toHaveLength(6);
  });

  it("POST /api/v1/pricing/quote returns INR + 18% GST pricing with volume discount", async () => {
    const req = new Request(getQuoteEndpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productSlug: "custom-vinyl-sticker",
        widthMm: 80,
        heightMm: 80,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 100,
      }),
    });

    const res = await postQuote(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.quote.currency).toBe("INR");
    expect(body.quote.taxLabel).toBe("GST");
    expect(body.quote.taxRate).toBe(0.18);
    expect(body.quote.volumeDiscountPct).toBe(18);
    expect(body.quote.totalIncTaxPaise).toBe(
      body.quote.subtotalExTaxPaise + body.quote.taxAmountPaise,
    );
  });

  it("POST /api/v1/pricing/quote rejects out-of-range dimensions and unknown products", async () => {
    const endpoint = getQuoteEndpoint();

    const badDimsReq = new Request(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productSlug: "custom-vinyl-sticker",
        widthMm: 5,
        heightMm: 80,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 50,
      }),
    });
    const badDimsRes = await postQuote(badDimsReq);
    expect(badDimsRes.status).toBe(400);

    const missingProductReq = new Request(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productSlug: "nonexistent-sku",
        widthMm: 80,
        heightMm: 80,
        materialId: "matte-vinyl",
        orientation: "square",
        quantity: 50,
      }),
    });
    const missingRes = await postQuote(missingProductReq);
    expect(missingRes.status).toBe(404);
  });
});

import { describe, expect, it } from "vitest";
import { buildXeroInvoicePayload } from "./index";

describe("buildXeroInvoicePayload", () => {
  it("maps an INR + 18% GST order snapshot to Xero ACCREC format", () => {
    const payload = buildXeroInvoicePayload({
      orderNumber: "PF-2026-0001",
      isPaid: true,
      createdAt: new Date("2026-11-26T00:00:00.000Z"),
      taxRate: 0.18,
      subtotalExTaxPaise: 100000,
      taxAmountPaise: 18000,
      totalIncTaxPaise: 118000,
      customer: {
        name: "Trail Blazers Club",
        email: "ops@trailblazers.in",
        gstin: "29ABCDE1234F1Z5",
      },
      items: [
        {
          productName: "Variable-Data Event Race Bibs",
          specsSummary: "210x148mm · DuPont Tyvek 105gsm",
          quantity: 100,
          unitPriceExTaxPaise: 1000,
          volumeDiscountPct: 15,
          lineTotalExTaxPaise: 100000,
        },
      ],
    });

    expect(payload.Type).toBe("ACCREC");
    expect(payload.Status).toBe("AUTHORISED");
    expect(payload.CurrencyCode).toBe("INR");
    expect(payload.SubTotal).toBe(1000);
    expect(payload.TotalTax).toBe(180);
    expect(payload.Total).toBe(1180);
    expect(payload.Contact.TaxNumber).toBe("29ABCDE1234F1Z5");
    expect(payload.LineItems[0]).toMatchObject({
      Quantity: 100,
      UnitAmount: 10,
      DiscountRate: 15,
      TaxType: "GST_18",
      TaxAmount: 180,
      LineAmount: 1000,
    });
  });
});

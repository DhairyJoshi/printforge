import { STORE_DEFAULTS } from "./constants";

export interface XeroContactPayload {
  ContactID?: string;
  Name: string;
  EmailAddress: string;
  TaxNumber?: string;
}

export interface XeroLineItemPayload {
  Description: string;
  Quantity: number;
  UnitAmount: number;
  DiscountRate: number;
  AccountCode: string;
  TaxType: string;
  TaxAmount: number;
  LineAmount: number;
}

export interface XeroInvoicePayload {
  Type: "ACCREC";
  Status: "DRAFT" | "AUTHORISED";
  InvoiceNumber: string;
  Reference: string;
  CurrencyCode: string;
  LineAmountTypes: "Exclusive";
  Date: string;
  DueDate: string;
  Contact: XeroContactPayload;
  LineItems: XeroLineItemPayload[];
  SubTotal: number;
  TotalTax: number;
  Total: number;
}

export interface OrderSnapshotForXero {
  orderNumber: string;
  isPaid: boolean;
  createdAt: Date;
  currency?: string;
  taxRate: number;
  subtotalExTaxPaise: number;
  taxAmountPaise: number;
  totalIncTaxPaise: number;
  customer: {
    name: string;
    email: string;
    gstin?: string | null;
    xeroContactId?: string | null;
  };
  items: readonly {
    productName: string;
    specsSummary: string;
    quantity: number;
    unitPriceExTaxPaise: number;
    volumeDiscountPct: number;
    lineTotalExTaxPaise: number;
    accountCode?: string;
  }[];
}

function paiseToRupees(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

function resolveXeroGstTaxType(taxRate: number): string {
  const pct = Math.round(taxRate * 100);
  if (pct === 0) return "NONE";
  return `GST_${pct}`;
}

export function buildXeroInvoicePayload(
  order: OrderSnapshotForXero,
): XeroInvoicePayload {
  const isoDate = order.createdAt.toISOString().slice(0, 10);
  const taxType = resolveXeroGstTaxType(order.taxRate);

  const lineItems: XeroLineItemPayload[] = order.items.map((item) => {
    const lineTaxPaise = Math.round(item.lineTotalExTaxPaise * order.taxRate);
    return {
      Description: `${item.productName} (${item.specsSummary})`,
      Quantity: item.quantity,
      UnitAmount: paiseToRupees(item.unitPriceExTaxPaise),
      DiscountRate: item.volumeDiscountPct,
      AccountCode: item.accountCode ?? "200",
      TaxType: taxType,
      TaxAmount: paiseToRupees(lineTaxPaise),
      LineAmount: paiseToRupees(item.lineTotalExTaxPaise),
    };
  });

  return {
    Type: "ACCREC",
    Status: order.isPaid ? "AUTHORISED" : "DRAFT",
    InvoiceNumber: order.orderNumber,
    Reference: order.orderNumber,
    CurrencyCode: order.currency ?? STORE_DEFAULTS.currency,
    LineAmountTypes: "Exclusive",
    Date: isoDate,
    DueDate: isoDate,
    Contact: {
      ...(order.customer.xeroContactId
        ? { ContactID: order.customer.xeroContactId }
        : {}),
      Name: order.customer.name,
      EmailAddress: order.customer.email,
      ...(order.customer.gstin ? { TaxNumber: order.customer.gstin } : {}),
    },
    LineItems: lineItems,
    SubTotal: paiseToRupees(order.subtotalExTaxPaise),
    TotalTax: paiseToRupees(order.taxAmountPaise),
    Total: paiseToRupees(order.totalIncTaxPaise),
  };
}

export interface AccountingSyncResult {
  externalInvoiceId: string;
  syncedAt: string;
}

export interface AccountingAdapter {
  readonly provider: "xero" | "noop";
  syncInvoice(payload: XeroInvoicePayload): Promise<AccountingSyncResult>;
}

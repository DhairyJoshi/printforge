import { NextResponse } from "next/server";
import { getOrderInvoiceForOrg } from "@printforge/db";
import { getAuthenticatedWorkspace } from "@/lib/supabase/server";
import { generateInvoicePdf } from "@/server/invoice";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const workspace = await getAuthenticatedWorkspace();
  if (!workspace) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id: orderId } = await params;
  const record = await getOrderInvoiceForOrg(orderId, workspace.orgId);
  if (!record) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const pdfBuffer = await generateInvoicePdf({
    orderNumber: record.order.orderNumber,
    createdAt: new Date(record.order.createdAt),
    paidAt: record.order.paidAt ? new Date(record.order.paidAt) : null,
    currency: record.order.currency,
    taxLabel: record.order.taxLabel,
    taxRate: record.order.taxRate,
    subtotalExTaxPaise: record.order.subtotalExTaxPaise,
    discountTotalPaise: record.order.discountTotalPaise,
    taxAmountPaise: record.order.taxAmountPaise,
    totalIncTaxPaise: record.order.totalIncTaxPaise,
    customerName:
      record.organization?.name ??
      record.customer?.fullName ??
      workspace.email,
    customerEmail: record.customer?.email ?? workspace.email,
    gstin: record.organization?.gstin ?? null,
    items: record.items,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Invoice-${record.order.orderNumber}.pdf"`,
    },
  });
}

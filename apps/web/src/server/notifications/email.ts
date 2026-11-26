import { Resend } from "resend";
import { formatInrFromPaise } from "@printforge/domain";

function getResendClient(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key || key === "re_replace_me") {
    return null;
  }
  return new Resend(key);
}

function getFromAddress(): string {
  return process.env.RESEND_FROM_EMAIL || "PrintForge <onboarding@resend.dev>";
}

function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "";
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export interface EmailDispatchResult {
  sent: boolean;
  reason?: string;
  id?: string;
}

export async function sendOrderConfirmationEmail(input: {
  toEmail: string;
  customerName: string;
  orderNumber: string;
  productName: string;
  quantity: number;
  totalIncTaxPaise: number;
  taxLabel: string;
}): Promise<EmailDispatchResult> {
  const resend = getResendClient();
  if (!resend) {
    console.info(
      `[Email skipped] RESEND_API_KEY not configured for order ${input.orderNumber}`,
    );
    return { sent: false, reason: "RESEND_API_KEY_NOT_CONFIGURED" };
  }

  const totalFormatted = formatInrFromPaise(input.totalIncTaxPaise);
  const dashboardUrl = `${getAppUrl()}/dashboard`;

  const html = `
    <div style="font-family: 'IBM Plex Sans', Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #18181B; border: 1px solid #E4E4E7; border-radius: 8px;">
      <p style="font-family: monospace; font-size: 11px; letter-spacing: 0.1em; color: #3D3BF3; margin: 0 0 8px;">PRINTFORGE · ORDER &amp; PROOF PIPELINE</p>
      <h1 style="font-size: 20px; margin: 0 0 12px;">Order Confirmed: ${escapeHtml(input.orderNumber)}</h1>
      <p style="font-size: 14px; line-height: 1.5; color: #3F3F46;">
        Hi ${escapeHtml(input.customerName)},<br/>
        Your payment of <strong>${escapeHtml(totalFormatted)}</strong> (incl. ${escapeHtml(input.taxLabel)}) has been captured.
        Proof <strong>v1</strong> has been queued for your review before production begins.
      </p>
      <div style="background: #FAFAF9; border: 1px solid #E4E4E7; border-radius: 6px; padding: 14px; margin: 18px 0; font-size: 13px;">
        <div><strong>Product:</strong> ${escapeHtml(input.productName)}</div>
        <div><strong>Quantity:</strong> ${input.quantity} units</div>
        <div><strong>Total Paid:</strong> ${escapeHtml(totalFormatted)}</div>
      </div>
      <a href="${escapeHtml(dashboardUrl)}" style="display: inline-block; background: #3D3BF3; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 13px; padding: 10px 18px; border-radius: 6px;">
        Review Proof v1 &amp; Track Order
      </a>
    </div>
  `;

  const { data, error } = await resend.emails.send({
    from: getFromAddress(),
    to: input.toEmail,
    subject: `Order ${input.orderNumber} Confirmed — Proof v1 Ready for Review`,
    html,
    text: `Order ${input.orderNumber} confirmed (${totalFormatted} incl. ${input.taxLabel}) for ${input.productName} (${input.quantity} units). Review your proof at ${dashboardUrl}.`,
  });

  if (error) {
    console.error("Resend email error:", error);
    return { sent: false, reason: error.message };
  }

  return { sent: true, id: data?.id };
}

export async function sendProofStatusEmail(input: {
  toEmail: string;
  orderNumber: string;
  proofVersion: number;
  status: "approved" | "changes_requested" | "pending";
  notes?: string | null;
}): Promise<EmailDispatchResult> {
  const resend = getResendClient();
  if (!resend) {
    return { sent: false, reason: "RESEND_API_KEY_NOT_CONFIGURED" };
  }

  const statusLabel =
    input.status === "approved"
      ? "Approved — Production Unlocked"
      : input.status === "changes_requested"
        ? "Revision Requested"
        : "New Proof Ready for Review";

  const { data, error } = await resend.emails.send({
    from: getFromAddress(),
    to: input.toEmail,
    subject: `${input.orderNumber} · Proof v${input.proofVersion}: ${statusLabel}`,
    html: `<p>Order <strong>${escapeHtml(input.orderNumber)}</strong> Proof v${input.proofVersion} status: <strong>${escapeHtml(statusLabel)}</strong>.</p>${
      input.notes ? `<p>Notes: ${escapeHtml(input.notes)}</p>` : ""
    }`,
    text: `Order ${input.orderNumber} Proof v${input.proofVersion}: ${statusLabel}${input.notes ? ` - ${input.notes}` : ""}`,
  });

  if (error) {
    return { sent: false, reason: error.message };
  }
  return { sent: true, id: data?.id };
}

export async function sendOrderCompletedEmail(input: {
  toEmail: string;
  orderNumber: string;
}): Promise<EmailDispatchResult> {
  const resend = getResendClient();
  if (!resend) {
    return { sent: false, reason: "RESEND_API_KEY_NOT_CONFIGURED" };
  }

  const { data, error } = await resend.emails.send({
    from: getFromAddress(),
    to: input.toEmail,
    subject: `${input.orderNumber} · Print Production Completed`,
    html: `<p>Your order <strong>${escapeHtml(input.orderNumber)}</strong> has completed production and is ready for dispatch.</p>`,
    text: `Your order ${input.orderNumber} has completed production.`,
  });

  if (error) {
    return { sent: false, reason: error.message };
  }
  return { sent: true, id: data?.id };
}

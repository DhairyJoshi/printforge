import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { buildOutputFolderName } from "@printforge/domain";
import { capturePaidOrderFromStripe } from "@printforge/db";
import { sendOrderConfirmationEmail } from "@/server/notifications/email";
import {
  StripeConfigurationError,
  getStripeClient,
  getStripeWebhookSecret,
} from "@/server/stripe";

/**
 * POST /api/webhooks/stripe
 * Verifies Stripe webhook signatures, captures payment idempotently,
 * promotes Xero invoice snapshot to AUTHORISED, queues Proof v1, and emails customer.
 */
export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 },
    );
  }

  let stripe: Stripe;
  let webhookSecret: string;
  try {
    stripe = getStripeClient();
    webhookSecret = getStripeWebhookSecret();
  } catch (err) {
    if (err instanceof StripeConfigurationError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    throw err;
  }

  const rawBody = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    return NextResponse.json(
      {
        error: `Webhook signature verification failed: ${
          err instanceof Error ? err.message : "invalid signature"
        }`,
      },
      { status: 400 },
    );
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;

    if (!orderId) {
      return NextResponse.json(
        { received: true, ignored: "Missing orderId metadata." },
        { status: 200 },
      );
    }

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? null;

    const captured = await capturePaidOrderFromStripe({
      orderId,
      stripeSessionId: session.id,
      stripePaymentIntentId: paymentIntentId,
      outputDirNameBuilder: (orderNumber, productSlug, paidAt) =>
        buildOutputFolderName(orderNumber, productSlug, paidAt),
      xeroStatusAuthorisedUpdater: (existing) => {
        if (!existing) return null;
        return {
          ...existing,
          Status: "AUTHORISED",
        };
      },
    });

    if (captured.found && !captured.alreadyCaptured) {
      const leadItem = captured.items[0];
      const toEmail =
        captured.customer?.email ?? session.customer_details?.email ?? null;
      if (toEmail && leadItem) {
        await sendOrderConfirmationEmail({
          toEmail,
          customerName: captured.customer?.fullName ?? "Customer",
          orderNumber: captured.order.orderNumber,
          productName: leadItem.productName,
          quantity: leadItem.quantity,
          totalIncTaxPaise: captured.order.totalIncTaxPaise,
          taxLabel: captured.order.taxLabel,
        }).catch((err) => {
          console.error("Order confirmation email failed:", err);
        });
      }
    }
  }

  return NextResponse.json({ received: true }, { status: 200 });
}

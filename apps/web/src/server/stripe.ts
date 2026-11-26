import Stripe from "stripe";

let cachedStripe: Stripe | null = null;

export class StripeConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeConfigurationError";
  }
}

export function getStripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || secretKey === "sk_test_replace_me") {
    throw new StripeConfigurationError(
      "Stripe is not configured. Set STRIPE_SECRET_KEY in apps/web/.env.local.",
    );
  }
  if (!cachedStripe) {
    cachedStripe = new Stripe(secretKey);
  }
  return cachedStripe;
}

export function getStripeWebhookSecret(): string {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || secret === "whsec_replace_me") {
    throw new StripeConfigurationError(
      "STRIPE_WEBHOOK_SECRET is not configured in apps/web/.env.local.",
    );
  }
  return secret;
}

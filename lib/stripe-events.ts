/**
 * Builds Stripe-format payment events signed with the test webhook secret: the same bytes and header
 * MockCard sends when your project stores that secret. Used by the tests and by the dev-only
 * "simulate the webhook" route, never by the production path.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import { PRODUCT } from "./product";

// Only the webhook helpers are used, so no API key is needed.
const stripe = new Stripe("sk_test_signature_checks_only");

export type PaymentEventType = "payment_intent.succeeded" | "payment_intent.payment_failed";

export const INSUFFICIENT_FUNDS = {
  code: "card_declined",
  decline_code: "insufficient_funds",
  message: "Your card has insufficient funds.",
  type: "card_error",
} as const;

/**
 * A signed Stripe event for a payment intent.
 *
 * @param type - The event type.
 * @param paymentIntentId - The payment intent ID.
 * @param extra - Extra payment intent fields (for example last_payment_error).
 * @returns The exact JSON body and its Stripe-Signature header.
 */
export function signedPaymentEvent(type: PaymentEventType, paymentIntentId: string, extra: Record<string, unknown> = {}): { body: string; signature: string } {
  const failed = type === "payment_intent.payment_failed";
  const body = JSON.stringify({
    id: `evt_${randomUUID().replaceAll("-", "")}`,
    object: "event",
    type,
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: paymentIntentId,
        object: "payment_intent",
        amount: PRODUCT.priceCents,
        currency: PRODUCT.currency,
        status: failed ? "requires_payment_method" : "succeeded",
        last_payment_error: failed ? INSUFFICIENT_FUNDS : null,
        ...extra,
      },
    },
  });
  return { body, signature: sign(body) };
}

/**
 * The Stripe-Signature header for a body, made with Stripe's own test helper.
 *
 * @param body - The exact JSON body.
 * @param secret - The webhook secret (default STRIPE_WEBHOOK_SECRET).
 * @returns "t=<timestamp>,v1=<hmac>".
 */
export function sign(body: string, secret = process.env.STRIPE_WEBHOOK_SECRET!): string {
  return stripe.webhooks.generateTestHeaderString({ payload: body, secret });
}

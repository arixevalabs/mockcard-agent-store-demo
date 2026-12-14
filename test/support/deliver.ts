/**
 * Test helper: delivers signed Stripe-format events straight into the webhook route handler, with no
 * server and no network.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { inProcess } from "@mockcard/nextjs";
import { POST } from "@/app/api/webhooks/stripe/route";
import { type PaymentEventType, signedPaymentEvent } from "@/lib/stripe-events";

export const WEBHOOK_URL = "http://in-process/api/webhooks/stripe";

const send = inProcess(POST);

/**
 * Delivers one signed event for a payment intent.
 *
 * @param type - The event type.
 * @param paymentIntentId - The payment intent ID.
 * @param extra - Extra payment intent fields.
 * @returns The route's response.
 */
export function deliver(type: PaymentEventType, paymentIntentId: string, extra: Record<string, unknown> = {}): Promise<Response> {
  const { body, signature } = signedPaymentEvent(type, paymentIntentId, extra);
  return send(WEBHOOK_URL, { method: "POST", headers: { "stripe-signature": signature }, body });
}

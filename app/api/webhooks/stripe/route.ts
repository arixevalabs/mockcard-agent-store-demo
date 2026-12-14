/**
 * POST /api/webhooks/stripe: the only thing that moves an order to paid or failed. Verifies
 * Stripe-Signature with Stripe's own library, claims the event ID so a duplicate delivery can't apply
 * it twice, then updates the order.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import Stripe from "stripe";
import { claimEvent, markFailed, markPaid, releaseEvent } from "@/lib/orders";

// Only the webhook helpers are used, so no API key is needed.
const stripe = new Stripe("sk_test_signature_checks_only");

/**
 * Handles one webhook delivery.
 *
 * @param req - The webhook request with the raw body and Stripe-Signature header.
 * @returns 200 when processed or skipped as a duplicate, 400 for an invalid signature.
 * @throws When the order update fails; the claim is released first so the gateway's retry works.
 */
export async function POST(req: Request): Promise<Response> {
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      await req.text(), req.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return Response.json({ error: "invalid signature" }, { status: 400 });
  }
  if (!claimEvent(event.id)) return Response.json({ received: true, duplicate: true });
  try {
    const intent = event.data.object as Stripe.PaymentIntent;
    if (event.type === "payment_intent.succeeded") markPaid(intent.id, intent.amount, intent.currency);
    if (event.type === "payment_intent.payment_failed") markFailed(intent.id, intent.last_payment_error?.message, intent.amount, intent.currency);
  } catch (error) {
    releaseEvent(event.id); // let the gateway's retry through
    throw error;
  }
  return Response.json({ received: true });
}

/**
 * POST /api/dev/webhook: development only. Sends a signed Stripe-format event for an order to the
 * store's own webhook route, so you can watch the order page change without a gateway or a paid
 * MockCard plan. Returns 404 in production builds.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { POST as webhook } from "@/app/api/webhooks/stripe/route";
import { getOrder } from "@/lib/orders";
import { signedPaymentEvent } from "@/lib/stripe-events";

/**
 * Simulates the gateway's webhook for an order.
 *
 * @param req - JSON body: `{ orderId: string, outcome: "succeeded" | "failed" }`.
 * @returns The webhook route's response, 404 in production or for an unknown order, 400 for a bad outcome.
 */
export async function POST(req: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production") return new Response(null, { status: 404 });
  const { orderId = "", outcome } = (await req.json().catch(() => ({}))) as { orderId?: string; outcome?: string };
  const order = getOrder(orderId);
  if (!order) return Response.json({ error: "order not found" }, { status: 404 });
  if (outcome !== "succeeded" && outcome !== "failed") return Response.json({ error: "outcome must be succeeded or failed" }, { status: 400 });

  const { body, signature } = signedPaymentEvent(
    outcome === "succeeded" ? "payment_intent.succeeded" : "payment_intent.payment_failed",
    order.paymentIntentId,
  );
  return webhook(new Request(new URL("/api/webhooks/stripe", req.url), { method: "POST", headers: { "stripe-signature": signature }, body }));
}

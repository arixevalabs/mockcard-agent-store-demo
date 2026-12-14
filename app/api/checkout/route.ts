/**
 * POST /api/checkout: starts a checkout for the bottle. In this demo the tester picks the outcome and
 * MockCard returns it in Stripe's format; in a real store this is where you call your gateway.
 *
 * A success creates a pending order (the webhook decides what happens next). A decline is returned
 * straight away with the gateway's message, and no order is created.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { createOrder } from "@/lib/orders";
import { PRODUCT } from "@/lib/product";

const MOCKCARD_URL = process.env.MOCKCARD_BASE_URL || "https://www.mockcard.io";

/**
 * Handles the checkout.
 *
 * @param req - JSON body: `{ scenario?: string }` (default "success").
 * @returns 200 `{ orderId }`, 402 `{ declined: true, message }`, or 502 when MockCard can't be reached.
 */
export async function POST(req: Request): Promise<Response> {
  const { scenario = "success" } = (await req.json().catch(() => ({}))) as { scenario?: string };
  let res: Response;
  try {
    res = await fetch(`${MOCKCARD_URL}/api/v1/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": process.env.MOCKCARD_API_KEY ?? "" },
      body: JSON.stringify({ scenario, amount: PRODUCT.priceCents, currency: PRODUCT.currency }),
    });
  } catch {
    return Response.json({ error: "checkout unavailable" }, { status: 502 });
  }
  const body = (await res.json().catch(() => ({}))) as { payment_intent_id?: string; error?: { message?: string } };
  if (res.status === 402) return Response.json({ declined: true, message: body.error?.message ?? "Your card was declined." }, { status: 402 });
  if (!res.ok || !body.payment_intent_id) return Response.json({ error: "checkout unavailable" }, { status: 502 });

  const orderId = createOrder({ paymentIntentId: body.payment_intent_id, amount: PRODUCT.priceCents }); // status: pending
  return Response.json({ orderId });
}

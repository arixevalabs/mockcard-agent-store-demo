/**
 * MockCard's `duplicate` scenario without an account: the same signed event twice, sent concurrently by
 * the SDK's runner (deliverAll, the code a real run uses). Both copies get 200 and the payment still has
 * exactly one paid order.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { deliverAll, inProcess, type PlannedDelivery } from "@mockcard/nextjs";
import { expect, test } from "vitest";
import { POST } from "@/app/api/webhooks/stripe/route";
import { countOrders, createOrder, getOrder } from "@/lib/orders";
import { signedPaymentEvent } from "@/lib/stripe-events";
import { WEBHOOK_URL } from "./support/deliver";

test("two concurrent copies of one success give one paid order", async () => {
  const id = createOrder({ paymentIntentId: "pi_test_duplicate", amount: 2400 });
  const { body, signature } = signedPaymentEvent("payment_intent.succeeded", "pi_test_duplicate");
  const copy = (deliveryId: string): PlannedDelivery => ({
    id: deliveryId,
    scenario: "duplicate",
    at_ms: 0,
    group: "duplicate",
    event_type: "payment_intent.succeeded",
    probe: false,
    body,
    headers: { "Stripe-Signature": signature },
  });

  const results = await deliverAll([copy("dlv_1"), copy("dlv_2")], WEBHOOK_URL, { fetch: inProcess(POST) });

  expect(results.map((r) => r.status_code)).toEqual([200, 200]);
  expect(countOrders("pi_test_duplicate")).toBe(1);
  expect(getOrder(id)?.status).toBe("paid");
});

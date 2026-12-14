/**
 * Both payment paths, without an account: signed Stripe-format events go straight into the webhook
 * route, then the test checks what the order page would show.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { expect, test } from "vitest";
import { createOrder, getOrder } from "@/lib/orders";
import { sign } from "@/lib/stripe-events";
import { deliver } from "./support/deliver";
import { POST } from "@/app/api/webhooks/stripe/route";

test("a new order waits for the webhook", () => {
  const id = createOrder({ paymentIntentId: "pi_test_waiting", amount: 2400 });
  expect(getOrder(id)?.status).toBe("pending");
});

test("a successful payment marks the order paid", async () => {
  const id = createOrder({ paymentIntentId: "pi_test_success", amount: 2400 });
  expect((await deliver("payment_intent.succeeded", "pi_test_success")).status).toBe(200);
  expect(getOrder(id)?.status).toBe("paid");
});

test("a declined payment marks the order failed, with the reason", async () => {
  const id = createOrder({ paymentIntentId: "pi_test_declined", amount: 2400 });
  await deliver("payment_intent.payment_failed", "pi_test_declined");
  expect(getOrder(id)).toMatchObject({ status: "failed", failureReason: "Your card has insufficient funds." });
});

test("a webhook that beats the checkout still leaves one correct order", async () => {
  await deliver("payment_intent.succeeded", "pi_test_early");
  const id = createOrder({ paymentIntentId: "pi_test_early", amount: 2400 });
  expect(getOrder(id)?.status).toBe("paid");
});

test("a late failure event can't undo a paid order", async () => {
  const id = createOrder({ paymentIntentId: "pi_test_late_failure", amount: 2400 });
  await deliver("payment_intent.succeeded", "pi_test_late_failure");
  await deliver("payment_intent.payment_failed", "pi_test_late_failure");
  expect(getOrder(id)?.status).toBe("paid");
});

test("a forged event is rejected and changes nothing", async () => {
  const id = createOrder({ paymentIntentId: "pi_test_forged", amount: 2400 });
  const body = JSON.stringify({ id: "evt_forged", object: "event", type: "payment_intent.succeeded", data: { object: { id: "pi_test_forged" } } });
  const res = await POST(new Request("http://localhost/api/webhooks/stripe", {
    method: "POST",
    headers: { "stripe-signature": sign(body, "whsec_someone_else") },
    body,
  }));
  expect(res.status).toBe(400);
  expect(getOrder(id)?.status).toBe("pending");
});

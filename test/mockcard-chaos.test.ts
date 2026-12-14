/**
 * A real MockCard chaos run from the test suite (Pro), with no server. MockCard plans and signs the
 * events with a genuine Stripe-Signature, the SDK delivers them straight into the webhook route
 * (inProcess), checks the order each one produced, and reports back to your MockCard run history.
 *
 * Needs MOCKCARD_API_KEY (a CI key) and MOCKCARD_PROJECT_ID, and the project must store the same
 * Stripe test-mode secret as STRIPE_WEBHOOK_SECRET. Skipped otherwise.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { inProcess, MockCard, mockcardMatchers, runChaos } from "@mockcard/nextjs";
import { expect, test } from "vitest";
import { POST } from "@/app/api/webhooks/stripe/route";
import { countOrders, getOrderByPaymentIntent } from "@/lib/orders";
import { WEBHOOK_URL } from "./support/deliver";

expect.extend(mockcardMatchers);

declare module "vitest" {
  interface Matchers<T = any> {
    /** Passes when the MockCard run passed (from mockcardMatchers). */
    toPassChaos(): T;
  }
}

const { MOCKCARD_API_KEY, MOCKCARD_PROJECT_ID, MOCKCARD_BASE_URL } = process.env;

/**
 * The payment intent ID in a delivered event.
 *
 * @param event - A Stripe-format event.
 * @returns Its payment intent ID.
 */
const paymentOf = (event: unknown) => (event as { data: { object: { id: string } } }).data.object.id;

test.skipIf(!MOCKCARD_API_KEY || !MOCKCARD_PROJECT_ID)("checkout survives MockCard chaos", async () => {
  const run = await runChaos(new MockCard({ baseUrl: MOCKCARD_BASE_URL || undefined }), {
    projectId: MOCKCARD_PROJECT_ID!,
    target: WEBHOOK_URL,
    fetch: inProcess(POST),
    scenarios: ["success", "insufficient_funds", "duplicate"],
    assertions: {
      success: { "order is paid": ({ events }) => getOrderByPaymentIntent(paymentOf(events[0]))?.status === "paid" },
      insufficient_funds: { "order is failed": ({ events }) => getOrderByPaymentIntent(paymentOf(events[0]))?.status === "failed" },
      duplicate: { "one paid order": ({ events }) => countOrders(paymentOf(events[0])) === 1 },
    },
  });
  expect(run).toPassChaos();
});

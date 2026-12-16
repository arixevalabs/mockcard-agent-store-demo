# Agent recipe: product visuals with KLING AI, payment testing with MockCard

An AI coding agent (Claude Code, Cursor, Antigravity or OpenClaw) builds a one-product store for a
fictional product, the **Aster steel water bottle, $24.00**:

- **Part 1 (KLING AI):** the agent generates the product image through KLING AI's remote MCP server and
  saves it to `public/product.png`.
- **Part 2 (MockCard):** the agent wires up the checkout, then tests that the page shows the right result
  for a successful payment and for a declined one, driven by the payment webhook.

The two parts are independent. Only the fictional product brief goes to KLING AI. MockCard works with
test outcomes and test events only, so no real payment, card or customer data is involved anywhere.

This repo is the finished result. `public/product.png` was generated with KLING AI from the sample brief in Part 1.

Author: Arixeva Labs <hello@arixevalabs.com> · [mockcard.io](https://www.mockcard.io) · MIT

## Run it

Requires **Node 22.13 or newer** (it uses the built-in `node:sqlite`, so there's no database to set up).

```sh
npm install
npm test          # both payment paths, no account or network needed
cp .env.example .env   # add MOCKCARD_API_KEY (free at mockcard.io)
npm run dev       # http://localhost:3000
```

In the browser, pick a test outcome and press **Buy now**. A decline is shown straight away. A success
opens the order page, which waits for the webhook. In development, that page has buttons that send the
signed webhook your gateway would send, so you can watch the order turn paid or failed.

---

## Part 1: Generate the product image with KLING AI

Connect your own KLING AI Global account through OAuth 2.1 at `https://kling.ai/mcp/plugin`
([setup guide](https://kling.ai/app/mcp/guide), [official plugin](https://github.com/klingai-tech/claude-plugin)).
The agent then uses four tools:

| Tool | What the agent does with it |
|---|---|
| `who_am_i` | Finds the image models, resolutions and aspect ratios your account can use, before proposing settings. |
| `query_membership_and_credits` | Checks your credit balance just before submitting the generation you approved. |
| `text_to_image` | Submits the approved generation once. Returns a `generationId`. |
| `query_tasks` | Polls the `generationId` until the status is `COMPLETED`, then saves the image URL from `works[]` to `public/product.png`. A failed submission is not retried automatically. |

Sample brief:

> Generate a clean 1:1 studio product photograph of a matte slate-blue Aster insulated stainless steel water
> bottle, centered on a soft neutral light-gray studio backdrop with subtle natural reflections, ready for an
> e-commerce product card, and save the approved result to `public/product.png`.

---

## Part 2: Test the checkout with MockCard

### 1. Let the webhook decide the order status

An order starts as `pending` when checkout begins. Only the webhook moves it on:

| Webhook event | Order status | What the page says |
|---|---|---|
| `payment_intent.succeeded` | `paid` | "Thanks! Your Aster bottle is on its way." |
| `payment_intent.payment_failed` | `failed` | "Payment failed. *Reason.* Try another card." |
| none yet | `pending` | "Waiting for payment confirmation…" |

Why not trust the browser redirect? Customers close the tab, abandon 3-D Secure, or come back twice. The
webhook is the only signal that always arrives from the payment side, so the page reads the order, never
the redirect.

### 2. Checkout with MockCard test outcomes

[`app/api/checkout/route.ts`](app/api/checkout/route.ts) calls `POST /api/v1/generate` with the scenario
to simulate. `success` returns a payment intent in Stripe's format; `insufficient_funds` (or
`do_not_honor`, `expired_card`, …) returns a `402` decline with Stripe's error shape. In a real store this
is where you call your gateway.

```ts
const res = await fetch("https://www.mockcard.io/api/v1/generate", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Api-Key": process.env.MOCKCARD_API_KEY ?? "" },
  body: JSON.stringify({ scenario, amount: PRODUCT.priceCents, currency: PRODUCT.currency }),
});
const body = await res.json();
if (res.status === 402) return Response.json({ declined: true, message: body.error?.message ?? "Your card was declined." }, { status: 402 });
if (!res.ok || !body.payment_intent_id) return Response.json({ error: "checkout unavailable" }, { status: 502 });

const orderId = createOrder({ paymentIntentId: body.payment_intent_id, amount: PRODUCT.priceCents }); // pending
return Response.json({ orderId });
```

A decline is shown straight away ("Your card has insufficient funds. Try another card."). A success sends
the customer to `/orders/{id}`, which says *pending* until the webhook arrives.

### 3. The webhook route

[`app/api/webhooks/stripe/route.ts`](app/api/webhooks/stripe/route.ts) verifies `Stripe-Signature` with
Stripe's own library, claims the event ID so a duplicate delivery can't apply it twice, then updates the
order:

```ts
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
```

In [`lib/orders.ts`](lib/orders.ts), each step is one SQL statement:

- `claimEvent` is an `INSERT … ON CONFLICT DO NOTHING` on the event ID, so two copies arriving at the same
  moment can't both apply.
- `markPaid` and `markFailed` create the order if it doesn't exist yet: a webhook can arrive before the
  checkout response has been saved.
- `markFailed` never overwrites a paid order, so a late failure event from an earlier attempt can't undo a
  confirmed payment.

### 4. The order page

[`app/orders/[id]/page.tsx`](app/orders/[id]/page.tsx) reads the order on every request:

```tsx
export const dynamic = "force-dynamic"; // always read the latest status

const order = getOrder((await params).id);
if (!order) notFound();
// paid    → "Thanks! Your Aster bottle is on its way."
// failed  → "Payment failed. {order.failureReason} Try another card."
// pending → "Waiting for payment confirmation…" (refreshes every few seconds)
```

### 5. Prove both paths

**Without an account.** `npm test` sends signed Stripe-format events straight into the route handler and
checks the order each one leaves behind. No server, no network.

| Test | What it proves |
|---|---|
| [`order-status`](test/order-status.test.ts) | A success marks the order paid; a decline marks it failed with the reason; a webhook that beats the checkout still leaves one correct order; a late failure can't undo a payment; a forged event is rejected. |
| [`checkout`](test/checkout.test.ts) | A success creates a pending $24.00 order; a decline returns the reason and creates nothing; an unreachable API is a `502`. |
| [`duplicate`](test/duplicate.test.ts) | MockCard's `duplicate` scenario replayed offline: two concurrent copies of one success give one paid order. |
| [`mockcard-chaos`](test/mockcard-chaos.test.ts) | A real MockCard run (skipped until configured, see below). |

```ts
test("a declined payment marks the order failed, with the reason", async () => {
  const id = createOrder({ paymentIntentId: "pi_test_declined", amount: 2400 });
  await deliver("payment_intent.payment_failed", "pi_test_declined");
  expect(getOrder(id)).toMatchObject({ status: "failed", failureReason: "Your card has insufficient funds." });
});
```

**With MockCard (Pro).** Create a project with the **Stripe** format and store your Stripe *test-mode*
webhook secret on it. MockCard then signs every event with a genuine `Stripe-Signature`, so your
unmodified verification code is under test too. `runChaos` pulls the events into your test run and
delivers them to the handler, with no public URL needed. Set `MOCKCARD_API_KEY` (a CI key),
`MOCKCARD_PROJECT_ID` and the same `STRIPE_WEBHOOK_SECRET`, then run `npm test`:

```ts
const run = await runChaos(new MockCard(), {
  projectId: process.env.MOCKCARD_PROJECT_ID!,
  target: "http://in-process/api/webhooks/stripe",
  fetch: inProcess(POST),
  scenarios: ["success", "insufficient_funds", "duplicate"],
  assertions: {
    success: { "order is paid": ({ events }) => getOrderByPaymentIntent(paymentOf(events[0]))?.status === "paid" },
    insufficient_funds: { "order is failed": ({ events }) => getOrderByPaymentIntent(paymentOf(events[0]))?.status === "failed" },
    duplicate: { "one paid order": ({ events }) => countOrders(paymentOf(events[0])) === 1 },
  },
});
expect(run).toPassChaos();
```

[`.github/workflows/payment-chaos.yml`](.github/workflows/payment-chaos.yml) runs the same tests on every
push. See also the [MockCard GitHub Action](https://github.com/marketplace/actions/mockcard-chaos-run).

### 6. Ask the agent

With both parts in place, one prompt drives the whole flow:

> Use the product image saved at `public/product.png` to build a product page for the Aster steel water
> bottle ($24.00). Add a checkout that uses MockCard test outcomes, a Stripe webhook route that marks
> orders paid or failed, and an order page that shows the result. Then write tests for a successful payment
> and an `insufficient_funds` decline, and run them.

## Files

| Path | What it is |
|---|---|
| [`lib/product.ts`](lib/product.ts) | The product: name, price, image. |
| [`lib/orders.ts`](lib/orders.ts), [`lib/db.ts`](lib/db.ts) | Orders and webhook claims, on Node's built-in SQLite. |
| [`lib/stripe-events.ts`](lib/stripe-events.ts) | Signed Stripe-format test events, for the tests and the dev simulator. |
| [`app/api/checkout/route.ts`](app/api/checkout/route.ts) | Checkout with MockCard test outcomes. |
| [`app/api/webhooks/stripe/route.ts`](app/api/webhooks/stripe/route.ts) | The webhook route. |
| [`app/api/dev/webhook/route.ts`](app/api/dev/webhook/route.ts) | Development only: sends a signed webhook for an order. `404` in production. |
| [`app/page.tsx`](app/page.tsx), [`app/orders/[id]/page.tsx`](app/orders/[id]/page.tsx) | The product page and the order page. |

## Links

- MockCard: [mockcard.io](https://www.mockcard.io) · [docs](https://www.mockcard.io/docs) · [CI guide](https://www.mockcard.io/docs/ci)
- KLING AI: [MCP setup guide](https://kling.ai/app/mcp/guide) · [Claude plugin](https://github.com/klingai-tech/claude-plugin)

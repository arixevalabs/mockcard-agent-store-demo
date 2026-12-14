/**
 * Orders and webhook bookkeeping. An order starts as `pending` at checkout; only the webhook moves it
 * to `paid` or `failed`. Every write is a single statement, so concurrent webhook deliveries can't
 * interleave halfway through.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { PRODUCT } from "./product";

export type OrderStatus = "pending" | "paid" | "failed";

export interface Order {
  id: string;
  paymentIntentId: string;
  amount: number;
  currency: string;
  status: OrderStatus;
  failureReason: string | null;
}

interface OrderRow {
  id: string;
  payment_intent_id: string;
  amount: number;
  currency: string;
  status: OrderStatus;
  failure_reason: string | null;
}

/**
 * Converts a database row to an Order.
 *
 * @param row - The row, or undefined.
 * @returns The order, or undefined when there was no row.
 */
function toOrder(row: OrderRow | undefined): Order | undefined {
  if (!row) return undefined;
  return {
    id: row.id,
    paymentIntentId: row.payment_intent_id,
    amount: Number(row.amount),
    currency: row.currency,
    status: row.status,
    failureReason: row.failure_reason,
  };
}

/**
 * Creates a pending order for a payment. If the webhook got there first, the existing order (and its
 * status) is kept.
 *
 * @param input.paymentIntentId - The payment intent ID from the checkout.
 * @param input.amount - Amount in cents.
 * @param input.currency - ISO 4217 code (default: the product's).
 * @returns The order ID.
 */
export function createOrder({ paymentIntentId, amount, currency = PRODUCT.currency }: { paymentIntentId: string; amount: number; currency?: string }): string {
  const db = getDb();
  db.prepare("INSERT INTO orders (id, payment_intent_id, amount, currency, status) VALUES (?, ?, ?, ?, 'pending') ON CONFLICT (payment_intent_id) DO NOTHING")
    .run(randomUUID(), paymentIntentId, amount, currency);
  return getOrderByPaymentIntent(paymentIntentId)!.id;
}

/**
 * Looks up an order by ID.
 *
 * @param id - The order ID.
 * @returns The order, or undefined.
 */
export function getOrder(id: string): Order | undefined {
  return toOrder(getDb().prepare("SELECT * FROM orders WHERE id = ?").get(id) as OrderRow | undefined);
}

/**
 * Looks up the order for a payment.
 *
 * @param paymentIntentId - The payment intent ID.
 * @returns The order, or undefined.
 */
export function getOrderByPaymentIntent(paymentIntentId: string): Order | undefined {
  return toOrder(getDb().prepare("SELECT * FROM orders WHERE payment_intent_id = ?").get(paymentIntentId) as OrderRow | undefined);
}

/**
 * Counts the orders for a payment (always 0 or 1 here; the tests use it to prove it).
 *
 * @param paymentIntentId - The payment intent ID.
 * @returns How many orders exist for it.
 */
export function countOrders(paymentIntentId: string): number {
  const row = getDb().prepare("SELECT count(*) AS n FROM orders WHERE payment_intent_id = ?").get(paymentIntentId) as { n: number };
  return Number(row.n);
}

/**
 * Marks the payment's order paid, creating it if the webhook arrived before the checkout saved it.
 *
 * @param paymentIntentId - The payment intent ID.
 * @param amount - Amount from the event, used only when the order has to be created.
 * @param currency - Currency from the event, likewise.
 * @returns Nothing.
 */
export function markPaid(paymentIntentId: string, amount: number = PRODUCT.priceCents, currency: string = PRODUCT.currency): void {
  getDb()
    .prepare(`INSERT INTO orders (id, payment_intent_id, amount, currency, status) VALUES (?, ?, ?, ?, 'paid')
              ON CONFLICT (payment_intent_id) DO UPDATE SET status = 'paid', failure_reason = NULL`)
    .run(randomUUID(), paymentIntentId, amount, currency);
}

/**
 * Marks the payment's order failed, creating it if needed. A paid order stays paid: a late failure
 * event for an earlier attempt must not undo a confirmed payment.
 *
 * @param paymentIntentId - The payment intent ID.
 * @param reason - The gateway's message for the customer, if any.
 * @param amount - Amount from the event, used only when the order has to be created.
 * @param currency - Currency from the event, likewise.
 * @returns Nothing.
 */
export function markFailed(paymentIntentId: string, reason?: string | null, amount: number = PRODUCT.priceCents, currency: string = PRODUCT.currency): void {
  getDb()
    .prepare(`INSERT INTO orders (id, payment_intent_id, amount, currency, status, failure_reason) VALUES (?, ?, ?, ?, 'failed', ?)
              ON CONFLICT (payment_intent_id) DO UPDATE SET status = 'failed', failure_reason = excluded.failure_reason
              WHERE orders.status <> 'paid'`)
    .run(randomUUID(), paymentIntentId, amount, currency, reason ?? "The payment was declined.");
}

/**
 * Claims a webhook event so it is processed once. Two copies arriving together can't both claim it.
 *
 * @param eventId - The Stripe event ID.
 * @returns True for the first claim, false for a duplicate.
 */
export function claimEvent(eventId: string): boolean {
  const result = getDb().prepare("INSERT INTO processed_webhook_events (event_id) VALUES (?) ON CONFLICT DO NOTHING").run(eventId);
  return Number(result.changes) === 1;
}

/**
 * Releases a claim after processing failed, so the gateway's retry is processed normally.
 *
 * @param eventId - The Stripe event ID.
 * @returns Nothing.
 */
export function releaseEvent(eventId: string): void {
  getDb().prepare("DELETE FROM processed_webhook_events WHERE event_id = ?").run(eventId);
}

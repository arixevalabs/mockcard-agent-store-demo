/**
 * The order page. It reads the order, never the checkout redirect, so it always shows what the webhook
 * decided.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { notFound } from "next/navigation";
import { getOrder } from "@/lib/orders";
import { formatPrice, PRODUCT } from "@/lib/product";
import { PendingActions } from "./pending-actions";

export const dynamic = "force-dynamic"; // always read the latest status

/**
 * The order page.
 *
 * @param props.params - The route params (`id`).
 * @returns The page, or a 404 for an unknown order.
 */
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = getOrder((await params).id);
  if (!order) notFound();

  return (
    <main>
      <h1>Your order</h1>
      <p>{PRODUCT.name}, {formatPrice(order.amount, order.currency)}</p>
      {order.status === "paid" && <p>Thanks! Your Aster bottle is on its way.</p>}
      {order.status === "failed" && <p>Payment failed. {order.failureReason} Try another card.</p>}
      {order.status === "pending" && (
        <>
          <p>Waiting for payment confirmation…</p>
          <PendingActions orderId={order.id} showSimulator={process.env.NODE_ENV !== "production"} />
        </>
      )}
      <p><a href="/">Back to the store</a></p>
    </main>
  );
}

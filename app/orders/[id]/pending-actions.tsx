/**
 * Shown while an order is pending: refreshes the page every few seconds so the webhook's result appears
 * on its own, and in development offers buttons that simulate the gateway's webhook.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const REFRESH_MS = 3000;

/**
 * Auto-refresh plus the dev-only webhook simulator.
 *
 * @param props.orderId - The pending order.
 * @param props.showSimulator - Whether to show the simulate buttons (development only).
 * @returns The controls.
 */
export function PendingActions({ orderId, showSimulator }: { orderId: string; showSimulator: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  /**
   * Asks the dev route to send a signed webhook for this order, then re-reads the order.
   *
   * @param outcome - Which event to send.
   * @returns Resolves once the page has refreshed or the error is shown.
   */
  async function simulate(outcome: "succeeded" | "failed"): Promise<void> {
    setError(null);
    const res = await fetch("/api/dev/webhook", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId, outcome }) });
    if (!res.ok) return setError(`The webhook route answered ${res.status}.`);
    router.refresh();
  }

  if (!showSimulator) return null;
  return (
    <div style={{ border: "1px dashed #9ca3af", borderRadius: 8, padding: 12 }}>
      <p style={{ margin: 0, fontSize: 14 }}>Development only: send the webhook your gateway would send.</p>
      <button onClick={() => simulate("succeeded")}>payment_intent.succeeded</button>{" "}
      <button onClick={() => simulate("failed")}>payment_intent.payment_failed</button>
      {error && <p role="alert" style={{ color: "#b42318" }}>{error}</p>}
    </div>
  );
}

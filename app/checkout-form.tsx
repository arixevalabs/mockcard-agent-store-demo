/**
 * The checkout button, with a test-outcome picker. A success goes to the order page; a decline is shown
 * here straight away.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const SCENARIOS = [
  ["success", "Payment succeeds"],
  ["insufficient_funds", "Declined: insufficient funds"],
  ["do_not_honor", "Declined: do not honor"],
  ["expired_card", "Declined: expired card"],
] as const;

/**
 * The checkout form.
 *
 * @returns The form.
 */
export function CheckoutForm() {
  const router = useRouter();
  const [scenario, setScenario] = useState<string>("success");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  /**
   * Starts the checkout and handles the result.
   *
   * @returns Resolves when the result is shown or the page has moved on.
   */
  async function checkout(): Promise<void> {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario }) });
      const body = (await res.json()) as { orderId?: string; message?: string };
      if (body.orderId) return router.push(`/orders/${body.orderId}`);
      setMessage(res.status === 402 ? `${body.message} Try another card.` : "Checkout is unavailable right now. Please try again.");
    } catch {
      setMessage("Checkout is unavailable right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <label>
        Test outcome{" "}
        <select value={scenario} onChange={(e) => setScenario(e.target.value)}>
          {SCENARIOS.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>{" "}
      <button onClick={checkout} disabled={busy}>{busy ? "Paying…" : "Buy now"}</button>
      {message && <p role="alert" style={{ color: "#b42318" }}>{message}</p>}
    </div>
  );
}

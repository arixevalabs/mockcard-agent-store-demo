/**
 * The checkout route, with MockCard's API answers stubbed: a success creates a pending order, a decline
 * returns the gateway's message and creates nothing.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { afterEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/checkout/route";
import { getDb } from "@/lib/db";
import { getOrder } from "@/lib/orders";

afterEach(() => vi.unstubAllGlobals());

/**
 * Counts every order in the database.
 *
 * @returns The number of orders.
 */
const totalOrders = () => Number((getDb().prepare("SELECT count(*) AS n FROM orders").get() as { n: number }).n);

/**
 * Makes the next MockCard API call answer with the given status and body.
 *
 * @param status - HTTP status.
 * @param body - JSON body.
 * @returns The fetch mock, to inspect the request.
 */
function mockMockCard(status: number, body: unknown) {
  const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/**
 * Calls the checkout route.
 *
 * @param scenario - The test outcome.
 * @returns The route's response.
 */
const checkout = (scenario: string) =>
  POST(new Request("http://localhost/api/checkout", { method: "POST", body: JSON.stringify({ scenario }) }));

test("a successful checkout creates a pending order for $24.00", async () => {
  const fetchMock = mockMockCard(201, { status: "success", payment_intent_id: "pi_test_checkout", scenario: "success" });
  const res = await checkout("success");
  const { orderId } = (await res.json()) as { orderId: string };

  expect(res.status).toBe(200);
  expect(getOrder(orderId)).toMatchObject({ status: "pending", amount: 2400, currency: "usd" });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ scenario: "success", amount: 2400, currency: "usd" });
});

test("a declined checkout shows the reason and creates no order", async () => {
  const before = totalOrders();
  mockMockCard(402, { error: { code: "card_declined", message: "Your card has insufficient funds.", decline_code: "insufficient_funds" } });
  const res = await checkout("insufficient_funds");

  expect(res.status).toBe(402);
  expect(await res.json()).toEqual({ declined: true, message: "Your card has insufficient funds." });
  expect(totalOrders()).toBe(before);
});

test("an unreachable MockCard is a 502, not a crash", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
  expect((await checkout("success")).status).toBe(502);
});

/**
 * The store's one product. A single source for the name, price and image used by the product page,
 * the checkout route and the order page.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */

export const PRODUCT = {
  name: "Aster steel water bottle",
  priceCents: 2400,
  currency: "usd",
  /** Saved by the agent in Part 1 (KLING AI). The repo ships a placeholder. */
  image: "/product.png",
} as const;

/**
 * Formats an amount for display.
 *
 * @param cents - Amount in the smallest currency unit.
 * @param currency - ISO 4217 code.
 * @returns For example "$24.00".
 */
export function formatPrice(cents: number, currency: string = PRODUCT.currency): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

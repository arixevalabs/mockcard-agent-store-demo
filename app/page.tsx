/**
 * The product page: the image from Part 1 (KLING AI), the price, and the checkout.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { formatPrice, PRODUCT } from "@/lib/product";
import { CheckoutForm } from "./checkout-form";

/**
 * The product page.
 *
 * @returns The page.
 */
export default function ProductPage() {
  return (
    <main>
      {/* eslint-disable-next-line @next/next/no-img-element -- one local image, no optimisation needed */}
      <img src={PRODUCT.image} alt={PRODUCT.name} width={480} height={480} style={{ width: "100%", maxWidth: 480, height: "auto", borderRadius: 12, background: "#eef0f3" }} />
      <h1 style={{ marginBottom: 0 }}>{PRODUCT.name}</h1>
      <p style={{ fontSize: 22, marginTop: 4 }}>{formatPrice(PRODUCT.priceCents)}</p>
      <p>Insulated stainless steel. Keeps drinks cold for 24 hours and hot for 12.</p>
      <CheckoutForm />
    </main>
  );
}

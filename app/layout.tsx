/**
 * Root layout for the store.
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PRODUCT } from "@/lib/product";

export const metadata: Metadata = {
  title: `${PRODUCT.name} | Agent store demo`,
  description: "A one-product store built by an AI coding agent: image from KLING AI, payment testing with MockCard.",
};

/**
 * The HTML shell.
 *
 * @param props.children - The page.
 * @returns The document.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 720, margin: "48px auto", padding: "0 16px", lineHeight: 1.6, color: "#1f2933" }}>
        {children}
        <footer style={{ marginTop: 48, fontSize: 13, color: "#6b7280" }}>
          Demo store. Test outcomes only: no real payments, cards or customer data.
        </footer>
      </body>
    </html>
  );
}

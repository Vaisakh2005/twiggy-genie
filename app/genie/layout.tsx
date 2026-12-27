import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Twiggy Genie",
  description: "Find a dish, review your cart, and order with Genie.",
};

export default function GenieLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}

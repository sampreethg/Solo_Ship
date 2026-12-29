import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Welcome to ShelfMind — Read. Recall. Rise.",
  description:
    "Discover ShelfMind (SoloShip), the zero-PII reading and active-recall platform powered by Sarvam AI.",
  alternates: {
    canonical: "/",
  },
};

export default function WelcomeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In or Create Anonymous Account",
  description:
    "Sign in to ShelfMind or create a zero-PII anonymous reading account using only a username and password — no email or phone required.",
  alternates: {
    canonical: "/login",
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

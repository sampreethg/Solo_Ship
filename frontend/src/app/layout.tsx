import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";

export const metadata: Metadata = {
  title: "ShelfMind — Read. Recall. Rise.",
  description:
    "Anonymous reading & active-recall arena. Listen in your preferred language and remember what you read.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-[#352972]/20 selection:text-[#1E1645]">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}

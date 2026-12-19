import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Waffle Point · Ledger",
  description: "Collections, expenses and cash position for The Waffle Point.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

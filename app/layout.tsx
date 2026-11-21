import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Soliloquist",
  description: "Generate realistic Fiverr-style conversations",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

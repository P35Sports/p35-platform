import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "P35 Platform",
  description: "P35 Sports — piattaforma portieri",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}

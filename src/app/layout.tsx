import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Es Teler Creamy Ripi",
  description: "Katalog kuliner & pemesanan WhatsApp Es Teler Creamy Ripi",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}

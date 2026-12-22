import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Es Teler Creamy Ripi — Katalog & Checkout WhatsApp",
  description: "Pemesanan Es Teler Creamy Ripi via WhatsApp (083874105477), buka setiap hari 10.00 - 17.00 WIB.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="bg-[#FAF7F2] text-[#211A12] antialiased">{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Es Teler Creamy Ripi",
  description: "Katalog kuliner & pemesanan WhatsApp Es Teler Creamy Ripi",
  appleWebApp: { title: "Ripi Food", capable: true },
  icons: { icon: "/icon.png", apple: "/app-icon/180" },
};

export const viewport: Viewport = {
  themeColor: "#8B1E24",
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

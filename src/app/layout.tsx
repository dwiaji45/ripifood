import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RiPi Food • Es Teler Creamy & Camilan",
  description: "Es Teler Creamy, aneka minuman rasa, camilan & dessert. Pesan via WhatsApp.",
  appleWebApp: { title: "RiPi Food", capable: true },
  icons: { icon: "/icon.png", apple: "/apple-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#005C55",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@600;700&family=Rubik:wght@400;500;600&display=swap"
        />
      </head>
      <body className="bg-surface text-ink font-sans">{children}</body>
    </html>
  );
}

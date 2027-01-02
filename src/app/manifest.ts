import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "RiPi Food",
    short_name: "RiPi Food",
    description: "Es Teler Creamy, aneka minuman & camilan. Pesan via WhatsApp.",
    lang: "id",
    start_url: "/",
    display: "standalone",
    background_color: "#F7FAF8",
    theme_color: "#005C55",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

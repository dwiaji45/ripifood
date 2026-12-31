import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Es Teler Creamy Ripi",
    short_name: "Ripi Food",
    description: "Pesan es teler creamy & camilan via WhatsApp",
    lang: "id",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#8B1E24",
    icons: [
      { src: "/app-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png" },
      { src: "/app-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

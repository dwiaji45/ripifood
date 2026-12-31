import { ImageResponse } from "next/og";
import { loadSettings } from "../../../lib/db-map";

// Ikon aplikasi dibuat dari logo toko di Pengaturan, jadi ikut berubah saat logo diganti.
export const revalidate = 3600;

export async function generateStaticParams() {
  return [];
}

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  if (!["180", "192", "512"].includes(size)) return new Response("Not found", { status: 404 });
  const px = Number(size);
  const logoUrl = await loadSettings()
    .then((s) => s.logoUrl)
    .catch(() => "");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: logoUrl ? "#FFFFFF" : "#8B1E24",
          color: "#FFFFFF",
          fontSize: px * 0.4,
          fontWeight: 700,
        }}
      >
        {logoUrl ? (
          // Ruang tepi 10% agar logo tidak terpotong ikon bulat Android.
          <img src={logoUrl} width={px * 0.8} height={px * 0.8} style={{ objectFit: "contain" }} />
        ) : (
          "RF"
        )}
      </div>
    ),
    { width: px, height: px }
  );
}

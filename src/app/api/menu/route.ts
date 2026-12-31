import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";
import { loadSettings, toProduct } from "../../../lib/db-map";
import { RIPI_POSTER_CATALOG } from "../../../lib/ripi-catalog";
import { DEFAULT_SETTINGS } from "../../../lib/whatsapp-checkout";

export const dynamic = "force-dynamic";

// Publik: menu + pengaturan toko untuk halaman pelanggan.
export async function GET() {
  const fallback = { source: "local", products: RIPI_POSTER_CATALOG, settings: DEFAULT_SETTINGS };
  if (!supabase) return NextResponse.json(fallback);
  try {
    const { data, error } = await supabase.from("products").select("*").order("name");
    if (error) throw new Error(error.message);
    const settings = await loadSettings();
    if (!data.length) return NextResponse.json({ ...fallback, settings });
    // Disimpan sebentar di CDN Vercel supaya menu cepat muncul. Perubahan di admin
    // bisa terlambat tampil sekitar 1-2 menit; harga & stok tetap dicek ulang saat pesan.
    return NextResponse.json(
      {
        source: "supabase",
        products: data.map(toProduct).filter((p) => p.available),
        settings,
      },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" } }
    );
  } catch (e) {
    console.error("menu", e);
    return NextResponse.json(fallback);
  }
}

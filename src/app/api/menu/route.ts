import { NextResponse } from "next/server";
import { getDb } from "../../../lib/db";
import { loadSettings, toProduct } from "../../../lib/db-map";
import seed from "../../../lib/seed.json";

export const dynamic = "force-dynamic";

// Publik: menu + pengaturan toko untuk halaman pelanggan.
export async function GET() {
  try {
    const db = await getDb();
    if (db) {
      const { results } = await db.prepare("SELECT * FROM products WHERE available = 1 ORDER BY name").all();
      return NextResponse.json({ source: "database", products: results.map(toProduct), settings: await loadSettings(db) });
    }
  } catch (e) {
    console.error("menu", e);
  }
  return NextResponse.json({ source: "local", products: seed.products, settings: seed.settings });
}

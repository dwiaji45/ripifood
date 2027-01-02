import { NextResponse } from "next/server";
import { getDb } from "../../../lib/db";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";
import { loadSettings } from "../../../lib/db-map";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  return NextResponse.json({ ok: true, data: await loadSettings(db) });
}

export async function PUT(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const s: any = await req.json().catch(() => null);
  const money = [s?.packagingFeeIdr, s?.deliveryFeeIdr];
  if (
    !s?.brandName?.trim() || !s?.whatsappRaw?.trim() ||
    !money.every((n) => Number.isInteger(n) && n >= 0) ||
    !(Number.isInteger(s.openHourWib) && Number.isInteger(s.closeHourWib) &&
      s.openHourWib >= 0 && s.closeHourWib <= 24 && s.openHourWib < s.closeHourWib)
  ) {
    return fail("Periksa kembali isian pengaturan (jam buka harus lebih kecil dari jam tutup).");
  }
  await db
    .prepare("INSERT INTO settings (id, data) VALUES (1, ?1) ON CONFLICT (id) DO UPDATE SET data = excluded.data")
    .bind(JSON.stringify(s)).run();
  return NextResponse.json({ ok: true });
}

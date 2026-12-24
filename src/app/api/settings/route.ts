import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";
import { loadSettings } from "../../../lib/db-map";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  try {
    return NextResponse.json({ ok: true, data: await loadSettings() });
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function PUT(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const s = await req.json().catch(() => null);
  const money = [s?.packagingFeeIdr, s?.deliveryFeeIdr];
  if (
    !s?.brandName?.trim() || !s?.whatsappRaw?.trim() ||
    !money.every((n) => Number.isInteger(n) && n >= 0) ||
    !(Number.isInteger(s.openHourWib) && Number.isInteger(s.closeHourWib) &&
      s.openHourWib >= 0 && s.closeHourWib <= 24 && s.openHourWib < s.closeHourWib)
  ) {
    return fail("Periksa kembali isian pengaturan (jam buka harus lebih kecil dari jam tutup).");
  }
  const { error } = await supabase.from("settings").upsert({ id: 1, data: s });
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { supabase } from "../../../../lib/supabase";
import {
  COOKIE, SESSION_SECONDS, createToken, fail, isAdmin, noDatabase, pinMatches,
} from "../../../../lib/admin-auth";

export const dynamic = "force-dynamic";

const cookie = (value: string, maxAge: number) => ({
  name: COOKIE, value, maxAge, httpOnly: true, sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production", path: "/",
});

export async function GET(req: Request) {
  return NextResponse.json({ ok: isAdmin(req) });
}

export async function POST(req: Request) {
  if (!process.env.ADMIN_PIN) return fail("ADMIN_PIN belum diatur di environment.", 503);
  if (!supabase) return noDatabase();
  // Di Vercel header ini diisi platform, bukan oleh pengunjung.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  // Catat percobaan dulu, baru hitung, agar tebakan paralel tidak lolos.
  const logged = await supabase.from("login_attempts").insert({ ip });
  const recent = await supabase
    .from("login_attempts").select("ip", { count: "exact", head: true }).eq("ip", ip).gte("created_at", since);
  if (logged.error || recent.error) return fail("Database belum siap. Jalankan supabase/schema.sql.", 503);
  if ((recent.count ?? 0) > 5) return fail("Terlalu banyak percobaan. Coba lagi 15 menit.", 429);

  const body = await req.json().catch(() => null);
  if (!pinMatches(String(body?.pin ?? ""))) return fail("PIN salah.", 401);
  await supabase.from("login_attempts").delete().eq("ip", ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie(createToken(), SESSION_SECONDS));
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie("", 0));
  return res;
}

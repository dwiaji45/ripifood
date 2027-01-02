import { NextResponse } from "next/server";
import { getDb } from "../../../../lib/db";
import {
  COOKIE, SESSION_SECONDS, createToken, fail, isAdmin, noDatabase, pinMatches,
} from "../../../../lib/admin-auth";

export const dynamic = "force-dynamic";

const cookie = (value: string, maxAge: number) => ({
  name: COOKIE, value, maxAge, httpOnly: true, sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production", path: "/",
});

export async function GET(req: Request) {
  return NextResponse.json({ ok: await isAdmin(req) });
}

export async function POST(req: Request) {
  if (!process.env.ADMIN_PIN) return fail("ADMIN_PIN belum diatur di Variables and Secrets.", 503);
  const db = await getDb();
  if (!db) return noDatabase();
  // cf-connecting-ip diisi Cloudflare, bukan oleh pengunjung.
  const ip = req.headers.get("cf-connecting-ip") || "unknown";
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  // Catat percobaan dulu, baru hitung, agar tebakan paralel tidak lolos.
  await db.prepare("INSERT INTO login_attempts (ip) VALUES (?1)").bind(ip).run();
  const recent = await db
    .prepare("SELECT count(*) AS n FROM login_attempts WHERE ip = ?1 AND created_at >= ?2")
    .bind(ip, since).first<{ n: number }>();
  if ((recent?.n ?? 0) > 5) return fail("Terlalu banyak percobaan. Coba lagi 15 menit.", 429);

  const body = await req.json().catch(() => null);
  if (!pinMatches(String((body as any)?.pin ?? ""))) return fail("PIN salah.", 401);
  await db.prepare("DELETE FROM login_attempts WHERE ip = ?1").bind(ip).run();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie(await createToken(), SESSION_SECONDS));
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(cookie("", 0));
  return res;
}

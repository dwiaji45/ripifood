import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "./db";

export const COOKIE = "ripi_admin";
export const SESSION_SECONDS = 60 * 60 * 12;

// Kunci acak dibuat otomatis dan disimpan di D1, supaya cookie admin tidak bisa
// dipalsukan hanya dengan menebak PIN.
async function sign(value: string): Promise<string> {
  const db = await getDb();
  const row = await db?.prepare("SELECT value FROM meta WHERE key = 'session_secret'").first<{ value: string }>();
  if (!row) throw new Error("Database belum siap.");
  return createHmac("sha256", `${row.value}|${process.env.ADMIN_PIN}`).update(value).digest("hex");
}

const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export const pinMatches = (pin: string) =>
  Boolean(process.env.ADMIN_PIN) && same(pin, process.env.ADMIN_PIN as string);

export async function createToken(): Promise<string> {
  const exp = String(Date.now() + SESSION_SECONDS * 1000);
  return `${exp}.${await sign(exp)}`;
}

export async function isAdmin(req: Request): Promise<boolean> {
  if (!process.env.ADMIN_PIN) return false;
  const token = req.headers.get("cookie")?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1];
  const [exp, sig] = (token || "").split(".");
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  return same(sig, await sign(exp));
}

export const unauthorized = () =>
  NextResponse.json({ ok: false, error: "Sesi admin tidak valid, silakan masuk lagi." }, { status: 401 });

export const fail = (error: string, status = 400) =>
  NextResponse.json({ ok: false, error }, { status });

export const noDatabase = () => fail("Database belum dikonfigurasi (binding D1 bernama DB).", 503);

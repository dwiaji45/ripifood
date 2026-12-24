import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const COOKIE = "ripi_admin";
export const SESSION_SECONDS = 60 * 60 * 12;

const sign = (value: string) =>
  createHmac("sha256", `${process.env.ADMIN_PIN}|${process.env.SUPABASE_SERVICE_ROLE_KEY}`)
    .update(value)
    .digest("hex");

const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export const pinMatches = (pin: string) =>
  Boolean(process.env.ADMIN_PIN) && same(pin, process.env.ADMIN_PIN as string);

export function createToken(): string {
  const exp = String(Date.now() + SESSION_SECONDS * 1000);
  return `${exp}.${sign(exp)}`;
}

export function isAdmin(req: Request): boolean {
  if (!process.env.ADMIN_PIN) return false;
  const token = req.headers.get("cookie")?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1];
  const [exp, sig] = (token || "").split(".");
  return Boolean(exp && sig) && same(sig, sign(exp)) && Number(exp) > Date.now();
}

export const unauthorized = () =>
  NextResponse.json({ ok: false, error: "Sesi admin tidak valid, silakan masuk lagi." }, { status: 401 });

export const fail = (error: string, status = 400) =>
  NextResponse.json({ ok: false, error }, { status });

export const noDatabase = () => fail("Database belum dikonfigurasi.", 503);

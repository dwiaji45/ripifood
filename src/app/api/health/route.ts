import { NextResponse } from "next/server";
import { getDb } from "../../../lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let ok = false;
  const start = Date.now();
  try {
    const db = await getDb();
    if (db) {
      await db.prepare("SELECT id FROM products LIMIT 1").first();
      ok = true;
    }
  } catch (e) {
    console.error("health", e);
  }
  return NextResponse.json({ ok, ms: Date.now() - start, time: new Date().toISOString() }, { status: ok ? 200 : 503 });
}

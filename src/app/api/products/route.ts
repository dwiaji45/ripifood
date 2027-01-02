import { NextResponse } from "next/server";
import { getDb, upsertProductsSql } from "../../../lib/db";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";
import { toProduct } from "../../../lib/db-map";
import type { MenuProduct } from "../../../lib/whatsapp-checkout";

export const dynamic = "force-dynamic";

const validPrice = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 10_000_000;

function validProduct(p: MenuProduct) {
  return (
    typeof p?.id === "string" && p.id.length > 0 &&
    typeof p.name === "string" && p.name.trim().length > 0 &&
    (p.type === "Minuman" || p.type === "Makanan") && typeof p.category === "string" &&
    validPrice(p.priceIdr) &&
    Array.isArray(p.variants) && p.variants.every((v) => typeof v === "string") &&
    Array.isArray(p.addons) && p.addons.every((a) => typeof a?.name === "string" && validPrice(a.priceIdr))
  );
}

export async function GET(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const { results } = await db.prepare("SELECT * FROM products ORDER BY updated_at DESC, name").all();
  return NextResponse.json({ ok: true, data: results.map(toProduct) });
}

// Menerima satu produk atau array. ?onlyNew=1 tidak menimpa yang sudah ada.
export async function POST(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const body: any = await req.json().catch(() => null);
  const list: MenuProduct[] = Array.isArray(body) ? body : [body];
  if (!list.length || list.length > 200 || !list.every(validProduct)) return fail("Data menu tidak valid.");
  const onlyNew = new URL(req.url).searchParams.get("onlyNew") === "1";
  await db.prepare(upsertProductsSql(onlyNew)).bind(JSON.stringify(list)).run();
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("id wajib diisi");
  await db.prepare("DELETE FROM products WHERE id = ?1").bind(id).run();
  return NextResponse.json({ ok: true });
}

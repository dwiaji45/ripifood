import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";
import { fromProduct, toProduct } from "../../../lib/db-map";
import type { MenuProduct } from "../../../lib/whatsapp-checkout";

export const dynamic = "force-dynamic";

const validPrice = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 10_000_000;

function validProduct(p: MenuProduct) {
  return (
    typeof p?.id === "string" && p.id.length > 0 &&
    typeof p.name === "string" && p.name.trim().length > 0 &&
    validPrice(p.priceIdr) &&
    Array.isArray(p.variants) && p.variants.every((v) => typeof v === "string") &&
    Array.isArray(p.addons) && p.addons.every((a) => typeof a?.name === "string" && validPrice(a.priceIdr))
  );
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const { data, error } = await supabase.from("products").select("*").order("updated_at", { ascending: false });
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true, data: data.map(toProduct) });
}

// Menerima satu produk atau array (untuk import katalog). ?onlyNew=1 tidak menimpa yang sudah ada.
export async function POST(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const body = await req.json().catch(() => null);
  const list: MenuProduct[] = Array.isArray(body) ? body : [body];
  if (!list.length || list.length > 200 || !list.every(validProduct)) return fail("Data menu tidak valid.");
  const onlyNew = new URL(req.url).searchParams.get("onlyNew") === "1";
  const { error } = await supabase
    .from("products")
    .upsert(list.map(fromProduct), { onConflict: "id", ignoreDuplicates: onlyNew });
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("id wajib diisi");
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true });
}

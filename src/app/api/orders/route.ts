import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";
import { loadSettings, toProduct } from "../../../lib/db-map";
import { notifyTelegram } from "../../../lib/telegram";
import { getUnitPrice } from "../../../lib/pricing";
import { buildRipiWhatsAppCheckout, type FulfillmentMode } from "../../../lib/whatsapp-checkout";

export const dynamic = "force-dynamic";

const MODES: FulfillmentMode[] = ["Pickup", "Delivery", "Pre-Order"];
const STATUSES = ["Baru", "Diproses", "Selesai", "Batal"];
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const newCode = () => `RIPI-${randomBytes(4).toString("hex").toUpperCase()}`;

// Publik: pelanggan membuat pesanan. Harga SELALU dihitung ulang dari database.
export async function POST(req: Request) {
  if (!supabase) return noDatabase();
  const body = await req.json().catch(() => null);
  const admin = isAdmin(req);
  const name = text(body?.customerName, 60);
  const mode = body?.mode as FulfillmentMode;
  if (!name || !MODES.includes(mode)) return fail("Nama dan mode pesanan wajib diisi.");

  // Order manual oleh admin (pesanan di tempat / lewat telepon).
  if (admin && body.manualTotalIdr !== undefined) {
    const total = Number(body.manualTotalIdr);
    if (!Number.isInteger(total) || total < 0) return fail("Total tidak valid.");
    const { error } = await supabase.from("orders").insert({
      id: newCode(), customer_name: name, mode, total_idr: total, subtotal_idr: total,
      notes: text(body.notes, 240),
    });
    if (error) return fail(error.message, 500);
    return NextResponse.json({ ok: true });
  }

  const phone = text(body.customerPhone, 25);
  const address = text(body.address, 180);
  const notes = text(body.notes, 240);
  if (mode === "Delivery" && !address) return fail("Alamat wajib diisi untuk Delivery.");
  const lines: any[] = Array.isArray(body.items) ? body.items : [];
  if (!lines.length || lines.length > 30) return fail("Keranjang tidak valid.");

  const { data, error } = await supabase
    .from("products").select("*").in("id", lines.map((l) => String(l?.productId)));
  if (error) return fail(error.message, 500);
  const byId = new Map(data.map((r) => [r.id, toProduct(r)]));

  const items = [];
  for (const line of lines) {
    const product = byId.get(line?.productId);
    if (!product?.available) return fail("Ada menu yang sudah habis. Muat ulang halaman lalu pilih lagi.", 409);
    const qty = Number(line.qty);
    const variant = text(line.variant, 60);
    const addons: string[] = Array.isArray(line.addons) ? [...new Set<string>(line.addons.map(String))] : [];
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) return fail("Jumlah tidak valid.");
    if (product.variants.length && !product.variants.includes(variant)) return fail("Varian tidak valid.", 409);
    if (!addons.every((a) => product.addons.some((x) => x.name === a))) return fail("Topping tidak valid.", 409);
    items.push({
      productId: product.id, name: product.name, variant, addons, qty,
      unitPriceIdr: getUnitPrice(product, variant, addons),
    });
  }

  // Rem sederhana anti-spam: maksimal 40 pesanan per 10 menit untuk seluruh toko.
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const recent = await supabase.from("orders").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((recent.count ?? 0) >= 40) return fail("Sistem sedang ramai, silakan pesan langsung via WhatsApp.", 429);

  const settings = await loadSettings();
  if (settings.isClosed) {
    return fail(settings.closedNote || "Toko sedang tutup. Silakan pesan lagi nanti.", 409);
  }
  const orderCode = newCode();
  const checkout = buildRipiWhatsAppCheckout({
    orderCode, customerName: name, customerPhone: phone, address, notes,
    fulfillmentMode: mode, items, settings,
    packagingFeeIdr: settings.packagingFeeIdr, deliveryFeeIdr: settings.deliveryFeeIdr,
  });
  const inserted = await supabase.from("orders").insert({
    id: orderCode, customer_name: name, customer_phone: phone, mode, address, notes, items,
    is_preorder: checkout.isPreOrder, subtotal_idr: checkout.subtotalIdr,
    packaging_idr: checkout.packagingFeeIdr, shipping_idr: checkout.deliveryFeeIdr,
    total_idr: checkout.totalIdr,
  });
  if (inserted.error) return fail(inserted.error.message, 500);
  await notifyTelegram(`PESANAN BARU\n\n${checkout.message.replace(/\*/g, "")}`);
  return NextResponse.json({ ok: true, url: checkout.url, orderCode, totalIdr: checkout.totalIdr });
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const q = new URL(req.url).searchParams;
  const from = q.get("from");
  const to = q.get("to");
  // Supabase membatasi 1000 baris per permintaan, jadi ambil per halaman.
  const rows: any[] = [];
  for (let page = 0; page < 20; page++) {
    let query = supabase.from("orders").select("*").order("created_at", { ascending: false });
    if (from) query = query.gte("created_at", `${from}T00:00:00+07:00`);
    if (to) query = query.lte("created_at", `${to}T23:59:59.999+07:00`);
    const { data, error } = await query.range(page * 1000, page * 1000 + 999);
    if (error) return fail(error.message, 500);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return NextResponse.json({ ok: true, data: rows });
}

export async function PATCH(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const body = await req.json().catch(() => null);
  if (!body?.id || !STATUSES.includes(body.status)) return fail("Status tidak valid.");
  const { error } = await supabase.from("orders").update({ status: body.status }).eq("id", body.id);
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true });
}

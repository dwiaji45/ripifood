import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "../../../lib/db";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";
import { loadSettings, toOrder, toProduct } from "../../../lib/db-map";
import { notifyTelegram } from "../../../lib/telegram";
import { getUnitPrice } from "../../../lib/pricing";
import {
  buildRipiWhatsAppCheckout, checkSchedule, MODES, PAYMENTS, PREORDER_MIN_QTY,
  type FulfillmentMode, type PaymentMethod,
} from "../../../lib/whatsapp-checkout";

export const dynamic = "force-dynamic";

const STATUSES = ["Baru", "Diproses", "Selesai", "Batal"];
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const newCode = () => `RIPI-${randomBytes(4).toString("hex").toUpperCase()}`;

// Publik: pelanggan membuat pesanan. Harga SELALU dihitung ulang dari database.
export async function POST(req: Request) {
  const db = await getDb();
  if (!db) return noDatabase();
  const body: any = await req.json().catch(() => null);
  const name = text(body?.customerName, 60);
  const mode = body?.mode as FulfillmentMode;
  if (!name || !MODES.includes(mode)) return fail("Nama dan mode pesanan wajib diisi.");

  // Order manual oleh admin (pesanan di tempat / lewat telepon).
  if (body.manualTotalIdr !== undefined) {
    if (!(await isAdmin(req))) return unauthorized();
    const total = Number(body.manualTotalIdr);
    if (!Number.isInteger(total) || total < 0) return fail("Total tidak valid.");
    await db
      .prepare("INSERT INTO orders (id, customer_name, mode, total_idr, subtotal_idr, notes) VALUES (?1,?2,?3,?4,?4,?5)")
      .bind(newCode(), name, mode, total, text(body.notes, 240)).run();
    return NextResponse.json({ ok: true });
  }

  const phone = text(body.customerPhone, 25);
  const address = text(body.address, 180);
  const notes = text(body.notes, 240);
  const payment = body.payment as PaymentMethod;
  if (!PAYMENTS.includes(payment)) return fail("Pilih metode pembayaran.");
  if (mode === "Delivery" && !address) return fail("Alamat wajib diisi untuk Delivery.");
  const lines: any[] = Array.isArray(body.items) ? body.items : [];
  if (!lines.length || lines.length > 60) return fail("Keranjang tidak valid.");

  const { results } = await db
    .prepare("SELECT * FROM products WHERE id IN (SELECT value FROM json_each(?1))")
    .bind(JSON.stringify(lines.map((l) => String(l?.productId)))).all();
  const byId = new Map(results.map((r: any) => [r.id, toProduct(r)]));

  const preorder = body.preorder === true;
  const maxQty = preorder ? 500 : 50;
  const items = [];
  for (const line of lines) {
    const product = byId.get(line?.productId);
    if (!product?.available) return fail("Ada menu yang sudah habis. Muat ulang halaman lalu pilih lagi.", 409);
    const qty = Number(line.qty);
    const variant = text(line.variant, 60);
    const addons: string[] = Array.isArray(line.addons) ? [...new Set<string>(line.addons.map(String))] : [];
    if (!Number.isInteger(qty) || qty < 1 || qty > maxQty) return fail("Jumlah tidak valid.");
    if (product.variants.length && !product.variants.includes(variant)) return fail("Varian tidak valid.", 409);
    if (!addons.every((a) => product.addons.some((x) => x.name === a))) return fail("Topping tidak valid.", 409);
    items.push({
      productId: product.id, name: product.name, variant, addons, qty,
      unitPriceIdr: getUnitPrice(product, variant, addons),
    });
  }

  // Rem sederhana anti-spam: maksimal 40 pesanan per 10 menit untuk seluruh toko.
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const recent = await db.prepare("SELECT count(*) AS n FROM orders WHERE created_at >= ?1").bind(since).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 40) return fail("Sistem sedang ramai, silakan pesan langsung via WhatsApp.", 429);

  const settings = await loadSettings(db);
  if (settings.isClosed) return fail(settings.closedNote || "Toko sedang tutup. Silakan pesan lagi nanti.", 409);
  if (payment === "QRIS" && !settings.qrisImageUrl) return fail("QRIS belum tersedia.", 409);
  if (payment === "Transfer" && !settings.bankInfo) return fail("Transfer belum tersedia.", 409);

  let schedule: { date: string; time: string } | undefined;
  if (preorder) {
    schedule = { date: text(body.scheduleDate, 10), time: text(body.scheduleTime, 5) };
    const problem = checkSchedule(schedule.date, schedule.time, settings);
    if (problem) return fail(problem);
    if (items.reduce((s, i) => s + i.qty, 0) < PREORDER_MIN_QTY) {
      return fail(`Pre-Order minimal ${PREORDER_MIN_QTY} porsi.`);
    }
  }

  const orderCode = newCode();
  const checkout = buildRipiWhatsAppCheckout({
    orderCode, customerName: name, customerPhone: phone, address, notes,
    fulfillmentMode: mode, payment, schedule, items, settings,
  });
  await db
    .prepare(
      `INSERT INTO orders (id, customer_name, customer_phone, mode, payment, is_preorder, schedule_date, schedule_time,
         dp_idr, address, items, subtotal_idr, packaging_idr, shipping_idr, total_idr, notes)
       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16)`
    )
    .bind(
      orderCode, name, phone, mode, payment, checkout.isPreOrder ? 1 : 0, schedule?.date ?? null,
      schedule?.time ?? null, checkout.dpIdr, address, JSON.stringify(items), checkout.subtotalIdr,
      checkout.packagingFeeIdr, checkout.deliveryFeeIdr, checkout.totalIdr, notes
    )
    .run();
  await notifyTelegram(`PESANAN BARU\n\n${checkout.message.replace(/\*/g, "")}`);
  return NextResponse.json({ ok: true, url: checkout.url, orderCode, totalIdr: checkout.totalIdr });
}

export async function GET(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const q = new URL(req.url).searchParams;
  // Rentang tanggal dipilih dalam WIB, data disimpan dalam UTC.
  const iso = (value: string | null, fallback: string) => {
    const d = new Date(value ?? "");
    return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
  };
  const from = iso(q.get("from") && `${q.get("from")}T00:00:00+07:00`, "0000");
  const to = iso(q.get("to") && `${q.get("to")}T23:59:59.999+07:00`, "9999");
  const { results } = await db
    .prepare("SELECT * FROM orders WHERE created_at >= ?1 AND created_at <= ?2 ORDER BY created_at DESC LIMIT 2000")
    .bind(from, to).all();
  return NextResponse.json({ ok: true, data: results.map(toOrder) });
}

export async function PATCH(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const body: any = await req.json().catch(() => null);
  if (!body?.id || !STATUSES.includes(body.status)) return fail("Status tidak valid.");
  await db.prepare("UPDATE orders SET status = ?1 WHERE id = ?2").bind(body.status, String(body.id)).run();
  return NextResponse.json({ ok: true });
}

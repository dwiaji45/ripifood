import { NextResponse } from "next/server";
import { getDb } from "../../../lib/db";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const q = new URL(req.url).searchParams;
  const { results } = await db
    .prepare("SELECT * FROM ledger_entries WHERE entry_date >= ?1 AND entry_date <= ?2 ORDER BY entry_date DESC, id LIMIT 5000")
    .bind(q.get("from") || "0000", q.get("to") || "9999").all();
  return NextResponse.json({ ok: true, data: results });
}

// Hanya pengeluaran manual; pemasukan dibuat otomatis oleh trigger database.
export async function POST(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const b: any = await req.json().catch(() => null);
  const amount = Number(b?.amountIdr);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b?.date ?? "") || !b?.category?.trim() || !Number.isInteger(amount) || amount <= 0) {
    return fail("Isi tanggal, kategori, dan nominal pengeluaran.");
  }
  await db
    .prepare("INSERT INTO ledger_entries (id, entry_date, type, category, amount_idr, notes) VALUES (?1,?2,'expense',?3,?4,?5)")
    .bind(crypto.randomUUID(), b.date, String(b.category).slice(0, 40), amount, String(b.notes ?? "").slice(0, 200))
    .run();
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("id wajib diisi");
  await db.prepare("DELETE FROM ledger_entries WHERE id = ?1 AND type = 'expense'").bind(id).run();
  return NextResponse.json({ ok: true });
}

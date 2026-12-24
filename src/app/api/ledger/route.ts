import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const q = new URL(req.url).searchParams;
  const rows: any[] = [];
  for (let page = 0; page < 20; page++) {
    let query = supabase.from("ledger_entries").select("*").order("entry_date", { ascending: false }).order("id");
    if (q.get("from")) query = query.gte("entry_date", q.get("from"));
    if (q.get("to")) query = query.lte("entry_date", q.get("to"));
    const { data, error } = await query.range(page * 1000, page * 1000 + 999);
    if (error) return fail(error.message, 500);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return NextResponse.json({ ok: true, data: rows });
}

// Hanya pengeluaran manual; pemasukan dibuat otomatis oleh trigger database.
export async function POST(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const b = await req.json().catch(() => null);
  const amount = Number(b?.amountIdr);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b?.date ?? "") || !b?.category?.trim() || !Number.isInteger(amount) || amount <= 0) {
    return fail("Isi tanggal, kategori, dan nominal pengeluaran.");
  }
  const { error } = await supabase.from("ledger_entries").insert({
    entry_date: b.date, type: "expense", category: String(b.category).slice(0, 40),
    amount_idr: amount, notes: String(b.notes ?? "").slice(0, 200),
  });
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("id wajib diisi");
  const { error } = await supabase.from("ledger_entries").delete().eq("id", id).eq("type", "expense");
  if (error) return fail(error.message, 500);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";

export async function GET() {
  if (!supabase) {
    return NextResponse.json({ source: "local", data: [] });
  }
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ source: "local", error: error.message, data: [] }, { status: 200 });
  }
  return NextResponse.json({ source: "supabase", data: data || [] });
}

export async function POST(req: Request) {
  const body = await req.json();
  if (!supabase) {
    return NextResponse.json({ ok: false, source: "local" }, { status: 200 });
  }
  const row = {
    id: body.id,
    customer_name: body.customerName ?? body.customer_name ?? "Pelanggan",
    customer_phone: body.customerPhone ?? body.customer_phone ?? "",
    mode: body.mode || "Pickup",
    items: body.items || [],
    total_idr: Number(body.totalIdr ?? body.total_idr ?? 0),
    status: body.status || "Baru",
    notes: body.notes || "",
    created_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("orders").upsert(row);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, source: "supabase" });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ ok: false, error: "id wajib diisi" }, { status: 400 });
  }
  if (!supabase) {
    return NextResponse.json({ ok: false, source: "local" }, { status: 200 });
  }
  const { error } = await supabase.from("orders").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, source: "supabase" });
}

import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";

export const dynamic = "force-dynamic";

// Melakukan query sungguhan agar keep-alive menjaga project Supabase tetap aktif.
export async function GET() {
  const error = supabase
    ? (await supabase.from("products").select("id").limit(1)).error
    : { message: "not configured" };
  return NextResponse.json(
    { ok: !error, time: new Date().toISOString() },
    { status: error ? 503 : 200 }
  );
}

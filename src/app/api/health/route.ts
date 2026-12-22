import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";

export async function GET() {
  return NextResponse.json({
    ok: true,
    supabaseConfigured: Boolean(supabase),
    time: new Date().toISOString(),
  });
}

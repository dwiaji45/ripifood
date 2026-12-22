import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const folder = String(formData.get("folder") || "menu").replace(/[^a-zA-Z0-9_-]/g, "");

    if (!file) {
      return NextResponse.json({ ok: false, error: "File tidak ditemukan" }, { status: 400 });
    }

    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || "jpg"}`;
    const arrayBuffer = await file.arrayBuffer();

    if (supabase) {
      const bucket = "ripi-assets";
      const { error } = await supabase.storage.from(bucket).upload(path, arrayBuffer, {
        contentType: file.type || "image/jpeg",
        upsert: true,
      });

      if (!error) {
        const { data } = supabase.storage.from(bucket).getPublicUrl(path);
        return NextResponse.json({ ok: true, source: "supabase-storage", url: data.publicUrl });
      }
    }

    // Fallback data URL jika bucket belum dibuat di Supabase
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const mime = file.type || "image/jpeg";
    return NextResponse.json({
      ok: true,
      source: "inline",
      url: `data:${mime};base64,${base64}`,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Upload gagal" },
      { status: 500 }
    );
  }
}

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { supabase } from "../../../lib/supabase";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";

// Tipe ditentukan dari isi file, bukan dari nama atau header yang bisa dipalsukan.
function detect(b: Buffer): [string, string] | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return ["jpg", "image/jpeg"];
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return ["png", "image/png"];
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return ["webp", "image/webp"];
  return null;
}

export async function POST(req: Request) {
  if (!isAdmin(req)) return unauthorized();
  if (!supabase) return noDatabase();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail("File tidak ditemukan.");
  if (file.size > 2 * 1024 * 1024) return fail("Ukuran foto maksimal 2 MB.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = detect(bytes);
  if (!kind) return fail("Gunakan foto JPG, PNG, atau WEBP.");
  const folder = form?.get("folder") === "logo" ? "logo" : "menu";
  const path = `${folder}/${randomUUID()}.${kind[0]}`;
  const name = process.env.SUPABASE_BUCKET || "ripi-assets";
  const bucket = supabase.storage.from(name);
  const { error } = await bucket.upload(path, bytes, { contentType: kind[1] });
  if (error) return fail(`Upload ke bucket "${name}" gagal: ${error.message}`, 500);
  return NextResponse.json({ ok: true, url: bucket.getPublicUrl(path).data.publicUrl });
}

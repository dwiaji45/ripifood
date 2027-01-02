import { NextResponse } from "next/server";
import { getDb } from "../../../lib/db";
import { fail, isAdmin, noDatabase, unauthorized } from "../../../lib/admin-auth";

// Tipe ditentukan dari isi file, bukan dari nama atau header yang bisa dipalsukan.
function detect(b: Buffer): string | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

// Foto disimpan di D1 (base64). Satu baris D1 maksimal 2 MB, jadi file dibatasi 1,4 MB.
export async function POST(req: Request) {
  if (!(await isAdmin(req))) return unauthorized();
  const db = await getDb();
  if (!db) return noDatabase();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail("File tidak ditemukan.");
  if (file.size > 1_400_000) return fail("Ukuran foto terlalu besar (maksimal 1,4 MB).");
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = detect(bytes);
  if (!type) return fail("Gunakan foto JPG, PNG, atau WEBP.");
  const id = crypto.randomUUID();
  await db.prepare("INSERT INTO media (id, type, data) VALUES (?1,?2,?3)").bind(id, type, bytes.toString("base64")).run();
  return NextResponse.json({ ok: true, url: `/api/media/${id}` });
}

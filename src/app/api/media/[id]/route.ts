import { getDb } from "../../../../lib/db";

export const dynamic = "force-dynamic";

// Publik: menampilkan foto menu, logo, dan QRIS yang diunggah lewat admin.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  const row = await db?.prepare("SELECT type, data FROM media WHERE id = ?1").bind(id)
    .first<{ type: string; data: string }>();
  if (!row) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(row.data, "base64"), {
    // Tiap unggahan punya id baru, jadi aman disimpan lama di browser.
    headers: { "Content-Type": row.type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}

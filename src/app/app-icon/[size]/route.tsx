// Ikon aplikasi sekarang berupa file di folder public. Folder ini boleh dihapus.
export async function GET(req: Request) {
  return Response.redirect(new URL("/icon-192.png", req.url), 308);
}

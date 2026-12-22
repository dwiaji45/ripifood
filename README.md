# Es Teler Creamy Ripi

Web katalog kuliner, pemesanan WhatsApp, serta admin order, stok menu, pembukuan, dan laporan rentang tanggal berbasis **GitHub**, **Vercel**, dan **Supabase**.

## Informasi Operasional
- Brand: Es Teler Creamy Ripi
- WhatsApp Checkout: `083874105477` (`6283874105477` di `wa.me`)
- Jam Buka: Setiap hari `10.00 - 17.00 WIB` (`Asia/Jakarta`)
- Repo: `https://github.com/dwiaji45/ripifood.git` (arsip lama: `https://github.com/dwiaji45/ripi.git`)

## Fitur Utama
- Storefront: pencarian, filter kategori, varian & add-on, mode `Pickup` / `Delivery` / `Pre-Order`, drawer keranjang, dan pesan WhatsApp otomatis (`Pre-Order` di luar jam `10.00 - 17.00 WIB`).
- Admin: ringkasan KPI, grafik pendapatan vs pengeluaran, status order, stok & status dapur, pembukuan (`ledger_entries`), ekspor CSV, dan laporan harian/mingguan/bulanan/custom tanggal (`Asia/Jakarta`).
- Database & Keep-Alive: skema Supabase (`products`, `orders`, `order_items`, `ledger_entries`), `/api/health`, dan GitHub Actions cron.

## File Utama
- `.github/workflows/supabase-keepalive.yml`
- `supabase/schema.sql`
- `src/app/api/health/route.ts`
- `src/app/page.tsx` dan `src/app/admin/page.tsx`
- `src/lib/supabase.ts` dan `src/lib/whatsapp-checkout.ts`
- `.env.example`

## Environment Variables
```env
SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ADMIN_PIN=

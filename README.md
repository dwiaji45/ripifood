# Es Teler Creamy Ripi

Web katalog kuliner, pemesanan WhatsApp, serta admin order, stok menu, pembukuan, dan laporan rentang tanggal berbasis **GitHub**, **Vercel**, dan **Supabase**.

## Informasi Operasional
- Brand: Es Teler Creamy Ripi
- WhatsApp Checkout: `083874105477` (`6283874105477` di `wa.me`)
- Jam Buka: Setiap hari `10.00 - 17.00 WIB` (`Asia/Jakarta`)
- Repo: `https://github.com/dwiaji45/ripifood.git` (arsip lama: `https://github.com/dwiaji45/ripi.git`)

## Fitur
- Toko: pencarian, filter, varian & topping, Pickup / Delivery / Pre-Order, keranjang tersimpan, pesanan dicatat ke database lalu dibuka di WhatsApp. Harga dihitung ulang di server.
- Admin (`/admin`): pesanan masuk (otomatis diperbarui 30 detik), status Baru > Diproses > Selesai / Batal, menu & stok habis, pembukuan (pemasukan otomatis dari pesanan Selesai, pengeluaran manual), filter tanggal WIB, ekspor XLSX/CSV/PDF, pengaturan toko.

## Pasang / Upgrade
1. Cadangkan database, lalu jalankan `supabase/schema.sql` di Supabase SQL Editor. Tabel versi lama diganti nama menjadi `*_lama` (tidak dihapus).
2. Di Vercel > Settings > Environment Variables isi `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PIN` (minimal 8 karakter), dan `SUPABASE_BUCKET` bila nama bucket foto bukan `ripi-assets`. Jangan beri awalan `NEXT_PUBLIC_` pada service role key.
3. Di GitHub > Settings > Secrets > Actions isi `VERCEL_APP_URL`.
4. Push, deploy, masuk `/admin`, tab Menu, klik **Import Katalog Poster**, lalu periksa harga dan pengaturan toko.

## Pengembangan
`cp .env.example .env.local`, lalu `npm install && npm run dev`.

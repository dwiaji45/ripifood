# Es Teler Creamy Ripi

Aplikasi web katalog kuliner, pemesanan via WhatsApp, serta dashboard admin untuk riwayat order, stok menu, pembukuan, dan laporan rentang tanggal berbasis **GitHub**, **Vercel**, dan **Supabase**[span_0](start_span)[span_0](end_span)[span_1](start_span)[span_1](end_span)[span_2](start_span)[span_2](end_span)[span_3](start_span)[span_3](end_span)[span_4](start_span)[span_4](end_span).

## Informasi Operasional
- **Brand:** Es Teler Creamy Ripi
- **WhatsApp Checkout:** `083874105477` (`6283874105477` pada tautan `wa.me`)
- **Jam Buka:** Setiap hari `10.00 - 17.00 WIB` (`Asia/Jakarta`)
- **Repository Target:** `https://github.com/dwiaji45/ripifood.git` (arsip versi lama tersimpan di `https://github.com/dwiaji45/ripi.git`)

## Fitur Utama
- **Storefront:** Pencarian menu, filter kategori, pilihan varian dan add-on, mode pemenuhan (`Pickup`, `Delivery`, `Pre-Order`), drawer keranjang, serta generator pesan WhatsApp tervalidasi (otomatis menandai `Pre-Order` di luar jam `10.00 - 17.00 WIB`)[span_5](start_span)[span_5](end_span)[span_6](start_span)[span_6](end_span).
- **Admin Console:** Ringkasan KPI, grafik pendapatan vs pengeluaran, manajemen status order, kontrol stok/status dapur, pembukuan (`ledger_entries`), ekspor CSV, dan laporan harian/mingguan/bulanan/custom tanggal dalam zona waktu `Asia/Jakarta`[span_7](start_span)[span_7](end_span)[span_8](start_span)[span_8](end_span)[span_9](start_span)[span_9](end_span).
- **Database & Keep-Alive:** Skema PostgreSQL di Supabase (`products`, `orders`, `order_items`, `ledger_entries`), endpoint `/api/health`, dan GitHub Actions cron untuk mencegah idle pause[span_10](start_span)[span_10](end_span)[span_11](start_span)[span_11](end_span)[span_12](start_span)[span_12](end_span).

## Struktur Folder
```text
ripifood/
├── .github/
│   └── workflows/
│       └── supabase-keepalive.yml
├── public/
│   └── images/
├── src/
│   ├── app/
│   │   ├── api/health/route.ts
│   │   ├── admin/page.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── CartDrawer.tsx
│   │   ├── MenuGrid.tsx
│   │   └── ReportFilter.tsx
│   └── lib/
│       ├── supabase.ts
│       └── whatsapp-checkout.ts
├── supabase/
│   └── schema.sql
├── .env.example
└── README.md

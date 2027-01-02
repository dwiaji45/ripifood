# RiPi Food

Toko online Es Teler Creamy Ripi: menu, Pre-Order pesanan banyak, checkout lewat WhatsApp, dan admin di `/admin`.

Dibuat dengan Next.js, dijalankan di Cloudflare Workers, database dan foto di Cloudflare D1.

## Deploy (Cloudflare > Workers & Pages > Import a repository)

1. Buat database D1, lalu isi nama dan ID-nya di `wrangler.jsonc`.
2. Build command: `npm run build:cf` — Deploy command: `npm run deploy:cf`.
3. Tambahkan secret `ADMIN_PIN` (opsional: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`).

Tabel dan 49 menu awal dibuat otomatis saat situs pertama kali dibuka.

## Lokal

```
npm install
echo "ADMIN_PIN=ganti-pin-ini" > .dev.vars
npm run preview
```

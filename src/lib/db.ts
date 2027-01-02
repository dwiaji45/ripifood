import { getCloudflareContext } from "@opennextjs/cloudflare";
import seed from "./seed.json";

// Bagian D1 yang dipakai aplikasi ini.
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface D1 {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}

const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const TODAY_WIB = "date('now','+7 hours')";

// Pembukuan otomatis: pesanan "Selesai" = pemasukan; status lain dikeluarkan dari buku.
const ledgerTrigger = (name: string, event: string) =>
  `CREATE TRIGGER IF NOT EXISTS ${name} AFTER ${event} ON orders BEGIN
     DELETE FROM ledger_entries WHERE ref_order_id = NEW.id AND NEW.status <> 'Selesai';
     INSERT INTO ledger_entries (id, entry_date, type, category, amount_idr, ref_order_id, notes)
       SELECT lower(hex(randomblob(16))), ${TODAY_WIB}, 'income', 'Penjualan', NEW.total_idr, NEW.id, NEW.customer_name
       WHERE NEW.status = 'Selesai'
       ON CONFLICT (ref_order_id) DO UPDATE SET amount_idr = excluded.amount_idr;
   END`;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS products (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('Minuman','Makanan')),
     category TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', price_idr INTEGER NOT NULL CHECK (price_idr >= 0),
     jumbo_price_idr INTEGER, image_url TEXT NOT NULL DEFAULT '', variants TEXT NOT NULL DEFAULT '[]',
     addons TEXT NOT NULL DEFAULT '[]', available INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT (${NOW}))`,
  `CREATE TABLE IF NOT EXISTS orders (
     id TEXT PRIMARY KEY, customer_name TEXT NOT NULL, customer_phone TEXT NOT NULL DEFAULT '',
     mode TEXT NOT NULL CHECK (mode IN ('Datang','Pickup','Delivery')), payment TEXT NOT NULL DEFAULT 'Cash',
     is_preorder INTEGER NOT NULL DEFAULT 0, schedule_date TEXT, schedule_time TEXT, dp_idr INTEGER NOT NULL DEFAULT 0,
     address TEXT NOT NULL DEFAULT '', items TEXT NOT NULL DEFAULT '[]', subtotal_idr INTEGER NOT NULL DEFAULT 0,
     packaging_idr INTEGER NOT NULL DEFAULT 0, shipping_idr INTEGER NOT NULL DEFAULT 0,
     total_idr INTEGER NOT NULL CHECK (total_idr >= 0),
     status TEXT NOT NULL DEFAULT 'Baru' CHECK (status IN ('Baru','Diproses','Selesai','Batal')),
     notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (${NOW}))`,
  `CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at)`,
  `CREATE TABLE IF NOT EXISTS ledger_entries (
     id TEXT PRIMARY KEY, entry_date TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('income','expense')),
     category TEXT NOT NULL, amount_idr INTEGER NOT NULL CHECK (amount_idr >= 0), ref_order_id TEXT UNIQUE,
     notes TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS ledger_date_idx ON ledger_entries (entry_date)`,
  `CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (${NOW}))`,
  `CREATE INDEX IF NOT EXISTS login_attempts_idx ON login_attempts (ip, created_at)`,
  `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  ledgerTrigger("orders_ledger_insert", "INSERT"),
  ledgerTrigger("orders_ledger_update", "UPDATE OF status, total_idr"),
];

// Banyak produk dalam SATU query (paket gratis membatasi jumlah query per permintaan).
export const upsertProductsSql = (onlyNew: boolean) => {
  const f = (k: string) => `json_extract(j.value,'$.${k}')`;
  return `INSERT INTO products (id,name,type,category,description,price_idr,jumbo_price_idr,image_url,variants,addons,available)
    SELECT ${f("id")}, ${f("name")}, ${f("type")}, ${f("category")}, coalesce(${f("description")},''), ${f("priceIdr")},
      ${f("jumboPriceIdr")}, coalesce(${f("imageUrl")},''), coalesce(${f("variants")},'[]'), coalesce(${f("addons")},'[]'),
      coalesce(${f("available")},1)
    FROM json_each(?1) AS j WHERE true
    ON CONFLICT (id) DO ${
      onlyNew
        ? "NOTHING"
        : `UPDATE SET name=excluded.name, type=excluded.type, category=excluded.category,
             description=excluded.description, price_idr=excluded.price_idr, jumbo_price_idr=excluded.jumbo_price_idr,
             image_url=excluded.image_url, variants=excluded.variants, addons=excluded.addons,
             available=excluded.available, updated_at=${NOW}`
    }`;
};

const randomHex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

async function prepareDatabase(db: D1) {
  const ready = await db.prepare("SELECT value FROM meta WHERE key = 'ready'").first().catch(() => null);
  if (ready) return;
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  // Data awal hanya dimasukkan sekali; menu yang kelak dihapus tidak muncul lagi.
  await db.batch([
    db.prepare(upsertProductsSql(true)).bind(JSON.stringify(seed.products)),
    db.prepare("INSERT OR IGNORE INTO settings (id, data) VALUES (1, ?1)").bind(JSON.stringify(seed.settings)),
    db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('session_secret', ?1)").bind(randomHex(32)),
  ]);
  await copySeedPhotos(db);
  await db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('ready', '1')").run();
}

// Salin foto menu lama (alamat luar) ke D1. Bila gagal, alamat lama tetap dipakai.
async function copySeedPhotos(db: D1) {
  await Promise.all(
    seed.products
      .filter((p) => p.imageUrl.startsWith("https://"))
      .map(async (p) => {
        try {
          const res = await fetch(p.imageUrl, { signal: AbortSignal.timeout(5000) });
          const type = res.headers.get("content-type")?.split(";")[0] || "";
          if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return;
          const bytes = Buffer.from(await res.arrayBuffer());
          if (bytes.length > 1_400_000) return;
          await db.batch([
            db.prepare("INSERT OR REPLACE INTO media (id, type, data) VALUES (?1, ?2, ?3)").bind(p.id, type, bytes.toString("base64")),
            db.prepare("UPDATE products SET image_url = ?1 WHERE id = ?2 AND image_url = ?3").bind(`/api/media/${p.id}`, p.id, p.imageUrl),
          ]);
        } catch (e) {
          console.error("Gagal menyalin foto", p.id, e);
        }
      }),
  );
}

let prepared: Promise<void> | null = null;

/** Database D1 yang sudah siap pakai, atau null bila binding DB tidak ada. */
export async function getDb(): Promise<D1 | null> {
  let db: D1 | undefined;
  try {
    db = (getCloudflareContext().env as unknown as { DB?: D1 }).DB;
  } catch {
    return null; // `next dev` biasa tanpa Cloudflare
  }
  if (!db) return null;
  prepared ??= prepareDatabase(db).catch((e) => {
    prepared = null;
    throw e;
  });
  await prepared;
  return db;
}

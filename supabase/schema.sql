-- Jalankan seluruh isi file ini di Supabase Dashboard > SQL Editor.
-- Aman dijalankan berulang. Tabel versi lama (id bertipe uuid) TIDAK dihapus,
-- hanya diganti nama menjadi *_lama.
begin;

do $$
declare t text;
begin
  foreach t in array array['order_items','ledger_entries','orders','products'] loop
    if to_regclass('public.'||t) is not null and exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name=t and column_name='id' and data_type='uuid'
    ) and (t <> 'ledger_entries' or exists (
      select 1 from information_schema.columns
      where table_schema='public' and table_name=t and column_name='ref_order_id' and data_type='uuid'
    )) then
      execute format('alter table public.%I rename to %I', t, t||'_lama');
      execute format('alter table public.%I enable row level security', t||'_lama');
    end if;
  end loop;
end $$;

create table if not exists products (
  id text primary key,
  name text not null,
  type text not null default 'Minuman' check (type in ('Minuman','Makanan')),
  category text not null default 'Best Seller',
  description text not null default '',
  price_idr integer not null check (price_idr >= 0),
  jumbo_price_idr integer,
  image_url text not null default '',
  variants jsonb not null default '[]',
  addons jsonb not null default '[]',
  available boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists orders (
  id text primary key,
  customer_name text not null,
  customer_phone text not null default '',
  mode text not null check (mode in ('Pickup','Delivery','Pre-Order')),
  is_preorder boolean not null default false,
  address text not null default '',
  items jsonb not null default '[]',
  subtotal_idr integer not null default 0,
  packaging_idr integer not null default 0,
  shipping_idr integer not null default 0,
  total_idr integer not null check (total_idr >= 0),
  status text not null default 'Baru' check (status in ('Baru','Diproses','Selesai','Batal')),
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists orders_created_idx on orders (created_at desc);

create table if not exists ledger_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null,
  type text not null check (type in ('income','expense')),
  category text not null,
  amount_idr integer not null check (amount_idr >= 0),
  ref_order_id text unique references orders(id) on delete cascade,
  notes text not null default ''
);
create index if not exists ledger_date_idx on ledger_entries (entry_date);

create table if not exists settings (
  id integer primary key check (id = 1),
  data jsonb not null
);

create table if not exists login_attempts (
  ip text not null,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_idx on login_attempts (ip, created_at);

-- Pembukuan otomatis: order "Selesai" = pemasukan; status lain = dibatalkan dari buku.
create or replace function sync_order_ledger() returns trigger language plpgsql as $$
begin
  if new.status = 'Selesai' then
    insert into ledger_entries (entry_date, type, category, amount_idr, ref_order_id, notes)
    values ((now() at time zone 'Asia/Jakarta')::date, 'income', 'Penjualan', new.total_idr, new.id, new.customer_name)
    on conflict (ref_order_id) do update set amount_idr = excluded.amount_idr;
  else
    delete from ledger_entries where ref_order_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists orders_ledger on orders;
create trigger orders_ledger after insert or update of status, total_idr on orders
  for each row execute function sync_order_ledger();

-- RLS aktif tanpa policy: anon key tidak bisa membaca/menulis apa pun.
-- Server Next.js memakai service_role key yang melewati RLS.
alter table products enable row level security;
alter table orders enable row level security;
alter table ledger_entries enable row level security;
alter table settings enable row level security;
alter table login_attempts enable row level security;

do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('ripi-assets','ripi-assets', true, 2097152, array['image/jpeg','image/png','image/webp'])
    on conflict (id) do update set public = true,
      file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

commit;

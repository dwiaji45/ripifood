create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  category text not null,
  description text,
  price_idr integer not null,
  cogs_idr integer not null default 0,
  stock_qty integer not null default 0,
  is_available boolean not null default true,
  image_url text
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  customer_name text not null,
  phone text not null,
  fulfillment_type text not null,
  status text not null default 'Pending',
  subtotal_idr integer not null,
  packaging_idr integer not null default 0,
  shipping_idr integer not null default 0,
  total_idr integer not null,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  product_id uuid references products(id),
  variant_label text,
  qty integer not null,
  unit_price_idr integer not null,
  cogs_idr integer not null default 0
);

create table if not exists ledger_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null,
  type text not null check (type in ('income', 'expense')),
  category text not null,
  amount_idr integer not null,
  ref_order_id uuid references orders(id) on delete set null,
  notes text
);

create index if not exists idx_orders_created_at on orders (created_at);
create index if not exists idx_ledger_entry_date on ledger_entries (entry_date);

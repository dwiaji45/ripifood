import type { CheckoutItem, MenuProduct } from "../lib/whatsapp-checkout";
import { formatIdr } from "../lib/whatsapp-checkout";

const PATHS = {
  bag: "M6 8h12l1 12H5L6 8Zm3 0V6a3 3 0 0 1 6 0v2",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4-4",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  back: "M19 12H5m6-6-6 6 6 6",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  store: "M4 10v10h16V10M3 10l2-6h14l2 6H3Zm6 10v-5h6v5",
  truck: "M3 6h11v11H3V6Zm11 4h4l3 3v4h-7v-7ZM7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  qr: "M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h3v3h-3v-3Zm3 3h3v3h-3v-3Z",
  bank: "M3 10 12 4l9 6H3Zm2 2v6m5-6v6m4-6v6m5-6v6M3 20h18",
  cash: "M3 7h18v10H3V7Zm9 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  calendar: "M5 6h14v14H5V6Zm0 4h14M8 3v4m8-4v4",
};

export function Icon({ name, className = "w-4 h-4" }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg aria-hidden="true" className={`shrink-0 ${className}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d={PATHS[name]} />
    </svg>
  );
}

/** Foto menu; bila belum ada foto tampil logo samar, bukan foto karangan. */
export function ProductImage({ item, logo }: { item: MenuProduct; logo: string }) {
  return item.imageUrl ? (
    <img
      src={item.imageUrl}
      alt={item.name}
      loading="lazy"
      decoding="async"
      onError={(e) => {
        // Foto rusak / tidak terjangkau: tampilkan logo.
        e.currentTarget.onerror = null;
        e.currentTarget.src = logo || "/logo.jpg";
        e.currentTarget.style.objectFit = "contain";
      }}
      className="w-full h-full object-cover"
    />
  ) : (
    <span className="w-full h-full flex items-center justify-center bg-primary-tint">
      <img src={logo || "/logo.jpg"} alt="" loading="lazy" className="w-1/2 max-h-[80%] object-contain mix-blend-multiply opacity-40" />
    </span>
  );
}

export function Stepper({ qty, label, onChange }: { qty: number; label: string; onChange: (delta: number) => void }) {
  const button = "w-9 h-9 rounded-full border border-line bg-white flex items-center justify-center";
  return (
    <div className="flex items-center gap-2 shrink-0">
      <button type="button" aria-label={`Kurangi ${label}`} onClick={() => onChange(-1)} className={button}>
        <Icon name="minus" />
      </button>
      {/* Angka bisa diketik langsung, berguna untuk pesanan banyak. */}
      <input
        key={qty}
        defaultValue={qty}
        inputMode="numeric"
        aria-label={`Jumlah ${label}`}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onBlur={(e) => {
          const next = Number(e.target.value);
          if (e.target.value.trim() && Number.isInteger(next) && next >= 0) onChange(next - qty);
          e.target.value = String(qty);
        }}
        className="w-11 text-center font-semibold tabular-nums bg-transparent rounded-lg border border-transparent focus:border-primary text-base sm:text-sm"
      />
      <button type="button" aria-label={`Tambah ${label}`} onClick={() => onChange(1)} className={button}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

export const detailOf = (row: CheckoutItem) =>
  [row.variant === "Standard" ? "" : row.variant, ...(row.addons || [])].filter(Boolean).join(", ");

export function CartLines({ rows, onQty }: { rows: CheckoutItem[]; onQty: (index: number, delta: number) => void }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((row, i) => (
        <li key={`${row.productId}-${row.variant}-${(row.addons || []).join()}`} className="py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{row.name}</p>
            <p className="text-xs text-ink-soft">
              {detailOf(row) && `${detailOf(row)} • `}
              {formatIdr(row.unitPriceIdr)}
            </p>
          </div>
          <Stepper qty={row.qty} label={row.name} onChange={(d) => onQty(i, d)} />
        </li>
      ))}
    </ul>
  );
}

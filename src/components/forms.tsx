import { MODES, type FulfillmentMode, type PaymentMethod, type StoreSettings } from "../lib/whatsapp-checkout";
import { Icon } from "./ui";

const MODE_INFO = {
  Datang: ["store", "Makan / minum di tempat"],
  Pickup: ["bag", "Ambil sendiri di outlet"],
  Delivery: ["truck", "Antar ke alamat tujuan"],
} as const;

const PAYMENT_INFO = {
  QRIS: ["qr", "QRIS", "Scan dari e-wallet / m-banking"],
  Transfer: ["bank", "Transfer Bank", "Ke rekening toko"],
  Cash: ["cash", "Cash / Tunai", "Bayar di kasir / kurir"],
} as const;

const choice = (on: boolean) =>
  `rounded-2xl border p-3 text-center sm:text-left transition ${on ? "border-primary border-2 bg-primary-tint text-primary" : "border-line bg-white"}`;

export function ModePicker({ value, onChange }: { value: FulfillmentMode; onChange: (m: FulfillmentMode) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {MODES.map((m) => (
        <button key={m} type="button" aria-pressed={value === m} onClick={() => onChange(m)} className={choice(value === m)}>
          <span className="flex flex-col sm:flex-row items-center gap-1.5 font-display font-semibold">
            <Icon name={MODE_INFO[m][0]} className="w-5 h-5" /> {m}
          </span>
          <span className="hidden sm:block text-xs text-ink-soft mt-1">{MODE_INFO[m][1]}</span>
        </button>
      ))}
    </div>
  );
}

// Metode yang belum diatur di admin tidak ditawarkan ke pembeli.
export const availablePayments = (s: StoreSettings): PaymentMethod[] => [
  ...(s.qrisImageUrl ? ["QRIS" as const] : []),
  ...(s.bankInfo ? ["Transfer" as const] : []),
  "Cash",
];

export function PaymentPicker({ value, settings, onChange }: {
  value: PaymentMethod;
  settings: StoreSettings;
  onChange: (p: PaymentMethod) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {availablePayments(settings).map((p) => (
          <button key={p} type="button" aria-pressed={value === p} onClick={() => onChange(p)} className={choice(value === p)}>
            <span className="flex flex-col sm:flex-row items-center gap-1.5 font-display font-semibold">
              <Icon name={PAYMENT_INFO[p][0]} className="w-5 h-5" /> {PAYMENT_INFO[p][1]}
            </span>
            <span className="hidden sm:block text-xs text-ink-soft mt-1">{PAYMENT_INFO[p][2]}</span>
          </button>
        ))}
      </div>
      {value === "QRIS" && settings.qrisImageUrl && (
        <div className="rounded-2xl border border-line bg-surface-low p-4 flex flex-col sm:flex-row items-center gap-4">
          <a href={settings.qrisImageUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
            <img src={settings.qrisImageUrl} alt="Kode QRIS toko" className="w-48 rounded-xl border border-line bg-white" />
          </a>
          <p className="text-sm text-ink-soft">Scan QRIS, masukkan nominal sesuai total, lalu kirim bukti bayar lewat WhatsApp. Ketuk gambar untuk memperbesar.</p>
        </div>
      )}
      {value === "Transfer" && settings.bankInfo && (
        <p className="rounded-2xl bg-surface-low p-4 text-sm whitespace-pre-line">{settings.bankInfo}</p>
      )}
    </div>
  );
}

export interface Customer {
  name: string;
  phone: string;
  address: string;
  notes: string;
}

export function CustomerFields({ value, mode, onChange, notesHint }: {
  value: Customer;
  mode: FulfillmentMode;
  notesHint: string;
  onChange: (patch: Partial<Customer>) => void;
}) {
  const label = "block text-xs font-medium mb-1";
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <label>
        <span className={label}>Nama pemesan *</span>
        <input type="text" autoComplete="name" maxLength={60} value={value.name} onChange={(e) => onChange({ name: e.target.value })} className="field" />
      </label>
      <label>
        <span className={label}>Nomor WhatsApp</span>
        <input type="tel" autoComplete="tel" maxLength={25} placeholder="08xx-xxxx-xxxx" value={value.phone} onChange={(e) => onChange({ phone: e.target.value })} className="field" />
      </label>
      {mode === "Delivery" && (
        <label className="sm:col-span-2">
          <span className={label}>Alamat lengkap / patokan *</span>
          <input type="text" autoComplete="street-address" maxLength={180} value={value.address} onChange={(e) => onChange({ address: e.target.value })} className="field" />
        </label>
      )}
      <label className="sm:col-span-2">
        <span className={label}>Catatan</span>
        <textarea rows={2} maxLength={240} placeholder={notesHint} value={value.notes} onChange={(e) => onChange({ notes: e.target.value })} className="field" />
      </label>
    </div>
  );
}

import {
  buildRipiWhatsAppCheckout, earliestPreorderDate, formatIdr, isKitchenOpen, PREORDER_MIN_QTY,
  type CheckoutItem, type FulfillmentMode, type MenuProduct, type PaymentMethod, type StoreSettings,
} from "../lib/whatsapp-checkout";
import { getUnitPrice } from "../lib/pricing";
import { CustomerFields, ModePicker, PaymentPicker, type Customer } from "./forms";
import { Filters, useMenuFilter } from "./MenuView";
import { CartLines, detailOf, Icon, ProductImage, Stepper } from "./ui";

interface OrderProps {
  settings: StoreSettings;
  rows: CheckoutItem[];
  customer: Customer;
  mode: FulfillmentMode;
  payment: PaymentMethod;
  sending: boolean;
  error: string;
  sentUrl: string;
  onCustomer: (patch: Partial<Customer>) => void;
  onMode: (m: FulfillmentMode) => void;
  onPayment: (p: PaymentMethod) => void;
  onQty: (index: number, delta: number) => void;
  onSend: () => void;
}

const totals = (p: OrderProps, schedule?: { date: string; time: string }) =>
  buildRipiWhatsAppCheckout({
    orderCode: "-", customerName: p.customer.name, fulfillmentMode: p.mode, payment: p.payment,
    schedule, items: p.rows, settings: p.settings,
  });

function Summary({ p, result, action, blocked }: {
  p: OrderProps;
  result: ReturnType<typeof totals>;
  action: string;
  blocked?: string;
}) {
  const line = (label: string, value: number) => (
    <div className="flex justify-between text-sm text-ink-soft"><span>{label}</span><span className="tabular-nums">{formatIdr(value)}</span></div>
  );
  return (
    <section className="card space-y-3 lg:sticky lg:top-24" aria-labelledby="summary-title">
      <h2 id="summary-title" className="text-lg font-bold">Ringkasan Pesanan</h2>
      {p.rows.map((r) => (
        <div key={`${r.productId}-${r.variant}-${(r.addons || []).join()}`} className="flex justify-between gap-3 text-sm">
          <span>
            {r.qty}x {r.name}
            {detailOf(r) && <span className="block text-xs text-ink-soft">{detailOf(r)}</span>}
          </span>
          <span className="tabular-nums shrink-0">{formatIdr(r.qty * r.unitPriceIdr)}</span>
        </div>
      ))}
      <div className="border-t border-line pt-3 space-y-1">
        {line("Subtotal menu", result.subtotalIdr)}
        {result.packagingFeeIdr > 0 && line("Biaya kemasan", result.packagingFeeIdr)}
        {p.mode === "Delivery" && line("Ongkir", result.deliveryFeeIdr)}
      </div>
      <div className="flex justify-between items-center border-t border-line pt-3">
        <span className="font-semibold">Total Bayar</span>
        <span className="font-display text-2xl font-bold text-primary tabular-nums">{formatIdr(result.totalIdr)}</span>
      </div>
      {result.dpIdr > 0 && (
        <div className="flex justify-between text-sm font-semibold text-rose"><span>Minimal DP (50%)</span><span>{formatIdr(result.dpIdr)}</span></div>
      )}
      {p.error && <p role="alert" className="text-sm font-semibold text-danger">{p.error}</p>}
      <button type="button" onClick={p.onSend} disabled={p.sending || p.settings.isClosed || Boolean(blocked) || !p.rows.length}
        className="btn-primary w-full py-3.5">
        {p.settings.isClosed ? "Toko sedang tutup" : p.sending ? "Mengirim..." : blocked || action}
      </button>
      {p.sentUrl && (
        <p className="text-xs text-center">WhatsApp tidak terbuka? <a href={p.sentUrl} className="underline font-semibold text-primary">Buka di sini</a></p>
      )}
    </section>
  );
}

// HP: total dan tombol pesan selalu terjangkau ibu jari.
function MobileBar({ p, result, action, blocked }: {
  p: OrderProps;
  result: ReturnType<typeof totals>;
  action: string;
  blocked?: string;
}) {
  if (!p.rows.length) return null;
  return (
    <div className="lg:hidden sticky bottom-0 z-10 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-white border-t border-line">
      {p.error && <p className="text-xs font-semibold text-danger mb-2">{p.error}</p>}
      <div className="flex items-center justify-between gap-3">
        <p className="shrink-0">
          <span className="block text-xs text-ink-soft">Total</span>
          <span className="font-display font-bold text-lg text-primary tabular-nums">{formatIdr(result.totalIdr)}</span>
        </p>
        <button type="button" onClick={p.onSend} disabled={p.sending || p.settings.isClosed || Boolean(blocked)} className="btn-primary px-5 py-3">
          {p.settings.isClosed ? "Toko tutup" : p.sending ? "Mengirim..." : blocked || action}
        </button>
      </div>
    </div>
  );
}

export function CheckoutView(p: OrderProps & { goMenu: () => void }) {
  const open = isKitchenOpen(p.settings);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl sm:text-3xl font-bold">Checkout Pesanan</h2>
        <button type="button" onClick={p.goMenu} className="chip chip-off inline-flex items-center gap-2">
          <Icon name="back" /> Tambah menu lain
        </button>
      </div>
      {!p.rows.length ? (
        <div className="card text-center space-y-3">
          <p className="text-sm text-ink-soft">Keranjang masih kosong.</p>
          <button type="button" onClick={p.goMenu} className="btn-primary px-6 py-3">Lihat Menu</button>
          {p.sentUrl && (
            <p className="text-xs">Pesanan terkirim. WhatsApp tidak terbuka? <a href={p.sentUrl} className="underline font-semibold text-primary">Buka di sini</a></p>
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_26rem] gap-6 items-start">
          <div className="space-y-4">
            <section className="card space-y-4">
              <h3 className="text-lg font-semibold">1. Metode Layanan</h3>
              <ModePicker value={p.mode} onChange={p.onMode} />
              {!open && <p className="text-xs rounded-xl bg-amber-tint text-amber p-3">Di luar jam buka, pesanan dicatat sebagai Pre-Order ({p.settings.hoursLabel}).</p>}
              <CustomerFields value={p.customer} mode={p.mode} onChange={p.onCustomer} notesHint="Mis. es dipisah, tingkat manis" />
            </section>
            <section className="card space-y-3">
              <h3 className="text-lg font-semibold">2. Metode Pembayaran</h3>
              <PaymentPicker value={p.payment} settings={p.settings} onChange={p.onPayment} />
            </section>
            <section className="card">
              <h3 className="text-lg font-semibold">Ubah jumlah</h3>
              <CartLines rows={p.rows} onQty={p.onQty} />
            </section>
          </div>
          <Summary p={p} result={totals(p)} action="Konfirmasi & Pesan Sekarang" />
        </div>
      )}
      <MobileBar p={p} result={totals(p)} action="Pesan Sekarang" />
    </div>
  );
}

export function PreOrderView(p: OrderProps & {
  menu: MenuProduct[];
  schedule: { date: string; time: string };
  onSchedule: (patch: Partial<{ date: string; time: string }>) => void;
  onChoose: (item: MenuProduct) => void;
}) {
  const filter = useMenuFilter(p.menu);
  const total = p.rows.reduce((s, r) => s + r.qty, 0);
  const result = totals(p, p.schedule);
  const blocked = total < PREORDER_MIN_QTY ? `Kurang ${PREORDER_MIN_QTY - total} porsi lagi` : undefined;

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <p className="inline-block text-xs font-medium bg-amber-tint text-amber rounded-full px-3 py-1">Min. {PREORDER_MIN_QTY} porsi • DP 50%</p>
        <h2 className="text-2xl sm:text-3xl font-bold">Pre-Order Pesanan Banyak</h2>
        <p className="text-sm text-ink-soft">Untuk arisan, rapat kantor, syukuran, atau ulang tahun. Pesan paling lambat H-1.</p>
      </section>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_26rem] gap-6 items-start">
        <div className="space-y-4 min-w-0">
          <section className="card space-y-3">
            <h3 className="text-lg font-semibold">1. Pilih Menu</h3>
            <Filters filter={filter} />
            <ul className="max-h-[26rem] overflow-y-auto space-y-2">
              {filter.items.map((item) => {
                const index = p.rows.findIndex((r) => r.productId === item.id);
                const simple = item.variants.length <= 1 && !item.addons.length;
                const qty = p.rows.filter((r) => r.productId === item.id).reduce((s, r) => s + r.qty, 0);
                return (
                  <li key={item.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface-low p-2 sm:p-3">
                    <span className="w-14 h-14 rounded-xl overflow-hidden shrink-0"><ProductImage item={item} logo={p.settings.logoUrl} /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold leading-snug">{item.name}</span>
                      <span className="block text-xs text-ink-soft">{formatIdr(getUnitPrice(item, item.variants[0] || "Standard", []))}{qty > 0 && !simple ? ` • ${qty} dipilih` : ""}</span>
                    </span>
                    {simple && qty > 0 ? (
                      <Stepper qty={qty} label={item.name} onChange={(d) => p.onQty(index, d)} />
                    ) : (
                      <button type="button" aria-label={`Pilih ${item.name}`} onClick={() => p.onChoose(item)} className="btn-primary w-10 h-10 shrink-0 flex items-center justify-center">
                        <Icon name="plus" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {p.rows.length > 0 && (
              <div>
                <p className="text-sm font-semibold border-t border-line pt-3">Dipilih: {total} porsi</p>
                <CartLines rows={p.rows} onQty={p.onQty} />
              </div>
            )}
          </section>

          <section className="card space-y-4">
            <h3 className="text-lg font-semibold">2. Jadwal &amp; Layanan</h3>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className="block text-xs font-medium mb-1">Tanggal *</span>
                <input type="date" min={earliestPreorderDate()} value={p.schedule.date} onChange={(e) => p.onSchedule({ date: e.target.value })} className="field" />
              </label>
              <label>
                <span className="block text-xs font-medium mb-1">Jam siap *</span>
                <input type="time" value={p.schedule.time} onChange={(e) => p.onSchedule({ time: e.target.value })} className="field" />
              </label>
            </div>
            <ModePicker value={p.mode} onChange={p.onMode} />
            <CustomerFields value={p.customer} mode={p.mode} onChange={p.onCustomer} notesHint="Mis. es batu dipisah, sertakan sendok 30 pcs" />
          </section>

          <section className="card space-y-3">
            <h3 className="text-lg font-semibold">3. Pembayaran DP / Lunas</h3>
            <PaymentPicker value={p.payment} settings={p.settings} onChange={p.onPayment} />
          </section>
        </div>
        <Summary p={p} result={result} action="Ajukan Pre-Order" blocked={blocked} />
      </div>
      <MobileBar p={p} result={result} action="Ajukan Pre-Order" blocked={blocked} />
    </div>
  );
}

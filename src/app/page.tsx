"use client";

import { useEffect, useState } from "react";
import MenuView from "../components/MenuView";
import { CheckoutView, PreOrderView } from "../components/OrderViews";
import { OptionDialog, ZoomDialog } from "../components/dialogs";
import { availablePayments, type Customer } from "../components/forms";
import { Icon } from "../components/ui";
import {
  buildRipiWhatsAppCheckout, checkSchedule, DEFAULT_SETTINGS, formatIdr, normalizeWaMe, PREORDER_MIN_QTY,
  type CheckoutItem, type FulfillmentMode, type MenuProduct, type PaymentMethod, type StoreSettings,
} from "../lib/whatsapp-checkout";
import { getUnitPrice } from "../lib/pricing";

const CART_KEY = "ripi_cart_v3";
const MAPS_URL = "https://maps.app.goo.gl/kpNyJjhpeqZUyPpn7?g_st=ac";
const VIEWS = [
  ["menu", "Menu", "Menu"],
  ["preorder", "Pre-Order", "Pre-Order Banyak"],
  ["checkout", "Checkout", "Checkout"],
] as const;
type View = (typeof VIEWS)[number][0];
type Carts = { cart: CheckoutItem[]; po: CheckoutItem[] };

const sameLine = (a: CheckoutItem, b: CheckoutItem) =>
  a.productId === b.productId && a.variant === b.variant &&
  [...(a.addons || [])].sort().join() === [...(b.addons || [])].sort().join();

export default function StorefrontPage() {
  const [menu, setMenu] = useState<MenuProduct[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [view, setView] = useState<View>("menu");
  const [carts, setCarts] = useState<Carts>({ cart: [], po: [] });
  const [customer, setCustomer] = useState<Customer>({ name: "", phone: "", address: "", notes: "" });
  const [mode, setMode] = useState<FulfillmentMode>("Pickup");
  const [payment, setPayment] = useState<PaymentMethod>("Cash");
  const [schedule, setSchedule] = useState({ date: "", time: "" });
  const [zoomItem, setZoomItem] = useState<MenuProduct | null>(null);
  const [optionItem, setOptionItem] = useState<MenuProduct | null>(null);
  const [addedId, setAddedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sentUrl, setSentUrl] = useState("");
  const [installEvent, setInstallEvent] = useState<(Event & { prompt: () => Promise<unknown> }) | null>(null);

  // Tab disimpan di alamat (#checkout) supaya tombol Kembali di HP bekerja.
  useEffect(() => {
    const sync = () => {
      const hash = window.location.hash.slice(1);
      setView(VIEWS.some(([v]) => v === hash) ? (hash as View) : "menu");
      setError("");
      window.scrollTo(0, 0);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const goTo = (v: View) => { window.location.hash = v; };

  useEffect(() => {
    let saved: Carts = { cart: [], po: [] };
    try {
      saved = { ...saved, ...JSON.parse(localStorage.getItem(CART_KEY) || "{}") };
    } catch {
      // keranjang lama rusak: abaikan
    }
    (async () => {
      try {
        const json = await (await fetch("/api/menu", { cache: "no-store" })).json();
        const products: MenuProduct[] = json.products;
        setMenu(products);
        setSettings(json.settings);
        setOnline(json.source === "database");
        setPayment(availablePayments(json.settings)[0]);
        // Buang item yang sudah habis dan pakai harga terbaru.
        const refresh = (rows: CheckoutItem[]) =>
          rows.flatMap((row) => {
            const p = products.find((m) => m.id === row.productId && m.available);
            return p ? [{ ...row, unitPriceIdr: getUnitPrice(p, row.variant || "", row.addons || []) }] : [];
          });
        setCarts({ cart: refresh(saved.cart), po: refresh(saved.po) });
      } catch {
        setError("Menu gagal dimuat. Periksa koneksi lalu muat ulang halaman.");
      }
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (loading) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(carts));
    } catch {
      // penyimpanan penuh / diblokir
    }
  }, [carts, loading]);

  useEffect(() => {
    if (!addedId) return;
    const timer = setTimeout(() => setAddedId(""), 1500);
    return () => clearTimeout(timer);
  }, [addedId]);

  // Tombol "Instal": muncul hanya jika browser mendukung pemasangan.
  useEffect(() => {
    const ready = (e: Event) => { e.preventDefault(); setInstallEvent(e as Event & { prompt: () => Promise<unknown> }); };
    const done = () => setInstallEvent(null);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  const key: keyof Carts = view === "preorder" ? "po" : "cart";
  const maxQty = key === "po" ? 500 : 50;

  function addItem(item: MenuProduct, variant: string, addons: string[]) {
    setSentUrl("");
    setError("");
    setAddedId(item.id);
    const row = { productId: item.id, name: item.name, variant, addons, unitPriceIdr: getUnitPrice(item, variant, addons), qty: 1 };
    setCarts((prev) => {
      const found = prev[key].some((r) => sameLine(r, row));
      return {
        ...prev,
        [key]: found
          ? prev[key].map((r) => (sameLine(r, row) ? { ...r, qty: Math.min(maxQty, r.qty + 1) } : r))
          : [...prev[key], row],
      };
    });
  }

  // Menu tanpa pilihan langsung masuk; selain itu buka panel pilihan.
  function chooseItem(item: MenuProduct) {
    if (item.variants.length <= 1 && !item.addons.length) return addItem(item, item.variants[0] || "Standard", []);
    setOptionItem(item);
  }

  function updateQty(index: number, delta: number) {
    setCarts((prev) => ({
      ...prev,
      [key]: prev[key].map((r, i) => (i === index ? { ...r, qty: Math.min(maxQty, r.qty + delta) } : r)).filter((r) => r.qty > 0),
    }));
  }

  async function sendOrder() {
    const preorder = key === "po";
    const rows = carts[key];
    if (settings.isClosed) return setError(settings.closedNote || "Toko sedang tutup.");
    if (!customer.name.trim()) return setError("Isi nama pemesan terlebih dahulu.");
    if (mode === "Delivery" && !customer.address.trim()) return setError("Isi alamat atau patokan untuk Delivery.");
    if (preorder) {
      const problem = checkSchedule(schedule.date, schedule.time, settings);
      if (problem) return setError(problem);
      if (rows.reduce((s, r) => s + r.qty, 0) < PREORDER_MIN_QTY) return setError(`Pre-Order minimal ${PREORDER_MIN_QTY} porsi.`);
    }
    setError("");
    setSending(true);
    // Cadangan bila server bermasalah: pesan disusun di perangkat agar pesanan tidak hilang.
    let url = buildRipiWhatsAppCheckout({
      orderCode: "-", customerName: customer.name, customerPhone: customer.phone, address: customer.address,
      notes: customer.notes, fulfillmentMode: mode, payment, schedule: preorder ? schedule : undefined, items: rows, settings,
    }).url;
    try {
      if (online) {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerName: customer.name, customerPhone: customer.phone, address: customer.address, notes: customer.notes,
            mode, payment, preorder, scheduleDate: schedule.date, scheduleTime: schedule.time, items: rows,
          }),
        });
        const json = await res.json();
        if (json.ok) url = json.url;
        else if (res.status === 400 || res.status === 409) {
          setSending(false);
          return setError(json.error);
        }
      }
    } catch {
      // offline: pakai pesan cadangan
    }
    setSentUrl(url);
    setCarts((prev) => ({ ...prev, [key]: [] }));
    setSending(false);
    window.location.href = url; // tab yang sama: tidak diblokir popup blocker
  }

  const totalQty = carts.cart.reduce((s, r) => s + r.qty, 0);
  const subtotal = carts.cart.reduce((s, r) => s + r.qty * r.unitPriceIdr, 0);
  const order = {
    settings, rows: carts[key], customer, mode, payment, sending, error, sentUrl,
    onCustomer: (patch: Partial<Customer>) => { setCustomer((c) => ({ ...c, ...patch })); setError(""); },
    onMode: (m: FulfillmentMode) => { setMode(m); setError(""); },
    onPayment: setPayment,
    onQty: updateQty,
    onSend: sendOrder,
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 bg-white border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <button type="button" onClick={() => goTo("menu")} className="flex items-center gap-2 min-w-0 text-left">
            <img src={settings.logoUrl || "/logo.jpg"} alt="" className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl border border-line object-cover shrink-0" />
            <span className="min-w-0">
              <span className="block font-display font-bold text-lg truncate">{settings.brandName}</span>
              <span className="block text-xs text-ink-soft truncate">Es Teler Creamy &amp; Camilan</span>
            </span>
          </button>
          <nav aria-label="Halaman" className="order-last md:order-none w-full md:w-auto grid grid-cols-3 gap-1 p-1 rounded-full bg-surface-mid">
            {VIEWS.map(([v, short, long]) => (
              <a key={v} href={`#${v}`} aria-current={view === v ? "page" : undefined}
                className={`text-center whitespace-nowrap rounded-full px-2 sm:px-4 py-1.5 text-sm font-medium transition ${view === v ? "bg-primary text-white" : "text-ink-soft"}`}>
                <span className="md:hidden">{short}</span>
                <span className="hidden md:inline">{long}</span>
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            {installEvent && (
              <button type="button" className="chip chip-off !border-primary !text-primary"
                onClick={async () => { await installEvent.prompt(); setInstallEvent(null); }}>
                Instal
              </button>
            )}
            <button type="button" onClick={() => goTo("checkout")} aria-label={`Keranjang, ${totalQty} item`}
              className="min-h-[40px] px-4 rounded-full bg-rose text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-rose-dark">
              <Icon name="bag" />
              <span className="hidden sm:inline">Keranjang ({totalQty})</span>
              <span className="sm:hidden">{totalQty}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4">
        {settings.isClosed && (
          <p role="status" className="rounded-2xl bg-amber-tint text-amber px-4 py-3 text-sm font-semibold">
            {settings.closedNote || "Toko sedang tutup. Silakan pesan lagi nanti."}
          </p>
        )}
        {view === "menu" && error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        {view === "menu" ? (
          <MenuView menu={menu} settings={settings} loading={loading} cart={carts.cart} subtotal={subtotal}
            addedId={addedId} onChoose={chooseItem} onZoom={setZoomItem} onQty={updateQty} goTo={goTo} />
        ) : view === "checkout" ? (
          <CheckoutView {...order} goMenu={() => goTo("menu")} />
        ) : (
          <PreOrderView {...order} menu={menu} schedule={schedule} onChoose={chooseItem}
            onSchedule={(patch) => { setSchedule((s) => ({ ...s, ...patch })); setError(""); }} />
        )}
      </main>

      {view === "menu" && totalQty > 0 && (
        <div className="lg:hidden sticky bottom-0 z-10 p-3 bg-white border-t border-line">
          <button type="button" onClick={() => goTo("checkout")} className="btn-primary w-full px-5 py-3.5 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2"><Icon name="bag" /> {totalQty} item • {formatIdr(subtotal)}</span>
            <span className="inline-flex items-center gap-1">Checkout <Icon name="arrow" /></span>
          </button>
        </div>
      )}

      <footer className="border-t border-line bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 text-xs text-ink-soft">
          <p><span className="font-display font-bold text-sm text-ink">{settings.brandName}</span> • Es Teler Creamy, Aneka Minuman &amp; Camilan</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <a href={`https://wa.me/${normalizeWaMe(settings.whatsappRaw)}`} target="_blank" rel="noopener noreferrer" className="underline">WA: {settings.whatsappRaw}</a>
            {settings.instagram && (
              <a href={`https://instagram.com/${settings.instagram.replace(/^@/, "")}`} target="_blank" rel="noopener noreferrer" className="underline">IG: @{settings.instagram.replace(/^@/, "")}</a>
            )}
            <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="underline">Lokasi (Google Maps)</a>
            <span>ShopeeFood • GrabFood • GoFood</span>
          </p>
        </div>
      </footer>

      <OptionDialog item={optionItem} onClose={() => setOptionItem(null)} onAdd={(v, a) => optionItem && addItem(optionItem, v, a)} />
      <ZoomDialog item={zoomItem} onClose={() => setZoomItem(null)} />
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildRipiWhatsAppCheckout,
  DEFAULT_SETTINGS,
  formatIdr,
  getKitchenStatusWib,
  normalizeWaMe,
  type CheckoutItem,
  type FulfillmentMode,
  type MenuProduct,
  type ProductType,
  type StoreSettings,
} from "../lib/whatsapp-checkout";
import { cleanVariant, getUnitPrice, getVariantExtra } from "../lib/pricing";

const CART_STORAGE_KEY = "ripi_cart_v2";
const MAPS_URL = "https://maps.app.goo.gl/kpNyJjhpeqZUyPpn7?g_st=ac";

export default function StorefrontPage() {
  const [menu, setMenu] = useState<MenuProduct[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [menuType, setMenuType] = useState<"Semua" | ProductType>("Semua");
  const [category, setCategory] = useState<string>("Semua");
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<FulfillmentMode>("Pickup");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");

  const [selectedVariant, setSelectedVariant] = useState<Record<string, string>>({});
  const [selectedAddons, setSelectedAddons] = useState<Record<string, string[]>>({});
  const [cart, setCart] = useState<CheckoutItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentUrl, setSentUrl] = useState("");
  const [now, setNow] = useState<Date | null>(null);
  const [zoomItem, setZoomItem] = useState<MenuProduct | null>(null);
  const zoomRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (zoomItem) zoomRef.current?.showModal();
  }, [zoomItem]);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60_000);
    let saved: CheckoutItem[] = [];
    try {
      saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
    } catch {
      // keranjang lama rusak: abaikan
    }
    (async () => {
      try {
        const json = await (await fetch("/api/menu", { cache: "no-store" })).json();
        const products: MenuProduct[] = json.products;
        setMenu(products);
        setSettings(json.settings);
        setOnline(json.source === "supabase");
        // Buang item yang sudah habis dan pakai harga terbaru.
        setCart(
          saved.flatMap((row) => {
            const p = products.find((m) => m.id === row.productId && m.available);
            return p
              ? [{ ...row, unitPriceIdr: getUnitPrice(p, row.variant || "", row.addons || []) }]
              : [];
          })
        );
      } catch {
        setFormError("Menu gagal dimuat. Periksa koneksi lalu muat ulang halaman.");
      }
      setLoading(false);
    })();
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (loading) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // penyimpanan penuh / diblokir
    }
  }, [cart, loading]);

  const kitchen = now
    ? getKitchenStatusWib(now, settings.hoursLabel, settings.openHourWib, settings.closeHourWib)
    : null;

  const categories = ["Semua", "Best Seller", "Signature", "Bundle"];

  const filteredMenu = useMemo(() => {
    const q = query.trim().toLowerCase();
    return menu.filter((item) => {
      if (!item.available) return false;
      const itemType = item.type;
      const matchType = menuType === "Semua" || itemType === menuType;
      const matchCat = category === "Semua" || item.category === category;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchType && matchCat && matchQuery;
    });
  }, [menu, menuType, category, query]);

  const drinkItems = useMemo(
    () => filteredMenu.filter((i) => i.type === "Minuman"),
    [filteredMenu]
  );
  const foodItems = useMemo(
    () => filteredMenu.filter((i) => i.type === "Makanan"),
    [filteredMenu]
  );

  function toggleAddon(productId: string, addonName: string) {
    setSelectedAddons((prev) => {
      const current = prev[productId] || [];
      const exists = current.includes(addonName);
      return {
        ...prev,
        [productId]: exists
          ? current.filter((a) => a !== addonName)
          : [...current, addonName],
      };
    });
  }

  function addItem(item: MenuProduct) {
    setFormError("");
    setSentUrl("");
    const variant = selectedVariant[item.id] || item.variants[0] || "Standard";
    const chosenAddons = selectedAddons[item.id] || [];
    const unitPriceIdr = getUnitPrice(item, variant, chosenAddons);

    const addonKey = [...chosenAddons].sort().join(",");
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) =>
          c.productId === item.id &&
          (c.variant || "") === variant &&
          [...(c.addons || [])].sort().join(",") === addonKey
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Math.min(50, next[idx].qty + 1) };
        return next;
      }
      return [
        ...prev,
        {
          productId: item.id,
          name: item.name,
          variant,
          addons: chosenAddons,
          unitPriceIdr,
          qty: 1,
        },
      ];
    });
  }

  function updateQty(index: number, delta: number) {
    setCart((prev) =>
      prev
        .map((row, idx) => (idx === index ? { ...row, qty: Math.min(50, row.qty + delta) } : row))
        .filter((row) => row.qty > 0)
    );
  }

  function removeItem(index: number) {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  }

  const totalQty = cart.reduce((sum, i) => sum + i.qty, 0);

  const checkout = buildRipiWhatsAppCheckout({
    orderCode: "-",
    customerName: customerName || "Pelanggan",
    customerPhone,
    address,
    fulfillmentMode: mode,
    items: cart,
    packagingFeeIdr: cart.length > 0 ? settings.packagingFeeIdr : 0,
    deliveryFeeIdr:
      cart.length > 0 && mode === "Delivery" ? settings.deliveryFeeIdr : 0,
    notes,
    settings,
  });

  async function sendOrder() {
    if (settings.isClosed) return setFormError(settings.closedNote || "Toko sedang tutup.");
    if (!customerName.trim()) return setFormError("Isi nama pemesan terlebih dahulu.");
    if (mode === "Delivery" && !address.trim()) {
      return setFormError("Isi alamat atau patokan untuk pesanan Delivery.");
    }
    setFormError("");
    setSending(true);
    let url = checkout.url;
    try {
      if (online) {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ customerName, customerPhone, address, notes, mode, items: cart }),
        });
        const json = await res.json();
        if (json.ok) url = json.url;
        else if (res.status === 400 || res.status === 409) {
          setSending(false);
          return setFormError(json.error);
        }
        // Gangguan server: tetap lanjut ke WhatsApp agar pesanan tidak hilang.
      }
    } catch {
      // offline: pakai pesan yang disusun di perangkat
    }
    setSentUrl(url);
    setCart([]);
    setSending(false);
    window.location.href = url; // tab yang sama: tidak diblokir popup blocker
  }

  const waContactUrl = `https://wa.me/${normalizeWaMe(settings.whatsappRaw)}`;

  function renderMenuGrid(items: MenuProduct[]) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {items.map((item) => {
          const activeVariant =
            selectedVariant[item.id] || item.variants[0] || "Standard";
          const activeAddons = selectedAddons[item.id] || [];
          const displayPrice = getUnitPrice(item, activeVariant, activeAddons);

          return (
            <article
              key={item.id}
              className="bg-white border border-[#E4DCD0] rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm"
            >
              <div>
                <button
                  type="button"
                  onClick={() => setZoomItem(item)}
                  aria-label={`Lihat gambar penuh ${item.name}`}
                  className="group relative block w-full aspect-[8/5] overflow-hidden bg-[#F2ECE3] cursor-zoom-in"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/55 text-white flex items-center justify-center"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                    </svg>
                  </span>
                </button>
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#8B1E24] font-semibold">
                      {item.type} • {item.category}
                    </span>
                    <span className="text-sm font-bold text-[#2A1C1D]">
                      {formatIdr(displayPrice)}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-bold">{item.name}</h3>
                    <p className="text-xs text-[#584140] mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  {item.variants.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.variants.map((v) => {
                        const extra = getVariantExtra(item, v);
                        const cleanLabel = cleanVariant(v);
                        return (
                          <button
                            key={v}
                            type="button"
                            aria-pressed={activeVariant === v}
                            onClick={() =>
                              setSelectedVariant((prev) => ({
                                ...prev,
                                [item.id]: v,
                              }))
                            }
                            className={`text-xs px-3 py-2 rounded-full border transition ${
                              activeVariant === v
                                ? "bg-[#2A1C1D] text-white border-[#2A1C1D]"
                                : "bg-[#FAF7F2] text-[#2A1C1D] border-[#E4DCD0]"
                            }`}
                          >
                            {cleanLabel}
                            {extra > 0 ? ` (+${formatIdr(extra)})` : ""}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {item.addons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.addons.map((addon) => {
                        const checked = activeAddons.includes(addon.name);
                        return (
                          <button
                            key={addon.name}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => toggleAddon(item.id, addon.name)}
                            className={`text-xs px-3 py-2 rounded-full border transition ${
                              checked
                                ? "bg-[#8B1E24]/10 text-[#8B1E24] border-[#8B1E24] font-semibold"
                                : "bg-white text-[#584140] border-[#E4DCD0]"
                            }`}
                          >
                            + {addon.name} ({formatIdr(addon.priceIdr)})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-4 pb-4">
                <button
                  type="button"
                  onClick={() => addItem(item)}
                  className="w-full py-2.5 rounded-full bg-[#8B1E24] text-white text-sm font-semibold hover:bg-[#73181D] transition"
                >
                  Tambah ke Keranjang
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#2A1C1D]">
      <header className="sticky top-0 z-20 bg-[#FAF7F2]/95 backdrop-blur border-b border-[#E4DCD0]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.brandName}
                className="w-10 h-10 rounded-xl object-cover border border-[#E4DCD0] shrink-0"
              />
            ) : null}
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold truncate">
                {settings.brandName}
              </h1>
              <p className="text-xs text-[#584140] truncate">{settings.isClosed ? "Toko sedang tutup" : kitchen?.note ?? settings.hoursLabel}</p>
            </div>
          </div>

          <a
            href="#checkout"
            aria-label="Keranjang belanja"
            className="relative shrink-0 w-11 h-11 rounded-full bg-[#8B1E24] text-white flex items-center justify-center shadow-sm"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
            {totalQty > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#2A1C1D] text-white text-[11px] font-bold flex items-center justify-center border-2 border-[#FAF7F2]">
                {totalQty}
              </span>
            )}
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
        {settings.isClosed && (
          <div role="status" className="rounded-2xl border border-[#8B1E24] bg-[#8B1E24]/10 text-[#8B1E24] px-4 py-3 text-sm font-semibold">
            {settings.closedNote || "Toko sedang tutup. Silakan pesan lagi nanti."}
          </div>
        )}

        <section className="rounded-3xl bg-[#8B1E24] text-white p-6 md:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <span className="inline-block text-xs uppercase tracking-wider px-3 py-1 rounded-full bg-white/15">
              {settings.hoursLabel}
            </span>
            <h2 className="text-2xl md:text-3xl font-bold leading-tight">
              Segarnya Es Teler Creamy, Langsung Checkout WA
            </h2>
            <p className="text-sm text-white/90">
              Pilih ukuran cup, tambah topping favorit, lalu kirim pesanan otomatis ke dapur.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["Pickup", "Delivery", "Pre-Order"] as FulfillmentMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setFormError("");
                }}
                className={`px-4 py-2 rounded-full text-sm font-semibold border transition ${
                  mode === m
                    ? "bg-white text-[#8B1E24] border-white"
                    : "bg-transparent text-white border-white/40"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {(["Semua", "Minuman", "Makanan"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setMenuType(t)}
                  className={`px-4 py-2 rounded-full text-sm font-semibold border transition ${
                    menuType === t
                      ? "bg-[#2A1C1D] text-white border-[#2A1C1D]"
                      : "bg-white text-[#2A1C1D] border-[#E4DCD0]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari minuman / makanan..."
              className="w-full sm:w-64 rounded-full bg-white border border-[#E4DCD0] px-4 py-2 text-base sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs border transition ${
                  category === cat
                    ? "bg-[#8B1E24] text-white border-[#8B1E24]"
                    : "bg-white text-[#584140] border-[#E4DCD0]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        {loading ? (
          <p className="text-sm text-[#584140] py-10 text-center">Memuat menu...</p>
        ) : menuType === "Semua" ? (
          <div className="space-y-8">
            <section className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#E4DCD0] pb-2">
                <h2 className="text-xl font-bold">Minuman ({drinkItems.length})</h2>
              </div>
              {drinkItems.length > 0 ? (
                renderMenuGrid(drinkItems)
              ) : (
                <p className="text-sm text-[#584140]">Tidak ada minuman yang cocok.</p>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#E4DCD0] pb-2">
                <h2 className="text-xl font-bold">Makanan ({foodItems.length})</h2>
              </div>
              {foodItems.length > 0 ? (
                renderMenuGrid(foodItems)
              ) : (
                <p className="text-sm text-[#584140]">Tidak ada makanan yang cocok.</p>
              )}
            </section>
          </div>
        ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#E4DCD0] pb-2">
              <h2 className="text-xl font-bold">
                {menuType} ({filteredMenu.length})
              </h2>
            </div>
            {filteredMenu.length > 0 ? (
              renderMenuGrid(filteredMenu)
            ) : (
              <p className="text-sm text-[#584140]">Tidak ada menu yang cocok.</p>
            )}
          </section>
        )}

        <section
          id="checkout"
          className="bg-white border border-[#E4DCD0] rounded-2xl p-5 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-lg">
              Ringkasan Checkout ({checkout.effectiveMode}{kitchen && !kitchen.isOpen && mode !== "Pre-Order" ? " • Pre-Order" : ""})
            </h2>
            <div className="flex items-center gap-3 text-xs text-[#584140]">
              <span>
                Kemasan {formatIdr(settings.packagingFeeIdr)} • Ongkir{" "}
                {mode === "Delivery" ? formatIdr(settings.deliveryFeeIdr) : "Rp 0"}
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="underline text-[#8B1E24] font-semibold"
                >
                  Kosongkan
                </button>
              )}
            </div>
          </div>

          {cart.length === 0 ? (
            <p className="text-sm text-[#584140] py-3">
              Keranjang masih kosong. Pilih menu di atas untuk mulai pesan.
            </p>
          ) : (
            <div className="divide-y divide-[#E4DCD0]">
              {cart.map((row, idx) => (
                <div
                  key={`${row.name}-${row.variant}-${idx}`}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">{row.name}</p>
                    <p className="text-xs text-[#584140]">
                      {[row.variant, ...(row.addons || [])].filter(Boolean).join(" • ")} •{" "}
                      {formatIdr(row.unitPriceIdr)}/item
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateQty(idx, -1)}
                      className="w-7 h-7 rounded-full border border-[#E4DCD0] font-bold"
                    >
                      -
                    </button>
                    <span className="w-6 text-center font-semibold">{row.qty}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(idx, 1)}
                      className="w-7 h-7 rounded-full border border-[#E4DCD0] font-bold"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="text-xs text-[#8B1E24] ml-2 underline"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Nama pemesan *"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                setFormError("");
              }}
              className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2.5 text-base sm:text-sm"
            />
            <input
              type="tel"
              placeholder="No. WhatsApp (opsional)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2.5 text-base sm:text-sm"
            />
          </div>

          {mode === "Delivery" && (
            <input
              type="text"
              placeholder="Alamat lengkap / patokan pengantaran *"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setFormError("");
              }}
              className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2.5 text-base sm:text-sm"
            />
          )}

          <textarea
            rows={2}
            placeholder="Catatan pesanan (mis. es dipisah, tingkat manis)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2.5 text-base sm:text-sm"
          />

          {formError && (
            <p className="text-xs text-[#8B1E24] font-semibold">{formError}</p>
          )}

          <div className="text-sm space-y-1 border-t border-[#E4DCD0] pt-3">
            <div className="flex justify-between text-[#584140]">
              <span>Subtotal</span><span>{formatIdr(checkout.subtotalIdr)}</span>
            </div>
            <div className="flex justify-between text-[#584140]">
              <span>Kemasan + ongkir</span>
              <span>{formatIdr(checkout.packagingFeeIdr + checkout.deliveryFeeIdr)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Total</span><span>{formatIdr(checkout.totalIdr)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={cart.length === 0 || sending || settings.isClosed}
            onClick={sendOrder}
            className="w-full py-3 rounded-full bg-[#8B1E24] text-white font-semibold text-sm hover:bg-[#73181D] transition disabled:bg-[#8B1E24]/40 disabled:cursor-not-allowed"
          >
            {settings.isClosed ? "Toko sedang tutup" : sending ? "Mengirim..." : "Pesan via WhatsApp"}
          </button>
          {sentUrl && (
            <p className="text-xs text-center">
              WhatsApp tidak terbuka?{" "}
              <a href={sentUrl} className="underline font-semibold text-[#8B1E24]">Buka di sini</a>
            </p>
          )}
        </section>
      </main>

      {totalQty > 0 && (
        <a
          href="#checkout"
          className="md:hidden sticky bottom-3 z-20 mx-4 flex justify-between rounded-full bg-[#2A1C1D] text-white px-5 py-3 text-sm font-semibold shadow-lg"
        >
          <span>{totalQty} item di keranjang</span>
          <span>{formatIdr(checkout.totalIdr)}</span>
        </a>
      )}

      <dialog
        ref={zoomRef}
        onClose={() => setZoomItem(null)}
        onClick={() => zoomRef.current?.close()}
        aria-label={zoomItem ? `Gambar ${zoomItem.name}` : undefined}
        className="zoom-dialog m-auto p-0 w-[min(94vw,900px)] max-w-none max-h-[94dvh] bg-transparent backdrop:bg-black/85"
      >
        {zoomItem && (
          <figure className="flex flex-col items-center gap-3">
            <button
              type="button"
              autoFocus
              aria-label="Tutup"
              className="self-end w-11 h-11 rounded-full bg-white text-[#2A1C1D] text-2xl leading-none shadow-lg"
            >
              ×
            </button>
            <img
              src={zoomItem.imageUrl}
              alt={zoomItem.name}
              onClick={(e) => e.stopPropagation()}
              className="w-full h-auto max-h-[75dvh] object-contain rounded-2xl"
            />
            <figcaption className="text-white text-sm font-semibold text-center">
              {zoomItem.name}
            </figcaption>
          </figure>
        )}
      </dialog>

      <footer className="border-t border-[#E4DCD0] bg-white/80">
        <div className="max-w-6xl mx-auto px-4 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#584140]">
          <div className="space-y-1">
            <p className="font-semibold text-[#2A1C1D]">{settings.brandName}</p>
            <p>Jam buka: {settings.hoursLabel}</p>
            <p>
              WhatsApp:{" "}
              <a
                href={waContactUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-[#8B1E24]"
              >
                {settings.whatsappRaw}
              </a>
            </p>
          </div>
          <a
            href={MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center px-4 py-2 rounded-full border border-[#E4DCD0] bg-[#FAF7F2] text-[#2A1C1D] font-semibold hover:border-[#8B1E24] hover:text-[#8B1E24] transition"
          >
            Lokasi & Alamat (Google Maps)
          </a>
        </div>
      </footer>
    </div>
  );
}

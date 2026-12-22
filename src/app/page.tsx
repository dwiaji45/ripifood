"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  buildRipiWhatsAppCheckout,
  DEFAULT_MENU,
  formatIdr,
  getKitchenStatusWib,
  RIPI_CONFIG,
  type CheckoutItem,
  type FulfillmentMode,
  type MenuProduct,
} from "../lib/whatsapp-checkout";

const MENU_STORAGE_KEY = "ripi_menu_v1";

export default function StorefrontPage() {
  const [menu, setMenu] = useState<MenuProduct[]>(DEFAULT_MENU);
  const [category, setCategory] = useState<string>("Semua");
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<FulfillmentMode>("Pickup");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");

  const [selectedVariant, setSelectedVariant] = useState<Record<string, string>>({});
  const [selectedAddons, setSelectedAddons] = useState<Record<string, string[]>>({});

  const [cart, setCart] = useState<CheckoutItem[]>([
    {
      productId: "es-teler-original",
      name: "Es Teler Creamy Original",
      variant: "Cup Regular",
      addons: ["Extra Keju"],
      unitPriceIdr: 22000,
      qty: 1,
    },
  ]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(MENU_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as MenuProduct[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMenu(parsed);
        }
      }
    } catch {
      // fallback ke DEFAULT_MENU
    }
  }, []);

  const kitchen = useMemo(() => getKitchenStatusWib(), []);
  const categories = ["Semua", "Best Seller", "Signature", "Bundle"];

  const filteredMenu = useMemo(() => {
    const q = query.trim().toLowerCase();
    return menu.filter((item) => {
      if (!item.available) return false;
      const matchCat = category === "Semua" || item.category === category;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [menu, category, query]);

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
    const variant = selectedVariant[item.id] || item.variants[0] || "Standard";
    const chosenAddons = selectedAddons[item.id] || [];
    const addonTotal = chosenAddons.reduce((sum, name) => {
      const found = item.addons.find((a) => a.name === name);
      return sum + (found ? found.priceIdr : 0);
    }, 0);
    const variantBump = variant.toLowerCase().includes("jumbo") ? 5000 : 0;
    const unitPriceIdr = item.priceIdr + variantBump + addonTotal;

    const addonKey = [...chosenAddons].sort().join(",");
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) =>
          c.name === item.name &&
          (c.variant || "") === variant &&
          [...(c.addons || [])].sort().join(",") === addonKey
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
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
        .map((row, idx) =>
          idx === index ? { ...row, qty: row.qty + delta } : row
        )
        .filter((row) => row.qty > 0)
    );
  }

  function removeItem(index: number) {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  }

  const checkout = buildRipiWhatsAppCheckout({
    orderCode: `RIPI-${Date.now().toString().slice(-5)}`,
    customerName: customerName || "Pelanggan",
    customerPhone,
    fulfillmentMode: mode,
    items: cart,
    packagingFeeIdr: cart.length > 0 ? 2000 : 0,
    deliveryFeeIdr: mode === "Delivery" ? 10000 : 0,
    notes,
  });

  const totalQty = cart.reduce((sum, i) => sum + i.qty, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#2A1C1D]">
      <header className="sticky top-0 z-20 bg-[#FAF7F2]/95 backdrop-blur border-b border-[#E4DCD0]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold truncate">{RIPI_CONFIG.brandName}</h1>
            <p className="text-xs text-[#584140] truncate">{kitchen.note}</p>
          </div>
          <a
            href="#checkout"
            className="shrink-0 whitespace-nowrap text-xs font-semibold px-4 py-2.5 rounded-full bg-[#8B1E24] text-white shadow-sm"
          >
            Keranjang ({totalQty}) • {formatIdr(checkout.totalIdr)}
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
        <section className="rounded-3xl bg-[#8B1E24] text-white p-6 md:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <span className="inline-block text-xs uppercase tracking-wider px-3 py-1 rounded-full bg-white/15">
              {RIPI_CONFIG.hoursLabel}
            </span>
            <h2 className="text-2xl md:text-3xl font-bold">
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
                onClick={() => setMode(m)}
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

        <section className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-4 py-1.5 rounded-full text-sm border ${
                  category === cat
                    ? "bg-[#8B1E24] text-white border-[#8B1E24]"
                    : "bg-white text-[#2A1C1D] border-[#E4DCD0]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari menu es teler..."
            className="w-full sm:w-64 rounded-full bg-white border border-[#E4DCD0] px-4 py-2 text-sm"
          />
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMenu.map((item) => {
            const activeVariant = selectedVariant[item.id] || item.variants[0] || "Standard";
            const activeAddons = selectedAddons[item.id] || [];
            return (
              <article
                key={item.id}
                className="bg-white border border-[#E4DCD0] rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm"
              >
                <div>
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-44 object-cover bg-[#F2ECE3]"
                  />
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#8B1E24] font-semibold">
                        {item.category}
                      </span>
                      <span className="text-sm font-bold text-[#2A1C1D]">
                        {formatIdr(item.priceIdr)}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold">{item.name}</h3>
                      <p className="text-xs text-[#584140] mt-1">{item.description}</p>
                    </div>

                    {item.variants.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.variants.map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() =>
                              setSelectedVariant((prev) => ({ ...prev, [item.id]: v }))
                            }
                            className={`text-xs px-2.5 py-1 rounded-full border ${
                              activeVariant === v
                                ? "bg-[#2A1C1D] text-white border-[#2A1C1D]"
                                : "bg-[#FAF7F2] text-[#2A1C1D] border-[#E4DCD0]"
                            }`}
                          >
                            {v}
                          </button>
                        ))}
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
                              onClick={() => toggleAddon(item.id, addon.name)}
                              className={`text-xs px-2.5 py-1 rounded-full border ${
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
                    className="w-full py-2.5 rounded-full bg-[#8B1E24] text-white text-sm font-semibold"
                  >
                    Tambah ke Keranjang
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        <section
          id="checkout"
          className="bg-white border border-[#E4DCD0] rounded-2xl p-5 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-lg">
              Ringkasan Checkout ({checkout.effectiveMode})
            </h2>
            <span className="text-xs text-[#584140]">
              Kemasan Rp 2.000 • Ongkir {mode === "Delivery" ? "Rp 10.000" : "Rp 0"}
            </span>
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
                      {formatIdr(row.unitPriceIdr)}/cup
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
              placeholder="Nama pemesan"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2.5 text-sm"
            />
            <input
              type="tel"
              placeholder="No. WhatsApp (opsional)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2.5 text-sm"
            />
          </div>

          <textarea
            rows={2}
            placeholder="Catatan pesanan (mis. es dipisah, patokan rumah)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2.5 text-sm"
          />

          <div className="text-sm flex justify-between font-bold border-t border-[#E4DCD0] pt-3">
            <span>Total</span>
            <span>{formatIdr(checkout.totalIdr)}</span>
          </div>

          <a
            href={checkout.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-center w-full py-3 rounded-full bg-[#8B1E24] text-white font-semibold text-sm"
          >
            Pesan via WhatsApp ({RIPI_CONFIG.whatsappRaw})
          </a>
        </section>
      </main>

      <footer className="border-t border-[#E4DCD0] bg-white/70">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#584140]">
          <span>
            {RIPI_CONFIG.brandName} • {RIPI_CONFIG.hoursLabel}
          </span>
          <Link href="/admin" className="underline hover:text-[#8B1E24]">
            Kelola Toko (Admin)
          </Link>
        </div>
      </footer>
    </div>
  );
}

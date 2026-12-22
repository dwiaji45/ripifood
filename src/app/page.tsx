"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  buildRipiWhatsAppCheckout,
  formatIdr,
  getKitchenStatusWib,
  RIPI_CONFIG,
  type CheckoutItem,
  type FulfillmentMode,
} from "../lib/whatsapp-checkout";

interface MenuProduct {
  id: string;
  name: string;
  category: string;
  priceIdr: number;
  variants: string[];
  addons: { name: string; priceIdr: number }[];
}

const MENU: MenuProduct[] = [
  {
    id: "es-teler-original",
    name: "Es Teler Creamy Original",
    category: "Best Seller",
    priceIdr: 18000,
    variants: ["Cup Regular", "Cup Jumbo"],
    addons: [
      { name: "Extra Keju", priceIdr: 4000 },
      { name: "Extra Alpukat", priceIdr: 5000 },
    ],
  },
  {
    id: "es-teler-durian",
    name: "Es Teler Creamy Durian",
    category: "Signature",
    priceIdr: 25000,
    variants: ["Cup Regular", "Cup Jumbo"],
    addons: [{ name: "Extra Keju", priceIdr: 4000 }],
  },
];

export default function StorefrontPage() {
  const [mode, setMode] = useState<FulfillmentMode>("Pickup");
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [cart, setCart] = useState<CheckoutItem[]>([
    {
      name: "Es Teler Creamy Original",
      variant: "Cup Regular",
      addons: ["Extra Keju"],
      unitPriceIdr: 22000,
      qty: 1,
    },
  ]);

  const kitchen = useMemo(() => getKitchenStatusWib(), []);

  function addItem(item: MenuProduct) {
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) => c.name === item.name && c.variant === item.variants[0]
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          name: item.name,
          variant: item.variants[0],
          addons: [],
          unitPriceIdr: item.priceIdr,
          qty: 1,
        },
      ];
    });
  }

  const checkout = buildRipiWhatsAppCheckout({
    orderCode: `RIPI-${Date.now().toString().slice(-5)}`,
    customerName: customerName || "Pelanggan",
    fulfillmentMode: mode,
    items: cart,
    packagingFeeIdr: cart.length > 0 ? 2000 : 0,
    deliveryFeeIdr: mode === "Delivery" ? 10000 : 0,
    notes,
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#2A1C1D]">
      <header className="sticky top-0 z-20 bg-[#FAF7F2] border-b border-[#E4DCD0]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">{RIPI_CONFIG.brandName}</h1>
            <p className="text-xs text-[#584140]">{kitchen.note}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin"
              className="text-xs px-3 py-1.5 rounded-full border border-[#E4DCD0] bg-white"
            >
              Admin
            </Link>
            <a
              href={checkout.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold px-4 py-2 rounded-full bg-[#8B1E24] text-white"
            >
              WA ({cart.reduce((s, i) => s + i.qty, 0)}) •{" "}
              {formatIdr(checkout.totalIdr)}
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-wrap gap-2">
          {(["Pickup", "Delivery", "Pre-Order"] as FulfillmentMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-4 py-1.5 rounded-full text-sm border ${
                mode === m
                  ? "bg-[#8B1E24] text-white border-[#8B1E24]"
                  : "bg-white border-[#E4DCD0]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {MENU.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-[#E4DCD0] rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <span className="text-xs text-[#8B1E24] font-semibold">
                  {item.category}
                </span>
                <h2 className="text-base font-bold mt-0.5">{item.name}</h2>
                <p className="text-sm font-semibold text-[#584140] mt-1">
                  {formatIdr(item.priceIdr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => addItem(item)}
                className="w-full py-2 rounded-full bg-[#8B1E24] text-white text-sm font-semibold"
              >
                Tambah ke Keranjang
              </button>
            </article>
          ))}
        </section>

        <section className="bg-white border border-[#E4DCD0] rounded-2xl p-4 space-y-3">
          <h2 className="font-bold">
            Ringkasan Checkout ({checkout.effectiveMode})
          </h2>
          <input
            type="text"
            placeholder="Nama pemesan"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Catatan pesanan (mis. es dipisah, patokan rumah)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
          />
          <div className="text-sm flex justify-between font-bold border-t border-[#E4DCD0] pt-3">
            <span>Total</span>
            <span>{formatIdr(checkout.totalIdr)}</span>
          </div>
          <a
            href={checkout.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-center w-full py-2.5 rounded-full bg-[#8B1E24] text-white font-semibold text-sm"
          >
            Pesan via WhatsApp ({RIPI_CONFIG.whatsappRaw})
          </a>
        </section>
      </main>
    </div>
  );
}

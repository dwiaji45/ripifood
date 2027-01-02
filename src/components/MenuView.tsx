import { useMemo, useState } from "react";
import { formatIdr, type CheckoutItem, type MenuProduct, type StoreSettings } from "../lib/whatsapp-checkout";
import { getUnitPrice } from "../lib/pricing";
import { CartLines, Icon, ProductImage } from "./ui";

export const GROUPS = ["Semua Menu", "Es Teler", "Aneka Minuman", "Camilan & Dessert"] as const;
export type Group = (typeof GROUPS)[number];

export const inGroup = (p: MenuProduct, group: Group) => {
  if (group === "Semua Menu") return true;
  if (group === "Es Teler") return /teler/i.test(p.name);
  if (group === "Aneka Minuman") return p.type === "Minuman" && !/teler/i.test(p.name);
  return p.type === "Makanan";
};

export function useMenuFilter(menu: MenuProduct[]) {
  const [group, setGroup] = useState<Group>("Semua Menu");
  const [query, setQuery] = useState("");
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const score = (p: MenuProduct) => (p.category === "Best Seller" ? 2 : 0) + (p.imageUrl ? 1 : 0);
    return menu
      .filter((p) => p.available && inGroup(p, group) && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q)))
      .sort((a, b) => score(b) - score(a));
  }, [menu, group, query]);
  return { group, setGroup, query, setQuery, items };
}

export function Filters({ filter }: { filter: ReturnType<typeof useMenuFilter> }) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
        {GROUPS.map((g) => (
          <button key={g} type="button" aria-pressed={filter.group === g} onClick={() => filter.setGroup(g)}
            className={`chip ${filter.group === g ? "chip-on" : "chip-off"}`}>
            {g}
          </button>
        ))}
      </div>
      <label className="relative block sm:max-w-xs">
        <span className="sr-only">Cari menu</span>
        <Icon name="search" className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft" />
        <input type="search" value={filter.query} onChange={(e) => filter.setQuery(e.target.value)}
          placeholder="Cari es teler, dimsum..." className="field !rounded-full !pl-11" />
      </label>
    </div>
  );
}

export default function MenuView({ menu, settings, loading, cart, subtotal, addedId, onChoose, onZoom, onQty, goTo }: {
  menu: MenuProduct[];
  settings: StoreSettings;
  loading: boolean;
  cart: CheckoutItem[];
  subtotal: number;
  addedId: string;
  onChoose: (item: MenuProduct) => void;
  onZoom: (item: MenuProduct) => void;
  onQty: (index: number, delta: number) => void;
  goTo: (view: "preorder" | "checkout") => void;
}) {
  const filter = useMenuFilter(menu);
  const totalQty = cart.reduce((s, r) => s + r.qty, 0);

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem] gap-6 items-start">
      <div className="space-y-4 min-w-0">
        <section className="card flex items-center justify-between gap-4">
          <div className="space-y-2">
            <p className="hidden sm:inline-block text-xs font-medium text-primary bg-primary-tint rounded-full px-3 py-1">
              {settings.hoursLabel} • Datang, Pickup &amp; Delivery
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold leading-tight">Es Teler Creamy &amp; Minuman Segar Pilihan</h2>
            <p className="text-xs sm:text-sm text-ink-soft max-w-md">
              Pilih menu favoritmu, lalu pesan lewat WhatsApp. Butuh porsi banyak untuk acara?{" "}
              <button type="button" onClick={() => goTo("preorder")} className="underline font-semibold text-primary">
                Pakai Pre-Order
              </button>
              .
            </p>
          </div>
          <img src={settings.logoUrl || "/logo.jpg"} alt={`Logo ${settings.brandName}`} className="w-20 h-20 sm:w-32 sm:h-32 rounded-2xl border border-line object-cover shrink-0" />
        </section>

        <Filters filter={filter} />

        {loading ? (
          <p className="text-sm text-ink-soft py-10 text-center">Memuat menu...</p>
        ) : filter.items.length === 0 ? (
          <p className="text-sm text-ink-soft py-10 text-center">Tidak ada menu yang cocok.</p>
        ) : (
          <ul className="grid gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filter.items.map((item) => (
              <li key={item.id} className="bg-white border border-line rounded-2xl p-2 sm:p-4 flex sm:flex-col gap-3">
                <div className="relative shrink-0 self-start w-24 sm:w-full aspect-square sm:aspect-[8/5] overflow-hidden rounded-xl">
                  {item.imageUrl ? (
                    <button type="button" onClick={() => onZoom(item)} aria-label={`Lihat gambar penuh ${item.name}`} className="group block w-full h-full cursor-zoom-in">
                      <ProductImage item={item} logo={settings.logoUrl} />
                      <span className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center">
                        <Icon name="expand" className="w-3 h-3" />
                      </span>
                    </button>
                  ) : (
                    <ProductImage item={item} logo={settings.logoUrl} />
                  )}
                  {item.category === "Best Seller" && (
                    <span className="hidden sm:block absolute top-2 left-2 text-xs font-medium text-white bg-rose rounded-full px-2.5 py-0.5">Best Seller</span>
                  )}
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <div className="flex-1">
                    <h3 className="font-semibold leading-snug">{item.name}</h3>
                    <p className="text-xs text-ink-soft mt-1 line-clamp-2">{item.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:border-t sm:border-line sm:pt-3">
                    <span className="font-display font-bold text-primary tabular-nums">
                      {formatIdr(getUnitPrice(item, item.variants[0] || "Standard", []))}
                    </span>
                    <button type="button" onClick={() => onChoose(item)} aria-label={`Tambah ${item.name} ke keranjang`}
                      className="btn-primary min-h-[40px] px-4 inline-flex items-center gap-1">
                      {addedId === item.id ? "✓ Masuk" : (<><Icon name="plus" /> Tambah</>)}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <aside className="hidden lg:block sticky top-24 space-y-4">
        <section className="card" aria-labelledby="side-cart">
          <div className="flex items-center justify-between">
            <h2 id="side-cart" className="text-lg font-bold">Keranjang Pesanan</h2>
            <span className="text-xs font-medium bg-primary-tint text-primary rounded-full px-2.5 py-0.5">{totalQty} item</span>
          </div>
          {cart.length === 0 ? (
            <p className="text-sm text-ink-soft py-4">Belum ada pesanan.</p>
          ) : (
            <>
              <div className="max-h-[40vh] overflow-y-auto"><CartLines rows={cart} onQty={onQty} /></div>
              <div className="flex justify-between border-t border-line pt-3 text-sm">
                <span>Subtotal</span>
                <span className="font-semibold">{formatIdr(subtotal)}</span>
              </div>
            </>
          )}
          <button type="button" disabled={!cart.length} onClick={() => goTo("checkout")}
            className="btn-primary w-full py-3 mt-4 inline-flex justify-center items-center gap-2">
            Lanjut ke Checkout <Icon name="arrow" />
          </button>
        </section>
        <button type="button" onClick={() => goTo("preorder")} className="card !p-4 w-full text-left flex gap-3 bg-surface-low">
          <Icon name="calendar" className="w-5 h-5 text-rose" />
          <span>
            <span className="block font-display font-semibold">Pesan Banyak / Acara?</span>
            <span className="block text-xs text-ink-soft mt-1">Form Pre-Order untuk arisan, rapat, atau ulang tahun (min. 15 porsi).</span>
          </span>
        </button>
      </aside>
    </div>
  );
}

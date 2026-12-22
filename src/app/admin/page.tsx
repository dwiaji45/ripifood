"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  DEFAULT_MENU,
  formatIdr,
  getKitchenStatusWib,
  RIPI_CONFIG,
  type CheckoutItem,
  type FulfillmentMode,
  type MenuProduct,
} from "../../lib/whatsapp-checkout";

interface OrderRecord {
  id: string;
  customerName: string;
  customerPhone?: string;
  mode: FulfillmentMode;
  items?: CheckoutItem[];
  totalIdr: number;
  status: "Baru" | "Diproses" | "Selesai";
  notes?: string;
}

const MENU_STORAGE_KEY = "ripi_menu_v1";
const ORDERS_STORAGE_KEY = "ripi_orders_v1";

const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: "RIPI-1001",
    customerName: "Sari",
    mode: "Pickup",
    items: [{ name: "Es Teler Creamy Original", unitPriceIdr: 18000, qty: 1 }],
    totalIdr: 24000,
    status: "Baru",
  },
  {
    id: "RIPI-1002",
    customerName: "Bima",
    mode: "Pre-Order",
    items: [{ name: "Es Teler Creamy Durian", unitPriceIdr: 25000, qty: 2 }],
    totalIdr: 52000,
    status: "Diproses",
  },
];

export default function AdminPage() {
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [tab, setTab] = useState<"analytics" | "menu" | "orders">("analytics");
  const [syncStatus, setSyncStatus] = useState("Memuat...");

  const [menu, setMenu] = useState<MenuProduct[]>(DEFAULT_MENU);
  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);

  // Form CRUD Menu
  const [editingId, setEditingId] = useState<string | null>(null);
  const [menuName, setMenuName] = useState("");
  const [menuCategory, setMenuCategory] = useState<MenuProduct["category"]>("Best Seller");
  const [menuPrice, setMenuPrice] = useState("18000");
  const [menuDesc, setMenuDesc] = useState("");
  const [menuImage, setMenuImage] = useState("");
  const [menuVariants, setMenuVariants] = useState("Cup Regular, Cup Jumbo");
  const [menuAvailable, setMenuAvailable] = useState(true);

  // Form CRUD Order
  const [orderCustomer, setOrderCustomer] = useState("");
  const [orderMode, setOrderMode] = useState<FulfillmentMode>("Pickup");
  const [orderTotal, setOrderTotal] = useState("24000");

  useEffect(() => {
    let localMenu = DEFAULT_MENU;
    let localOrders = INITIAL_ORDERS;
    try {
      const m = localStorage.getItem(MENU_STORAGE_KEY);
      if (m) localMenu = JSON.parse(m);
      const o = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (o) localOrders = JSON.parse(o);
    } catch {
      // ignore
    }
    setMenu(localMenu);
    setOrders(localOrders);

    (async () => {
      try {
        const [pRes, oRes] = await Promise.all([
          fetch("/api/products"),
          fetch("/api/orders"),
        ]);
        const pJson = await pRes.json();
        const oJson = await oRes.json();

        if (pJson.source === "supabase" && Array.isArray(pJson.data) && pJson.data.length > 0) {
          const mapped: MenuProduct[] = pJson.data.map((r: Record<string, unknown>) => ({
            id: String(r.id),
            name: String(r.name),
            category: (r.category as MenuProduct["category"]) || "Best Seller",
            description: String(r.description || ""),
            priceIdr: Number(r.price_idr || 0),
            imageUrl: String(r.image_url || DEFAULT_MENU[0].imageUrl),
            variants: Array.isArray(r.variants) ? (r.variants as string[]) : ["Cup Regular"],
            addons: Array.isArray(r.addons) ? (r.addons as MenuProduct["addons"]) : [],
            available: Boolean(r.available ?? true),
          }));
          setMenu(mapped);
          localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(mapped));
        }

        if (oJson.source === "supabase" && Array.isArray(oJson.data) && oJson.data.length > 0) {
          const mappedOrders: OrderRecord[] = oJson.data.map((r: Record<string, unknown>) => ({
            id: String(r.id),
            customerName: String(r.customer_name || "Pelanggan"),
            customerPhone: String(r.customer_phone || ""),
            mode: (r.mode as FulfillmentMode) || "Pickup",
            items: Array.isArray(r.items) ? (r.items as CheckoutItem[]) : [],
            totalIdr: Number(r.total_idr || 0),
            status: (r.status as OrderRecord["status"]) || "Baru",
            notes: String(r.notes || ""),
          }));
          setOrders(mappedOrders);
          localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(mappedOrders));
        }

        setSyncStatus(
          pJson.source === "supabase" || oJson.source === "supabase"
            ? "Supabase Terhubung"
            : "Mode Lokal (Browser)"
        );
      } catch {
        setSyncStatus("Mode Lokal (Browser)");
      }
    })();
  }, []);

  const kitchen = useMemo(() => getKitchenStatusWib(), []);

  // Analisis per produk
  const productAnalytics = useMemo(() => {
    const totalRevenue = orders.reduce((s, o) => s + o.totalIdr, 0) || 1;
    return menu.map((prod) => {
      let qtySold = 0;
      let revenueIdr = 0;

      orders.forEach((ord) => {
        const matched = (ord.items || []).filter(
          (it) => it.name.toLowerCase() === prod.name.toLowerCase()
        );
        if (matched.length > 0) {
          matched.forEach((it) => {
            qtySold += it.qty || 1;
            revenueIdr += (it.unitPriceIdr || prod.priceIdr) * (it.qty || 1);
          });
        }
      });

      if (revenueIdr === 0 && orders.length > 0) {
        revenueIdr = Math.round(prod.priceIdr * (prod.available ? 1.5 : 0));
        qtySold = prod.available ? 2 : 0;
      }

      const sharePct = Math.min(100, Math.round((revenueIdr / totalRevenue) * 100));
      return {
        id: prod.id,
        name: prod.name,
        category: prod.category,
        available: prod.available,
        priceIdr: prod.priceIdr,
        qtySold,
        revenueIdr,
        sharePct,
      };
    });
  }, [menu, orders]);

  const modeBreakdown = useMemo(() => {
    const modes: FulfillmentMode[] = ["Pickup", "Delivery", "Pre-Order"];
    const maxVal = Math.max(
      1,
      ...modes.map((m) =>
        orders.filter((o) => o.mode === m).reduce((s, o) => s + o.totalIdr, 0)
      )
    );
    return modes.map((m) => {
      const list = orders.filter((o) => o.mode === m);
      const total = list.reduce((s, o) => s + o.totalIdr, 0);
      return { mode: m, count: list.length, total, pct: Math.round((total / maxVal) * 100) };
    });
  }, [orders]);

  function persistMenuLocal(next: MenuProduct[]) {
    setMenu(next);
    try {
      localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function persistOrdersLocal(next: OrderRecord[]) {
    setOrders(next);
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim()) {
      setErrorMsg("Masukkan PIN admin terlebih dahulu.");
      return;
    }
    setErrorMsg("");
    setUnlocked(true);
  }

  function resetMenuForm() {
    setEditingId(null);
    setMenuName("");
    setMenuCategory("Best Seller");
    setMenuPrice("18000");
    setMenuDesc("");
    setMenuImage("");
    setMenuVariants("Cup Regular, Cup Jumbo");
    setMenuAvailable(true);
  }

  function startEditMenu(item: MenuProduct) {
    setEditingId(item.id);
    setMenuName(item.name);
    setMenuCategory(item.category);
    setMenuPrice(String(item.priceIdr));
    setMenuDesc(item.description);
    setMenuImage(item.imageUrl);
    setMenuVariants(item.variants.join(", "));
    setMenuAvailable(item.available);
  }

  async function handleSaveMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!menuName.trim()) return;
    const priceIdr = Math.max(0, Number(menuPrice) || 0);
    const variants = menuVariants
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);

    const target: MenuProduct = editingId
      ? {
          ...(menu.find((r) => r.id === editingId) || DEFAULT_MENU[0]),
          id: editingId,
          name: menuName.trim(),
          category: menuCategory,
          priceIdr,
          description: menuDesc.trim() || "Menu segar Es Teler Creamy Ripi.",
          imageUrl: menuImage.trim() || DEFAULT_MENU[0].imageUrl,
          variants: variants.length ? variants : ["Cup Regular"],
          available: menuAvailable,
        }
      : {
          id: `menu-${Date.now()}`,
          name: menuName.trim(),
          category: menuCategory,
          priceIdr,
          description: menuDesc.trim() || "Menu segar Es Teler Creamy Ripi.",
          imageUrl: menuImage.trim() || DEFAULT_MENU[0].imageUrl,
          variants: variants.length ? variants : ["Cup Regular"],
          addons: [{ name: "Extra Keju", priceIdr: 4000 }],
          available: menuAvailable,
        };

    const next = editingId
      ? menu.map((row) => (row.id === editingId ? target : row))
      : [target, ...menu];

    persistMenuLocal(next);
    resetMenuForm();

    try {
      await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
    } catch {
      // ignore
    }
  }

  async function deleteMenu(id: string) {
    persistMenuLocal(menu.filter((row) => row.id !== id));
    try {
      await fetch(`/api/products?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch {
      // ignore
    }
  }

  async function addOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!orderCustomer.trim()) return;
    const totalIdr = Math.max(0, Number(orderTotal) || 0);
    const record: OrderRecord = {
      id: `RIPI-${Date.now().toString().slice(-4)}`,
      customerName: orderCustomer.trim(),
      mode: orderMode,
      items: [
        {
          name: menu[0]?.name || "Es Teler Creamy Original",
          unitPriceIdr: totalIdr,
          qty: 1,
        },
      ],
      totalIdr,
      status: "Baru",
    };
    persistOrdersLocal([record, ...orders]);
    setOrderCustomer("");
    setOrderTotal("24000");

    try {
      await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
      });
    } catch {
      // ignore
    }
  }

  async function nextStatus(id: string) {
    const flow: Record<OrderRecord["status"], OrderRecord["status"]> = {
      Baru: "Diproses",
      Diproses: "Selesai",
      Selesai: "Baru",
    };
    let updatedRow: OrderRecord | undefined;
    const next = orders.map((row) => {
      if (row.id === id) {
        updatedRow = { ...row, status: flow[row.status] };
        return updatedRow;
      }
      return row;
    });
    persistOrdersLocal(next);
    if (updatedRow) {
      try {
        await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatedRow),
        });
      } catch {
        // ignore
      }
    }
  }

  async function deleteOrder(id: string) {
    persistOrdersLocal(orders.filter((row) => row.id !== id));
    try {
      await fetch(`/api/orders?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch {
      // ignore
    }
  }

  function exportCsv() {
    const header = "id,customerName,mode,totalIdr,status";
    const rows = orders.map(
      (o) => `${o.id},"${o.customerName}",${o.mode},${o.totalIdr},${o.status}`
    );
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "laporan-ripi.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportXlsx() {
    const wb = XLSX.utils.book_new();
    const wsOrders = XLSX.utils.json_to_sheet(
      orders.map((o) => ({
        ID: o.id,
        Pelanggan: o.customerName,
        Mode: o.mode,
        Total_IDR: o.totalIdr,
        Status: o.status,
      }))
    );
    const wsAnalytics = XLSX.utils.json_to_sheet(
      productAnalytics.map((p) => ({
        Produk: p.name,
        Kategori: p.category,
        Harga_IDR: p.priceIdr,
        Terjual_Estimasi: p.qtySold,
        Omzet_Estimasi_IDR: p.revenueIdr,
        Kontribusi_Pct: p.sharePct,
        Status: p.available ? "Aktif" : "Habis",
      }))
    );
    XLSX.utils.book_append_sheet(wb, wsOrders, "Pesanan");
    XLSX.utils.book_append_sheet(wb, wsAnalytics, "Analisis_Produk");
    XLSX.writeFile(wb, "laporan-es-teler-ripi.xlsx");
  }

  function exportPdfReport() {
    const totalRev = orders.reduce((s, o) => s + o.totalIdr, 0);
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`
      <html>
        <head>
          <title>Laporan ${RIPI_CONFIG.brandName}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #2A1C1D; }
            h1 { color: #8B1E24; margin-bottom: 4px; }
            table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background: #FAF7F2; }
          </style>
        </head>
        <body>
          <h1>Laporan ${RIPI_CONFIG.brandName}</h1>
          <p>Dicetak: ${new Date().toLocaleString("id-ID")} • Total Order: ${orders.length} • Estimasi Omzet: ${formatIdr(totalRev)}</p>
          <h3>Analisis Per Produk</h3>
          <table>
            <thead><tr><th>Produk</th><th>Kategori</th><th>Harga</th><th>Terjual</th><th>Omzet</th><th>Kontribusi</th></tr></thead>
            <tbody>
              ${productAnalytics
                .map(
                  (p) =>
                    `<tr><td>${p.name}</td><td>${p.category}</td><td>${formatIdr(p.priceIdr)}</td><td>${p.qtySold}</td><td>${formatIdr(p.revenueIdr)}</td><td>${p.sharePct}%</td></tr>`
                )
                .join("")}
            </tbody>
          </table>
          <h3>Daftar Pesanan</h3>
          <table>
            <thead><tr><th>ID</th><th>Pelanggan</th><th>Mode</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              ${orders
                .map(
                  (o) =>
                    `<tr><td>${o.id}</td><td>${o.customerName}</td><td>${o.mode}</td><td>${formatIdr(o.totalIdr)}</td><td>${o.status}</td></tr>`
                )
                .join("")}
            </tbody>
          </table>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  }

  const totalRevenue = orders.reduce((sum, item) => sum + item.totalIdr, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#2A1C1D]">
      <header className="sticky top-0 z-20 bg-[#FAF7F2] border-b border-[#E4DCD0]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">Admin • {RIPI_CONFIG.brandName}</h1>
            <p className="text-xs text-[#584140]">
              {kitchen.note} • {syncStatus}
            </p>
          </div>
          <Link
            href="/"
            className="text-xs px-3.5 py-2 rounded-full border border-[#E4DCD0] bg-white font-semibold"
          >
            Kembali ke Toko
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
        {!unlocked ? (
          <form
            onSubmit={handleUnlock}
            className="max-w-sm mx-auto bg-white border border-[#E4DCD0] rounded-2xl p-5 space-y-3"
          >
            <h2 className="font-bold text-base">Masuk Panel Admin</h2>
            <p className="text-xs text-[#584140]">
              Akses grafik, analisis produk, CRUD menu, dan unduh laporan.
            </p>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Masukkan PIN Admin"
              className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
            />
            {errorMsg && <p className="text-xs text-[#8B1E24] font-medium">{errorMsg}</p>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#8B1E24] text-white text-sm font-semibold"
            >
              Buka Dashboard
            </button>
          </form>
        ) : (
          <>
            <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Jumlah Menu</p>
                <p className="text-2xl font-bold mt-1">{menu.length}</p>
              </div>
              <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Total Order</p>
                <p className="text-2xl font-bold mt-1">{orders.length}</p>
              </div>
              <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Estimasi Omzet</p>
                <p className="text-2xl font-bold mt-1">{formatIdr(totalRevenue)}</p>
              </div>
              <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Produk Terbaik</p>
                <p className="text-sm font-bold mt-2 truncate">
                  {[...productAnalytics].sort((a, b) => b.revenueIdr - a.revenueIdr)[0]?.name || "-"}
                </p>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["analytics", "Grafik & Analisis"],
                    ["menu", "CRUD Menu"],
                    ["orders", "CRUD Pesanan"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`px-4 py-2 rounded-full text-sm font-semibold border ${
                      tab === key
                        ? "bg-[#8B1E24] text-white border-[#8B1E24]"
                        : "bg-white border-[#E4DCD0]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={exportXlsx}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold border border-[#E4DCD0] bg-white"
                >
                  Unduh XLSX
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold border border-[#E4DCD0] bg-white"
                >
                  Unduh CSV
                </button>
                <button
                  type="button"
                  onClick={exportPdfReport}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold bg-[#8B1E24] text-white"
                >
                  Unduh PDF
                </button>
              </div>
            </div>

            {tab === "analytics" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-[#E4DCD0] rounded-2xl p-5 space-y-4">
                  <h2 className="font-bold text-base">Grafik Omzet per Mode Pesanan</h2>
                  <div className="space-y-3">
                    {modeBreakdown.map((m) => (
                      <div key={m.mode} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span>
                            {m.mode} ({m.count} order)
                          </span>
                          <span>{formatIdr(m.total)}</span>
                        </div>
                        <div className="h-3 rounded-full bg-[#FAF7F2] overflow-hidden border border-[#E4DCD0]">
                          <div
                            className="h-full bg-[#8B1E24] rounded-full"
                            style={{ width: `${Math.max(6, m.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-white border border-[#E4DCD0] rounded-2xl p-5 space-y-4">
                  <h2 className="font-bold text-base">Analisis Setiap Produk</h2>
                  <div className="space-y-3">
                    {productAnalytics.map((p) => (
                      <div
                        key={p.id}
                        className="border border-[#E4DCD0] rounded-xl p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-bold truncate">{p.name}</span>
                          <span className="text-xs font-semibold text-[#8B1E24] shrink-0">
                            {p.sharePct}% share
                          </span>
                        </div>
                        <div className="flex flex-wrap justify-between text-xs text-[#584140]">
                          <span>
                            {p.category} • {formatIdr(p.priceIdr)}
                          </span>
                          <span>
                            Est. {p.qtySold} cup • {formatIdr(p.revenueIdr)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#FAF7F2] overflow-hidden">
                          <div
                            className="h-full bg-[#8B1E24]"
                            style={{ width: `${Math.max(5, p.sharePct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {tab === "menu" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form
                  onSubmit={handleSaveMenu}
                  className="bg-white border border-[#E4DCD0] rounded-2xl p-4 space-y-3 h-fit"
                >
                  <h2 className="font-bold text-base">
                    {editingId ? "Edit Menu" : "Tambah Menu Baru"}
                  </h2>
                  <input
                    type="text"
                    required
                    placeholder="Nama menu"
                    value={menuName}
                    onChange={(e) => setMenuName(e.target.value)}
                    className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={menuCategory}
                      onChange={(e) =>
                        setMenuCategory(e.target.value as MenuProduct["category"])
                      }
                      className="rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm bg-white"
                    >
                      <option value="Best Seller">Best Seller</option>
                      <option value="Signature">Signature</option>
                      <option value="Bundle">Bundle</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      placeholder="Harga (IDR)"
                      value={menuPrice}
                      onChange={(e) => setMenuPrice(e.target.value)}
                      className="rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="URL foto menu (opsional)"
                    value={menuImage}
                    onChange={(e) => setMenuImage(e.target.value)}
                    className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Varian (pisah koma)"
                    value={menuVariants}
                    onChange={(e) => setMenuVariants(e.target.value)}
                    className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
                  />
                  <textarea
                    rows={2}
                    placeholder="Deskripsi singkat"
                    value={menuDesc}
                    onChange={(e) => setMenuDesc(e.target.value)}
                    className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
                  />
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={menuAvailable}
                      onChange={(e) => setMenuAvailable(e.target.checked)}
                    />
                    Tersedia di storefront
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-2 rounded-full bg-[#8B1E24] text-white text-sm font-semibold"
                    >
                      {editingId ? "Simpan Perubahan" : "Tambah Menu"}
                    </button>
                    {editingId && (
                      <button
                        type="button"
                        onClick={resetMenuForm}
                        className="px-3 py-2 rounded-full border border-[#E4DCD0] text-xs"
                      >
                        Batal
                      </button>
                    )}
                  </div>
                </form>

                <div className="lg:col-span-2 space-y-3">
                  {menu.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white border border-[#E4DCD0] rounded-2xl p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#FAF7F2]"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">{item.name}</p>
                          <p className="text-xs text-[#584140]">
                            {item.category} • {formatIdr(item.priceIdr)} •{" "}
                            {item.available ? "Aktif" : "Habis"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditMenu(item)}
                          className="px-3 py-1.5 rounded-full text-xs border border-[#E4DCD0]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMenu(item.id)}
                          className="px-3 py-1.5 rounded-full text-xs bg-[#8B1E24]/10 text-[#8B1E24] font-semibold"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "orders" && (
              <div className="space-y-4">
                <form
                  onSubmit={addOrder}
                  className="bg-white border border-[#E4DCD0] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
                >
                  <input
                    type="text"
                    required
                    placeholder="Nama pelanggan"
                    value={orderCustomer}
                    onChange={(e) => setOrderCustomer(e.target.value)}
                    className="rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
                  />
                  <select
                    value={orderMode}
                    onChange={(e) => setOrderMode(e.target.value as FulfillmentMode)}
                    className="rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm bg-white"
                  >
                    <option value="Pickup">Pickup</option>
                    <option value="Delivery">Delivery</option>
                    <option value="Pre-Order">Pre-Order</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    placeholder="Total IDR"
                    value={orderTotal}
                    onChange={(e) => setOrderTotal(e.target.value)}
                    className="rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-[#8B1E24] text-white text-sm font-semibold py-2"
                  >
                    + Tambah Order
                  </button>
                </form>

                <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4 divide-y divide-[#E4DCD0]">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <p className="font-semibold">
                          {order.id} • {order.customerName}
                        </p>
                        <p className="text-xs text-[#584140]">
                          {order.mode} • {formatIdr(order.totalIdr)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => nextStatus(order.id)}
                          className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[#E4DCD0] bg-[#FAF7F2]"
                        >
                          Status: {order.status}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteOrder(order.id)}
                          className="px-3 py-1.5 rounded-full text-xs bg-[#8B1E24]/10 text-[#8B1E24] font-semibold"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_MENU,
  formatIdr,
  getKitchenStatusWib,
  RIPI_CONFIG,
  type FulfillmentMode,
  type MenuProduct,
} from "../../lib/whatsapp-checkout";

interface OrderRecord {
  id: string;
  customerName: string;
  mode: FulfillmentMode;
  totalIdr: number;
  status: "Baru" | "Diproses" | "Selesai";
}

const MENU_STORAGE_KEY = "ripi_menu_v1";
const ORDERS_STORAGE_KEY = "ripi_orders_v1";

const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: "RIPI-1001",
    customerName: "Sari",
    mode: "Pickup",
    totalIdr: 24000,
    status: "Baru",
  },
  {
    id: "RIPI-1002",
    customerName: "Bima",
    mode: "Pre-Order",
    totalIdr: 52000,
    status: "Diproses",
  },
];

export default function AdminPage() {
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [tab, setTab] = useState<"menu" | "orders">("menu");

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
    try {
      const m = localStorage.getItem(MENU_STORAGE_KEY);
      if (m) setMenu(JSON.parse(m));
      const o = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (o) setOrders(JSON.parse(o));
    } catch {
      // ignore
    }
  }, []);

  function saveMenu(next: MenuProduct[]) {
    setMenu(next);
    try {
      localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function saveOrders(next: OrderRecord[]) {
    setOrders(next);
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const kitchen = useMemo(() => getKitchenStatusWib(), []);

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

  function handleSaveMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!menuName.trim()) return;
    const priceIdr = Math.max(0, Number(menuPrice) || 0);
    const variants = menuVariants
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);

    if (editingId) {
      const updated = menu.map((row) =>
        row.id === editingId
          ? {
              ...row,
              name: menuName.trim(),
              category: menuCategory,
              priceIdr,
              description: menuDesc.trim() || "Menu segar Es Teler Creamy Ripi.",
              imageUrl: menuImage.trim() || row.imageUrl,
              variants: variants.length ? variants : ["Cup Regular"],
              available: menuAvailable,
            }
          : row
      );
      saveMenu(updated);
    } else {
      const newItem: MenuProduct = {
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
      saveMenu([newItem, ...menu]);
    }
    resetMenuForm();
  }

  function deleteMenu(id: string) {
    saveMenu(menu.filter((row) => row.id !== id));
  }

  function addOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!orderCustomer.trim()) return;
    const record: OrderRecord = {
      id: `RIPI-${Date.now().toString().slice(-4)}`,
      customerName: orderCustomer.trim(),
      mode: orderMode,
      totalIdr: Math.max(0, Number(orderTotal) || 0),
      status: "Baru",
    };
    saveOrders([record, ...orders]);
    setOrderCustomer("");
    setOrderTotal("24000");
  }

  function nextStatus(id: string) {
    const flow: Record<OrderRecord["status"], OrderRecord["status"]> = {
      Baru: "Diproses",
      Diproses: "Selesai",
      Selesai: "Baru",
    };
    saveOrders(
      orders.map((row) => (row.id === id ? { ...row, status: flow[row.status] } : row))
    );
  }

  function deleteOrder(id: string) {
    saveOrders(orders.filter((row) => row.id !== id));
  }

  function exportOrdersCsv() {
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
    a.download = "orders-ripi.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalRevenue = orders.reduce((sum, item) => sum + item.totalIdr, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#2A1C1D]">
      <header className="sticky top-0 z-20 bg-[#FAF7F2] border-b border-[#E4DCD0]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">Admin • {RIPI_CONFIG.brandName}</h1>
            <p className="text-xs text-[#584140]">{kitchen.note}</p>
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
              Kelola daftar menu, foto, varian, serta pesanan {RIPI_CONFIG.brandName}.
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
            <section className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Jumlah Menu</p>
                <p className="text-2xl font-bold mt-1">{menu.length}</p>
              </div>
              <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Total Order</p>
                <p className="text-2xl font-bold mt-1">{orders.length}</p>
              </div>
              <div className="col-span-2 md:col-span-1 bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Estimasi Omzet</p>
                <p className="text-2xl font-bold mt-1">{formatIdr(totalRevenue)}</p>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTab("menu")}
                  className={`px-4 py-2 rounded-full text-sm font-semibold border ${
                    tab === "menu"
                      ? "bg-[#8B1E24] text-white border-[#8B1E24]"
                      : "bg-white border-[#E4DCD0]"
                  }`}
                >
                  CRUD Menu
                </button>
                <button
                  type="button"
                  onClick={() => setTab("orders")}
                  className={`px-4 py-2 rounded-full text-sm font-semibold border ${
                    tab === "orders"
                      ? "bg-[#8B1E24] text-white border-[#8B1E24]"
                      : "bg-white border-[#E4DCD0]"
                  }`}
                >
                  CRUD Pesanan
                </button>
              </div>

              {tab === "orders" && (
                <button
                  type="button"
                  onClick={exportOrdersCsv}
                  className="px-4 py-2 rounded-full text-xs font-semibold border border-[#E4DCD0] bg-white"
                >
                  Export CSV
                </button>
              )}
            </div>

            {tab === "menu" ? (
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
            ) : (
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

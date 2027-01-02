"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_SETTINGS,
  formatIdr,
  getKitchenStatusWib,
  type CheckoutItem,
  type FulfillmentMode,
  type MenuProduct,
  type ProductCategory,
  type ProductType,
  type StoreSettings,
  normalizeWaMe,
  MODES,
} from "../../lib/whatsapp-checkout";

type OrderStatus = "Baru" | "Diproses" | "Selesai" | "Batal";

interface OrderRecord {
  id: string;
  customer_name: string;
  customer_phone: string;
  mode: FulfillmentMode;
  is_preorder: boolean;
  payment: string;
  schedule_date: string | null;
  schedule_time: string | null;
  dp_idr: number;
  address: string;
  items: CheckoutItem[];
  total_idr: number;
  status: OrderStatus;
  notes: string;
  created_at: string;
}

interface LedgerRecord {
  id: string;
  entry_date: string;
  type: "income" | "expense";
  category: string;
  amount_idr: number;
  notes: string;
}

const wibDate = (d: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
const daysAgo = (n: number) => wibDate(new Date(Date.now() - n * 86_400_000));
const wibTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "short" });
const escapeHtml = (v: unknown) =>
  String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Cegah sel dijalankan sebagai rumus di Excel/Sheets.
const csvCell = (v: unknown) => `"${String(v).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;

const NEXT_STATUS: Partial<Record<OrderStatus, [OrderStatus, string]>> = {
  Baru: ["Diproses", "Proses"],
  Diproses: ["Selesai", "Selesai & catat"],
};

/** Foto kamera HP biasanya >2 MB: kecilkan di perangkat sebelum diunggah. */
async function shrink(file: File): Promise<Blob> {
  if (file.size <= 250 * 1024) return file;
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return file; // format tidak dikenal: biarkan server menolaknya
  const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // JPEG tidak punya transparansi
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85));
}

/** Pesan siap kirim ke pelanggan sesuai tahap pesanan. */
function quickReplies(o: OrderRecord, brand: string): [string, string][] {
  if (!o.customer_phone || o.status === "Batal") return [];
  const hi = `Halo ${o.customer_name}, ini ${brand}. Pesanan ${o.id} (${formatIdr(o.total_idr)})`;
  return [
    ["Diterima", `${hi} sudah kami terima dan segera diproses. Terima kasih!`],
    o.mode === "Delivery"
      ? ["Diantar", `${hi} sedang diantar. Mohon ditunggu ya.`]
      : ["Siap diambil", `${hi} sudah siap diambil. Ditunggu ya!`],
  ];
}

/** Dua nada pendek tanpa file audio. */
function beep(audio: AudioContext) {
  [0, 0.25].forEach((at) => {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 880;
    volume.gain.value = 0.3;
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + at);
    tone.stop(audio.currentTime + at + 0.18);
  });
}

export default function AdminPage() {
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [tab, setTab] = useState<"analytics" | "menu" | "orders" | "ledger" | "settings">("orders");
  const [syncStatus, setSyncStatus] = useState("Memuat...");
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(() => daysAgo(0));
  const [to, setTo] = useState(() => daysAgo(0));
  const [ledger, setLedger] = useState<LedgerRecord[]>([]);
  const [expDate, setExpDate] = useState(() => daysAgo(0));
  const [expCategory, setExpCategory] = useState("Bahan baku");
  const [expAmount, setExpAmount] = useState("");
  const [expNotes, setExpNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState("");

  const [menuSearch, setMenuSearch] = useState("");
  const [soundOn, setSoundOn] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const audioRef = useRef<AudioContext | null>(null);
  const seenRef = useRef<Set<string> | null>(null);

  const menuFileRef = useRef<HTMLInputElement | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const qrisFileRef = useRef<HTMLInputElement | null>(null);

  const [menu, setMenu] = useState<MenuProduct[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);

  // Form Menu
  const [editingId, setEditingId] = useState<string | null>(null);
  const [menuName, setMenuName] = useState("");
  const [menuType, setMenuType] = useState<ProductType>("Minuman");
  const [menuCategory, setMenuCategory] = useState<ProductCategory>("Best Seller");
  const [menuPrice, setMenuPrice] = useState("18000");
  const [menuDesc, setMenuDesc] = useState("");
  const [menuImage, setMenuImage] = useState("");
  const [menuVariants, setMenuVariants] = useState("Cup Regular, Cup Jumbo (+Rp 7.000)");
  const [menuAvailable, setMenuAvailable] = useState(true);

  // Filter daftar menu di admin
  const [adminTypeFilter, setAdminTypeFilter] = useState<"Semua" | ProductType>("Semua");

  // Form Pesanan
  const [orderCustomer, setOrderCustomer] = useState("");
  const [orderMode, setOrderMode] = useState<FulfillmentMode>("Pickup");
  const [orderTotal, setOrderTotal] = useState("");

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  }

  /** Semua panggilan admin lewat sini: gagal selalu terlihat, sesi habis kembali ke layar PIN. */
  const api = useCallback(async (url: string, init?: RequestInit) => {
    const res = await fetch(url, { cache: "no-store", ...init });
    const json = await res.json().catch(() => ({}));
    if (res.status === 401) setUnlocked(false);
    if (!res.ok || json.ok === false) throw new Error(json.error || `Gagal (${res.status})`);
    return json;
  }, []);

  const send = (url: string, method: string, body?: unknown) =>
    api(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const loadCatalog = useCallback(async () => {
    const [p, s] = await Promise.all([api("/api/products"), api("/api/settings")]);
    setMenu(p.data);
    setSettings(s.data);
  }, [api]);

  const loadReport = useCallback(async () => {
    const range = `?from=${from}&to=${to}`;
    const [o, l] = await Promise.all([api(`/api/orders${range}`), api(`/api/ledger${range}`)]);
    setOrders(o.data);
    setLedger(l.data);
  }, [api, from, to]);

  /** Jalankan aksi tulis, lalu muat ulang dari database. */
  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      await Promise.all([loadCatalog(), loadReport()]);
      notify(success);
      return true;
    } catch (e) {
      notify(`Gagal: ${(e as Error).message}`);
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    fetch("/api/admin/session")
      .then((r) => r.json())
      .then((j) => setUnlocked(Boolean(j.ok)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    loadCatalog().catch((e) => notify(`Gagal: ${e.message}`));
  }, [unlocked, loadCatalog]);

  useEffect(() => {
    if (!unlocked) return;
    const refresh = () =>
      loadReport()
        .then(() => setSyncStatus(`Diperbarui ${new Date().toLocaleTimeString("id-ID")}`))
        .catch(() => setSyncStatus("Gagal memuat data"));
    refresh();
    const timer = setInterval(refresh, 30_000); // pesanan baru muncul otomatis
    return () => clearInterval(timer);
  }, [unlocked, loadReport]);

  const kitchen = useMemo(
    () =>
      getKitchenStatusWib(
        new Date(),
        settings.hoursLabel,
        settings.openHourWib,
        settings.closeHourWib
      ),
    [settings.hoursLabel, settings.openHourWib, settings.closeHourWib]
  );

  const filteredAdminMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menu.filter(
      (item) =>
        (adminTypeFilter === "Semua" || item.type === adminTypeFilter) &&
        item.name.toLowerCase().includes(q)
    );
  }, [menu, adminTypeFilter, menuSearch]);

  // Pantau pesanan baru, terlepas dari rentang tanggal yang sedang dilihat.
  useEffect(() => {
    if (!unlocked) return;
    seenRef.current = null;
    const check = async () => {
      try {
        const { data } = await api(`/api/orders?from=${daysAgo(1)}`);
        const seen = seenRef.current;
        const incoming = (data as OrderRecord[]).filter((o) => o.items.length && !seen?.has(o.id));
        seenRef.current = new Set((data as OrderRecord[]).map((o) => o.id));
        if (!seen || !incoming.length) return; // pemuatan pertama hanya jadi patokan
        setNewCount((n) => n + incoming.length);
        notify(`Pesanan baru dari ${incoming[0].customer_name}`);
        if (audioRef.current) beep(audioRef.current);
        loadReport().catch(() => {});
      } catch {
        // dicoba lagi pada putaran berikutnya
      }
    };
    check();
    const timer = setInterval(check, 15_000);
    return () => clearInterval(timer);
  }, [unlocked, api, loadReport]);

  useEffect(() => {
    document.title = newCount ? `(${newCount}) Pesanan baru` : "Admin";
  }, [newCount]);

  function toggleSound() {
    if (soundOn) {
      audioRef.current?.close();
      audioRef.current = null;
    } else {
      audioRef.current = new AudioContext(); // harus dibuat dari klik agar diizinkan browser
      beep(audioRef.current);
    }
    setSoundOn(!soundOn);
  }

  function toggleStore() {
    const closing = !settings.isClosed;
    if (closing && !window.confirm("Tutup toko? Pelanggan tidak bisa memesan sampai dibuka lagi.")) return;
    run(async () => {
      const fresh = (await api("/api/settings")).data; // jangan ikut menyimpan isian form yang belum disimpan
      await send("/api/settings", "PUT", { ...fresh, isClosed: closing });
    }, closing ? "Toko ditutup" : "Toko dibuka");
  }

  // Omzet hanya dari pesanan berstatus Selesai.
  const completed = useMemo(() => orders.filter((o) => o.status === "Selesai"), [orders]);

  const productAnalytics = useMemo(() => {
    const items = completed.flatMap((o) => o.items);
    const totalSales = items.reduce((s, i) => s + i.unitPriceIdr * i.qty, 0) || 1;
    return menu
      .map((prod) => {
        const sold = items.filter((i) => i.productId === prod.id);
        const qtySold = sold.reduce((s, i) => s + i.qty, 0);
        const revenueIdr = sold.reduce((s, i) => s + i.unitPriceIdr * i.qty, 0);
        return { ...prod, qtySold, revenueIdr, sharePct: Math.round((revenueIdr / totalSales) * 100) };
      })
      .sort((a, b) => b.revenueIdr - a.revenueIdr);
  }, [menu, completed]);

  const modeBreakdown = useMemo(() => {
    const rows = MODES.map((mode) => {
      const list = completed.filter((o) => o.mode === mode);
      return { mode, count: list.length, total: list.reduce((s, o) => s + o.total_idr, 0) };
    });
    const max = Math.max(1, ...rows.map((r) => r.total));
    return rows.map((r) => ({ ...r, pct: Math.round((r.total / max) * 100) }));
  }, [completed]);

  const income = ledger.filter((l) => l.type === "income").reduce((s, l) => s + l.amount_idr, 0);
  const expense = ledger.filter((l) => l.type === "expense").reduce((s, l) => s + l.amount_idr, 0);
  const pending = orders.filter((o) => o.status === "Baru" || o.status === "Diproses").length;

  async function uploadAsset(file: File, folder: "menu" | "logo" | "qris", onDone: (url: string) => void) {
    setUploading(true);
    try {
      const fd = new FormData();
      // QRIS tidak dikompres ulang bila sudah kecil, agar kodenya tetap tajam.
      fd.append("file", folder === "qris" && file.size <= 1_000_000 ? file : await shrink(file), file.name);
      fd.append("folder", folder);
      const data = await api("/api/upload", { method: "POST", body: fd });
      onDone(data.url);
      notify("Foto terunggah. Jangan lupa tekan Simpan.");
    } catch (e) {
      notify(`Gagal: ${(e as Error).message}`);
    } finally {
      setUploading(false);
    }
  }

  function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    run(() => send("/api/settings", "PUT", settings), "Pengaturan toko tersimpan");
  }

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    try {
      await send("/api/admin/session", "POST", { pin });
      setPin("");
      setUnlocked(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function logout() {
    await fetch("/api/admin/session", { method: "DELETE" });
    setUnlocked(false);
    setOrders([]);
    setLedger([]);
  }

  function resetMenuForm() {
    setEditingId(null);
    setMenuName("");
    setMenuType("Minuman");
    setMenuCategory("Best Seller");
    setMenuPrice("18000");
    setMenuDesc("");
    setMenuImage("");
    setMenuVariants("Cup Regular, Cup Jumbo (+Rp 7.000)");
    setMenuAvailable(true);
  }

  function startEditMenu(item: MenuProduct) {
    setEditingId(item.id);
    setMenuName(item.name);
    setMenuType(item.type);
    setMenuCategory(item.category);
    setMenuPrice(String(item.priceIdr));
    setMenuDesc(item.description);
    setMenuImage(item.imageUrl);
    setMenuVariants(item.variants.join(", "));
    setMenuAvailable(item.available);
    setTab("menu");
  }

  async function handleSaveMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!menuName.trim()) return;
    const priceIdr = Math.max(0, Math.round(Number(menuPrice) || 0));
    const variants = menuVariants.split(",").map((v) => v.trim()).filter(Boolean);
    const existing = menu.find((r) => r.id === editingId);
    const target: MenuProduct = {
      ...existing,
      id: existing?.id ?? `menu-${Date.now()}`,
      name: menuName.trim(),
      type: menuType,
      category: menuCategory,
      priceIdr,
      description: menuDesc.trim(),
      imageUrl: menuImage.trim(),
      variants,
      addons: existing?.addons ?? (menuType === "Minuman" ? [{ name: "Extra Keju", priceIdr: 4000 }] : []),
      available: menuAvailable,
    };
    const ok = await run(
      () => send("/api/products", "POST", target),
      existing ? "Menu diperbarui" : "Menu ditambahkan"
    );
    if (ok) resetMenuForm(); // isian dipertahankan bila gagal
  }

  function toggleAvailable(item: MenuProduct) {
    run(
      () => send("/api/products", "POST", { ...item, available: !item.available }),
      `${item.name}: ${item.available ? "Habis" : "Tersedia"}`
    );
  }

  function deleteMenu(item: MenuProduct) {
    if (!window.confirm(`Hapus "${item.name}"? Untuk stok kosong, cukup tandai Habis.`)) return;
    run(() => send(`/api/products?id=${encodeURIComponent(item.id)}`, "DELETE"), "Menu dihapus");
  }

  async function addOrder(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(
      () =>
        send("/api/orders", "POST", {
          customerName: orderCustomer,
          mode: orderMode,
          manualTotalIdr: Math.max(0, Math.round(Number(orderTotal) || 0)),
        }),
      "Order ditambahkan (lihat rentang Hari ini)"
    );
    if (ok) {
      setOrderCustomer("");
      setOrderTotal("");
    }
  }

  function setStatus(order: OrderRecord, status: OrderStatus) {
    if (status === "Batal" && !window.confirm(`Batalkan pesanan ${order.id}?`)) return;
    run(() => send("/api/orders", "PATCH", { id: order.id, status }), `${order.id}: ${status}`);
  }

  async function addExpense(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(
      () =>
        send("/api/ledger", "POST", {
          date: expDate, category: expCategory, amountIdr: Number(expAmount), notes: expNotes,
        }),
      "Pengeluaran dicatat"
    );
    if (ok) {
      setExpAmount("");
      setExpNotes("");
    }
  }

  function deleteExpense(id: string) {
    if (!window.confirm("Hapus catatan pengeluaran ini?")) return;
    run(() => send(`/api/ledger?id=${id}`, "DELETE"), "Pengeluaran dihapus");
  }

  const fileStem = `ripi-${from}_${to}`;

  function exportCsv() {
    const rows = [
      ["Kode", "Waktu (WIB)", "Pelanggan", "No HP", "Mode", "Pembayaran", "Jadwal PO", "Total", "Status"],
      ...orders.map((o) => [o.id, wibTime(o.created_at), o.customer_name, o.customer_phone, o.mode, o.payment, o.schedule_date ? `${o.schedule_date} ${o.schedule_time}` : "", o.total_idr, o.status]),
    ];
    const blob = new Blob(["\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileStem}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function exportXlsx() {
    const XLSX = await import("xlsx"); // hanya dimuat saat diperlukan
    const wb = XLSX.utils.book_new();
    const sheet = (name: string, rows: object[]) =>
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
    sheet("Pesanan", orders.map((o) => ({
      Kode: o.id, Waktu_WIB: wibTime(o.created_at), Pelanggan: o.customer_name,
      Mode: o.mode, Pembayaran: o.payment, Jadwal_PO: o.schedule_date ? `${o.schedule_date} ${o.schedule_time}` : "", Total_IDR: o.total_idr, Status: o.status,
    })));
    sheet("Pembukuan", ledger.map((l) => ({
      Tanggal: l.entry_date, Jenis: l.type === "income" ? "Pemasukan" : "Pengeluaran",
      Kategori: l.category, Nominal_IDR: l.amount_idr, Catatan: l.notes,
    })));
    sheet("Produk", productAnalytics.map((p) => ({
      Produk: p.name, Tipe: p.type, Terjual: p.qtySold, Omzet_IDR: p.revenueIdr,
    })));
    XLSX.writeFile(wb, `${fileStem}.xlsx`);
  }

  function exportPdfReport() {
    const win = window.open("", "_blank");
    if (!win) return notify("Izinkan pop-up untuk mencetak PDF.");
    const rows = orders
      .map((o) => `<tr>${[o.id, wibTime(o.created_at), o.customer_name, o.mode, formatIdr(o.total_idr), o.status]
        .map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`)
      .join("");
    const title = `Laporan ${escapeHtml(settings.brandName)} (${from} s/d ${to})`;
    win.document.write(`<!doctype html><html><head><title>${title}</title><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#181C1C}h1{color:#005C55;font-size:20px}
      table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ddd;padding:6px;text-align:left}
      </style></head><body><h1>${title}</h1>
      <p>Pemasukan: ${formatIdr(income)} • Pengeluaran: ${formatIdr(expense)} • Selisih: ${income < expense ? "-" : ""}${formatIdr(Math.abs(income - expense))}</p>
      <table><thead><tr><th>Kode</th><th>Waktu</th><th>Pelanggan</th><th>Mode</th><th>Total</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody></table></body></html>`);
    win.document.close();
    win.print();
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8] text-[#181C1C]">
      <header className="sticky top-0 z-20 bg-[#F7FAF8]/95 backdrop-blur border-b border-[#BDC9C6]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.brandName}
                className="w-10 h-10 rounded-xl object-cover border border-[#BDC9C6] shrink-0"
              />
            ) : null}
            <div className="min-w-0">
              <h1 className="text-lg font-bold truncate">Admin • {settings.brandName}</h1>
              <p className="text-xs text-[#3E4947] truncate">
                {kitchen.note} • {syncStatus}
              </p>
            </div>
          </div>
          {unlocked && (
            <button type="button" onClick={logout} className="ml-auto shrink-0 text-xs underline">
              Keluar
            </button>
          )}
          <Link
            href="/"
            className="shrink-0 text-xs px-3.5 py-2 rounded-full border border-[#BDC9C6] bg-white font-semibold"
          >
            Kembali ke Toko
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-5">
        {toast && (
          <div role="status" className="fixed bottom-4 left-4 right-4 z-30 sm:left-auto rounded-xl bg-[#181C1C] text-white text-xs px-4 py-2.5 shadow-lg">
            {toast}
          </div>
        )}

        {!unlocked ? (
          <form
            onSubmit={handleUnlock}
            className="max-w-sm mx-auto bg-white border border-[#BDC9C6] rounded-2xl p-5 space-y-3"
          >
            <h2 className="font-bold text-base">Masuk Panel Admin</h2>
            <p className="text-xs text-[#3E4947]">
              Kelola menu, foto, pesanan, analisis, dan pengaturan toko.
            </p>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Masukkan PIN Admin"
              className="w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
            />
            {errorMsg && <p className="text-xs text-[#005C55] font-medium">{errorMsg}</p>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#005C55] text-white text-sm font-semibold"
            >
              Buka Dashboard
            </button>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={toggleStore}
                aria-pressed={Boolean(settings.isClosed)}
                className={`px-4 py-2 rounded-full font-bold text-white disabled:opacity-50 ${settings.isClosed ? "bg-[#005C55]" : "bg-green-700"}`}
              >
                {settings.isClosed ? "Toko TUTUP • ketuk untuk buka" : "Toko BUKA • ketuk untuk tutup"}
              </button>
              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundOn}
                className="px-4 py-2 rounded-full font-semibold border border-[#BDC9C6] bg-white"
              >
                {soundOn ? "Bunyi notifikasi: aktif" : "Aktifkan bunyi notifikasi"}
              </button>
              {newCount > 0 && (
                <button
                  type="button"
                  onClick={() => { setTab("orders"); setFrom(daysAgo(0)); setTo(daysAgo(0)); setNewCount(0); }}
                  className="px-4 py-2 rounded-full font-bold bg-[#181C1C] text-white"
                >
                  {newCount} pesanan baru • lihat
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {([["Hari ini", 0], ["7 hari", 6], ["30 hari", 29]] as const).map(([label, n]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => { setFrom(daysAgo(n)); setTo(daysAgo(0)); }}
                  className={`px-3.5 py-2 rounded-full font-semibold border ${
                    from === daysAgo(n) && to === daysAgo(0)
                      ? "bg-[#181C1C] text-white border-[#181C1C]"
                      : "bg-white border-[#BDC9C6]"
                  }`}
                >
                  {label}
                </button>
              ))}
              <input type="date" aria-label="Dari tanggal" value={from} max={to}
                onChange={(e) => e.target.value && setFrom(e.target.value)}
                className="rounded-xl border border-[#BDC9C6] px-3 py-1.5 bg-white" />
              <span>s/d</span>
              <input type="date" aria-label="Sampai tanggal" value={to} min={from}
                onChange={(e) => e.target.value && setTo(e.target.value)}
                className="rounded-xl border border-[#BDC9C6] px-3 py-1.5 bg-white" />
            </div>

            <section className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
              {[
                ["Pesanan perlu diproses", String(pending)],
                ["Pemasukan", formatIdr(income)],
                ["Pengeluaran", formatIdr(expense)],
                ["Selisih", (income < expense ? "-" : "") + formatIdr(Math.abs(income - expense))],
              ].map(([label, value]) => (
                <div key={label} className="bg-white border border-[#BDC9C6] rounded-2xl p-4">
                  <p className="text-xs text-[#3E4947]">{label}</p>
                  <p className="text-xl sm:text-2xl font-bold mt-1">{value}</p>
                </div>
              ))}
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["menu", "Menu"],
                    ["analytics", "Grafik & Analisis"],
                    ["orders", "Pesanan"],
                    ["ledger", "Pembukuan"],
                    ["settings", "Pengaturan"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={`px-4 py-2 rounded-full text-sm font-semibold border ${
                      tab === key
                        ? "bg-[#005C55] text-white border-[#005C55]"
                        : "bg-white border-[#BDC9C6]"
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
                  className="px-3.5 py-2 rounded-full text-xs font-semibold border border-[#BDC9C6] bg-white"
                >
                  Unduh XLSX
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold border border-[#BDC9C6] bg-white"
                >
                  Unduh CSV
                </button>
                <button
                  type="button"
                  onClick={exportPdfReport}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold bg-[#005C55] text-white"
                >
                  Unduh PDF
                </button>
              </div>
            </div>

            {tab === "menu" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <form
                    onSubmit={handleSaveMenu}
                    className="bg-white border border-[#BDC9C6] rounded-2xl p-4 space-y-3 h-fit"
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
                      className="w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={menuType}
                        onChange={(e) => setMenuType(e.target.value as ProductType)}
                        className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm bg-white"
                      >
                        <option value="Minuman">Minuman</option>
                        <option value="Makanan">Makanan</option>
                      </select>
                      <select
                        value={menuCategory}
                        onChange={(e) =>
                          setMenuCategory(e.target.value as ProductCategory)
                        }
                        className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm bg-white"
                      >
                        <option value="Best Seller">Best Seller</option>
                        <option value="Signature">Signature</option>
                        <option value="Bundle">Bundle</option>
                      </select>
                    </div>
                    <input
                      type="number"
                      min={0}
                      placeholder="Harga (IDR)"
                      value={menuPrice}
                      onChange={(e) => setMenuPrice(e.target.value)}
                      className="w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                    />

                    <div className="flex items-center gap-2">
                      <input
                        ref={menuFileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) uploadAsset(f, "menu", (url) => setMenuImage(url));
                        }}
                      />
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => menuFileRef.current?.click()}
                        className="px-3.5 py-2 rounded-xl border border-[#BDC9C6] bg-[#F7FAF8] text-xs font-semibold"
                      >
                        {uploading ? "Mengunggah..." : "Upload Foto ke CDN"}
                      </button>
                      {menuImage && (
                        <img
                          src={menuImage}
                          alt="Preview"
                          className="w-10 h-10 rounded-lg object-cover border border-[#BDC9C6]"
                        />
                      )}
                    </div>

                    <input
                      type="text"
                      placeholder="Varian, pisah koma. Tambahan harga: Jumbo (+Rp 7.000)"
                      value={menuVariants}
                      onChange={(e) => setMenuVariants(e.target.value)}
                      className="w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                    />
                    <textarea
                      rows={2}
                      placeholder="Deskripsi singkat"
                      value={menuDesc}
                      onChange={(e) => setMenuDesc(e.target.value)}
                      className="w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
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
                        disabled={busy}
                        className="flex-1 py-2.5 rounded-full bg-[#005C55] text-white text-sm font-semibold"
                      >
                        {editingId ? "Simpan Perubahan" : "Tambah Menu"}
                      </button>
                      {editingId && (
                        <button
                          type="button"
                          onClick={resetMenuForm}
                          className="px-3 py-2 rounded-full border border-[#BDC9C6] text-xs"
                        >
                          Batal
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="lg:col-span-2 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        {(["Semua", "Minuman", "Makanan"] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setAdminTypeFilter(t)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
                              adminTypeFilter === t
                                ? "bg-[#181C1C] text-white border-[#181C1C]"
                                : "bg-white border-[#BDC9C6]"
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <span className="text-xs text-[#3E4947]">
                        {filteredAdminMenu.length} item
                      </span>
                    </div>

                    <input
                      type="search"
                      placeholder="Cari menu untuk ditandai habis..."
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      className="w-full rounded-xl border border-[#BDC9C6] bg-white px-3 py-2 text-base sm:text-sm"
                    />

                    {filteredAdminMenu.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white border border-[#BDC9C6] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={item.imageUrl || "/logo.jpg"}
                            alt={item.name}
                            className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#F7FAF8]"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate">{item.name}</p>
                            <p className="text-xs text-[#3E4947]">
                              {item.type} • {item.category} •{" "}
                              {formatIdr(item.priceIdr)} •{" "}
                              {item.available ? "Aktif" : "Habis"}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => toggleAvailable(item)}
                            className="px-3 py-1.5 rounded-full text-xs border border-[#BDC9C6]"
                          >
                            {item.available ? "Tandai Habis" : "Tandai Ada"}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditMenu(item)}
                            className="px-3 py-1.5 rounded-full text-xs border border-[#BDC9C6]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMenu(item)}
                            className="px-3 py-1.5 rounded-full text-xs bg-[#005C55]/10 text-[#005C55] font-semibold"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "analytics" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="bg-white border border-[#BDC9C6] rounded-2xl p-5 space-y-4">
                  <h2 className="font-bold text-base">Omzet per Mode Pesanan (Selesai)</h2>
                  <div className="space-y-3">
                    {modeBreakdown.map((m) => (
                      <div key={m.mode} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span>
                            {m.mode} ({m.count} order)
                          </span>
                          <span>{formatIdr(m.total)}</span>
                        </div>
                        <div className="h-3 rounded-full bg-[#F7FAF8] overflow-hidden border border-[#BDC9C6]">
                          <div
                            className="h-full bg-[#005C55] rounded-full"
                            style={{ width: `${m.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-white border border-[#BDC9C6] rounded-2xl p-5 space-y-4">
                  <h2 className="font-bold text-base">Analisis Setiap Produk</h2>
                  <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                    {productAnalytics.map((p) => (
                      <div
                        key={p.id}
                        className="border border-[#BDC9C6] rounded-xl p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-bold truncate">{p.name}</span>
                          <span className="text-xs font-semibold text-[#005C55] shrink-0">
                            {p.sharePct}% share
                          </span>
                        </div>
                        <div className="flex flex-wrap justify-between text-xs text-[#3E4947]">
                          <span>
                            {p.type} • {p.category} • {formatIdr(p.priceIdr)}
                          </span>
                          <span>
                            {p.qtySold} terjual • {formatIdr(p.revenueIdr)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F7FAF8] overflow-hidden">
                          <div
                            className="h-full bg-[#005C55]"
                            style={{ width: `${p.sharePct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {tab === "orders" && (
              <div className="space-y-4">
                <form
                  onSubmit={addOrder}
                  className="bg-white border border-[#BDC9C6] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
                >
                  <input
                    type="text"
                    required
                    placeholder="Nama pelanggan"
                    value={orderCustomer}
                    onChange={(e) => setOrderCustomer(e.target.value)}
                    className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                  />
                  <select
                    value={orderMode}
                    onChange={(e) => setOrderMode(e.target.value as FulfillmentMode)}
                    className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm bg-white"
                  >
                    {MODES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    placeholder="Total IDR"
                    value={orderTotal}
                    onChange={(e) => setOrderTotal(e.target.value)}
                    className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-[#005C55] text-white text-sm font-semibold py-2"
                  >
                    + Tambah Order
                  </button>
                </form>

                <div className="bg-white border border-[#BDC9C6] rounded-2xl p-4 divide-y divide-[#BDC9C6]">
                  {orders.length === 0 && (
                    <p className="text-sm text-[#3E4947] py-3">Belum ada pesanan pada rentang tanggal ini.</p>
                  )}
                  {orders.map((order) => (
                    <div key={order.id} className="py-3 flex flex-wrap items-start justify-between gap-3 text-sm">
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-semibold">
                          {order.customer_name} • {formatIdr(order.total_idr)}
                        </p>
                        <p className="text-xs text-[#3E4947]">
                          {order.id} • {wibTime(order.created_at)} • {order.mode}
                          {order.is_preorder ? " (Pre-Order)" : ""} • Bayar: {order.payment}
                        </p>
                        {order.items.map((i, n) => (
                          <p key={n} className="text-xs">
                            {i.qty}× {i.name} {[i.variant, ...(i.addons || [])].filter(Boolean).join(", ")}
                          </p>
                        ))}
                        {order.schedule_date && (
                          <p className="text-xs font-semibold text-[#7D4200]">
                            Jadwal siap: {order.schedule_date} {order.schedule_time} WIB • DP 50% {formatIdr(order.dp_idr)}
                          </p>
                        )}
                        {order.address && <p className="text-xs">Alamat: {order.address}</p>}
                        {order.notes && <p className="text-xs">Catatan: {order.notes}</p>}
                        {order.customer_phone && (
                          <a
                            href={`https://wa.me/${normalizeWaMe(order.customer_phone)}`}
                            target="_blank" rel="noopener noreferrer"
                            className="text-xs underline text-[#005C55]"
                          >
                            Chat {order.customer_phone}
                          </a>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          {quickReplies(order, settings.brandName).map(([label, message]) => (
                            <a
                              key={label}
                              href={`https://wa.me/${normalizeWaMe(order.customer_phone)}?text=${encodeURIComponent(message)}`}
                              target="_blank" rel="noopener noreferrer"
                              className="px-3 py-2 rounded-full text-xs font-semibold border border-green-700 text-green-800 bg-white"
                            >
                              WA: {label}
                            </a>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold">{order.status}</span>
                        {NEXT_STATUS[order.status] && (
                          <button
                            type="button" disabled={busy}
                            onClick={() => setStatus(order, NEXT_STATUS[order.status]![0])}
                            className="px-3 py-2 rounded-full text-xs font-semibold bg-[#005C55] text-white disabled:opacity-50"
                          >
                            {NEXT_STATUS[order.status]![1]}
                          </button>
                        )}
                        {order.status !== "Batal" && (
                          <button
                            type="button" disabled={busy}
                            onClick={() => setStatus(order, "Batal")}
                            className="px-3 py-2 rounded-full text-xs bg-[#005C55]/10 text-[#005C55] font-semibold disabled:opacity-50"
                          >
                            Batalkan
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "ledger" && (
              <div className="space-y-4">
                <form
                  onSubmit={addExpense}
                  className="bg-white border border-[#BDC9C6] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3"
                >
                  <input type="date" required aria-label="Tanggal" value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm" />
                  <input type="text" required placeholder="Kategori" value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm" />
                  <input type="number" required min={1} placeholder="Nominal (IDR)" value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm" />
                  <input type="text" placeholder="Catatan" value={expNotes}
                    onChange={(e) => setExpNotes(e.target.value)}
                    className="rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm" />
                  <button type="submit" disabled={busy}
                    className="rounded-full bg-[#005C55] text-white text-sm font-semibold py-2 disabled:opacity-50">
                    + Pengeluaran
                  </button>
                </form>
                <div className="bg-white border border-[#BDC9C6] rounded-2xl p-4 divide-y divide-[#BDC9C6]">
                  {ledger.length === 0 && (
                    <p className="text-sm text-[#3E4947] py-3">Belum ada catatan pada rentang tanggal ini.</p>
                  )}
                  {ledger.map((l) => (
                    <div key={l.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div>
                        <p className="font-semibold">{l.category}</p>
                        <p className="text-xs text-[#3E4947]">{l.entry_date} {l.notes && `• ${l.notes}`}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold">
                          {l.type === "income" ? "+" : "-"} {formatIdr(l.amount_idr)}
                        </span>
                        {l.type === "expense" && (
                          <button type="button" onClick={() => deleteExpense(l.id)} className="text-xs underline text-[#005C55]">
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === "settings" && (
              <form
                onSubmit={saveSettings}
                className="max-w-2xl bg-white border border-[#BDC9C6] rounded-2xl p-5 space-y-4"
              >
                <h2 className="font-bold text-base">Pengaturan Toko & Kontak</h2>

                <div>
                  <label className="text-xs font-semibold text-[#3E4947]">Pesan saat toko ditutup</label>
                  <input
                    type="text"
                    maxLength={160}
                    placeholder="Toko sedang tutup. Silakan pesan lagi nanti."
                    value={settings.closedNote ?? ""}
                    onChange={(e) => setSettings((s) => ({ ...s, closedNote: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <input
                    ref={logoFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) uploadAsset(f, "logo", (url) => setSettings((s) => ({ ...s, logoUrl: url })));
                    }}
                  />
                  {settings.logoUrl ? (
                    <img
                      src={settings.logoUrl}
                      alt="Logo"
                      className="w-14 h-14 rounded-2xl object-cover border border-[#BDC9C6]"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-[#F7FAF8] border border-[#BDC9C6] flex items-center justify-center text-xs text-[#3E4947]">
                      Logo
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => logoFileRef.current?.click()}
                    className="px-4 py-2 rounded-full border border-[#BDC9C6] bg-[#F7FAF8] text-xs font-semibold"
                  >
                    {uploading ? "Mengunggah..." : "Upload Logo"}
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#3E4947]">Gambar QRIS (muncul di checkout bila diisi)</p>
                  <input
                    ref={qrisFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) uploadAsset(f, "qris", (url) => setSettings((s) => ({ ...s, qrisImageUrl: url })));
                    }}
                  />
                  {settings.qrisImageUrl && <img src={settings.qrisImageUrl} alt="QRIS" className="w-40 rounded-xl border border-[#BDC9C6]" />}
                  <div className="flex gap-2">
                    <button type="button" disabled={uploading} onClick={() => qrisFileRef.current?.click()}
                      className="px-4 py-2 rounded-full border border-[#BDC9C6] bg-[#F7FAF8] text-xs font-semibold">
                      {uploading ? "Mengunggah..." : "Upload QRIS"}
                    </button>
                    {settings.qrisImageUrl && (
                      <button type="button" onClick={() => setSettings((s) => ({ ...s, qrisImageUrl: "" }))} className="text-xs underline">
                        Hapus
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#3E4947]">Rekening transfer (opsi Transfer muncul bila diisi)</label>
                  <textarea rows={2} maxLength={200} placeholder="Nama bank, nomor rekening, atas nama"
                    value={settings.bankInfo ?? ""}
                    onChange={(e) => setSettings((s) => ({ ...s, bankInfo: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm" />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#3E4947]">Instagram</label>
                  <input type="text" value={settings.instagram ?? ""}
                    onChange={(e) => setSettings((s) => ({ ...s, instagram: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[#3E4947]">Nama Brand</label>
                    <input
                      type="text"
                      value={settings.brandName}
                      onChange={(e) => setSettings((s) => ({ ...s, brandName: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#3E4947]">Nomor WhatsApp</label>
                    <input
                      type="text"
                      value={settings.whatsappRaw}
                      onChange={(e) => setSettings((s) => ({ ...s, whatsappRaw: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-[#3E4947]">Label Jam Buka</label>
                    <input
                      type="text"
                      value={settings.hoursLabel}
                      onChange={(e) => setSettings((s) => ({ ...s, hoursLabel: e.target.value }))}
                      className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                    />
                  </div>
                  {([["openHourWib", "Jam buka (0-23)"], ["closeHourWib", "Jam tutup (1-24)"]] as const).map(([key, label]) => (
                    <div key={key}>
                      <label className="text-xs font-semibold text-[#3E4947]">{label}</label>
                      <input
                        type="number" min={0} max={24}
                        value={settings[key]}
                        onChange={(e) => setSettings((s) => ({ ...s, [key]: Number(e.target.value) || 0 }))}
                        className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="text-xs font-semibold text-[#3E4947]">Biaya Kemasan (IDR)</label>
                    <input
                      type="number"
                      min={0}
                      value={settings.packagingFeeIdr}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, packagingFeeIdr: Number(e.target.value) || 0 }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#3E4947]">Ongkir Delivery (IDR)</label>
                    <input
                      type="number"
                      min={0}
                      value={settings.deliveryFeeIdr}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, deliveryFeeIdr: Number(e.target.value) || 0 }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#BDC9C6] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-[#005C55] text-white text-sm font-semibold"
                >
                  Simpan Pengaturan
                </button>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}

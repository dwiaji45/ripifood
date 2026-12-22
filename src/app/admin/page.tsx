"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  formatIdr,
  getKitchenStatusWib,
  RIPI_CONFIG,
  type FulfillmentMode,
} from "../../lib/whatsapp-checkout";

interface OrderRecord {
  id: string;
  customerName: string;
  mode: FulfillmentMode;
  totalIdr: number;
  status: "Baru" | "Diproses" | "Selesai";
}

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
  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);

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

  function nextStatus(id: string) {
    const orderFlow: Record<OrderRecord["status"], OrderRecord["status"]> = {
      Baru: "Diproses",
      Diproses: "Selesai",
      Selesai: "Baru",
    };
    setOrders((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, status: orderFlow[row.status] } : row
      )
    );
  }

  const totalRevenue = orders.reduce((sum, item) => sum + item.totalIdr, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#2A1C1D]">
      <header className="sticky top-0 z-20 bg-[#FAF7F2] border-b border-[#E4DCD0]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold">Admin • {RIPI_CONFIG.brandName}</h1>
            <p className="text-xs text-[#584140]">{kitchen.note}</p>
          </div>
          <Link
            href="/"
            className="text-xs px-3 py-1.5 rounded-full border border-[#E4DCD0] bg-white"
          >
            Storefront
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-6">
        {!unlocked ? (
          <form
            onSubmit={handleUnlock}
            className="max-w-sm mx-auto bg-white border border-[#E4DCD0] rounded-2xl p-5 space-y-3"
          >
            <h2 className="font-bold text-base">Masuk Panel Admin</h2>
            <p className="text-xs text-[#584140]">
              Akses cepat pesanan dan rekap harian {RIPI_CONFIG.brandName}.
            </p>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Masukkan PIN Admin"
              className="w-full rounded-xl border border-[#E4DCD0] px-3 py-2 text-sm"
            />
            {errorMsg ? (
              <p className="text-xs text-[#8B1E24] font-medium">{errorMsg}</p>
            ) : null}
            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#8B1E24] text-white text-sm font-semibold"
            >
              Buka Dashboard
            </button>
          </form>
        ) : (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Total Order Tercatat</p>
                <p className="text-2xl font-bold mt-1">{orders.length}</p>
              </div>
              <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
                <p className="text-xs text-[#584140]">Estimasi Omzet</p>
                <p className="text-2xl font-bold mt-1">
                  {formatIdr(totalRevenue)}
                </p>
              </div>
            </section>

            <section className="bg-white border border-[#E4DCD0] rounded-2xl p-4 space-y-3">
              <h2 className="font-bold text-base">Daftar Pesanan</h2>
              <div className="divide-y divide-[#E4DCD0]">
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
                    <button
                      type="button"
                      onClick={() => nextStatus(order.id)}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[#E4DCD0] bg-[#FAF7F2]"
                    >
                      Status: {order.status}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

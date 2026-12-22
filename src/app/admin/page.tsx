"use client";

import { useState } from "react";
import Link from "next/link";
import { formatIdr } from "@/lib/whatsapp-checkout";

type PeriodPreset = "Daily" | "Weekly" | "Monthly" | "Custom";

export default function AdminPage() {
  const [period, setPeriod] = useState<PeriodPreset>("Daily");
  const [startDate, setStartDate] = useState("2026-12-22");
  const [endDate, setEndDate] = useState("2026-12-22");

  return (
    <div className="min-h-screen bg-[#FAF7F2] p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E4DCD0] rounded-2xl p-4">
        <div>
          <h1 className="text-xl font-bold">Admin — Es Teler Creamy Ripi</h1>
          <p className="text-xs text-[#584140]">Riwayat Order, Pembukuan &amp; Laporan (Asia/Jakarta)</p>
        </div>
        <Link href="/" className="text-sm px-4 py-2 rounded-full border border-[#E4DCD0]">
          Kembali ke Storefront
        </Link>
      </header>

      <section className="bg-white border border-[#E4DCD0] rounded-2xl p-4 flex flex-wrap items-center gap-3">
        {(["Daily", "Weekly", "Monthly", "Custom"] as PeriodPreset[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
              period === p ? "bg-[#8B1E24] text-white border-[#8B1E24]" : "border-[#E4DCD0]"
            }`}
          >
            {p}
          </button>
        ))}
        <input
          type="date"
          value={startDate}
          onChange={(e) => {
            setPeriod("Custom");
            setStartDate(e.target.value);
          }}
          className="rounded-xl border border-[#E4DCD0] px-3 py-1.5 text-xs"
        />
        <span className="text-xs text-[#584140]">s/d</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => {
            setPeriod("Custom");
            setEndDate(e.target.value);
          }}
          className="rounded-xl border border-[#E4DCD0] px-3 py-1.5 text-xs"
        />
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
          <p className="text-xs text-[#584140]">Omzet ({period})</p>
          <p className="text-xl font-bold mt-1">{formatIdr(0)}</p>
        </div>
        <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
          <p className="text-xs text-[#584140]">Pengeluaran / HPP</p>
          <p className="text-xl font-bold mt-1">{formatIdr(0)}</p>
        </div>
        <div className="bg-white border border-[#E4DCD0] rounded-2xl p-4">
          <p className="text-xs text-[#584140]">Laba Bersih</p>
          <p className="text-xl font-bold mt-1 text-[#8B1E24]">{formatIdr(0)}</p>
        </div>
      </section>
    </div>
  );
}

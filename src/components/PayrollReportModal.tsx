"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Landmark,
  Printer,
  Search,
  Users,
  X,
} from "lucide-react";
import type { AppDataState, Employee, PayrollSummary } from "@/lib/types";
import { fmtDateId, fmtRp, TODAY_DATE } from "@/lib/seed";
import {
  buildPayrollReportBundle,
  triggerPayrollInteractiveHtmlDownload,
} from "@/lib/payrollReport";
import { FormalLetterhead } from "./FormalLetterhead";

type Mode = "interactive" | "pdf";
type InterTab = "ringkasan" | "detail" | "transfer";

function MiniDonut({
  items,
  centerLabel,
  centerValue,
}: {
  items: { label: string; value: number; color: string }[];
  centerLabel: string;
  centerValue: string;
}) {
  const total = items.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 56;
  const cx = 76;
  const cy = 76;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-[152px] h-[152px] shrink-0">
        <svg viewBox="0 0 152 152" className="w-full h-full">
          {total > 0 ? (
            items.map((it) => {
              const len = (Math.max(0, it.value) / total) * circ;
              const cur = offset;
              offset += len;
              return (
                <circle
                  key={it.label}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={it.color}
                  strokeWidth={22}
                  strokeDasharray={`${len} ${Math.max(0, circ - len)}`}
                  strokeDashoffset={-cur}
                  transform={`rotate(-90 ${cx} ${cy})`}
                />
              );
            })
          ) : (
            <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e2e8f0" strokeWidth={22} />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
          <span className="text-[10px] font-semibold text-slate-500">{centerLabel}</span>
          <span className="text-[11px] font-extrabold text-slate-900 tabular leading-tight mt-0.5">
            {centerValue}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-1.5 min-w-0">
        {items.length === 0 ? (
          <div className="text-xs text-slate-400">Tidak ada data pada periode ini.</div>
        ) : (
          items.map((it) => {
            const pct = total > 0 ? ((it.value / total) * 100).toFixed(1) : "0.0";
            return (
              <div
                key={it.label}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-xs"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: it.color }}
                  />
                  <span className="truncate font-medium text-slate-700">{it.label}</span>
                </span>
                <span className="tabular font-bold text-slate-900 shrink-0">
                  {fmtRp(it.value)}{" "}
                  <span className="text-slate-400 font-medium hidden sm:inline">({pct}%)</span>
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function PayrollReportModal({
  open,
  mode,
  onModeChange,
  onClose,
  data,
  rows,
  periodKode,
  periodLabel,
  filterLabel,
  locked,
  preparedBy,
}: {
  open: boolean;
  mode: Mode;
  onModeChange: (m: Mode) => void;
  onClose: () => void;
  data: AppDataState;
  rows: { emp: Employee; sum: PayrollSummary }[];
  periodKode: string;
  periodLabel: string;
  filterLabel: string;
  locked: boolean;
  preparedBy: string;
}) {
  const [interTab, setInterTab] = useState<InterTab>("detail");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "internal" | "mitra" | "kasbon" | "late" | "nobank">("all");
  const [sortBy, setSortBy] = useState<"net" | "gross" | "pot" | "name">("net");
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [htmlDlState, setHtmlDlState] = useState<"idle" | "downloading" | "done">("idle");
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const bundle = useMemo(
    () =>
      buildPayrollReportBundle({
        data,
        rows,
        periodKode,
        periodLabel,
        filterLabel,
        locked,
        preparedBy,
      }),
    [data, rows, periodKode, periodLabel, filterLabel, locked, preparedBy]
  );

  if (!open) return null;

  const t = bundle.totals;
  const earnItems = [
    { label: "Upah Pokok", value: t.upahPokok, color: "#0f2942" },
    { label: "Lembur", value: t.upahLembur, color: "#0284c7" },
    { label: "Tunjangan", value: t.tunjanganTotal, color: "#059669" },
    { label: "THR", value: t.thrNominal, color: "#d97706" },
  ].filter((x) => x.value > 0);

  const potItems = [
    { label: "Kasbon Koperasi", value: t.potKasbon, color: "#0f2942" },
    { label: "Pot. Struktur / BPJS", value: t.potonganStrukturTotal, color: "#0284c7" },
    { label: "Pot. Non-Kasbon", value: t.potNonKasbon, color: "#4f46e5" },
    { label: "Denda Terlambat", value: t.dendaTelat, color: "#dc2626" },
    { label: "Pot. Alpa", value: t.potonganAlpa, color: "#d97706" },
    { label: "PPh 21 (Gross)", value: t.pph21Potong, color: "#64748b" },
  ].filter((x) => x.value > 0);

  const q = search.trim().toLowerCase();
  const filteredEmps = bundle.employees
    .filter((e) => {
      if (
        q &&
        !(
          e.nama.toLowerCase().includes(q) ||
          e.nik.toLowerCase().includes(q) ||
          e.lokasiNama.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      if (filter === "internal") return e.isInternalStaff;
      if (filter === "mitra") return !e.isInternalStaff;
      if (filter === "kasbon") return e.potKasbon > 0;
      if (filter === "late") return e.dendaTelat > 0;
      if (filter === "nobank") return !e.hasBank;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "gross") return b.gajiKotor - a.gajiKotor;
      if (sortBy === "pot") return b.totalPotongan - a.totalPotongan;
      if (sortBy === "name") return a.nama.localeCompare(b.nama, "id");
      return b.gajiBersih - a.gajiBersih;
    });

  const maxLocPay = Math.max(...bundle.locations.map((l) => l.gajiBersih), 1);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDownloadHtml = () => {
    if (htmlDlState !== "idle") return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setHtmlDlState("downloading");
    const t1 = window.setTimeout(() => {
      triggerPayrollInteractiveHtmlDownload(bundle);
      setHtmlDlState("done");
      const t2 = window.setTimeout(() => {
        setHtmlDlState("idle");
      }, 650);
      timersRef.current.push(t2);
    }, 850);
    timersRef.current.push(t1);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-slate-50 sm:rounded-2xl border border-slate-200 w-full max-w-5xl h-full sm:h-auto sm:max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => onModeChange("interactive")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                  mode === "interactive"
                    ? "bg-white text-brand shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> Interaktif
              </button>
              <button
                type="button"
                onClick={() => onModeChange("pdf")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                  mode === "pdf"
                    ? "bg-white text-brand shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> PDF Resmi
              </button>
            </div>
            <span className="hidden md:inline text-xs text-slate-500 truncate">
              {bundle.periodLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {mode === "interactive" ? (
              <button
                type="button"
                onClick={handleDownloadHtml}
                disabled={htmlDlState !== "idle"}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  htmlDlState === "done"
                    ? "bg-emerald-600 text-white"
                    : "bg-brand text-white hover:bg-brand-hover"
                }`}
              >
                {htmlDlState === "done" ? (
                  <Check className="w-3.5 h-3.5 shrink-0 animate-check-pop" />
                ) : (
                  <Download
                    className={`w-3.5 h-3.5 shrink-0 ${
                      htmlDlState === "downloading" ? "animate-download-bob" : ""
                    }`}
                  />
                )}
                <span>
                  {htmlDlState === "done"
                    ? "Terunduh"
                    : htmlDlState === "downloading"
                    ? "Menyiapkan..."
                    : "Unduh HTML Interaktif"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak / Simpan PDF
              </button>
            )}
            <button
              type="button"
              aria-label="Tutup laporan payroll"
              onClick={onClose}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {mode === "interactive" ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Hero */}
            <div className="rounded-xl bg-brand text-white p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                    {bundle.companyName} &middot; Laporan Payroll &amp; Gaji
                  </div>
                  <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight mt-0.5">
                    {bundle.periodLabel}
                  </h2>
                  <p className="text-[11px] text-slate-200 mt-0.5">{bundle.filterLabel}</p>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/15 border border-white/20">
                  {locked ? "Periode Terkunci" : "Draft / Terbuka"}
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Total Karyawan</div>
                  <div className="text-lg font-extrabold tabular mt-0.5">{t.employeeCount} org</div>
                  <div className="text-[10px] text-slate-200 tabular">
                    Internal {t.internalCount} &middot; Lapangan {t.mitraCount}
                  </div>
                </div>
                <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Total Gaji Kotor</div>
                  <div className="text-base sm:text-lg font-extrabold tabular mt-0.5">
                    {fmtRp(t.gajiKotor)}
                  </div>
                  <div className="text-[10px] text-slate-200 tabular">
                    Lembur: {fmtRp(t.upahLembur)}
                  </div>
                </div>
                <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Total Potongan</div>
                  <div className="text-base sm:text-lg font-extrabold tabular mt-0.5 text-rose-200">
                    {fmtRp(t.totalPotongan)}
                  </div>
                  <div className="text-[10px] text-slate-200 tabular">
                    Kasbon {fmtRp(t.potKasbon)} &middot; Telat {fmtRp(t.dendaTelat)}
                  </div>
                </div>
                <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Total Gaji Bersih</div>
                  <div className="text-base sm:text-lg font-extrabold tabular mt-0.5">
                    {fmtRp(t.gajiBersih)}
                  </div>
                  <div className="text-[10px] text-slate-200 tabular">
                    Bank {t.withBankCount} &middot; Tunai {t.withoutBankCount}
                  </div>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setInterTab("detail")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${
                  interTab === "detail"
                    ? "bg-brand text-white border-brand"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Detail Per Karyawan ({bundle.employees.length})
              </button>
              <button
                type="button"
                onClick={() => setInterTab("ringkasan")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${
                  interTab === "ringkasan"
                    ? "bg-brand text-white border-brand"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> Grafik &amp; Unit
              </button>
              <button
                type="button"
                onClick={() => setInterTab("transfer")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${
                  interTab === "transfer"
                    ? "bg-brand text-white border-brand"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Landmark className="w-3.5 h-3.5" /> Kesiapan Transfer
              </button>
            </div>

            {interTab === "ringkasan" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Komposisi Gaji Kotor</h3>
                      <p className="text-xs text-slate-500">
                        Sebaran upah pokok, lembur, tunjangan, dan THR.
                      </p>
                    </div>
                    <MiniDonut
                      items={earnItems}
                      centerLabel="Gaji Kotor"
                      centerValue={fmtRp(t.gajiKotor)}
                    />
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Komposisi Potongan</h3>
                      <p className="text-xs text-slate-500">
                        Kasbon koperasi, BPJS/struktur, denda telat, alpa, dan PPh 21.
                      </p>
                    </div>
                    <MiniDonut
                      items={potItems}
                      centerLabel="Potongan"
                      centerValue={fmtRp(t.totalPotongan)}
                    />
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Distribusi Payroll per Lokasi / Unit
                    </h3>
                    <p className="text-xs text-slate-500">
                      Total gaji bersih yang dibayarkan pada setiap lokasi.
                    </p>
                  </div>
                  <div className="space-y-3">
                    {bundle.locations.map((l) => (
                      <div key={l.lokasiId} className="space-y-1">
                        <div className="flex flex-wrap justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-900">
                            {l.lokasiNama}{" "}
                            <span className="font-normal text-slate-500">
                              ({l.employeeCount} org)
                            </span>
                          </span>
                          <span className="tabular font-bold text-slate-900">
                            {fmtRp(l.gajiBersih)}
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-brand rounded-full"
                            style={{ width: `${Math.max(3, (l.gajiBersih / maxLocPay) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {interTab === "detail" && (
              <div className="space-y-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nama, NIK, atau lokasi..."
                      className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ["all", "Semua"],
                        ["internal", "Internal"],
                        ["mitra", "Lapangan"],
                        ["kasbon", "Kasbon"],
                        ["late", "Telat"],
                        ["nobank", "Tanpa Rek"],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setFilter(id)}
                        className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                          filter === id
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as "net" | "gross" | "pot" | "name")
                      }
                      aria-label="Urutkan payroll"
                      className="h-8 px-2 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700"
                    >
                      <option value="net">Urut: Gaji Bersih</option>
                      <option value="gross">Urut: Gaji Kotor</option>
                      <option value="pot">Urut: Potongan</option>
                      <option value="name">Urut: Nama A-Z</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {filteredEmps.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
                      Tidak ada karyawan sesuai filter.
                    </div>
                  ) : (
                    filteredEmps.map((e) => {
                      const isExp = expandedIds.includes(e.karyawanId);
                      return (
                        <div
                          key={e.karyawanId}
                          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => toggleExpand(e.karyawanId)}
                            className="w-full text-left p-3.5 hover:bg-slate-50 transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-slate-900 truncate">
                                  {e.nama}
                                </span>
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                  {e.isInternalStaff ? "Internal" : "Lapangan"}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 tabular">
                                {e.nik} &middot; {e.lokasiNama} &middot; {e.hadir} hr ({e.totalJam}j)
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 tabular">
                              {e.dendaTelat > 0 && (
                                <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700">
                                  Telat -{fmtRp(e.dendaTelat)}
                                </span>
                              )}
                              {e.potKasbon > 0 && (
                                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                                  Kasbon -{fmtRp(e.potKasbon)}
                                </span>
                              )}
                              {!e.hasBank && (
                                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                                  Tunai
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded bg-brand text-white text-[11px] font-bold">
                                {fmtRp(e.gajiBersih)}
                              </span>
                              {isExp ? (
                                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                            </div>
                          </button>

                          {isExp && (
                            <div className="border-t border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5">
                                  <div className="font-bold text-emerald-700">Rincian Pendapatan</div>
                                  {e.earningLines.map((x, idx) => (
                                    <div key={`${x.label}-${idx}`} className="flex justify-between gap-2">
                                      <span className="text-slate-600">{x.label}</span>
                                      <span className="tabular font-medium text-slate-900">
                                        {fmtRp(x.amount)}
                                      </span>
                                    </div>
                                  ))}
                                  <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200 font-bold text-slate-900">
                                    <span>Gaji Kotor</span>
                                    <span className="tabular">{fmtRp(e.gajiKotor)}</span>
                                  </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5">
                                  <div className="font-bold text-red-700">Rincian Potongan</div>
                                  {e.deductionLines.length === 0 ? (
                                    <div className="text-slate-400">Tidak ada potongan.</div>
                                  ) : (
                                    e.deductionLines.map((x, idx) => (
                                      <div key={`${x.label}-${idx}`} className="flex justify-between gap-2">
                                        <span className="text-slate-600">{x.label}</span>
                                        <span className="tabular font-medium text-red-700">
                                          -{fmtRp(x.amount)}
                                        </span>
                                      </div>
                                    ))
                                  )}
                                  <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200 font-bold text-red-700">
                                    <span>Total Potongan</span>
                                    <span className="tabular">-{fmtRp(e.totalPotongan)}</span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="text-slate-600">
                                  Pembayaran:{" "}
                                  <strong className="text-slate-900">
                                    {e.hasBank
                                      ? `${e.bankName} ${e.rekening}`
                                      : "Tunai / Belum Ada Rekening"}
                                  </strong>
                                </span>
                                <span className="tabular text-slate-700">
                                  Gaji Bersih:{" "}
                                  <strong className="text-brand text-sm">
                                    {fmtRp(e.gajiBersih)}
                                  </strong>
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {interTab === "transfer" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-500">
                      Siap Transfer Bank ({t.withBankCount} org)
                    </div>
                    <div className="text-xl font-extrabold text-brand tabular mt-0.5">
                      {fmtRp(t.totalTransferBank)}
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {bundle.employees
                      .filter((e) => e.hasBank)
                      .map((e) => (
                        <div key={e.karyawanId} className="py-2 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{e.nama}</div>
                            <div className="text-[11px] text-slate-500 tabular">
                              {e.bankName} {e.rekening}
                            </div>
                          </div>
                          <span className="tabular font-bold text-slate-900 shrink-0">
                            {fmtRp(e.gajiBersih)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-500">
                      Tunai / Belum Ada Rekening ({t.withoutBankCount} org)
                    </div>
                    <div className="text-xl font-extrabold text-amber-700 tabular mt-0.5">
                      {fmtRp(t.totalCashPay)}
                    </div>
                  </div>
                  {t.withoutBankCount === 0 ? (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-800">
                      Seluruh karyawan sudah memiliki nomor rekening bank.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {bundle.employees
                        .filter((e) => !e.hasBank)
                        .map((e) => (
                          <div key={e.karyawanId} className="py-2 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{e.nama}</div>
                              <div className="text-[11px] text-slate-500">{e.lokasiNama}</div>
                            </div>
                            <span className="tabular font-bold text-slate-900 shrink-0">
                              {fmtRp(e.gajiBersih)}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* PDF Printable View */
          <div className="flex-1 overflow-y-auto bg-white p-4 sm:p-8 text-xs text-slate-800 space-y-5 print-sheet">
            <FormalLetterhead settings={data.settings} />

            <div className="text-center space-y-0.5">
              <div className="text-base font-bold text-slate-900 uppercase tracking-wide">
                Laporan Rekapitulasi Penggajian (Payroll)
              </div>
              <div className="text-xs text-slate-600">
                Periode: {bundle.periodLabel} &middot; {bundle.filterLabel}
              </div>
            </div>

            {/* Visual Summary */}
            <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="text-slate-500">Total Karyawan</div>
                  <div className="font-bold text-slate-900 text-sm tabular mt-0.5">
                    {t.employeeCount} orang
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="text-slate-500">Total Gaji Kotor</div>
                  <div className="font-bold text-slate-900 text-sm tabular mt-0.5">
                    {fmtRp(t.gajiKotor)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="text-slate-500">Total Potongan</div>
                  <div className="font-bold text-red-700 text-sm tabular mt-0.5">
                    {fmtRp(t.totalPotongan)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="text-slate-500">Total Gaji Bersih</div>
                  <div className="font-bold text-brand text-sm tabular mt-0.5">
                    {fmtRp(t.gajiBersih)}
                  </div>
                </div>
              </div>
              {(() => {
                const mx = Math.max(t.gajiKotor, t.gajiBersih, t.totalPotongan, 1);
                return (
                  <div className="space-y-1.5 text-[10px]">
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-slate-600 font-medium shrink-0">Gaji Kotor</span>
                      <div className="flex-1 h-2 bg-slate-200/70 rounded-full overflow-hidden">
                        <div className="h-full bg-brand rounded-full" style={{ width: `${Math.max(2, (t.gajiKotor / mx) * 100)}%` }} />
                      </div>
                      <span className="w-24 text-right tabular font-semibold">{fmtRp(t.gajiKotor)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-slate-600 font-medium shrink-0">Potongan</span>
                      <div className="flex-1 h-2 bg-slate-200/70 rounded-full overflow-hidden">
                        <div className="h-full bg-red-600 rounded-full" style={{ width: `${Math.max(2, (t.totalPotongan / mx) * 100)}%` }} />
                      </div>
                      <span className="w-24 text-right tabular font-semibold text-red-700">{fmtRp(t.totalPotongan)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-20 text-slate-600 font-medium shrink-0">Gaji Bersih</span>
                      <div className="flex-1 h-2 bg-slate-200/70 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.max(2, (t.gajiBersih / mx) * 100)}%` }} />
                      </div>
                      <span className="w-24 text-right tabular font-semibold text-emerald-700">{fmtRp(t.gajiBersih)}</span>
                    </div>
                  </div>
                );
              })()}
            </section>

            {/* Tabel Rekap Payroll */}
            <section className="space-y-1.5">
              <h4 className="font-bold text-[13px] text-brand border-b border-slate-300 pb-1">
                1. Rincian Gaji, Potongan &amp; Rekening Per Karyawan
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-300">
                      <th className="py-1.5 px-1.5 border-r border-slate-200">No</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">Nama / NIK</th>
                      <th className="py-1.5 px-1.5 border-r border-slate-200">Lokasi</th>
                      <th className="py-1.5 px-1.5 text-center border-r border-slate-200">Hadir</th>
                      <th className="py-1.5 px-1.5 text-right border-r border-slate-200">Pokok+Tunj</th>
                      <th className="py-1.5 px-1.5 text-right border-r border-slate-200">Lembur</th>
                      <th className="py-1.5 px-1.5 text-right border-r border-slate-200">Gaji Kotor</th>
                      <th className="py-1.5 px-1.5 text-right border-r border-slate-200">Denda Telat</th>
                      <th className="py-1.5 px-1.5 text-right border-r border-slate-200">Pot. Lain</th>
                      <th className="py-1.5 px-1.5 text-right border-r border-slate-200">Kasbon</th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200">Gaji Bersih</th>
                      <th className="py-1.5 px-1.5">Rekening</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.employees.map((e, idx) => {
                      const potLain = e.potonganStrukturTotal + e.potNonKasbon + e.potonganAlpa + e.pph21Potong;
                      return (
                        <tr key={e.karyawanId} className="border-t border-slate-200">
                          <td className="py-1.5 px-1.5 tabular border-r border-slate-200">{idx + 1}</td>
                          <td className="py-1.5 px-2 border-r border-slate-200">
                            <div className="font-semibold text-slate-900">{e.nama}</div>
                            <div className="text-[9px] text-slate-500 tabular">{e.nik}</div>
                          </td>
                          <td className="py-1.5 px-1.5 border-r border-slate-200">{e.lokasiNama}</td>
                          <td className="py-1.5 px-1.5 text-center tabular border-r border-slate-200">{e.hadir}h</td>
                          <td className="py-1.5 px-1.5 text-right tabular border-r border-slate-200 whitespace-nowrap">
                            {fmtRp(e.upahPokok + e.tunjanganTotal + e.thrNominal)}
                          </td>
                          <td className="py-1.5 px-1.5 text-right tabular border-r border-slate-200 whitespace-nowrap">
                            {e.upahLembur > 0 ? fmtRp(e.upahLembur) : "-"}
                          </td>
                          <td className="py-1.5 px-1.5 text-right tabular font-medium border-r border-slate-200 whitespace-nowrap">
                            {fmtRp(e.gajiKotor)}
                          </td>
                          <td className={`py-1.5 px-1.5 text-right tabular border-r border-slate-200 whitespace-nowrap ${e.dendaTelat > 0 ? "text-red-700" : "text-slate-400"}`}>
                            {e.dendaTelat > 0 ? `-${fmtRp(e.dendaTelat)}` : "-"}
                          </td>
                          <td className={`py-1.5 px-1.5 text-right tabular border-r border-slate-200 whitespace-nowrap ${potLain > 0 ? "text-red-700" : "text-slate-400"}`}>
                            {potLain > 0 ? `-${fmtRp(potLain)}` : "-"}
                          </td>
                          <td className={`py-1.5 px-1.5 text-right tabular border-r border-slate-200 whitespace-nowrap ${e.potKasbon > 0 ? "text-amber-800" : "text-slate-400"}`}>
                            {e.potKasbon > 0 ? `-${fmtRp(e.potKasbon)}` : "-"}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular font-bold text-slate-900 border-r border-slate-200 whitespace-nowrap">
                            {fmtRp(e.gajiBersih)}
                          </td>
                          <td className="py-1.5 px-1.5 text-[9.5px] whitespace-nowrap">
                            {e.hasBank ? `${e.bankName} ${e.rekening}` : "Tunai"}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 border-brand bg-slate-100 font-bold">
                      <td colSpan={4} className="py-2 px-2 border-r border-slate-200">
                        TOTAL KESELURUHAN ({t.employeeCount} orang)
                      </td>
                      <td className="py-2 px-1.5 text-right tabular border-r border-slate-200 whitespace-nowrap">
                        {fmtRp(t.upahPokok + t.tunjanganTotal + t.thrNominal)}
                      </td>
                      <td className="py-2 px-1.5 text-right tabular border-r border-slate-200 whitespace-nowrap">
                        {fmtRp(t.upahLembur)}
                      </td>
                      <td className="py-2 px-1.5 text-right tabular border-r border-slate-200 whitespace-nowrap">
                        {fmtRp(t.gajiKotor)}
                      </td>
                      <td className="py-2 px-1.5 text-right tabular text-red-700 border-r border-slate-200 whitespace-nowrap">
                        {t.dendaTelat > 0 ? `-${fmtRp(t.dendaTelat)}` : "Rp 0"}
                      </td>
                      <td className="py-2 px-1.5 text-right tabular text-red-700 border-r border-slate-200 whitespace-nowrap">
                        {fmtRp(t.potonganStrukturTotal + t.potNonKasbon + t.potonganAlpa + t.pph21Potong)}
                      </td>
                      <td className="py-2 px-1.5 text-right tabular text-amber-800 border-r border-slate-200 whitespace-nowrap">
                        {t.potKasbon > 0 ? `-${fmtRp(t.potKasbon)}` : "Rp 0"}
                      </td>
                      <td className="py-2 px-2 text-right tabular text-brand border-r border-slate-200 whitespace-nowrap">
                        {fmtRp(t.gajiBersih)}
                      </td>
                      <td className="py-2 px-1.5 text-[9.5px] whitespace-nowrap">
                        Bank: {t.withBankCount} / Tunai: {t.withoutBankCount}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Ringkasan Pembayaran */}
            <section className="grid grid-cols-2 gap-3 text-[11px]">
              <div className="rounded-md border border-slate-200 p-3">
                <div className="text-slate-500">Total Transfer Bank ({t.withBankCount} orang)</div>
                <div className="font-bold text-sm text-brand tabular mt-0.5">
                  {fmtRp(t.totalTransferBank)}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 p-3">
                <div className="text-slate-500">Total Tunai / Belum Ada Rekening ({t.withoutBankCount} orang)</div>
                <div className="font-bold text-sm text-amber-800 tabular mt-0.5">
                  {fmtRp(t.totalCashPay)}
                </div>
              </div>
            </section>

            <div className="pt-6 grid grid-cols-2 gap-8 text-center text-xs">
              <div className="space-y-14">
                <div>Disusun Oleh,</div>
                <div>
                  <div className="font-semibold text-slate-900 underline">{preparedBy}</div>
                  <div className="text-slate-500">HR &amp; Payroll</div>
                </div>
              </div>
              <div className="space-y-14">
                <div>
                  {bundle.companyCity}, {fmtDateId(TODAY_DATE)}
                  <br />
                  Mengetahui,
                </div>
                <div>
                  <div className="font-semibold text-slate-900 underline">Pimpinan / Direktur</div>
                  <div className="text-slate-500">{bundle.companyName}</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

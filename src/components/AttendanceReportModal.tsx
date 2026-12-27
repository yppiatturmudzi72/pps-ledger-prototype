"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Printer,
  Search,
  Users,
  X,
} from "lucide-react";
import type { AppDataState, AttendanceRecord } from "@/lib/types";
import { fmtDateId, fmtRp, TODAY_DATE } from "@/lib/seed";
import {
  buildAttendanceReportBundle,
  triggerAttendanceInteractiveHtmlDownload,
} from "@/lib/attendanceReport";
import { FormalLetterhead } from "./FormalLetterhead";

type Mode = "interactive" | "pdf";
type InterTab = "ringkasan" | "detail" | "telat";

function StatusDonut({
  items,
  total,
}: {
  items: { label: string; value: number; color: string }[];
  total: number;
}) {
  const r = 58;
  const cx = 78;
  const cy = 78;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-[156px] h-[156px] shrink-0">
        <svg viewBox="0 0 156 156" className="w-full h-full">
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
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-[10px] font-semibold text-slate-500">Total Catatan</span>
          <span className="text-lg font-extrabold text-slate-900 tabular leading-tight">
            {total}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-1.5 min-w-0">
        {items.length === 0 ? (
          <div className="text-xs text-slate-400">Belum ada data pada periode ini.</div>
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
                  {it.value} hr <span className="text-slate-400 font-medium">({pct}%)</span>
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function AttendanceReportModal({
  open,
  mode,
  onModeChange,
  onClose,
  data,
  rows,
  startDate,
  endDate,
  filterLabel,
  preparedBy,
}: {
  open: boolean;
  mode: Mode;
  onModeChange: (m: Mode) => void;
  onClose: () => void;
  data: AppDataState;
  rows: AttendanceRecord[];
  startDate: string;
  endDate: string;
  filterLabel: string;
  preparedBy: string;
}) {
  const [interTab, setInterTab] = useState<InterTab>("detail");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "late" | "ot" | "abs">("all");
  const [sortBy, setSortBy] = useState<"penalty" | "hadir" | "pay" | "name">("penalty");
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
      buildAttendanceReportBundle({
        data,
        rows,
        startDate,
        endDate,
        filterLabel,
        preparedBy,
      }),
    [data, rows, startDate, endDate, filterLabel, preparedBy]
  );

  if (!open) return null;

  const t = bundle.totals;
  const statusItems = [
    { label: "Hadir Penuh", value: t.hadirPenuh, color: "#059669" },
    { label: "Setengah Hari", value: t.setengahHari, color: "#0284c7" },
    { label: "Izin", value: t.izin, color: "#d97706" },
    { label: "Sakit", value: t.sakit, color: "#7c3aed" },
    { label: "Cuti", value: t.cuti, color: "#4f46e5" },
    { label: "Alpa / Kurang Jam", value: t.alpa + t.kurangJam, color: "#dc2626" },
    { label: "Libur", value: t.libur, color: "#94a3b8" },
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
      if (filter === "late") return e.telatCount > 0;
      if (filter === "ot") return e.lemburJam > 0;
      if (filter === "abs") return e.izin + e.sakit + e.cuti + e.alpa > 0;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "penalty")
        return b.nominalDendaTelat - a.nominalDendaTelat || b.telatMenit - a.telatMenit;
      if (sortBy === "hadir") return b.totalHadir - a.totalHadir;
      if (sortBy === "pay") return b.nominalUpah - a.nominalUpah;
      return a.nama.localeCompare(b.nama, "id");
    });

  const lateEmps = bundle.employees
    .filter((e) => e.lateDays.length > 0)
    .sort((a, b) => b.nominalDendaTelat - a.nominalDendaTelat || b.telatMenit - a.telatMenit);

  const maxLocHadir = Math.max(...bundle.locations.map((l) => l.totalHadir), 1);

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
      triggerAttendanceInteractiveHtmlDownload(bundle);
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
        {/* Header Toolbar */}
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
            <span className="hidden md:inline text-xs text-slate-500 truncate tabular">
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
              aria-label="Tutup laporan absensi"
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
            {/* Hero Summary */}
            <div className="rounded-xl bg-brand text-white p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                    {bundle.companyName} &middot; Laporan Absensi Per Orang
                  </div>
                  <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight mt-0.5">
                    {bundle.periodLabel}
                  </h2>
                  <p className="text-[11px] text-slate-200 mt-0.5">{bundle.filterLabel}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Karyawan</div>
                  <div className="text-lg font-extrabold tabular mt-0.5">{t.employeeCount}</div>
                  <div className="text-[10px] text-slate-200 tabular">
                    {t.totalRecords} catatan hari
                  </div>
                </div>
                <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Total Hadir</div>
                  <div className="text-lg font-extrabold tabular mt-0.5">{t.totalHadir} hr</div>
                  <div className="text-[10px] text-slate-200 tabular">{t.totalJam} jam kerja</div>
                </div>
                <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Keterlambatan</div>
                  <div className="text-lg font-extrabold tabular mt-0.5">{t.telatCount}x</div>
                  <div className="text-[10px] text-slate-200 tabular">{t.telatMenit} menit</div>
                </div>
                <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Potongan Telat</div>
                  <div className="text-base sm:text-lg font-extrabold tabular mt-0.5 text-rose-200">
                    {fmtRp(t.nominalDendaTelat)}
                  </div>
                  <div className="text-[10px] text-slate-200 tabular">
                    Lembur: {t.lemburJam} jam
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-lg bg-white/10 border border-white/15 p-3">
                  <div className="text-[11px] text-slate-200">Total Upah Bersih</div>
                  <div className="text-base sm:text-lg font-extrabold tabular mt-0.5">
                    {fmtRp(t.nominalUpah)}
                  </div>
                  <div className="text-[10px] text-slate-200">Setelah lembur &amp; denda</div>
                </div>
              </div>
            </div>

            {/* Sub Tabs */}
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
                <Users className="w-3.5 h-3.5" /> Detail Per Orang ({bundle.employees.length})
              </button>
              <button
                type="button"
                onClick={() => setInterTab("telat")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap cursor-pointer ${
                  interTab === "telat"
                    ? "bg-brand text-white border-brand"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Potongan Telat ({t.telatCount})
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
                <BarChart3 className="w-3.5 h-3.5" /> Grafik &amp; Lokasi
              </button>
            </div>

            {interTab === "ringkasan" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Komposisi Kehadiran</h3>
                    <p className="text-xs text-slate-500">
                      Proporsi status harian seluruh karyawan pada periode ini.
                    </p>
                  </div>
                  <StatusDonut items={statusItems} total={t.totalRecords} />
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Rekap per Lokasi / Mitra</h3>
                    <p className="text-xs text-slate-500">
                      Perbandingan kehadiran dan total potongan keterlambatan tiap lokasi.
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
                          <span className="tabular text-slate-700">
                            {l.totalHadir} hr &middot;{" "}
                            <span
                              className={
                                l.nominalDendaTelat > 0
                                  ? "text-red-700 font-semibold"
                                  : "text-slate-500"
                              }
                            >
                              Pot. {fmtRp(l.nominalDendaTelat)}
                            </span>
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-brand rounded-full"
                            style={{
                              width: `${Math.max(3, (l.totalHadir / maxLocHadir) * 100)}%`,
                            }}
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
                {/* Filter & Search */}
                <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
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
                        ["late", "Ada Telat"],
                        ["ot", "Ada Lembur"],
                        ["abs", "Izin/Sakit/Alpa"],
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
                        setSortBy(e.target.value as "penalty" | "hadir" | "pay" | "name")
                      }
                      aria-label="Urutkan karyawan"
                      className="h-8 px-2 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700"
                    >
                      <option value="penalty">Urut: Potongan Telat</option>
                      <option value="hadir">Urut: Hadir Terbanyak</option>
                      <option value="pay">Urut: Upah Tertinggi</option>
                      <option value="name">Urut: Nama A-Z</option>
                    </select>
                  </div>
                </div>

                {/* Employee Expandable List */}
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
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-slate-900 truncate">
                                  {e.nama}
                                </span>
                                {e.telatCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-[10px] font-bold text-red-700 shrink-0 tabular">
                                    Telat {e.telatCount}x
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {e.nik} &middot; {e.jabatan} &middot; {e.lokasiNama}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 tabular">
                              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                                Hadir {e.totalHadir}h
                              </span>
                              {e.izin > 0 && (
                                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                                  Izin {e.izin}h
                                </span>
                              )}
                              {e.sakit > 0 && (
                                <span className="px-2 py-0.5 rounded bg-purple-50 border border-purple-200 text-[11px] font-semibold text-purple-800">
                                  Sakit {e.sakit}h
                                </span>
                              )}
                              {e.cuti > 0 && (
                                <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[11px] font-semibold text-indigo-800">
                                  Cuti {e.cuti}h
                                </span>
                              )}
                              {e.alpa > 0 && (
                                <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-[11px] font-semibold text-red-800">
                                  Alpa {e.alpa}h
                                </span>
                              )}
                              {e.libur > 0 && (
                                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                                  Libur {e.libur}h
                                </span>
                              )}
                              {e.nominalDendaTelat > 0 && (
                                <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 text-[11px] font-bold text-red-700">
                                  Pot. -{fmtRp(e.nominalDendaTelat)}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded bg-brand text-white text-[11px] font-bold">
                                {fmtRp(e.nominalUpah)}
                              </span>
                              {isExp ? (
                                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                            </div>
                          </button>

                          {isExp && (
                            <div className="border-t border-slate-200 bg-slate-50/70 p-3 space-y-2">
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 tabular">
                                <span>
                                  Total Jam: <strong className="text-slate-900">{e.totalJam} j</strong>
                                </span>
                                <span>
                                  Lembur:{" "}
                                  <strong className="text-slate-900">
                                    {e.lemburJam} j ({fmtRp(e.nominalLembur)})
                                  </strong>
                                </span>
                                <span>
                                  Telat:{" "}
                                  <strong className={e.telatCount > 0 ? "text-red-700" : "text-slate-900"}>
                                    {e.telatCount}x / {e.telatMenit} menit
                                  </strong>
                                </span>
                                <span>
                                  Potongan Telat:{" "}
                                  <strong className={e.nominalDendaTelat > 0 ? "text-red-700" : "text-slate-900"}>
                                    {fmtRp(e.nominalDendaTelat)}
                                  </strong>
                                </span>
                              </div>
                              <div className="overflow-x-auto bg-white rounded-lg border border-slate-200">
                                <table className="w-full text-left text-[11px] border-collapse">
                                  <thead>
                                    <tr className="bg-slate-100 text-slate-500 uppercase tracking-wide border-b border-slate-200">
                                      <th className="py-1.5 px-2.5">Tanggal</th>
                                      <th className="py-1.5 px-2.5">Shift</th>
                                      <th className="py-1.5 px-2.5">Status</th>
                                      <th className="py-1.5 px-2.5">Masuk/Pulang</th>
                                      <th className="py-1.5 px-2.5 text-right">Jam</th>
                                      <th className="py-1.5 px-2.5 text-right">Telat</th>
                                      <th className="py-1.5 px-2.5 text-right">Pot. Telat</th>
                                      <th className="py-1.5 px-2.5 text-right">Upah Bersih</th>
                                      <th className="py-1.5 px-2.5">Catatan</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {e.days.map((d) => (
                                      <tr
                                        key={d.id}
                                        className={`border-t border-slate-100 ${
                                          d.isLate ? "bg-amber-50/70" : ""
                                        }`}
                                      >
                                        <td className="py-1.5 px-2.5 tabular whitespace-nowrap">
                                          {d.tanggalLabel}
                                        </td>
                                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                                          {d.shiftName}
                                        </td>
                                        <td className="py-1.5 px-2.5 font-semibold whitespace-nowrap">
                                          {d.status}
                                        </td>
                                        <td className="py-1.5 px-2.5 tabular whitespace-nowrap">
                                          {d.jamMasuk}–{d.jamPulang}
                                        </td>
                                        <td className="py-1.5 px-2.5 text-right tabular">
                                          {d.durasiJam}
                                        </td>
                                        <td className="py-1.5 px-2.5 text-right tabular whitespace-nowrap">
                                          {d.lateMinutes > 0 ? `${d.lateMinutes} mnt` : "-"}
                                        </td>
                                        <td
                                          className={`py-1.5 px-2.5 text-right tabular whitespace-nowrap ${
                                            d.nominalDendaTelat > 0
                                              ? "text-red-700 font-bold"
                                              : "text-slate-400"
                                          }`}
                                        >
                                          {d.nominalDendaTelat > 0
                                            ? `-${fmtRp(d.nominalDendaTelat)}`
                                            : "-"}
                                        </td>
                                        <td className="py-1.5 px-2.5 text-right tabular font-semibold whitespace-nowrap">
                                          {fmtRp(d.nominalUpah)}
                                        </td>
                                        <td className="py-1.5 px-2.5 text-slate-600 min-w-[140px]">
                                          {d.catatan || "-"}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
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

            {interTab === "telat" && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Rincian Keterlambatan &amp; Potongan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Daftar tanggal terlambat, menit telat, dan nominal potongan per orang.
                  </p>
                </div>
                {lateEmps.length === 0 ? (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-center text-xs font-semibold text-emerald-800">
                    Tidak ada keterlambatan maupun potongan pada periode ini.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lateEmps.map((e) => (
                      <div
                        key={e.karyawanId}
                        className="rounded-lg border border-red-200 bg-red-50/30 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <span className="text-xs sm:text-[13px] font-bold text-slate-900">
                              {e.nama}
                            </span>{" "}
                            <span className="text-[11px] text-slate-500">
                              ({e.nik} &middot; {e.lokasiNama})
                            </span>
                          </div>
                          <span className="text-xs font-bold text-red-700 tabular">
                            {e.telatCount}x ({e.telatMenit} mnt) &middot; Potongan: -
                            {fmtRp(e.nominalDendaTelat)}
                          </span>
                        </div>
                        <div className="overflow-x-auto bg-white border border-red-100 rounded-md">
                          <table className="w-full text-left text-[11px] border-collapse">
                            <thead>
                              <tr className="bg-red-50/70 text-slate-600 uppercase tracking-wide border-b border-red-100">
                                <th className="py-1.5 px-2.5">Tanggal</th>
                                <th className="py-1.5 px-2.5">Shift</th>
                                <th className="py-1.5 px-2.5">Jam Masuk</th>
                                <th className="py-1.5 px-2.5 text-right">Telat</th>
                                <th className="py-1.5 px-2.5 text-right">Potongan</th>
                                <th className="py-1.5 px-2.5">Catatan</th>
                              </tr>
                            </thead>
                            <tbody>
                              {e.lateDays.map((d) => (
                                <tr key={d.id} className="border-t border-slate-100">
                                  <td className="py-1.5 px-2.5 tabular whitespace-nowrap">
                                    {d.tanggalLabel}
                                  </td>
                                  <td className="py-1.5 px-2.5 whitespace-nowrap">{d.shiftName}</td>
                                  <td className="py-1.5 px-2.5 tabular whitespace-nowrap">
                                    {d.jamMasuk}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right tabular whitespace-nowrap">
                                    {d.lateMinutes} mnt
                                  </td>
                                  <td className="py-1.5 px-2.5 text-right tabular font-bold text-red-700 whitespace-nowrap">
                                    {d.nominalDendaTelat > 0
                                      ? `-${fmtRp(d.nominalDendaTelat)}`
                                      : "Rp 0"}
                                  </td>
                                  <td className="py-1.5 px-2.5 text-slate-600">
                                    {d.catatan || "-"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* PDF Printable View */
          <div className="flex-1 overflow-y-auto bg-white p-4 sm:p-8 text-xs text-slate-800 space-y-5 print-sheet">
            <FormalLetterhead settings={data.settings} />

            <div className="text-center space-y-0.5">
              <div className="text-base font-bold text-slate-900 uppercase tracking-wide">
                Laporan Rekap Absensi Karyawan
              </div>
              <div className="text-xs text-slate-600">
                Periode: {bundle.periodLabel} &middot; {bundle.filterLabel}
              </div>
            </div>

            {/* Visual KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-slate-500">Total Karyawan</div>
                <div className="font-bold text-slate-900 text-sm tabular mt-0.5">
                  {t.employeeCount}
                </div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-slate-500">Total Hadir</div>
                <div className="font-bold text-emerald-700 text-sm tabular mt-0.5">
                  {t.totalHadir} hr
                </div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-slate-500">Total Terlambat</div>
                <div className="font-bold text-amber-700 text-sm tabular mt-0.5">
                  {t.telatCount}x ({t.telatMenit} mnt)
                </div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-slate-500">Total Potongan Telat</div>
                <div className="font-bold text-red-700 text-sm tabular mt-0.5">
                  {fmtRp(t.nominalDendaTelat)}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-md border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-slate-500">Total Upah Bersih</div>
                <div className="font-bold text-brand text-sm tabular mt-0.5">
                  {fmtRp(t.nominalUpah)}
                </div>
              </div>
            </div>

            {/* Tabel Rekap Per Orang */}
            <section className="space-y-1.5">
              <h4 className="font-bold text-[13px] text-brand border-b border-slate-300 pb-1">
                1. Rekap Kehadiran, Keterlambatan &amp; Upah Per Karyawan
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[10.5px] border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-300">
                      <th className="py-1.5 px-2 border-r border-slate-200">No</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">Nama / NIK</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">Lokasi</th>
                      <th className="py-1.5 px-1.5 text-center border-r border-slate-200">Hadir</th>
                      <th className="py-1.5 px-1.5 text-center border-r border-slate-200">Izin</th>
                      <th className="py-1.5 px-1.5 text-center border-r border-slate-200">Sakit</th>
                      <th className="py-1.5 px-1.5 text-center border-r border-slate-200">Cuti</th>
                      <th className="py-1.5 px-1.5 text-center border-r border-slate-200">Alpa</th>
                      <th className="py-1.5 px-1.5 text-center border-r border-slate-200">Libur</th>
                      <th className="py-1.5 px-1.5 text-right border-r border-slate-200">Jam</th>
                      <th className="py-1.5 px-1.5 text-right border-r border-slate-200">Lembur</th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200">
                        Telat (x/mnt)
                      </th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200">
                        Pot. Telat
                      </th>
                      <th className="py-1.5 px-2 text-right">Upah Bersih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.employees.map((e, idx) => (
                      <tr key={e.karyawanId} className="border-t border-slate-200">
                        <td className="py-1.5 px-2 tabular border-r border-slate-200">{idx + 1}</td>
                        <td className="py-1.5 px-2 border-r border-slate-200">
                          <div className="font-semibold text-slate-900">{e.nama}</div>
                          <div className="text-[9.5px] text-slate-500 tabular">{e.nik}</div>
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-200">{e.lokasiNama}</td>
                        <td className="py-1.5 px-1.5 text-center tabular font-semibold text-emerald-800 border-r border-slate-200">
                          {e.totalHadir}
                        </td>
                        <td className="py-1.5 px-1.5 text-center tabular border-r border-slate-200">
                          {e.izin || "-"}
                        </td>
                        <td className="py-1.5 px-1.5 text-center tabular border-r border-slate-200">
                          {e.sakit || "-"}
                        </td>
                        <td className="py-1.5 px-1.5 text-center tabular border-r border-slate-200">
                          {e.cuti || "-"}
                        </td>
                        <td className="py-1.5 px-1.5 text-center tabular text-red-700 border-r border-slate-200">
                          {e.alpa || "-"}
                        </td>
                        <td className="py-1.5 px-1.5 text-center tabular text-slate-500 border-r border-slate-200">
                          {e.libur || "-"}
                        </td>
                        <td className="py-1.5 px-1.5 text-right tabular border-r border-slate-200">
                          {e.totalJam}
                        </td>
                        <td className="py-1.5 px-1.5 text-right tabular border-r border-slate-200">
                          {e.lemburJam ? `${e.lemburJam}j` : "-"}
                        </td>
                        <td className="py-1.5 px-2 text-right tabular border-r border-slate-200 whitespace-nowrap">
                          {e.telatCount ? `${e.telatCount}x / ${e.telatMenit}m` : "-"}
                        </td>
                        <td
                          className={`py-1.5 px-2 text-right tabular border-r border-slate-200 whitespace-nowrap ${
                            e.nominalDendaTelat > 0 ? "text-red-700 font-semibold" : "text-slate-400"
                          }`}
                        >
                          {e.nominalDendaTelat > 0 ? `-${fmtRp(e.nominalDendaTelat)}` : "-"}
                        </td>
                        <td className="py-1.5 px-2 text-right tabular font-semibold whitespace-nowrap">
                          {fmtRp(e.nominalUpah)}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-brand bg-slate-100 font-bold">
                      <td colSpan={3} className="py-2 px-2 border-r border-slate-200">
                        TOTAL KESELURUHAN
                      </td>
                      <td className="py-2 px-1.5 text-center tabular border-r border-slate-200">
                        {t.totalHadir}
                      </td>
                      <td className="py-2 px-1.5 text-center tabular border-r border-slate-200">
                        {t.izin}
                      </td>
                      <td className="py-2 px-1.5 text-center tabular border-r border-slate-200">
                        {t.sakit}
                      </td>
                      <td className="py-2 px-1.5 text-center tabular border-r border-slate-200">
                        {t.cuti}
                      </td>
                      <td className="py-2 px-1.5 text-center tabular border-r border-slate-200">
                        {t.alpa}
                      </td>
                      <td className="py-2 px-1.5 text-center tabular border-r border-slate-200">
                        {t.libur}
                      </td>
                      <td className="py-2 px-1.5 text-right tabular border-r border-slate-200">
                        {t.totalJam}
                      </td>
                      <td className="py-2 px-1.5 text-right tabular border-r border-slate-200">
                        {t.lemburJam ? `${t.lemburJam}j` : "-"}
                      </td>
                      <td className="py-2 px-2 text-right tabular border-r border-slate-200 whitespace-nowrap">
                        {t.telatCount}x / {t.telatMenit}m
                      </td>
                      <td className="py-2 px-2 text-right tabular text-red-700 border-r border-slate-200 whitespace-nowrap">
                        {t.nominalDendaTelat > 0 ? `-${fmtRp(t.nominalDendaTelat)}` : "Rp 0"}
                      </td>
                      <td className="py-2 px-2 text-right tabular whitespace-nowrap">
                        {fmtRp(t.nominalUpah)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Rincian Potongan Keterlambatan */}
            {lateEmps.length > 0 && (
              <section className="space-y-1.5">
                <h4 className="font-bold text-[13px] text-brand border-b border-slate-300 pb-1">
                  2. Rincian Tanggal Terlambat &amp; Potongan Per Karyawan
                </h4>
                <table className="w-full text-left text-[10.5px] border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-red-50 text-slate-700 border-b border-slate-300">
                      <th className="py-1.5 px-2 border-r border-slate-200">Nama Karyawan</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">Tanggal</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">Shift</th>
                      <th className="py-1.5 px-2 border-r border-slate-200">Jam Masuk</th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200">
                        Terlambat
                      </th>
                      <th className="py-1.5 px-2 text-right border-r border-slate-200">Potongan</th>
                      <th className="py-1.5 px-2">Catatan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lateEmps.flatMap((e) =>
                      e.lateDays.map((d) => (
                        <tr key={d.id} className="border-t border-slate-200">
                          <td className="py-1.5 px-2 border-r border-slate-200 font-medium">
                            {e.nama}
                          </td>
                          <td className="py-1.5 px-2 border-r border-slate-200 tabular whitespace-nowrap">
                            {d.tanggalLabel}
                          </td>
                          <td className="py-1.5 px-2 border-r border-slate-200 whitespace-nowrap">
                            {d.shiftName}
                          </td>
                          <td className="py-1.5 px-2 border-r border-slate-200 tabular whitespace-nowrap">
                            {d.jamMasuk}
                          </td>
                          <td className="py-1.5 px-2 border-r border-slate-200 text-right tabular whitespace-nowrap">
                            {d.lateMinutes} menit
                          </td>
                          <td className="py-1.5 px-2 border-r border-slate-200 text-right tabular font-semibold text-red-700 whitespace-nowrap">
                            {d.nominalDendaTelat > 0 ? `-${fmtRp(d.nominalDendaTelat)}` : "Rp 0"}
                          </td>
                          <td className="py-1.5 px-2 text-slate-600">{d.catatan || "-"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </section>
            )}

            <div className="pt-6 grid grid-cols-2 gap-8 text-center text-xs">
              <div className="space-y-14">
                <div>Disusun Oleh,</div>
                <div>
                  <div className="font-semibold text-slate-900 underline">{preparedBy}</div>
                  <div className="text-slate-500">HR / Operasional</div>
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

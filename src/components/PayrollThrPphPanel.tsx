"use client";

import React, { useMemo, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  Download,
  Gift,
  Percent,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "@/lib/store";
import {
  CURRENT_PERIOD,
  TODAY_DATE,
  fmtDateId,
  fmtMonthId,
  fmtRp,
  getPayrollSummary,
} from "@/lib/seed";
import { downloadExcel } from "@/lib/excel";
import {
  PTKP_OPTIONS,
  calcEmployeeThrPreview,
  calcPph21Ter,
} from "@/lib/hrPayrollExtras";
import type { Pph21Method, PtkpStatus } from "@/lib/types";
import { canViewInternalStaff, getSessionScopedLocationIds } from "@/lib/staffConfig";
import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import { StatusBadge } from "./ui";

export function PayrollThrPphPanel({
  mode,
  periodeBulan,
  periodId,
}: {
  mode?: "thr" | "pph21";
  periodeBulan: string;
  periodId?: string;
}) {
  const showPph = !mode || mode === "pph21";
  const showThr = !mode || mode === "thr";

  const {
    data,
    updateSettings,
    updateEmployeeHrProfile,
    generateThrBatch,
    disburseThrRecord,
    disburseAllThrForPeriod,
    deleteThrRecord,
    showToast,
  } = useApp();
  const session = data.session!;
  const canEdit =
    session.role === "super_admin" ||
    session.role === "hr_admin" ||
    session.role === "finance";
  const canSeeInternal = canViewInternalStaff(session);
  const scopedLocIds = getSessionScopedLocationIds(session);

  const [locFilter, setLocFilter] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [thrYear, setThrYear] = useState<number>(() => Number(periodeBulan.slice(0, 4)) || 2026);
  const [thrPeriode, setThrPeriode] = useState<string>(periodeBulan || CURRENT_PERIOD);
  const [thrRefDate, setThrRefDate] = useState<string>(TODAY_DATE);
  const [includeInPayroll, setIncludeInPayroll] = useState<boolean>(true);
  const [thrNote, setThrNote] = useState<string>("THR Keagamaan");
  const [busyExport, setBusyExport] = useState(false);

  const pph21Enabled = Boolean(data.settings.pph21Enabled);
  const pph21Method: Pph21Method = data.settings.pph21Method || "gross";

  const scopedLocs = scopedLocIds
    ? data.locations.filter((l) => scopedLocIds.includes(l.id))
    : data.locations;

  const activeEmps = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return data.employees
      .filter((e) => {
        if (e.status !== "Aktif") return false;
        if (!canSeeInternal && e.isInternalStaff) return false;
        if (scopedLocIds && !scopedLocIds.includes(e.lokasiId)) return false;
        if (locFilter && e.lokasiId !== locFilter) return false;
        if (q && !e.nama.toLowerCase().includes(q) && !(e.nik || "").toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));
  }, [data.employees, canSeeInternal, scopedLocIds, locFilter, searchQ]);

  // --- PPh 21 TER Preview Rows ---
  const pphRows = useMemo(() => {
    return activeEmps.map((emp) => {
      const sum = getPayrollSummary(data, emp.id, periodeBulan || CURRENT_PERIOD, periodId);
      const ptkp: PtkpStatus = emp.ptkpStatus || "TK/0";
      const ter = calcPph21Ter(sum.gajiKotor, ptkp);
      return {
        emp,
        locName: data.locations.find((l) => l.id === emp.lokasiId)?.nama || "-",
        ptkp,
        bruto: sum.gajiKotor,
        kategori: ter.kategori,
        ratePercent: ter.ratePercent,
        taxNominal: ter.taxNominal,
      };
    });
  }, [activeEmps, data, periodeBulan, periodId]);

  const pgPph = usePaged(pphRows, 10);
  const totalPph21 = pphRows.reduce((s, r) => s + r.taxNominal, 0);
  const taxableCount = pphRows.filter((r) => r.taxNominal > 0).length;

  // --- THR Prorata Rows ---
  const thrRecords = data.thrRecords || [];
  const thrRows = useMemo(() => {
    return activeEmps.map((emp) => {
      const preview = calcEmployeeThrPreview(data, emp, thrRefDate);
      const saved = thrRecords.find(
        (r) => r.karyawanId === emp.id && r.periodeBulan === thrPeriode
      );
      return {
        emp,
        locName: data.locations.find((l) => l.id === emp.lokasiId)?.nama || "-",
        preview,
        saved,
      };
    });
  }, [activeEmps, data, thrRefDate, thrRecords, thrPeriode]);

  const pgThr = usePaged(thrRows, 10);
  const totalEstThr = thrRows.reduce(
    (s, r) => s + (r.saved ? r.saved.nominalThr : r.preview.nominalThr),
    0
  );
  const eligibleCount = thrRows.filter((r) => r.preview.eligible).length;
  const savedDraftCount = thrRows.filter((r) => r.saved?.status === "Draft").length;
  const savedDisbursedTotal = thrRows
    .filter((r) => r.saved?.status === "Dicairkan")
    .reduce((s, r) => s + (r.saved?.nominalThr || 0), 0);

  const handleGenerateThr = () => {
    const res = generateThrBatch({
      tahun: thrYear,
      periodeBulan: thrPeriode,
      refDate: thrRefDate,
      employeeIds: activeEmps.map((e) => e.id),
      includeInPayroll,
      catatan: thrNote.trim() || undefined,
    });
    if (!res.ok && res.error) {
      showToast(res.error);
    }
  };

  const handleExportThr = async () => {
    setBusyExport(true);
    try {
      await downloadExcel({
        filename: `rekap_thr_${thrYear}_${thrPeriode}.xlsx`,
        sheetName: "THR Karyawan",
        title: `Daftar Perhitungan THR Tahun ${thrYear} — ${fmtMonthId(thrPeriode)}`,
        subtitle: `${data.settings.companyName} • Tanggal Acuan ${fmtDateId(thrRefDate)}`,
        columns: [
          { header: "NIK", kind: "text" },
          { header: "Nama Karyawan", kind: "text" },
          { header: "Lokasi", kind: "text" },
          { header: "Bank", kind: "text" },
          { header: "No Rekening", kind: "text" },
          { header: "Tgl Join", kind: "date" },
          { header: "Masa Kerja (Bln)", kind: "integer" },
          { header: "Basis 1 Bln Upah", kind: "currency" },
          { header: "Nominal THR", kind: "currency" },
          { header: "Status", kind: "text", align: "center" },
          { header: "Keterangan Rumus", kind: "text" },
        ],
        rows: thrRows.map(({ emp, locName, preview, saved }) => [
          emp.nik,
          emp.nama,
          locName,
          emp.bank,
          emp.noRek,
          emp.tglJoin,
          saved ? saved.masaKerjaBulan : preview.masaKerjaBulan,
          saved ? saved.basisUpah : preview.basisUpah,
          saved ? saved.nominalThr : preview.nominalThr,
          saved ? saved.status : "Estimasi",
          preview.formulaNote,
        ]),
      });
      showToast("Rekap THR Excel (.xlsx) berhasil diunduh.");
    } catch {
      showToast("Gagal mengekspor Excel THR.");
    } finally {
      setBusyExport(false);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {/* Filter Lokasi & Pencarian Nama */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="text-xs text-slate-600 shrink-0">
          Menampilkan <strong className="text-slate-900 tabular">{activeEmps.length} karyawan</strong>{" "}
          &middot; <strong className="text-slate-900">{fmtMonthId(periodeBulan || CURRENT_PERIOD)}</strong>
        </div>
        <div className="grid grid-cols-1 sm:flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Cari nama atau NIK..."
              className="w-full h-9 pl-8 pr-8 rounded-md border border-slate-300 bg-white text-xs"
            />
            {searchQ && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setSearchQ("")}
                className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <Select
            value={locFilter}
            onChange={(e) => setLocFilter(e.target.value)}
            className="w-full sm:w-52 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs"
          >
            <option value="">Semua Lokasi / Unit</option>
            {scopedLocs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nama}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* SECTION PPh 21 TER */}
      {showPph && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
                <Percent className="w-4 h-4 text-brand shrink-0" />
                PPh 21 Bulanan — Tarif Efektif Rata-Rata (TER PMK 168/2023)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Otomatis menghitung tarif TER Kategori A, B, atau C berdasarkan status PTKP dan total penghasilan bruto bulan berjalan (termasuk THR bila digabungkan ke slip gaji).
              </p>
            </div>
            {canEdit && (
              <div className="grid grid-cols-1 sm:flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => updateSettings({ pph21Enabled: !pph21Enabled })}
                  className={`h-9 px-3.5 rounded-md text-xs font-semibold border cursor-pointer whitespace-nowrap transition ${
                    pph21Enabled
                      ? "bg-brand text-white border-brand hover:bg-brand-hover"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {pph21Enabled ? "PPh 21 TER: AKTIF" : "Aktifkan PPh 21 TER"}
                </button>
                <Select
                  value={pph21Method}
                  onChange={(e) => updateSettings({ pph21Method: e.target.value as Pph21Method })}
                  className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium"
                >
                  <option value="gross">Potong Karyawan (Gross)</option>
                  <option value="company_borne">Ditanggung Perusahaan</option>
                </Select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/70">
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Total PPh 21 ({fmtMonthId(periodeBulan || CURRENT_PERIOD)})
              </div>
              <div className="text-lg font-bold tabular text-slate-900 mt-0.5">{fmtRp(totalPph21)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {pph21Enabled
                  ? pph21Method === "gross"
                    ? "Otomatis memotong Take Home Pay di slip gaji"
                    : "Dicatat di slip gaji tanpa mengurangi THP"
                  : "Simulasi saja (belum aktif di slip gaji)"}
              </div>
            </div>
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Karyawan Kena PPh 21 (&gt;0%)
              </div>
              <div className="text-lg font-bold tabular text-slate-900 mt-0.5">
                {taxableCount}{" "}
                <span className="text-xs font-normal text-slate-500">/ {pphRows.length} orang</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Penghasilan di bawah batas PTKP bulanan bertarif 0%
              </div>
            </div>
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Metode Pemotongan Aktif
              </div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {pph21Method === "gross" ? "Gross (Dipotong Karyawan)" : "Ditanggung Perusahaan"}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Ubah PTKP langsung pada daftar di bawah
              </div>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-200">
            {pgPph.rows.map((r) => (
              <div key={r.emp.id} className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 truncate">{r.emp.nama}</div>
                    <div className="text-[11px] text-slate-500 truncate">{r.locName}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">PPh 21</div>
                    <div className="text-sm font-bold tabular text-slate-900">
                      {r.taxNominal > 0 ? fmtRp(r.taxNominal) : "Rp 0"}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                  <div>
                    <div className="text-[10.5px] text-slate-500 mb-1">Status PTKP</div>
                    <Select
                      disabled={!canEdit}
                      value={r.ptkp}
                      onChange={(e) =>
                        updateEmployeeHrProfile(r.emp.id, {
                          ptkpStatus: e.target.value as PtkpStatus,
                        })
                      }
                      className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-50"
                    >
                      {PTKP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.value} (TER {opt.terCategory})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="bg-slate-50 border border-slate-100 rounded p-2 flex flex-col justify-center">
                    <div className="flex justify-between gap-1 text-[11px]">
                      <span className="text-slate-500">Bruto</span>
                      <span className="font-semibold tabular text-slate-900">{fmtRp(r.bruto)}</span>
                    </div>
                    <div className="flex justify-between gap-1 text-[11px] mt-0.5">
                      <span className="text-slate-500">Kat. {r.kategori}</span>
                      <span className="font-semibold tabular text-brand">{r.ratePercent}%</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {pgPph.rows.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Tidak ada karyawan sesuai filter pencarian.
              </div>
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 text-left">
                  <th className="py-2.5 px-4 font-semibold">Karyawan &amp; Lokasi</th>
                  <th className="py-2.5 px-3 font-semibold">Status PTKP</th>
                  <th className="py-2.5 px-3 font-semibold text-center">TER</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Bruto Bulanan</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Tarif</th>
                  <th className="py-2.5 px-4 font-semibold text-right">PPh 21</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pgPph.rows.map((r) => (
                  <tr key={r.emp.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{r.emp.nama}</div>
                      <div className="text-xs text-slate-500">{r.locName}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <Select
                        disabled={!canEdit}
                        value={r.ptkp}
                        onChange={(e) =>
                          updateEmployeeHrProfile(r.emp.id, {
                            ptkpStatus: e.target.value as PtkpStatus,
                          })
                        }
                        className="w-36 px-2 py-1 rounded border border-slate-300 bg-white text-xs disabled:bg-slate-50"
                      >
                        {PTKP_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.value} (TER {opt.terCategory})
                          </option>
                        ))}
                      </Select>
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold text-slate-700">
                      Kat. {r.kategori}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular text-slate-800">{fmtRp(r.bruto)}</td>
                    <td className="py-2.5 px-3 text-right tabular text-slate-700">{r.ratePercent}%</td>
                    <td className="py-2.5 px-4 text-right tabular font-semibold text-slate-900">
                      {r.taxNominal > 0 ? fmtRp(r.taxNominal) : <span className="text-slate-400">Rp 0</span>}
                    </td>
                  </tr>
                ))}
                {pgPph.rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      Tidak ada karyawan sesuai filter pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pager p={pgPph.pager} />
        </section>
      )}

      {/* SECTION THR KEAGAMAAN */}
      {showThr && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h2 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
                  <Gift className="w-4 h-4 text-brand shrink-0" />
                  Kalkulator &amp; Pencairan THR Keagamaan (Prorata Masa Kerja)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Sesuai Permenaker 6/2016: masa kerja &ge;12 bulan mendapat 100% upah sebulan, 1–11 bulan dihitung prorata (masa kerja / 12 &times; upah), dan &lt;1 bulan belum berhak THR.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyExport}
                  onClick={handleExportThr}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> {busyExport ? "Menyusun..." : "Export Excel THR"}
                </button>
                {canEdit && savedDraftCount > 0 && (
                  <button
                    type="button"
                    onClick={() => disburseAllThrForPeriod(thrPeriode)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-teal-300 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Cairkan Semua ({savedDraftCount})
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleGenerateThr}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
                  >
                    <Calculator className="w-3.5 h-3.5" /> Generate THR Massal
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Tahun THR</label>
                <input
                  type="number"
                  min={2024}
                  max={2035}
                  value={thrYear}
                  onChange={(e) => setThrYear(Number(e.target.value) || 2026)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Periode Pencairan</label>
                <input
                  type="month"
                  value={thrPeriode}
                  onChange={(e) => setThrPeriode(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Tgl Acuan Hari Raya</label>
                <input
                  type="date"
                  value={thrRefDate}
                  onChange={(e) => setThrRefDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white tabular"
                />
              </div>
              <div className="col-span-2 lg:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">Catatan Batch THR</label>
                <input
                  type="text"
                  value={thrNote}
                  onChange={(e) => setThrNote(e.target.value)}
                  placeholder="Contoh: THR Idul Fitri / Natal 2026"
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={includeInPayroll}
                onChange={(e) => setIncludeInPayroll(e.target.checked)}
                className="accent-[#0F2D52]"
              />
              <span>
                <strong>Gabungkan ke Slip Gaji periode {fmtMonthId(thrPeriode)}</strong> (otomatis menambah Penerimaan &amp; basis bruto PPh 21 TER di slip gaji)
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/70">
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Total THR ({fmtMonthId(thrPeriode)})
              </div>
              <div className="text-lg font-bold tabular text-slate-900 mt-0.5">{fmtRp(totalEstThr)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{eligibleCount} karyawan berhak THR</div>
            </div>
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Status Batch Tersimpan
              </div>
              <div className="text-lg font-bold tabular text-slate-900 mt-0.5">
                {thrRows.filter((r) => r.saved).length}{" "}
                <span className="text-xs font-normal text-slate-500">/ {eligibleCount} tercatat</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {savedDraftCount} Draft &middot; {thrRows.filter((r) => r.saved?.status === "Dicairkan").length} Dicairkan
              </div>
            </div>
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Total THR Sudah Dicairkan
              </div>
              <div className="text-lg font-bold tabular text-teal-700 mt-0.5">{fmtRp(savedDisbursedTotal)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Klik Generate THR Massal untuk menyimpan batch</div>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-200">
            {pgThr.rows.map(({ emp, locName, preview, saved }) => {
              const nominal = saved ? saved.nominalThr : preview.nominalThr;
              return (
                <div key={emp.id} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">{emp.nama}</div>
                      <div className="text-[11px] text-slate-500 truncate">{locName}</div>
                    </div>
                    <div className="shrink-0">
                      {saved ? (
                        <StatusBadge status={saved.status} />
                      ) : preview.eligible ? (
                        <span className="text-[11px] font-medium text-slate-500 px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                          Estimasi
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Belum Berhak</span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-100 rounded-md p-2.5 tabular">
                    <div>
                      <div className="text-[10.5px] text-slate-500">Masa Kerja</div>
                      <div className="font-semibold text-slate-900">{preview.masaKerjaBulan} bulan</div>
                      <div className="text-[10.5px] text-slate-500">Join {fmtDateId(emp.tglJoin)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10.5px] text-slate-500">Nominal THR</div>
                      <div className="text-sm font-bold text-slate-900">{fmtRp(nominal)}</div>
                      <div className="text-[10.5px] text-slate-500">
                        Basis {fmtRp(saved ? saved.basisUpah : preview.basisUpah)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-600">
                      {preview.formulaNote}
                      {saved?.includeInPayroll && (
                        <span className="ml-1.5 text-brand font-medium">· Masuk Slip</span>
                      )}
                    </span>
                    {canEdit && saved && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {saved.status === "Draft" && (
                          <button
                            type="button"
                            onClick={() => disburseThrRecord(saved.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-brand text-white text-[11px] font-semibold hover:bg-brand-hover cursor-pointer"
                          >
                            <Wallet className="w-3 h-3" /> Cairkan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteThrRecord(saved.id)}
                          aria-label="Hapus catatan THR"
                          className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {pgThr.rows.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Tidak ada karyawan sesuai filter pencarian.
              </div>
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 text-left">
                  <th className="py-2.5 px-4 font-semibold">Karyawan &amp; Lokasi</th>
                  <th className="py-2.5 px-3 font-semibold">Masa Kerja</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Basis 1 Bln Upah</th>
                  <th className="py-2.5 px-3 font-semibold">Skema</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Nominal THR</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  {canEdit && <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pgThr.rows.map(({ emp, locName, preview, saved }) => {
                  const nominal = saved ? saved.nominalThr : preview.nominalThr;
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{emp.nama}</div>
                        <div className="text-xs text-slate-500">{locName}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap tabular">
                        <div className="font-medium text-slate-800">{preview.masaKerjaBulan} bulan</div>
                        <div className="text-[11px] text-slate-500">Join {fmtDateId(emp.tglJoin)}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular text-slate-700 whitespace-nowrap">
                        {fmtRp(saved ? saved.basisUpah : preview.basisUpah)}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        {preview.formulaNote}
                        {saved?.includeInPayroll && (
                          <div className="text-[11px] text-brand font-medium">Masuk Slip Gaji</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular font-bold text-slate-900 whitespace-nowrap">
                        {fmtRp(nominal)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {saved ? (
                          <StatusBadge status={saved.status} />
                        ) : preview.eligible ? (
                          <span className="text-xs text-slate-500">Estimasi</span>
                        ) : (
                          <span className="text-xs text-slate-400">Belum Berhak</span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          {saved ? (
                            <div className="inline-flex items-center gap-1.5">
                              {saved.status === "Draft" && (
                                <button
                                  type="button"
                                  onClick={() => disburseThrRecord(saved.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                                >
                                  <Wallet className="w-3 h-3" /> Cairkan
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => deleteThrRecord(saved.id)}
                                aria-label="Hapus catatan THR"
                                className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">&mdash;</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {pgThr.rows.length === 0 && (
                  <tr>
                    <td colSpan={canEdit ? 7 : 6} className="py-6 text-center text-slate-500">
                      Tidak ada karyawan sesuai filter pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pager p={pgThr.pager} />
        </section>
      )}
    </div>
  );
}

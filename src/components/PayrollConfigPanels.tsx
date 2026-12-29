"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarRange,
  Check,
  CheckCircle2,
  Layers,
  ListChecks,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import Select from "./Select";
import { NumericInput } from "./NumericInput";
import { StatusBadge } from "./ui";
import { BottomSheet } from "./BottomSheet";
import { MonthPicker } from "./DateRangePicker";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, fmtDateId, fmtRp } from "@/lib/seed";
import type {
  LatePenaltyMode,
  PayrollCycleType,
  PayrollPeriod,
  SalaryBaseType,
  SalaryComponent,
  SalaryComponentCalcType,
  SalaryComponentCategory,
  SalaryStructure,
  SalaryStructureComponentItem,
  WageMode,
  WorkRule,
} from "@/lib/types";
import {
  PAYROLL_CYCLE_LABELS,
  SALARY_CALC_TYPE_LABELS,
  computeStructureComponents,
  resolveActivePayrollPeriod,
  structureHasBpjs,
} from "@/lib/payrollConfig";
import { formatLatePenaltySummary } from "@/lib/workRules";

/* ============================================================================
 * 1. PANEL PERIODE PENGGAJIAN
 * ========================================================================== */
interface PeriodFormState {
  id: string | null;
  kode: string;
  nama: string;
  periodeBulan: string;
  lokasiId: string;
  cycleType: PayrollCycleType;
  startDate: string;
  endDate: string;
  payDate: string;
  catatan: string;
}

const EMPTY_PERIOD_FORM: PeriodFormState = {
  id: null,
  kode: "PAY-2027-01",
  nama: "Januari 2027 — Reguler",
  periodeBulan: "2027-01",
  lokasiId: "",
  cycleType: "monthly",
  startDate: "2027-01-01",
  endDate: "2027-01-31",
  payDate: "2027-02-01",
  catatan: "",
};

export function PayrollPeriodsPanel({
  onSelectForRecap,
}: {
  onSelectForRecap?: (periodId: string) => void;
}) {
  const {
    data,
    savePayrollPeriod,
    deletePayrollPeriod,
    setActivePayrollPeriod,
    updatePayrollPeriodStatus,
    showToast,
  } = useApp();
  const isSuperAdmin = data.session?.role === "super_admin";
  const periods = data.payrollPeriods || [];
  const activePeriod = resolveActivePayrollPeriod(data);

  const [modal, setModal] = useState<PeriodFormState | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const openNew = () => {
    setErr(null);
    setModal({ ...EMPTY_PERIOD_FORM });
  };

  const openEdit = (p: PayrollPeriod) => {
    setErr(null);
    setModal({
      id: p.id,
      kode: p.kode,
      nama: p.nama,
      periodeBulan: p.periodeBulan,
      lokasiId: p.lokasiId || "",
      cycleType: p.cycleType,
      startDate: p.startDate,
      endDate: p.endDate,
      payDate: p.payDate,
      catatan: p.catatan || "",
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setErr(null);
    const existing = modal.id ? periods.find((p) => p.id === modal.id) : undefined;
    const res = savePayrollPeriod({
      id: modal.id || undefined,
      kode: modal.kode,
      nama: modal.nama,
      periodeBulan: modal.periodeBulan || CURRENT_PERIOD,
      lokasiId: modal.lokasiId,
      cycleType: modal.cycleType,
      startDate: modal.startDate,
      endDate: modal.endDate,
      payDate: modal.payDate,
      status: existing?.status || "Draft",
      lockedBy: existing?.lockedBy,
      lockedAt: existing?.lockedAt,
      paidAt: existing?.paidAt,
      catatan: modal.catatan,
    });
    if (!res.ok) {
      setErr(res.error || "Gagal menyimpan periode penggajian.");
      return;
    }
    setModal(null);
  };

  const handleDelete = (p: PayrollPeriod) => {
    const res = deletePayrollPeriod(p.id);
    if (!res.ok && res.error) showToast(res.error);
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div>
            <h2 className="font-semibold text-base text-slate-900 flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-brand shrink-0" />
              Periode Penggajian &amp; Jadwal Cut-Off ({periods.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Atur rentang cut-off penggajian secara global maupun khusus per perusahaan/mitra (misal tgl 1–31 atau 26–25), serta status penguncian &amp; pencairan.
            </p>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Buat Periode Baru
          </button>
        </div>

        <div className="space-y-3">
          {periods.map((p) => {
            const isActive = activePeriod?.id === p.id;
            const loc = p.lokasiId ? data.locations.find((l) => l.id === p.lokasiId) : null;
            const canEdit = p.status === "Draft" || p.status === "Diproses";
            return (
              <div
                key={p.id}
                className={`p-4 rounded-lg border transition flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 ${
                  isActive
                    ? "border-brand/60 bg-brand/[0.02]"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[15px] text-slate-900">{p.nama}</span>
                    <StatusBadge status={p.status} />
                    {isActive && (
                      <span className="text-xs font-semibold text-brand">· Periode Aktif</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 tabular">
                    <span className="font-medium text-slate-800">{p.kode}</span>
                    <span>&middot;</span>
                    <span>{PAYROLL_CYCLE_LABELS[p.cycleType]}</span>
                    <span>&middot;</span>
                    <span>Cakupan: {loc ? loc.nama : "Semua Perusahaan"}</span>
                  </div>
                  <div className="text-xs text-slate-500 tabular">
                    Cut-off: <strong className="text-slate-700">{fmtDateId(p.startDate)} – {fmtDateId(p.endDate)}</strong>
                    {" "}&middot;{" "}
                    Tgl Bayar: <strong className="text-slate-700">{fmtDateId(p.payDate)}</strong>
                    {p.paidAt ? ` · Dibayar ${p.paidAt}` : p.lockedAt ? ` · Dikunci ${p.lockedAt}` : ""}
                  </div>
                  {p.catatan && <div className="text-xs text-slate-500">{p.catatan}</div>}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => {
                        setActivePayrollPeriod(p.id);
                        onSelectForRecap?.(p.id);
                      }}
                      className="px-3 py-1.5 rounded-md border border-brand text-brand text-xs font-semibold hover:bg-brand/5 cursor-pointer whitespace-nowrap"
                    >
                      Jadikan Aktif
                    </button>
                  )}
                  {p.status === "Draft" && (
                    <button
                      type="button"
                      onClick={() => updatePayrollPeriodStatus(p.id, "Diproses")}
                      className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      Mulai Proses
                    </button>
                  )}
                  {p.status === "Diproses" && (
                    <button
                      type="button"
                      onClick={() => updatePayrollPeriodStatus(p.id, "Terkunci")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
                    >
                      <Lock className="w-3.5 h-3.5" /> Kunci Periode
                    </button>
                  )}
                  {p.status === "Terkunci" && (
                    <>
                      <button
                        type="button"
                        onClick={() => updatePayrollPeriodStatus(p.id, "Dibayar")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Tandai Dibayar
                      </button>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => updatePayrollPeriodStatus(p.id, "Diproses")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-300 bg-amber-50 text-amber-800 text-xs font-medium hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                        >
                          <Unlock className="w-3.5 h-3.5" /> Buka Kunci
                        </button>
                      )}
                    </>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      aria-label={`Ubah ${p.nama}`}
                      className="p-2 rounded-md border border-slate-200 text-slate-600 hover:border-brand hover:text-brand cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canEdit && periods.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      aria-label={`Hapus ${p.nama}`}
                      className="p-2 rounded-md border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODAL PERIODE PENGGAJIAN */}
      {modal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setModal(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <h3 className="font-semibold text-base text-slate-900">
                {modal.id ? "Ubah Periode Penggajian" : "Buat Periode Penggajian"}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Tutup"
                className="p-2 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleSave}
              className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm"
            >
              {err && (
                <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{err}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kode Periode</label>
                  <input
                    required
                    type="text"
                    value={modal.kode}
                    onChange={(e) => setModal({ ...modal, kode: e.target.value.toUpperCase() })}
                    placeholder="PAY-2027-01"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm uppercase tabular"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nama Periode</label>
                  <input
                    required
                    type="text"
                    value={modal.nama}
                    onChange={(e) => setModal({ ...modal, nama: e.target.value })}
                    placeholder="Januari 2027 — Reguler"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Bulan Payroll</label>
                  <MonthPicker
                    value={modal.periodeBulan}
                    onChange={(ym) => {
                      if (ym) setModal({ ...modal, periodeBulan: ym });
                    }}
                    ariaLabel="Pilih bulan payroll"
                    title="Pilih Bulan Payroll"
                    heightClass="h-[42px] sm:h-10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Siklus</label>
                  <Select
                    value={modal.cycleType}
                    onChange={(e) => setModal({ ...modal, cycleType: e.target.value as PayrollCycleType })}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                  >
                    <option value="monthly">Bulanan</option>
                    <option value="biweekly">2 Mingguan</option>
                    <option value="weekly">Mingguan</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Cakupan Perusahaan</label>
                  <Select
                    value={modal.lokasiId}
                    onChange={(e) => setModal({ ...modal, lokasiId: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Semua Perusahaan</option>
                    {data.locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nama}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Mulai Cut-Off</label>
                  <input
                    required
                    type="date"
                    value={modal.startDate}
                    onChange={(e) => setModal({ ...modal, startDate: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 text-sm tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Akhir Cut-Off</label>
                  <input
                    required
                    type="date"
                    value={modal.endDate}
                    onChange={(e) => setModal({ ...modal, endDate: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 text-sm tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Bayar</label>
                  <input
                    required
                    type="date"
                    value={modal.payDate}
                    onChange={(e) => setModal({ ...modal, payDate: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 text-sm tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Catatan (Opsional)</label>
                <input
                  type="text"
                  value={modal.catatan}
                  onChange={(e) => setModal({ ...modal, catatan: e.target.value })}
                  placeholder="Contoh: Cut-off mitra tgl 26 s/d 25"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="px-3.5 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  Simpan Periode
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. PANEL KOMPONEN GAJI (PENAMBAH / TUNJANGAN & PENGURANG / POTONGAN)
 * ========================================================================== */
interface ComponentFormState {
  id: string | null;
  kode: string;
  nama: string;
  kategori: SalaryComponentCategory;
  calcType: SalaryComponentCalcType;
  defaultValue: string;
  active: boolean;
  keterangan: string;
}

const EMPTY_CMP_FORM: ComponentFormState = {
  id: null,
  kode: "",
  nama: "",
  kategori: "earning",
  calcType: "per_day_present",
  defaultValue: "15000",
  active: true,
  keterangan: "",
};

export function SalaryComponentsPanel() {
  const { data, saveSalaryComponent, deleteSalaryComponent, showToast } = useApp();
  const components = data.salaryComponents || [];
  const structures = data.salaryStructures || [];

  const [modal, setModal] = useState<ComponentFormState | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const earnings = components.filter((c) => c.kategori === "earning");
  const deductions = components.filter((c) => c.kategori === "deduction");

  const openNew = (kategori: SalaryComponentCategory) => {
    setErr(null);
    setModal({
      ...EMPTY_CMP_FORM,
      kategori,
      kode: kategori === "earning" ? "TJ-" : "PT-",
      calcType: kategori === "earning" ? "per_day_present" : "percent_of_base",
      defaultValue: kategori === "earning" ? "15000" : "2",
    });
  };

  const openEdit = (c: SalaryComponent) => {
    setErr(null);
    setModal({
      id: c.id,
      kode: c.kode,
      nama: c.nama,
      kategori: c.kategori,
      calcType: c.calcType,
      defaultValue: String(c.defaultValue),
      active: c.active,
      keterangan: c.keterangan || "",
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setErr(null);
    const res = saveSalaryComponent({
      id: modal.id || undefined,
      kode: modal.kode,
      nama: modal.nama,
      kategori: modal.kategori,
      calcType: modal.calcType,
      defaultValue: modal.calcType === "manual" ? 0 : Number(modal.defaultValue) || 0,
      active: modal.active,
      keterangan: modal.keterangan,
    });
    if (!res.ok) {
      setErr(res.error || "Gagal menyimpan komponen gaji.");
      return;
    }
    setModal(null);
  };

  const handleDelete = (c: SalaryComponent) => {
    const res = deleteSalaryComponent(c.id);
    if (!res.ok && res.error) showToast(res.error);
  };

  const renderList = (
    title: string,
    subtitle: string,
    items: SalaryComponent[],
    kategori: SalaryComponentCategory
  ) => (
    <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
        <div>
          <h3 className="font-semibold text-base text-slate-900">
            {title} ({items.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => openNew(kategori)}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-brand text-brand text-xs font-semibold hover:bg-brand/5 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah {kategori === "earning" ? "Penambah" : "Pengurang"}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500">Belum ada komponen di kategori ini.</div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((c) => {
            const usedCount = structures.filter((st) =>
              st.components.some((ci) => ci.componentId === c.id && ci.active)
            ).length;
            const normName = c.nama.trim().toLowerCase();
            const staffAllowanceCount = data.employees.filter(
              (e) =>
                e.isInternalStaff &&
                e.status !== "Resign" &&
                (e.staffSalaryPackage?.allowances || []).some(
                  (a) => a.nama.trim().toLowerCase() === normName
                )
            ).length;
            const staffPolicy = data.settings.staffDeductionPolicy;
            const usedInStaffPolicy =
              c.kategori === "deduction" &&
              Boolean(
                (staffPolicy?.routineDeductions || []).some(
                  (r) => r.active && r.nama.trim().toLowerCase() === normName
                ) ||
                  (c.id === "cmp-bpjs-jht" && staffPolicy?.bpjsJhtEnabled) ||
                  (c.id === "cmp-bpjs-kes" && staffPolicy?.bpjsKesEnabled) ||
                  (c.id === "cmp-bpjs-jp" && staffPolicy?.bpjsJpEnabled)
              );
            return (
              <div
                key={c.id}
                className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <span className="font-semibold text-slate-900">{c.nama}</span>
                    <span className="text-xs font-semibold tabular text-brand">{c.kode}</span>
                    {!c.active && <span className="text-xs text-slate-400">· Nonaktif</span>}
                  </div>
                  <div className="text-xs text-slate-600 tabular">
                    {SALARY_CALC_TYPE_LABELS[c.calcType]}
                    {c.calcType !== "manual" && (
                      <>
                        {" "}&middot; Default:{" "}
                        <strong className="text-slate-900">
                          {c.calcType === "percent_of_base"
                            ? `${c.defaultValue}%`
                            : fmtRp(c.defaultValue)}
                        </strong>
                      </>
                    )}
                    {" "}&middot; Aktif di {usedCount} struktur
                    {staffAllowanceCount > 0 && (
                      <>
                        {" "}&middot;{" "}
                        <span className="text-brand font-medium">
                          {staffAllowanceCount} staff internal
                        </span>
                      </>
                    )}
                    {usedInStaffPolicy && (
                      <>
                        {" "}&middot;{" "}
                        <span className="text-brand font-medium">Kebijakan Staff Internal</span>
                      </>
                    )}
                  </div>
                  {c.keterangan && <div className="text-xs text-slate-500">{c.keterangan}</div>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    aria-label={`Ubah ${c.nama}`}
                    className="p-2 rounded-md border border-slate-200 text-slate-600 hover:border-brand hover:text-brand cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    aria-label={`Hapus ${c.nama}`}
                    className="p-2 rounded-md border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4 text-sm">
      <div className="px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
        <ListChecks className="w-4 h-4 text-brand shrink-0" />
        <span>
          Master Komponen Gaji adalah <strong>katalog tunggal penambah &amp; pengurang perusahaan</strong> — dipakai oleh <strong>Struktur Lokasi / Mitra</strong> sekaligus tersedia sebagai pilihan tunjangan &amp; potongan di <strong>Paket Staff Internal</strong> pada tab <strong>Struktur &amp; Paket Gaji</strong>.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderList(
          "Komponen Penambah (Tunjangan & Premi)",
          "Menambah Gaji Kotor secara otomatis di Rekap Payroll & Slip Gaji.",
          earnings,
          "earning"
        )}
        {renderList(
          "Komponen Pengurang (BPJS & Potongan)",
          "Mengurangi Take Home Pay sesuai rumus persentase, tetap, atau insidental.",
          deductions,
          "deduction"
        )}
      </div>

      {/* DRAWER / BOTTOM-SHEET KOMPONEN GAJI (sama seperti Catat Kasbon Manual) */}
      <BottomSheet
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={
          modal?.id
            ? "Ubah Komponen Gaji"
            : modal?.kategori === "deduction"
            ? "Tambah Komponen Pengurang"
            : "Tambah Komponen Penambah"
        }
        subtitle="Atur kode, nama, metode hitung, dan nilai default komponen."
      >
        {modal && (
          <form onSubmit={handleSave} className="space-y-3 text-sm">
            {err && (
              <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{err}</span>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kode</label>
                <input
                  required
                  type="text"
                  value={modal.kode}
                  onChange={(e) => setModal({ ...modal, kode: e.target.value.toUpperCase() })}
                  placeholder="TJ-MKN"
                  className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs uppercase tabular"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Komponen</label>
                <input
                  required
                  type="text"
                  value={modal.nama}
                  onChange={(e) => setModal({ ...modal, nama: e.target.value })}
                  placeholder="Tunjangan Makan"
                  className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kategori</label>
                <Select
                  value={modal.kategori}
                  onChange={(e) =>
                    setModal({ ...modal, kategori: e.target.value as SalaryComponentCategory })
                  }
                  className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs"
                >
                  <option value="earning">Penambah</option>
                  <option value="deduction">Pengurang</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Metode Hitung</label>
                <Select
                  value={modal.calcType}
                  onChange={(e) =>
                    setModal({ ...modal, calcType: e.target.value as SalaryComponentCalcType })
                  }
                  className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs"
                >
                  {(Object.keys(SALARY_CALC_TYPE_LABELS) as SalaryComponentCalcType[]).map((k) => (
                    <option key={k} value={k}>
                      {SALARY_CALC_TYPE_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {modal.calcType !== "manual" && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {modal.calcType === "percent_of_base" ? "Nilai Default (%)" : "Nilai Default (Rp)"}
                </label>
                <NumericInput
                  value={modal.defaultValue}
                  onValueChange={(v) => setModal({ ...modal, defaultValue: v })}
                  placeholder={modal.calcType === "percent_of_base" ? "2" : "15000"}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Keterangan (Opsional)</label>
              <input
                type="text"
                value={modal.keterangan}
                onChange={(e) => setModal({ ...modal, keterangan: e.target.value })}
                placeholder="Catatan singkat aturan komponen"
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={modal.active}
                onChange={(e) => setModal({ ...modal, active: e.target.checked })}
                className="rounded border-slate-300"
              />
              <span>Komponen aktif &amp; dapat dipasang di Struktur Gaji</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="h-9 px-3.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
              >
                Simpan Komponen
              </button>
            </div>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}

/* ============================================================================
 * 3. PANEL STRUKTUR GAJI PER PERUSAHAAN (+ KELOLA SKEMA KERJA)
 * ========================================================================== */
interface StructureFormState {
  id: string | null;
  kode: string;
  nama: string;
  lokasiId: string;
  workRuleId: string;
  salaryType: SalaryBaseType;
  monthlyBaseSalary: string;
  monthlyWorkingDays: string;
  deductAlpaProrata: boolean;
  allowOvertime: boolean;
  dailyRate: string;
  overtimeHourlyRate: string;
  graceMinutes: string;
  latePenaltyMode: LatePenaltyMode;
  latePenaltyPerMinute: string;
  latePenaltyBlockMinutes: string;
  latePenaltyPerBlock: string;
  earlyOutPenaltyEnabled: boolean;
  components: SalaryStructureComponentItem[];
  isDefaultForLocation: boolean;
  resetEmployeeOverrides: boolean;
  active: boolean;
}

interface WorkRuleFormState {
  id: string | null;
  nama: string;
  standardHours: string;
  wageMode: WageMode;
  halfDayMinHours: string;
  fullDayMinHours: string;
  overtimeEnabled: boolean;
  overtimeHourlyRate: string;
  active: boolean;
}

interface BulkStructureFormState {
  applyWorkRule: boolean;
  workRuleId: string;
  applyBaseWage: boolean;
  salaryType: SalaryBaseType;
  dailyRate: string;
  monthlyBaseSalary: string;
  monthlyWorkingDays: string;
  deductAlpaProrata: boolean;
  applyOvertime: boolean;
  allowOvertime: boolean;
  overtimeHourlyRate: string;
  applyLatePenalty: boolean;
  graceMinutes: string;
  latePenaltyMode: LatePenaltyMode;
  latePenaltyPerMinute: string;
  latePenaltyBlockMinutes: string;
  latePenaltyPerBlock: string;
  earlyOutPenaltyEnabled: boolean;
  applyComponents: boolean;
  componentMode: "merge" | "replace";
  components: SalaryStructureComponentItem[];
}

export function SalaryStructuresPanel() {
  const {
    data,
    saveSalaryStructure,
    bulkUpdateSalaryStructures,
    deleteSalaryStructure,
    assignEmployeesToStructure,
    saveWorkRule,
    deleteWorkRule,
    showToast,
  } = useApp();
  const structures = data.salaryStructures || [];
  const components = data.salaryComponents || [];

  const [locFilter, setLocFilter] = useState("");
  const [modal, setModal] = useState<StructureFormState | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [selectedStructIds, setSelectedStructIds] = useState<string[]>([]);
  const [bulkModal, setBulkModal] = useState<BulkStructureFormState | null>(null);
  const [bulkErr, setBulkErr] = useState<string | null>(null);

  // Modal penugasan karyawan spesifik (memungkinkan sebagian orang PKWT & sebagian harian dalam 1 perusahaan)
  const [assignModal, setAssignModal] = useState<{
    structure: SalaryStructure;
    selectedIds: string[];
    search: string;
  } | null>(null);

  // Panel Skema Kerja (Blok vs Per Jam) opsional di dalam Struktur Gaji
  const [showWorkRules, setShowWorkRules] = useState(false);
  const [showStructureInfo, setShowStructureInfo] = useState(false);
  const [ruleModal, setRuleModal] = useState<WorkRuleFormState | null>(null);
  const [ruleErr, setRuleErr] = useState<string | null>(null);

  const openAssignModal = (st: SalaryStructure) => {
    const currentlyAssigned = data.employees
      .filter((e) => {
        if (e.status === "Resign" || e.isInternalStaff) return false;
        if (e.salaryStructureId) return e.salaryStructureId === st.id;
        return Boolean(st.isDefaultForLocation && e.lokasiId === st.lokasiId);
      })
      .map((e) => e.id);
    setAssignModal({ structure: st, selectedIds: currentlyAssigned, search: "" });
  };

  const toggleAssignEmp = (empId: string) => {
    setAssignModal((prev) => {
      if (!prev) return null;
      const has = prev.selectedIds.includes(empId);
      return {
        ...prev,
        selectedIds: has
          ? prev.selectedIds.filter((id) => id !== empId)
          : [...prev.selectedIds, empId],
      };
    });
  };

  const handleSaveAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModal) return;
    assignEmployeesToStructure(assignModal.structure.id, assignModal.selectedIds);
    setAssignModal(null);
  };

  const visibleStructures = structures.filter(
    (s) => !locFilter || s.lokasiId === locFilter
  );

  const validSelectedStructIds = useMemo(
    () => selectedStructIds.filter((id) => structures.some((s) => s.id === id)),
    [selectedStructIds, structures]
  );
  const selectedStructSet = useMemo(
    () => new Set(validSelectedStructIds),
    [validSelectedStructIds]
  );
  const allVisibleStructuresSelected =
    visibleStructures.length > 0 && visibleStructures.every((s) => selectedStructSet.has(s.id));

  const toggleSelectStruct = (id: string) => {
    setSelectedStructIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisibleStructures = () => {
    const ids = visibleStructures.map((s) => s.id);
    if (allVisibleStructuresSelected) {
      const idSet = new Set(ids);
      setSelectedStructIds((prev) => prev.filter((x) => !idSet.has(x)));
    } else {
      setSelectedStructIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const openBulkStructureModal = () => {
    if (validSelectedStructIds.length === 0) return;
    const first = structures.find((s) => s.id === validSelectedStructIds[0]);
    setBulkErr(null);
    setBulkModal({
      applyWorkRule: false,
      workRuleId: first?.workRuleId || data.workRules[0]?.id || "wr-8h-block",
      applyBaseWage: false,
      salaryType: first?.salaryType || "daily",
      dailyRate: String(first?.dailyRate || 100000),
      monthlyBaseSalary: String(first?.monthlyBaseSalary || 4500000),
      monthlyWorkingDays: String(first?.monthlyWorkingDays || 25),
      deductAlpaProrata: first?.deductAlpaProrata ?? true,
      applyOvertime: false,
      allowOvertime: first?.allowOvertime ?? true,
      overtimeHourlyRate: String(first?.overtimeHourlyRate || 15000),
      applyLatePenalty: false,
      graceMinutes: String(first?.graceMinutes ?? 10),
      latePenaltyMode: first?.latePenaltyMode || "per_minute",
      latePenaltyPerMinute: String(first?.latePenaltyPerMinute ?? 500),
      latePenaltyBlockMinutes: String(first?.latePenaltyBlockMinutes ?? 30),
      latePenaltyPerBlock: String(first?.latePenaltyPerBlock ?? 15000),
      earlyOutPenaltyEnabled: Boolean(first?.earlyOutPenaltyEnabled),
      applyComponents: false,
      componentMode: "merge",
      components: [],
    });
  };

  const toggleBulkStructComp = (cmp: SalaryComponent) => {
    setBulkModal((prev) => {
      if (!prev) return prev;
      const exists = prev.components.find((c) => c.componentId === cmp.id);
      if (exists) {
        return {
          ...prev,
          components: prev.components.filter((c) => c.componentId !== cmp.id),
        };
      }
      return {
        ...prev,
        components: [
          ...prev.components,
          { componentId: cmp.id, value: cmp.defaultValue, active: true },
        ],
      };
    });
  };

  const updateBulkStructCompValue = (cmpId: string, valStr: string) => {
    const num = Math.max(0, Number(valStr) || 0);
    setBulkModal((prev) =>
      prev
        ? {
            ...prev,
            components: prev.components.map((c) =>
              c.componentId === cmpId ? { ...c, value: num } : c
            ),
          }
        : prev
    );
  };

  const handleSaveBulkStructure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkModal) return;
    setBulkErr(null);

    if (
      !bulkModal.applyWorkRule &&
      !bulkModal.applyBaseWage &&
      !bulkModal.applyOvertime &&
      !bulkModal.applyLatePenalty &&
      !bulkModal.applyComponents
    ) {
      setBulkErr("Centang minimal satu bagian aturan yang ingin diubah sekaligus.");
      return;
    }

    if (bulkModal.applyComponents && bulkModal.componentMode === "merge" && bulkModal.components.length === 0) {
      setBulkErr("Pilih minimal 1 komponen untuk ditambahkan/diperbarui, atau ubah mode ke Timpa Semua.");
      return;
    }

    const res = bulkUpdateSalaryStructures(validSelectedStructIds, {
      workRuleId: bulkModal.applyWorkRule ? bulkModal.workRuleId : undefined,
      salaryType: bulkModal.applyBaseWage ? bulkModal.salaryType : undefined,
      dailyRate:
        bulkModal.applyBaseWage && bulkModal.salaryType === "daily"
          ? Number(bulkModal.dailyRate) || 0
          : undefined,
      monthlyBaseSalary:
        bulkModal.applyBaseWage && bulkModal.salaryType === "monthly_fixed"
          ? Number(bulkModal.monthlyBaseSalary) || 0
          : undefined,
      monthlyWorkingDays:
        bulkModal.applyBaseWage && bulkModal.salaryType === "monthly_fixed"
          ? Number(bulkModal.monthlyWorkingDays) || 25
          : undefined,
      deductAlpaProrata:
        bulkModal.applyBaseWage && bulkModal.salaryType === "monthly_fixed"
          ? bulkModal.deductAlpaProrata
          : undefined,
      allowOvertime: bulkModal.applyOvertime ? bulkModal.allowOvertime : undefined,
      overtimeHourlyRate: bulkModal.applyOvertime
        ? bulkModal.allowOvertime
          ? Number(bulkModal.overtimeHourlyRate) || 0
          : 0
        : undefined,
      latePenalty: bulkModal.applyLatePenalty
        ? {
            graceMinutes: Number(bulkModal.graceMinutes) || 0,
            latePenaltyMode: bulkModal.latePenaltyMode,
            latePenaltyPerMinute: Number(bulkModal.latePenaltyPerMinute) || 0,
            latePenaltyBlockMinutes: Number(bulkModal.latePenaltyBlockMinutes) || 30,
            latePenaltyPerBlock: Number(bulkModal.latePenaltyPerBlock) || 0,
            earlyOutPenaltyEnabled: bulkModal.earlyOutPenaltyEnabled,
          }
        : undefined,
      componentMode: bulkModal.applyComponents ? bulkModal.componentMode : "keep",
      components: bulkModal.applyComponents ? bulkModal.components : undefined,
    });
    if (!res.ok) {
      setBulkErr(res.error || "Gagal menyimpan perubahan massal struktur gaji.");
      return;
    }
    setBulkModal(null);
    setSelectedStructIds([]);
  };

  const openNewStructure = () => {
    setErr(null);
    const defaultLoc = locFilter
      ? data.locations.find((l) => l.id === locFilter)
      : data.locations[0];
    const isInternalLoc = defaultLoc?.unitType === "internal";
    setModal({
      id: null,
      kode: defaultLoc ? `STR-${defaultLoc.kode}-2` : "STR-BARU",
      nama: defaultLoc ? `Struktur Gaji — ${defaultLoc.nama}` : "Struktur Gaji Baru",
      lokasiId: defaultLoc?.id || "",
      workRuleId: defaultLoc?.defaultWorkRuleId || data.workRules[0]?.id || "wr-8h-block",
      salaryType: isInternalLoc ? "monthly_fixed" : "daily",
      monthlyBaseSalary: "4500000",
      monthlyWorkingDays: "25",
      deductAlpaProrata: true,
      allowOvertime: !isInternalLoc,
      dailyRate: String(defaultLoc?.rate12h || 100000),
      overtimeHourlyRate: "15000",
      graceMinutes: String(defaultLoc?.graceMinutes ?? 10),
      latePenaltyMode: defaultLoc?.latePenaltyMode ?? "per_minute",
      latePenaltyPerMinute: String(defaultLoc?.latePenaltyPerMinute ?? 500),
      latePenaltyBlockMinutes: String(defaultLoc?.latePenaltyBlockMinutes ?? 30),
      latePenaltyPerBlock: String(defaultLoc?.latePenaltyPerBlock ?? 15000),
      earlyOutPenaltyEnabled: Boolean(defaultLoc?.earlyOutPenaltyEnabled),
      components: components
        .filter((c) => c.active && c.calcType !== "manual")
        .slice(0, 2)
        .map((c) => ({ componentId: c.id, value: c.defaultValue, active: true })),
      isDefaultForLocation: false,
      resetEmployeeOverrides: false,
      active: true,
    });
  };

  const openEditStructure = (s: SalaryStructure) => {
    setErr(null);
    const sType: SalaryBaseType = s.salaryType || "daily";
    setModal({
      id: s.id,
      kode: s.kode,
      nama: s.nama,
      lokasiId: s.lokasiId || "",
      workRuleId: s.workRuleId,
      salaryType: sType,
      monthlyBaseSalary: String(s.monthlyBaseSalary || s.dailyRate * 25),
      monthlyWorkingDays: String(s.monthlyWorkingDays || 25),
      deductAlpaProrata: s.deductAlpaProrata ?? true,
      allowOvertime: s.allowOvertime ?? (sType === "monthly_fixed" ? false : true),
      dailyRate: String(s.dailyRate),
      overtimeHourlyRate: String(s.overtimeHourlyRate),
      graceMinutes: String(s.graceMinutes),
      latePenaltyMode: s.latePenaltyMode,
      latePenaltyPerMinute: String(s.latePenaltyPerMinute),
      latePenaltyBlockMinutes: String(s.latePenaltyBlockMinutes),
      latePenaltyPerBlock: String(s.latePenaltyPerBlock),
      earlyOutPenaltyEnabled: s.earlyOutPenaltyEnabled,
      components: s.components.map((c) => ({ ...c })),
      isDefaultForLocation: Boolean(s.isDefaultForLocation),
      resetEmployeeOverrides: false,
      active: s.active,
    });
  };

  const toggleStructureComp = (cmp: SalaryComponent) => {
    if (!modal) return;
    const exists = modal.components.find((c) => c.componentId === cmp.id);
    if (exists) {
      setModal({
        ...modal,
        components: modal.components.map((c) =>
          c.componentId === cmp.id ? { ...c, active: !c.active } : c
        ),
      });
    } else {
      setModal({
        ...modal,
        components: [
          ...modal.components,
          { componentId: cmp.id, value: cmp.defaultValue, active: true },
        ],
      });
    }
  };

  const updateStructureCompValue = (cmpId: string, valStr: string) => {
    if (!modal) return;
    const num = Math.max(0, Number(valStr) || 0);
    setModal({
      ...modal,
      components: modal.components.map((c) =>
        c.componentId === cmpId ? { ...c, value: num } : c
      ),
    });
  };

  // Simulasi Live 1 Karyawan di Modal Builder Struktur Gaji (22 hari hadir, 20 hari penuh, 4 jam lembur)
  const simResult = useMemo(() => {
    if (!modal) return null;
    const isMonthly = modal.salaryType === "monthly_fixed";
    const monthlyBase = Math.max(0, Number(modal.monthlyBaseSalary) || 0);
    const monthlyDays = Math.max(1, Number(modal.monthlyWorkingDays) || 25);
    const daily = isMonthly ? Math.round(monthlyBase / monthlyDays) : Math.max(0, Number(modal.dailyRate) || 0);
    const otRate = modal.allowOvertime ? Math.max(0, Number(modal.overtimeHourlyRate) || 0) : 0;
    const sampleHadir = 22;
    const sampleFull = 20;
    const sampleOt = modal.allowOvertime ? 4 : 0;
    const upahPokok = isMonthly ? monthlyBase : daily * sampleHadir;
    const upahLembur = otRate * sampleOt;
    const tempStructure: SalaryStructure = {
      id: modal.id || "sim",
      kode: modal.kode,
      nama: modal.nama,
      lokasiId: modal.lokasiId,
      workRuleId: modal.workRuleId,
      salaryType: modal.salaryType,
      monthlyBaseSalary: isMonthly ? monthlyBase : undefined,
      monthlyWorkingDays: isMonthly ? monthlyDays : undefined,
      deductAlpaProrata: isMonthly ? modal.deductAlpaProrata : undefined,
      allowOvertime: modal.allowOvertime,
      dailyRate: daily,
      overtimeHourlyRate: otRate,
      graceMinutes: Number(modal.graceMinutes) || 0,
      latePenaltyMode: modal.latePenaltyMode,
      latePenaltyPerMinute: Number(modal.latePenaltyPerMinute) || 0,
      latePenaltyBlockMinutes: Number(modal.latePenaltyBlockMinutes) || 30,
      latePenaltyPerBlock: Number(modal.latePenaltyPerBlock) || 0,
      earlyOutPenaltyEnabled: modal.earlyOutPenaltyEnabled,
      components: modal.components,
      active: true,
    };
    const compCalc = computeStructureComponents(tempStructure, components, {
      hadir: sampleHadir,
      hariPenuh: sampleFull,
      upahPokok,
    });
    const kotor = upahPokok + upahLembur + compCalc.tunjanganTotal;
    const bersih = Math.max(0, kotor - compCalc.potonganStrukturTotal);
    return { upahPokok, upahLembur, ...compCalc, kotor, bersih, isMonthly, allowOvertime: modal.allowOvertime };
  }, [modal, components]);

  const handleSaveStructure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setErr(null);
    const isMonthly = modal.salaryType === "monthly_fixed";
    const monthlyBase = Math.max(0, Number(modal.monthlyBaseSalary) || 0);
    const monthlyDays = Math.max(1, Math.min(31, Number(modal.monthlyWorkingDays) || 25));
    const res = saveSalaryStructure(
      {
        id: modal.id || undefined,
        kode: modal.kode,
        nama: modal.nama,
        lokasiId: modal.lokasiId,
        workRuleId: modal.workRuleId,
        salaryType: modal.salaryType,
        monthlyBaseSalary: isMonthly ? monthlyBase : undefined,
        monthlyWorkingDays: isMonthly ? monthlyDays : undefined,
        deductAlpaProrata: isMonthly ? modal.deductAlpaProrata : undefined,
        allowOvertime: modal.allowOvertime,
        dailyRate: isMonthly ? Math.round(monthlyBase / monthlyDays) : Number(modal.dailyRate) || 0,
        overtimeHourlyRate: modal.allowOvertime ? Number(modal.overtimeHourlyRate) || 0 : 0,
        graceMinutes: Number(modal.graceMinutes) || 0,
        latePenaltyMode: modal.latePenaltyMode,
        latePenaltyPerMinute: Number(modal.latePenaltyPerMinute) || 0,
        latePenaltyBlockMinutes: Number(modal.latePenaltyBlockMinutes) || 30,
        latePenaltyPerBlock: Number(modal.latePenaltyPerBlock) || 0,
        earlyOutPenaltyEnabled: modal.earlyOutPenaltyEnabled,
        components: modal.components,
        isDefaultForLocation: Boolean(modal.lokasiId && modal.isDefaultForLocation),
        active: modal.active,
      },
      { resetEmployeeOverrides: modal.resetEmployeeOverrides }
    );
    if (!res.ok) {
      setErr(res.error || "Gagal menyimpan struktur gaji.");
      return;
    }
    setModal(null);
  };

  const handleDeleteStructure = (s: SalaryStructure) => {
    const res = deleteSalaryStructure(s.id);
    if (!res.ok && res.error) showToast(res.error);
  };

  // WorkRule modal handlers
  const openEditRule = (wr: WorkRule) => {
    setRuleErr(null);
    setRuleModal({
      id: wr.id,
      nama: wr.nama,
      standardHours: String(wr.standardHours),
      wageMode: wr.wageMode,
      halfDayMinHours: String(wr.halfDayMinHours),
      fullDayMinHours: String(wr.fullDayMinHours),
      overtimeEnabled: wr.overtimeEnabled,
      overtimeHourlyRate: String(wr.overtimeHourlyRate),
      active: wr.active,
    });
  };

  const openNewRule = () => {
    setRuleErr(null);
    setRuleModal({
      id: null,
      nama: "",
      standardHours: "8",
      wageMode: "block",
      halfDayMinHours: "4",
      fullDayMinHours: "8",
      overtimeEnabled: true,
      overtimeHourlyRate: "15000",
      active: true,
    });
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleModal) return;
    setRuleErr(null);
    const existing = ruleModal.id ? data.workRules.find((r) => r.id === ruleModal.id) : undefined;
    const stdH = Math.max(1, Math.min(24, Number(ruleModal.standardHours) || 8));
    const fullH = Math.max(1, Math.min(stdH, Number(ruleModal.fullDayMinHours) || stdH));
    const halfH = Math.max(1, Math.min(fullH - 1 || 1, Number(ruleModal.halfDayMinHours) || Math.floor(stdH / 2)));

    const res = saveWorkRule({
      id: ruleModal.id || undefined,
      nama: ruleModal.nama,
      standardHours: stdH,
      dailyRate: existing?.dailyRate || 100000,
      useCustomDailyRate: false,
      wageMode: ruleModal.wageMode,
      halfDayMinHours: halfH,
      fullDayMinHours: fullH,
      overtimeEnabled: ruleModal.overtimeEnabled,
      overtimeHourlyRate: Number(ruleModal.overtimeHourlyRate) || 0,
      overtimeRequiresApproval: true,
      graceMinutes: existing?.graceMinutes ?? 10,
      latePenaltyMode: existing?.latePenaltyMode ?? "per_minute",
      latePenaltyPerMinute: existing?.latePenaltyPerMinute ?? 500,
      latePenaltyBlockMinutes: existing?.latePenaltyBlockMinutes ?? 30,
      latePenaltyPerBlock: existing?.latePenaltyPerBlock ?? 15000,
      earlyOutPenaltyEnabled: Boolean(existing?.earlyOutPenaltyEnabled),
      active: ruleModal.active,
    });
    if (!res.ok) {
      setRuleErr(res.error || "Gagal menyimpan skema kerja.");
      return;
    }
    setRuleModal(null);
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-base text-slate-900 flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-brand shrink-0" />
                <span className="truncate">Struktur Gaji Unit / Lokasi ({visibleStructures.length})</span>
              </h2>
              <button
                type="button"
                aria-label="Tampilkan keterangan Struktur Gaji"
                aria-expanded={showStructureInfo}
                onClick={() => setShowStructureInfo((v) => !v)}
                className="w-6 h-6 rounded-full bg-amber-100 border border-amber-300 text-amber-700 hover:bg-amber-200 flex items-center justify-center shrink-0 cursor-pointer transition"
                title="Klik untuk melihat keterangan"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
              </button>
            </div>
            {showStructureInfo && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mt-2 leading-relaxed">
                Template gaji seragam per lokasi untuk <strong>karyawan lapangan / mitra</strong> (upah harian maupun bulanan tetap, skema Blok/Per Jam, lembur, denda telat, serta tunjangan &amp; potongan otomatis dari Master Komponen Gaji). Untuk paket gaji individual &amp; kebijakan potongan <strong>Staff Internal</strong>, pilih sub-menu <strong>Paket Staff Internal</strong> di atas.
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:flex items-center gap-2 shrink-0 w-full lg:w-auto">
            <div className="w-full lg:w-48">
              <Select
                value={locFilter}
                onChange={(e) => setLocFilter(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs"
              >
                <option value="">Semua Perusahaan</option>
                {data.locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nama}
                  </option>
                ))}
              </Select>
            </div>
            <button
              type="button"
              onClick={() => setShowWorkRules((v) => !v)}
              className="w-full lg:w-auto h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              {showWorkRules ? "Tutup Skema Kerja" : `Master Skema Kerja (${data.workRules.length})`}
            </button>
            <button
              type="button"
              onClick={openNewStructure}
              className="w-full lg:w-auto h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" /> Tambah Struktur
            </button>
          </div>
        </div>

        {/* COLLAPSIBLE MASTER WORK RULES */}
        {showWorkRules && (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-sm text-slate-900">
                  Master Skema Kerja (Aturan Jam Standar, Gaji Blok vs Per Jam)
                </div>
                <div className="text-xs text-slate-500">
                  Skema kerja dipakai oleh Struktur Gaji untuk menentukan hitungan penuh, setengah hari, atau proporsional per jam.
                </div>
              </div>
              <button
                type="button"
                onClick={openNewRule}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Skema
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {data.workRules.map((wr) => (
                <div
                  key={wr.id}
                  className="p-3 rounded-md bg-white border border-slate-200 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5 text-xs">
                    <div className="font-semibold text-slate-900">{wr.nama}</div>
                    <div className="text-slate-600 tabular">
                      {wr.standardHours} jam/hari &middot;{" "}
                      {wr.wageMode === "block"
                        ? `Blok (½ hari ≥${wr.halfDayMinHours}j, Penuh ≥${wr.fullDayMinHours}j)`
                        : "Proporsional Per Jam"}
                    </div>
                    <div className="text-slate-500 tabular">
                      Lembur: {wr.overtimeEnabled ? `${fmtRp(wr.overtimeHourlyRate)}/jam` : "Nonaktif"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditRule(wr)}
                      aria-label={`Ubah ${wr.nama}`}
                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:border-brand hover:text-brand cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {data.workRules.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = deleteWorkRule(wr.id);
                          if (!res.ok && res.error) showToast(res.error);
                        }}
                        aria-label={`Hapus ${wr.nama}`}
                        className="p-1.5 rounded border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BARIS PILIH SEMUA & EDIT MASSAL STRUKTUR */}
        {visibleStructures.length > 0 && (
          <div
            className={`px-3.5 py-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs transition ${
              validSelectedStructIds.length > 0
                ? "bg-brand/[0.05] border-brand/30"
                : "bg-slate-50 border-slate-200/80"
            }`}
          >
            <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-slate-700">
              <input
                type="checkbox"
                checked={allVisibleStructuresSelected}
                onChange={toggleSelectAllVisibleStructures}
                className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] cursor-pointer"
              />
              <span>
                {allVisibleStructuresSelected
                  ? `Semua terpilih (${visibleStructures.length})`
                  : `Pilih Semua Struktur (${visibleStructures.length})`}
              </span>
            </label>
            {validSelectedStructIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-brand/10 text-brand font-semibold tabular">
                  {validSelectedStructIds.length} dipilih
                </span>
                <button
                  type="button"
                  onClick={openBulkStructureModal}
                  className="px-3 py-1.5 rounded-md bg-brand text-white hover:bg-brand-hover font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit Struktur Massal ({validSelectedStructIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStructIds([])}
                  className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                >
                  Batal
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">
                Ceklis beberapa atau semua struktur untuk edit aturan sekaligus
              </span>
            )}
          </div>
        )}

        {/* GRID STRUKTUR GAJI */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleStructures.map((st) => {
            const loc = data.locations.find((l) => l.id === st.lokasiId);
            const wr = data.workRules.find((r) => r.id === st.workRuleId) || data.workRules[0];
            const activeComps = st.components
              .filter((c) => c.active)
              .map((ci) => {
                const def = components.find((d) => d.id === ci.componentId);
                return def ? { ...ci, def } : null;
              })
              .filter(Boolean) as (SalaryStructureComponentItem & { def: SalaryComponent })[];

            const empCount = data.employees.filter((e) => {
              if (e.status === "Resign" || e.isInternalStaff) return false;
              if (e.salaryStructureId) return e.salaryStructureId === st.id;
              return Boolean(st.isDefaultForLocation && e.lokasiId === st.lokasiId);
            }).length;
            const bpjsLabels = structureHasBpjs(st, components);
            const isStructSelected = selectedStructSet.has(st.id);

            return (
              <div
                key={st.id}
                className={`p-4 rounded-lg border transition flex flex-col justify-between gap-3 ${
                  isStructSelected
                    ? "border-brand/60 bg-brand/[0.02] ring-1 ring-brand/15"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isStructSelected}
                        onChange={() => toggleSelectStruct(st.id)}
                        aria-label={`Pilih struktur ${st.nama}`}
                        className="w-4 h-4 mt-1 rounded border-slate-300 accent-[#0F2D52] shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-[15px] text-slate-900 truncate">
                          {st.nama}
                        </div>
                        <div className="text-xs text-slate-500 tabular mt-0.5">
                          {st.kode} &middot; {loc ? loc.nama : "Template Global"}
                          {st.isDefaultForLocation ? " · Default Perusahaan" : ""}
                          {" "}&middot; {empCount} karyawan
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-[15px] tabular text-brand">
                        {st.salaryType === "monthly_fixed"
                          ? fmtRp(st.monthlyBaseSalary || 0)
                          : fmtRp(st.dailyRate)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {st.salaryType === "monthly_fixed" ? "per bulan (tetap)" : "per hari kerja"}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                    <div>
                      <span className="text-slate-500">Skema Kerja:</span>{" "}
                      <strong className="text-slate-800">{wr?.nama || "-"}</strong>
                      {st.salaryType === "monthly_fixed" && (
                        <span className="ml-1.5 text-[11px] font-medium text-brand">
                          • {st.deductAlpaProrata !== false ? `Potong Alpa Prorata (÷${st.monthlyWorkingDays || 25} hr)` : "Tanpa Potong Alpa"}
                        </span>
                      )}
                    </div>
                    <div className="tabular">
                      <span className="text-slate-500">Lembur &amp; Denda:</span>{" "}
                      {st.allowOvertime === false
                        ? "All-in (Tanpa Lembur)"
                        : `Lembur ${fmtRp(st.overtimeHourlyRate)}/jam`}{" "}
                      &middot; {formatLatePenaltySummary(st)}
                    </div>
                    <div className="pt-1">
                      <span className="text-slate-500">Komponen Otomatis ({activeComps.length}):</span>{" "}
                      {activeComps.length === 0 ? (
                        <span className="text-slate-400">Hanya upah pokok &amp; lembur</span>
                      ) : (
                        <span className="text-slate-700">
                          {activeComps
                            .map(
                              (c) =>
                                `${c.def.nama} (${
                                  c.def.calcType === "percent_of_base"
                                    ? `${c.value}%`
                                    : fmtRp(c.value)
                                })`
                            )
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                    <div className="pt-1 flex items-center gap-1.5 text-[11px]">
                      <ShieldCheck
                        className={`w-3.5 h-3.5 shrink-0 ${
                          bpjsLabels.length > 0 ? "text-emerald-600" : "text-slate-400"
                        }`}
                      />
                      {bpjsLabels.length > 0 ? (
                        <span className="text-emerald-700 font-medium">
                          BPJS otomatis aktif (anti-dobel di Menu Potongan)
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Tanpa BPJS struktur (potongan BPU/BPJS diatur fleksibel di Menu Potongan)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openAssignModal(st)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:border-brand hover:text-brand cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" /> Atur Karyawan ({empCount})
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditStructure(st)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-brand hover:text-brand cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Atur Struktur
                    </button>
                    {structures.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteStructure(st)}
                        aria-label={`Hapus ${st.nama}`}
                        className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODAL BUILDER STRUKTUR GAJI */}
      {modal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setModal(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-semibold text-base text-slate-900 truncate">
                  {modal.id ? "Atur Struktur Gaji" : "Buat Struktur Gaji Baru"}
                </h3>
                <p className="text-xs text-slate-500">
                  Atur upah harian, skema kerja, denda telat, serta komponen tunjangan &amp; potongan otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Tutup"
                className="p-2 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveStructure}
              className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4 text-sm"
            >
              {err && (
                <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{err}</span>
                </div>
              )}

              {/* Identitas & Perusahaan */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kode Struktur</label>
                  <input
                    required
                    type="text"
                    value={modal.kode}
                    onChange={(e) => setModal({ ...modal, kode: e.target.value.toUpperCase() })}
                    placeholder="STR-JNT"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm uppercase tabular"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nama Struktur Gaji</label>
                  <input
                    required
                    type="text"
                    value={modal.nama}
                    onChange={(e) => setModal({ ...modal, nama: e.target.value })}
                    placeholder="Struktur Gaji — DC JNT KATAPANG"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Perusahaan / Lokasi</label>
                  <Select
                    value={modal.lokasiId}
                    onChange={(e) => setModal({ ...modal, lokasiId: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Template Global (Lintas Perusahaan)</option>
                    {data.locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nama} ({l.kode})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Skema Kerja (Blok / Per Jam)</label>
                  <Select
                    value={modal.workRuleId}
                    onChange={(e) => setModal({ ...modal, workRuleId: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                  >
                    {data.workRules.map((wr) => (
                      <option key={wr.id} value={wr.id}>
                        {wr.nama}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Tipe Dasar Penggajian: Harian vs Bulanan Tetap */}
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="font-semibold text-xs text-slate-800">Tipe Dasar Gaji Pokok</div>
                  <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setModal({ ...modal, salaryType: "daily", allowOvertime: true })}
                      className={`px-3 py-1 rounded font-medium cursor-pointer transition ${
                        modal.salaryType === "daily"
                          ? "bg-brand text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Harian / Per Jam
                    </button>
                    <button
                      type="button"
                      onClick={() => setModal({ ...modal, salaryType: "monthly_fixed", allowOvertime: false })}
                      className={`px-3 py-1 rounded font-medium cursor-pointer transition ${
                        modal.salaryType === "monthly_fixed"
                          ? "bg-brand text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Bulanan Tetap (PKWTT / Bulanan)
                    </button>
                  </div>
                </div>

                {modal.salaryType === "monthly_fixed" ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Gaji Pokok Bulanan Tetap (Rp)
                        </label>
                        <NumericInput
                          value={modal.monthlyBaseSalary}
                          onValueChange={(v) => setModal({ ...modal, monthlyBaseSalary: v })}
                          placeholder="4500000"
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-sm tabular font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Pembagi Hari Kerja / Bulan (Prorata Alpa)
                        </label>
                        <NumericInput
                          value={modal.monthlyWorkingDays}
                          onValueChange={(v) => setModal({ ...modal, monthlyWorkingDays: v })}
                          maxLength={2}
                          placeholder="25"
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-sm tabular"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs text-slate-700">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={modal.deductAlpaProrata}
                          onChange={(e) => setModal({ ...modal, deductAlpaProrata: e.target.checked })}
                          className="rounded border-slate-300 accent-brand"
                        />
                        <span>Potong prorata otomatis bila Alpa (tidak hadir tanpa keterangan)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={modal.allowOvertime}
                          onChange={(e) => setModal({ ...modal, allowOvertime: e.target.checked })}
                          className="rounded border-slate-300 accent-brand"
                        />
                        <span>Hitung upah lembur per jam (nonaktifkan untuk All-in)</span>
                      </label>
                    </div>
                    {modal.allowOvertime && (
                      <div className="max-w-xs">
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Tarif Lembur Disetujui / Jam (Rp)
                        </label>
                        <NumericInput
                          value={modal.overtimeHourlyRate}
                          onValueChange={(v) => setModal({ ...modal, overtimeHourlyRate: v })}
                          placeholder="20000"
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-sm tabular"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Tarif Upah Pokok / Hari (Rp)
                      </label>
                      <NumericInput
                        value={modal.dailyRate}
                        onValueChange={(v) => setModal({ ...modal, dailyRate: v })}
                        placeholder="100000"
                        className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-sm tabular font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Tarif Lembur Disetujui / Jam (Rp)
                      </label>
                      <NumericInput
                        value={modal.overtimeHourlyRate}
                        onValueChange={(v) => setModal({ ...modal, overtimeHourlyRate: v })}
                        placeholder="15000"
                        className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-sm tabular"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Aturan Denda Keterlambatan */}
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="font-semibold text-xs text-slate-800">
                  Aturan Toleransi &amp; Denda Keterlambatan
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Mode Denda</label>
                    <Select
                      value={modal.latePenaltyMode}
                      onChange={(e) =>
                        setModal({ ...modal, latePenaltyMode: e.target.value as LatePenaltyMode })
                      }
                      className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-xs"
                    >
                      <option value="none">Tanpa Denda</option>
                      <option value="per_minute">Per Menit Telat</option>
                      <option value="per_block">Per Blok Menit</option>
                    </Select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Toleransi (Menit)</label>
                    <NumericInput
                      value={modal.graceMinutes}
                      onValueChange={(v) => setModal({ ...modal, graceMinutes: v })}
                      maxLength={3}
                      placeholder="10"
                      className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-xs tabular"
                    />
                  </div>
                  {modal.latePenaltyMode === "per_minute" && (
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">Denda / Menit (Rp)</label>
                      <NumericInput
                        value={modal.latePenaltyPerMinute}
                        onValueChange={(v) => setModal({ ...modal, latePenaltyPerMinute: v })}
                        placeholder="500"
                        className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-xs tabular"
                      />
                    </div>
                  )}
                  {modal.latePenaltyMode === "per_block" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Blok (Mnt)</label>
                        <NumericInput
                          value={modal.latePenaltyBlockMinutes}
                          onValueChange={(v) => setModal({ ...modal, latePenaltyBlockMinutes: v })}
                          maxLength={3}
                          placeholder="30"
                          className="w-full px-2 py-2 rounded-md border border-slate-300 bg-white text-xs tabular"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Denda (Rp)</label>
                        <NumericInput
                          value={modal.latePenaltyPerBlock}
                          onValueChange={(v) => setModal({ ...modal, latePenaltyPerBlock: v })}
                          placeholder="15000"
                          className="w-full px-2 py-2 rounded-md border border-slate-300 bg-white text-xs tabular"
                        />
                      </div>
                    </div>
                  )}
                </div>
                {modal.latePenaltyMode !== "none" && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modal.earlyOutPenaltyEnabled}
                      onChange={(e) => setModal({ ...modal, earlyOutPenaltyEnabled: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    <span>Kenakan denda juga untuk pulang lebih awal sebelum jam selesai shift</span>
                  </label>
                )}
              </div>

              {/* Pilihan Komponen Gaji Aktif */}
              <div className="space-y-2">
                <div className="font-semibold text-xs text-slate-800">
                  Komponen Tunjangan &amp; Potongan Otomatis (Bisa Disesuaikan Nilai per Perusahaan)
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {components
                    .filter((c) => c.active && c.calcType !== "manual")
                    .map((cmp) => {
                      const entry = modal.components.find((x) => x.componentId === cmp.id);
                      const checked = Boolean(entry?.active);
                      const val = entry ? entry.value : cmp.defaultValue;
                      return (
                        <div
                          key={cmp.id}
                          className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                            checked ? "bg-brand/[0.02]" : "bg-white"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleStructureComp(cmp)}
                            className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
                          >
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? "bg-brand border-brand text-white"
                                  : "border-slate-300 bg-white"
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900">
                                {cmp.nama}{" "}
                                <span
                                  className={
                                    cmp.kategori === "earning"
                                      ? "text-emerald-700 font-medium"
                                      : "text-red-700 font-medium"
                                  }
                                >
                                  ({cmp.kategori === "earning" ? "+" : "-"})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {SALARY_CALC_TYPE_LABELS[cmp.calcType]}
                              </div>
                            </div>
                          </button>
                          {checked && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-xs text-slate-500">
                                {cmp.calcType === "percent_of_base" ? "%" : "Rp"}
                              </span>
                              <NumericInput
                                value={String(val)}
                                onValueChange={(v) => updateStructureCompValue(cmp.id, v)}
                                className="w-28 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs text-right tabular font-semibold"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Simulasi Live 1 Karyawan */}
              {simResult && (
                <div className="p-3.5 rounded-lg bg-slate-900 text-white space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200">
                      Simulasi Otomatis (1 Karyawan: 22 Hr Hadir, 20 Penuh, 4 Jam Lembur)
                    </span>
                    <span className="font-bold text-sm tabular text-emerald-300">
                      Estimasi THP: {fmtRp(simResult.bersih)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-slate-700 tabular">
                    <div>
                      <div className="text-slate-400">
                        {simResult.isMonthly ? "Gaji Pokok Bulanan" : "Upah Pokok"}
                      </div>
                      <div className="font-semibold">{fmtRp(simResult.upahPokok)}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">
                        {simResult.allowOvertime ? "Lembur (4j)" : "Lembur (All-in)"}
                      </div>
                      <div className="font-semibold">{fmtRp(simResult.upahLembur)}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Tunjangan Struktur</div>
                      <div className="font-semibold text-emerald-300">
                        + {fmtRp(simResult.tunjanganTotal)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Potongan Struktur</div>
                      <div className="font-semibold text-amber-300">
                        - {fmtRp(simResult.potonganStrukturTotal)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Opsi Default Perusahaan */}
              {modal.lokasiId && (
                <div className="space-y-2 pt-1">
                  <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={modal.isDefaultForLocation}
                      onChange={(e) => setModal({ ...modal, isDefaultForLocation: e.target.checked })}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span>
                      <strong>Jadikan Struktur Gaji Default Perusahaan</strong> (otomatis menyelaraskan tarif harian, skema kerja, dan denda keterlambatan pada absensi perusahaan ini).
                    </span>
                  </label>
                  {modal.isDefaultForLocation && (
                    <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer pl-6">
                      <input
                        type="checkbox"
                        checked={modal.resetEmployeeOverrides}
                        onChange={(e) => setModal({ ...modal, resetEmployeeOverrides: e.target.checked })}
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <span>Terapkan seragam ke seluruh karyawan di perusahaan ini (hapus pengecualian perorangan)</span>
                    </label>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="px-3.5 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  Simpan Struktur Gaji
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL MASTER SKEMA KERJA */}
      {ruleModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setRuleModal(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <h3 className="font-semibold text-base text-slate-900">
                {ruleModal.id ? "Ubah Skema Kerja" : "Tambah Skema Kerja"}
              </h3>
              <button
                type="button"
                onClick={() => setRuleModal(null)}
                aria-label="Tutup"
                className="p-2 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleSaveRule}
              className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm"
            >
              {ruleErr && (
                <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{ruleErr}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Skema Kerja</label>
                <input
                  required
                  type="text"
                  value={ruleModal.nama}
                  onChange={(e) => setRuleModal({ ...ruleModal, nama: e.target.value })}
                  placeholder="8 Jam — Gaji Blok (4j = Setengah)"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Mode Upah</label>
                  <Select
                    value={ruleModal.wageMode}
                    onChange={(e) => setRuleModal({ ...ruleModal, wageMode: e.target.value as WageMode })}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-sm"
                  >
                    <option value="block">Gaji Blok (Penuh / ½ Hari)</option>
                    <option value="hourly">Proporsional Per Jam</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Jam Kerja Standar</label>
                  <NumericInput
                    value={ruleModal.standardHours}
                    onValueChange={(v) => setRuleModal({ ...ruleModal, standardHours: v })}
                    maxLength={2}
                    placeholder="8"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm tabular"
                  />
                </div>
              </div>
              {ruleModal.wageMode === "block" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Min. Setengah Hari (Jam)</label>
                    <NumericInput
                      value={ruleModal.halfDayMinHours}
                      onValueChange={(v) => setRuleModal({ ...ruleModal, halfDayMinHours: v })}
                      maxLength={2}
                      placeholder="4"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Min. Hari Penuh (Jam)</label>
                    <NumericInput
                      value={ruleModal.fullDayMinHours}
                      onValueChange={(v) => setRuleModal({ ...ruleModal, fullDayMinHours: v })}
                      maxLength={2}
                      placeholder="8"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm tabular"
                    />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3 items-end">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={ruleModal.overtimeEnabled}
                    onChange={(e) => setRuleModal({ ...ruleModal, overtimeEnabled: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  <span>Izinkan Lembur</span>
                </label>
                {ruleModal.overtimeEnabled && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Default Lembur / Jam (Rp)</label>
                    <NumericInput
                      value={ruleModal.overtimeHourlyRate}
                      onValueChange={(v) => setRuleModal({ ...ruleModal, overtimeHourlyRate: v })}
                      placeholder="15000"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm tabular"
                    />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRuleModal(null)}
                  className="px-3.5 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  Simpan Skema
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ATUR KARYAWAN UNTUK STRUKTUR GAJI (BISA PILIH SEBAGIAN ORANG DALAM 1 PERUSAHAAN) */}
      {assignModal && (() => {
        const st = assignModal.structure;
        const q = assignModal.search.trim().toLowerCase();
        const pool = data.employees.filter((e) => {
          if (e.status === "Resign" || e.isInternalStaff) return false;
          if (st.lokasiId && e.lokasiId !== st.lokasiId) return false;
          if (q && !(e.nama.toLowerCase().includes(q) || e.nik.includes(q))) return false;
          return true;
        });
        const locObj = data.locations.find((l) => l.id === st.lokasiId);
        const bpjsOnThis = structureHasBpjs(st, components);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
            onClick={(e) => e.target === e.currentTarget && setAssignModal(null)}
          >
            <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="font-semibold text-base text-slate-900 truncate">
                    Atur Karyawan — {st.nama}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pilih karyawan tertentu (mis. grup PKWT vs Harian Lepas) yang mengikuti struktur ini.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignModal(null)}
                  aria-label="Tutup"
                  className="p-2 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={handleSaveAssign}
                className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm"
              >
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                  <div>
                    Cakupan: <strong className="text-slate-900">{locObj ? locObj.nama : "Semua Perusahaan"}</strong>
                    {" "}&middot; Upah <strong className="text-slate-900 tabular">{fmtRp(st.dailyRate)}/hr</strong>
                  </div>
                  <div>
                    {bpjsOnThis.length > 0 ? (
                      <span className="text-emerald-700 font-medium">
                        BPJS Otomatis: {bpjsOnThis.join(", ")} (karyawan terpilih otomatis dilindungi dari potongan BPJS ganda di Menu Potongan).
                      </span>
                    ) : (
                      <span>
                        Struktur ini tidak memotong BPJS otomatis — potongan BPU/BPJS tetap fleksibel di Menu Potongan.
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={assignModal.search}
                      onChange={(e) => setAssignModal({ ...assignModal, search: e.target.value })}
                      placeholder="Cari nama atau NIK..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-md border border-slate-300 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAssignModal({
                        ...assignModal,
                        selectedIds: Array.from(new Set([...assignModal.selectedIds, ...pool.map((e) => e.id)])),
                      })
                    }
                    className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Pilih Semua
                  </button>
                </div>

                <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-64 overflow-y-auto bg-white">
                  {pool.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Tidak ada karyawan aktif yang cocok.
                    </div>
                  ) : (
                    pool.map((emp) => {
                      const checked = assignModal.selectedIds.includes(emp.id);
                      const curStruct = structures.find((s) => s.id === emp.salaryStructureId);
                      const empLoc = data.locations.find((l) => l.id === emp.lokasiId);
                      return (
                        <label
                          key={emp.id}
                          className={`flex items-center justify-between gap-2.5 px-3 py-2.5 cursor-pointer transition ${
                            checked ? "bg-brand/5" : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAssignEmp(emp.id)}
                              className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] shrink-0 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-[13px] text-slate-900 truncate">{emp.nama}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {empLoc?.nama || "-"} &middot; {emp.nik}
                              </div>
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 shrink-0 truncate max-w-[140px]">
                            {curStruct && curStruct.id !== st.id
                              ? `Saat ini: ${curStruct.kode}`
                              : checked
                                ? "Terpilih"
                                : "Default"}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-xs text-slate-500 tabular">
                    {assignModal.selectedIds.length} karyawan dipilih
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAssignModal(null)}
                      className="px-3.5 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                    >
                      Simpan Penetapan
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL EDIT MASSAL STRUKTUR GAJI */}
      {bulkModal && (() => {
        const selectedStructs = structures.filter((s) => selectedStructSet.has(s.id));
        const previewNames = selectedStructs
          .slice(0, 3)
          .map((s) => s.nama)
          .join(", ");
        const extraCount = Math.max(0, selectedStructs.length - 3);
        const activeCatalog = components.filter((c) => c.active && c.calcType !== "manual");

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
            onClick={(e) => e.target === e.currentTarget && setBulkModal(null)}
          >
            <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="font-semibold text-base text-slate-900 truncate">
                    Edit Struktur Massal — {selectedStructs.length} Struktur
                  </h3>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {previewNames}
                    {extraCount > 0 ? ` +${extraCount} lainnya` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkModal(null)}
                  aria-label="Tutup"
                  className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleSaveBulkStructure}
                className="p-4 sm:p-5 overflow-y-auto space-y-3.5 text-xs"
              >
                <div className="rounded-md bg-sky-50 border border-sky-200 px-3 py-2 text-sky-900 leading-relaxed">
                  Centang hanya aturan yang ingin disamakan ke <strong>{selectedStructs.length} struktur terpilih</strong>. Bagian yang tidak dicentang tetap mempertahankan pengaturan masing-masing struktur.
                </div>

                {bulkErr && (
                  <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{bulkErr}</span>
                  </div>
                )}

                {/* 1. Skema Kerja */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkModal.applyWorkRule}
                      onChange={(e) =>
                        setBulkModal({ ...bulkModal, applyWorkRule: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#0F2D52]"
                    />
                    <span>1. Ubah Skema Kerja (Blok / Per Jam)</span>
                  </label>
                  {bulkModal.applyWorkRule && (
                    <div className="pl-6">
                      <Select
                        value={bulkModal.workRuleId}
                        onChange={(e) => setBulkModal({ ...bulkModal, workRuleId: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-xs"
                      >
                        {data.workRules.map((wr) => (
                          <option key={wr.id} value={wr.id}>
                            {wr.nama}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </div>

                {/* 2. Dasar Upah */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkModal.applyBaseWage}
                      onChange={(e) =>
                        setBulkModal({ ...bulkModal, applyBaseWage: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#0F2D52]"
                    />
                    <span>2. Ubah Tipe &amp; Nominal Dasar Upah</span>
                  </label>
                  {bulkModal.applyBaseWage && (
                    <div className="pl-6 space-y-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBulkModal({ ...bulkModal, salaryType: "daily" })}
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            bulkModal.salaryType === "daily"
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Harian / Per Jam
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkModal({ ...bulkModal, salaryType: "monthly_fixed" })}
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            bulkModal.salaryType === "monthly_fixed"
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Bulanan Tetap
                        </button>
                      </div>
                      {bulkModal.salaryType === "daily" ? (
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">
                            Tarif Upah Harian Penuh (Rp)
                          </label>
                          <NumericInput
                            value={bulkModal.dailyRate}
                            onValueChange={(v) => setBulkModal({ ...bulkModal, dailyRate: v })}
                            placeholder="100000"
                            className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular font-semibold"
                          />
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">
                                Gaji Pokok Bulanan (Rp)
                              </label>
                              <NumericInput
                                value={bulkModal.monthlyBaseSalary}
                                onValueChange={(v) =>
                                  setBulkModal({ ...bulkModal, monthlyBaseSalary: v })
                                }
                                placeholder="4500000"
                                className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-slate-600 mb-1">
                                Pembagi Hari Kerja / Bln
                              </label>
                              <NumericInput
                                value={bulkModal.monthlyWorkingDays}
                                onValueChange={(v) =>
                                  setBulkModal({ ...bulkModal, monthlyWorkingDays: v })
                                }
                                maxLength={2}
                                placeholder="25"
                                className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular"
                              />
                            </div>
                          </div>
                          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bulkModal.deductAlpaProrata}
                              onChange={(e) =>
                                setBulkModal({ ...bulkModal, deductAlpaProrata: e.target.checked })
                              }
                              className="rounded accent-[#0F2D52]"
                            />
                            <span>Potong prorata jika Alpa</span>
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Lembur */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkModal.applyOvertime}
                      onChange={(e) =>
                        setBulkModal({ ...bulkModal, applyOvertime: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#0F2D52]"
                    />
                    <span>3. Ubah Aturan &amp; Tarif Lembur</span>
                  </label>
                  {bulkModal.applyOvertime && (
                    <div className="pl-6 space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBulkModal({ ...bulkModal, allowOvertime: true })}
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            bulkModal.allowOvertime
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Dibayar / Jam
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setBulkModal({ ...bulkModal, allowOvertime: false, overtimeHourlyRate: "0" })
                          }
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            !bulkModal.allowOvertime
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          All-in (Tanpa Lembur)
                        </button>
                      </div>
                      {bulkModal.allowOvertime && (
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">
                            Tarif Lembur per Jam (Rp)
                          </label>
                          <NumericInput
                            value={bulkModal.overtimeHourlyRate}
                            onValueChange={(v) =>
                              setBulkModal({ ...bulkModal, overtimeHourlyRate: v })
                            }
                            placeholder="15000"
                            className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Denda Telat */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkModal.applyLatePenalty}
                      onChange={(e) =>
                        setBulkModal({ ...bulkModal, applyLatePenalty: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#0F2D52]"
                    />
                    <span>4. Ubah Toleransi &amp; Denda Terlambat</span>
                  </label>
                  {bulkModal.applyLatePenalty && (
                    <div className="pl-6 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">
                            Toleransi Telat (Menit)
                          </label>
                          <NumericInput
                            value={bulkModal.graceMinutes}
                            onValueChange={(v) => setBulkModal({ ...bulkModal, graceMinutes: v })}
                            maxLength={3}
                            placeholder="10"
                            className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">Mode Denda</label>
                          <Select
                            value={bulkModal.latePenaltyMode}
                            onChange={(e) =>
                              setBulkModal({
                                ...bulkModal,
                                latePenaltyMode: e.target.value as LatePenaltyMode,
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                          >
                            <option value="per_minute">Per Menit</option>
                            <option value="per_block">Per Blok Menit</option>
                            <option value="none">Tanpa Denda</option>
                          </Select>
                        </div>
                      </div>
                      {bulkModal.latePenaltyMode === "per_minute" && (
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">
                            Denda per Menit (Rp)
                          </label>
                          <NumericInput
                            value={bulkModal.latePenaltyPerMinute}
                            onValueChange={(v) =>
                              setBulkModal({ ...bulkModal, latePenaltyPerMinute: v })
                            }
                            placeholder="500"
                            className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular"
                          />
                        </div>
                      )}
                      {bulkModal.latePenaltyMode === "per_block" && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">
                              Blok (Menit)
                            </label>
                            <NumericInput
                              value={bulkModal.latePenaltyBlockMinutes}
                              onValueChange={(v) =>
                                setBulkModal({ ...bulkModal, latePenaltyBlockMinutes: v })
                              }
                              placeholder="30"
                              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">
                              Denda / Blok (Rp)
                            </label>
                            <NumericInput
                              value={bulkModal.latePenaltyPerBlock}
                              onValueChange={(v) =>
                                setBulkModal({ ...bulkModal, latePenaltyPerBlock: v })
                              }
                              placeholder="15000"
                              className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular"
                            />
                          </div>
                        </div>
                      )}
                      <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bulkModal.earlyOutPenaltyEnabled}
                          onChange={(e) =>
                            setBulkModal({ ...bulkModal, earlyOutPenaltyEnabled: e.target.checked })
                          }
                          className="rounded accent-[#0F2D52]"
                        />
                        <span>Aktifkan denda pulang lebih awal</span>
                      </label>
                    </div>
                  )}
                </div>

                {/* 5. Komponen Otomatis */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkModal.applyComponents}
                      onChange={(e) =>
                        setBulkModal({ ...bulkModal, applyComponents: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#0F2D52]"
                    />
                    <span>5. Ubah Komponen Otomatis (Tunjangan &amp; Potongan)</span>
                  </label>
                  {bulkModal.applyComponents && (
                    <div className="pl-6 space-y-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBulkModal({ ...bulkModal, componentMode: "merge" })}
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            bulkModal.componentMode === "merge"
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Tambahkan / Perbarui
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkModal({ ...bulkModal, componentMode: "replace" })}
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            bulkModal.componentMode === "replace"
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Timpa Semua Komponen
                        </button>
                      </div>
                      <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-48 overflow-y-auto">
                        {activeCatalog.map((cmp) => {
                          const entry = bulkModal.components.find((c) => c.componentId === cmp.id);
                          const checked = Boolean(entry);
                          return (
                            <div
                              key={cmp.id}
                              className={`px-3 py-2 flex items-center justify-between gap-2 ${
                                checked ? "bg-brand/[0.04]" : ""
                              }`}
                            >
                              <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleBulkStructComp(cmp)}
                                  className="rounded accent-[#0F2D52] shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-800 truncate">{cmp.nama}</div>
                                  <div className="text-[10.5px] text-slate-500">
                                    {cmp.kategori === "earning" ? "Tunjangan" : "Potongan"} &middot;{" "}
                                    {SALARY_CALC_TYPE_LABELS[cmp.calcType]}
                                  </div>
                                </div>
                              </label>
                              {checked && entry && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <NumericInput
                                    value={String(entry.value)}
                                    onValueChange={(v) => updateBulkStructCompValue(cmp.id, v)}
                                    className="w-24 px-2 py-1 rounded border border-slate-300 bg-white text-right text-xs tabular"
                                  />
                                  <span className="text-[11px] text-slate-500 w-5">
                                    {cmp.calcType === "percent_of_base" ? "%" : "Rp"}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBulkModal(null)}
                    className="px-3.5 py-2 rounded-md border border-slate-200 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Terapkan ke {selectedStructs.length} Struktur
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

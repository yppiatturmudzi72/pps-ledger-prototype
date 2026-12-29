"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Download,
  Gift,
  Pencil,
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
import type { Employee, Pph21Method, PtkpStatus, ThrPolicyMode, ThrRecord } from "@/lib/types";
import { canViewInternalStaff, getSessionScopedLocationIds } from "@/lib/staffConfig";
import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import { StatusBadge } from "./ui";
import { MonthPicker, SingleDatePicker } from "./DateRangePicker";

type BulkEditTab = "per_person" | "flat_all" | "permenaker";

interface BulkDraftRow {
  emp: Employee;
  locName: string;
  formulaNominal: number;
  scheme: ThrPolicyMode;
  nominalStr: string;
  catatan: string;
}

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
    saveCustomThrRecord,
    saveBulkThrCustomEntries,
    disburseThrRecord,
    disburseSelectedThrRecords,
    disburseAllThrForPeriod,
    deleteThrRecord,
    deleteBulkThrRecords,
    showToast,
  } = useApp();
  const session = data.session!;
  const canEdit =
    session.role === "super_admin" ||
    session.role === "hr_admin" ||
    session.role === "finance";
  const canSeeInternal = canViewInternalStaff(session);
  const scopedLocIds = getSessionScopedLocationIds(session);

  const [groupFilter, setGroupFilter] = useState<"all" | "internal" | "mitra">("all");
  const [locFilter, setLocFilter] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [thrYear, setThrYear] = useState<number>(() => Number(periodeBulan.slice(0, 4)) || 2026);
  const [thrPeriode, setThrPeriode] = useState<string>(periodeBulan || CURRENT_PERIOD);
  const [thrRefDate, setThrRefDate] = useState<string>(TODAY_DATE);
  const [includeInPayroll, setIncludeInPayroll] = useState<boolean>(true);
  const [thrNote, setThrNote] = useState<string>("THR Keagamaan");
  const [busyExport, setBusyExport] = useState(false);
  const [showThrInfo, setShowThrInfo] = useState(false);

  // Checkbox selection state untuk THR
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);

  // Modal Edit Per-1 Karyawan
  const [editThrTarget, setEditThrTarget] = useState<{
    emp: Employee;
    formulaNominal: number;
    groupFlat: number;
    saved?: ThrRecord;
  } | null>(null);
  const [editThrScheme, setEditThrScheme] = useState<ThrPolicyMode>("custom");
  const [editThrNominal, setEditThrNominal] = useState<string>("");
  const [editThrIncludePayroll, setEditThrIncludePayroll] = useState<boolean>(true);
  const [editThrNote, setEditThrNote] = useState<string>("");

  // Modal Input Massal / Beda-Beda Per Karyawan
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkModalTitle, setBulkModalTitle] = useState("Atur Skema & Nominal THR");
  const [bulkTab, setBulkTab] = useState<BulkEditTab>("per_person");
  const [bulkRows, setBulkRows] = useState<BulkDraftRow[]>([]);
  const [bulkFlatStr, setBulkFlatStr] = useState<string>("");
  const [bulkFlatNote, setBulkFlatNote] = useState<string>("Nominal Kebijakan Perusahaan");
  const [bulkIncludePayroll, setBulkIncludePayroll] = useState<boolean>(true);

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
        if (canSeeInternal && groupFilter === "internal" && !e.isInternalStaff) return false;
        if (canSeeInternal && groupFilter === "mitra" && e.isInternalStaff) return false;
        if (scopedLocIds && !scopedLocIds.includes(e.lokasiId)) return false;
        if (locFilter && e.lokasiId !== locFilter) return false;
        if (q && !e.nama.toLowerCase().includes(q) && !(e.nik || "").toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));
  }, [data.employees, canSeeInternal, groupFilter, scopedLocIds, locFilter, searchQ]);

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

  // --- THR Rows (Skema per karyawan: pilih orang lalu atur skema/nominal) ---
  const thrRecords = data.thrRecords || [];
  const thrRows = useMemo(() => {
    return activeEmps.map((emp) => {
      const preview = calcEmployeeThrPreview(data, emp, thrRefDate);
      const saved = thrRecords.find(
        (r) => r.karyawanId === emp.id && r.periodeBulan === thrPeriode
      );
      const effectiveScheme: ThrPolicyMode = saved
        ? saved.scheme ||
          (saved.status === "Nonaktif"
            ? "disabled"
            : saved.isCustomNominal
            ? "custom"
            : "permenaker")
        : "permenaker";

      const nominal = saved
        ? saved.status === "Nonaktif" || saved.scheme === "disabled"
          ? 0
          : saved.nominalThr
        : preview.nominalThr;

      return {
        emp,
        locName: data.locations.find((l) => l.id === emp.lokasiId)?.nama || "-",
        preview,
        saved,
        groupFlat: 0,
        effectiveScheme,
        nominal,
      };
    });
  }, [activeEmps, data, thrRefDate, thrRecords, thrPeriode]);

  const pgThr = usePaged(thrRows, 10);

  // Sync seleksi hanya untuk karyawan yang sedang terlihat di filter aktif
  const visibleEmpIdSet = useMemo(() => new Set(thrRows.map((r) => r.emp.id)), [thrRows]);
  const visibleSelectedIds = useMemo(
    () => selectedEmpIds.filter((id) => visibleEmpIdSet.has(id)),
    [selectedEmpIds, visibleEmpIdSet]
  );
  const selectedSet = useMemo(() => new Set(visibleSelectedIds), [visibleSelectedIds]);
  const allVisibleSelected = thrRows.length > 0 && visibleSelectedIds.length === thrRows.length;

  const selectedThrRows = useMemo(
    () => thrRows.filter((r) => selectedSet.has(r.emp.id)),
    [thrRows, selectedSet]
  );
  const selectedSavedIds = useMemo(
    () => selectedThrRows.filter((r) => r.saved).map((r) => r.saved!.id),
    [selectedThrRows]
  );
  const selectedDraftIds = useMemo(
    () =>
      selectedThrRows
        .filter((r) => r.saved && r.saved.status === "Draft" && r.saved.nominalThr > 0)
        .map((r) => r.saved!.id),
    [selectedThrRows]
  );

  const toggleSelectEmp = (empId: string) => {
    setSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedEmpIds((prev) => prev.filter((id) => !visibleEmpIdSet.has(id)));
    } else {
      setSelectedEmpIds(thrRows.map((r) => r.emp.id));
    }
  };

  // KPI Summaries
  const totalEstThr = thrRows.reduce((s, r) => s + r.nominal, 0);
  const activeReceiversCount = thrRows.filter((r) => r.nominal > 0 && r.effectiveScheme !== "disabled").length;
  const disabledCount = thrRows.filter((r) => r.effectiveScheme === "disabled").length;
  const savedDraftCount = thrRows.filter(
    (r) => r.saved?.status === "Draft" && (r.saved?.nominalThr || 0) > 0
  ).length;
  const savedDisbursedTotal = thrRows
    .filter((r) => r.saved?.status === "Dicairkan")
    .reduce((s, r) => s + (r.saved?.nominalThr || 0), 0);

  const openEditThrModal = (row: (typeof thrRows)[number]) => {
    const { emp, preview, saved, effectiveScheme, groupFlat, nominal } = row;
    setEditThrTarget({
      emp,
      formulaNominal: preview.nominalThr,
      groupFlat,
      saved,
    });
    setEditThrScheme(effectiveScheme);
    setEditThrNominal(String(nominal > 0 ? nominal : preview.nominalThr));
    setEditThrIncludePayroll(saved ? saved.includeInPayroll : includeInPayroll);
    setEditThrNote(
      saved?.catatan ||
        (effectiveScheme === "custom"
          ? "Nominal Disesuaikan Manual"
          : effectiveScheme === "disabled"
          ? "Dinonaktifkan (Tidak Dapat THR)"
          : "")
    );
  };

  const handleSaveCustomThr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editThrTarget) return;
    const nominalVal = Math.max(0, Math.round(Number(editThrNominal.replace(/[^\d]/g, "")) || 0));
    if (editThrScheme === "custom" && nominalVal <= 0) {
      showToast("Isi nominal > Rp 0 untuk skema Custom, atau pilih skema Nonaktif (Rp 0).");
      return;
    }
    const res = saveCustomThrRecord({
      karyawanId: editThrTarget.emp.id,
      tahun: thrYear,
      periodeBulan: thrPeriode,
      refDate: thrRefDate,
      scheme: editThrScheme,
      nominalThr: editThrScheme === "disabled" ? 0 : editThrScheme === "permenaker" ? editThrTarget.formulaNominal : nominalVal,
      includeInPayroll: editThrScheme === "disabled" ? false : editThrIncludePayroll,
      catatan: editThrNote.trim() || undefined,
    });
    if (!res.ok && res.error) {
      showToast(res.error);
      return;
    }
    setEditThrTarget(null);
  };

  const openBulkEditModal = (initialTab: BulkEditTab = "per_person", useSelectedOnly = false) => {
    const sourceRows =
      useSelectedOnly && selectedThrRows.length > 0
        ? selectedThrRows
        : visibleSelectedIds.length > 0
        ? selectedThrRows
        : thrRows;
    const editable = sourceRows.filter((r) => r.saved?.status !== "Dicairkan");
    if (editable.length === 0) {
      showToast("Semua karyawan pada daftar ini sudah berstatus Dicairkan.");
      return;
    }
    setBulkModalTitle(
      visibleSelectedIds.length > 0
        ? `Atur THR ${editable.length} Karyawan Terpilih`
        : `Input Skema & Nominal THR (${editable.length} Karyawan)`
    );
    setBulkTab(initialTab);
    setBulkIncludePayroll(includeInPayroll);
    setBulkFlatStr("");
    setBulkFlatNote(thrNote.trim() || "Nominal Kebijakan Perusahaan");
    setBulkRows(
      editable.map((r) => ({
        emp: r.emp,
        locName: r.locName,
        formulaNominal: r.preview.nominalThr,
        scheme: r.effectiveScheme,
        nominalStr: String(r.nominal > 0 ? r.nominal : r.preview.nominalThr || 0),
        catatan: r.saved?.catatan || "",
      }))
    );
    setBulkModalOpen(true);
  };

  const handleBulkDisableSelected = () => {
    const editableIds = selectedThrRows
      .filter((r) => r.saved?.status !== "Dicairkan")
      .map((r) => r.emp.id);
    if (editableIds.length === 0) {
      showToast("Semua karyawan terpilih sudah berstatus Dicairkan.");
      return;
    }
    saveBulkThrCustomEntries({
      tahun: thrYear,
      periodeBulan: thrPeriode,
      refDate: thrRefDate,
      includeInPayroll: false,
      entries: editableIds.map((karyawanId) => ({
        karyawanId,
        scheme: "disabled",
        nominalThr: 0,
        catatan: "Dinonaktifkan (Tidak Dapat THR)",
      })),
    });
    setSelectedEmpIds([]);
  };

  const handleBulkDeleteSelected = () => {
    if (selectedSavedIds.length === 0) {
      showToast("Tidak ada catatan THR tersimpan pada karyawan terpilih.");
      return;
    }
    deleteBulkThrRecords(selectedSavedIds);
    setSelectedEmpIds([]);
  };

  const handleBulkDisburseSelected = () => {
    if (selectedDraftIds.length === 0) {
      showToast("Tidak ada THR Draft bernominal > Rp 0 pada karyawan terpilih.");
      return;
    }
    disburseSelectedThrRecords(selectedDraftIds);
    setSelectedEmpIds([]);
  };

  const handleSaveBulkModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (bulkRows.length === 0) return;

    if (bulkTab === "flat_all") {
      const flatVal = Math.max(0, Math.round(Number(bulkFlatStr.replace(/[^\d]/g, "")) || 0));
      if (flatVal <= 0) {
        showToast("Isi nominal flat (> Rp 0) terlebih dahulu.");
        return;
      }
      const res = saveBulkThrCustomEntries({
        tahun: thrYear,
        periodeBulan: thrPeriode,
        refDate: thrRefDate,
        includeInPayroll: bulkIncludePayroll,
        entries: bulkRows.map((row) => ({
          karyawanId: row.emp.id,
          scheme: "custom",
          nominalThr: flatVal,
          catatan: bulkFlatNote.trim() || "Nominal Kebijakan Perusahaan (Sama Rata)",
        })),
      });
      if (res.ok) {
        setBulkModalOpen(false);
        setSelectedEmpIds([]);
      } else if (res.error) {
        showToast(res.error);
      }
      return;
    }

    if (bulkTab === "permenaker") {
      const res = saveBulkThrCustomEntries({
        tahun: thrYear,
        periodeBulan: thrPeriode,
        refDate: thrRefDate,
        includeInPayroll: bulkIncludePayroll,
        entries: bulkRows.map((row) => ({
          karyawanId: row.emp.id,
          scheme: "permenaker",
        })),
      });
      if (res.ok) {
        setBulkModalOpen(false);
        setSelectedEmpIds([]);
      } else if (res.error) {
        showToast(res.error);
      }
      return;
    }

    // per_person (campuran beda-beda)
    const res = saveBulkThrCustomEntries({
      tahun: thrYear,
      periodeBulan: thrPeriode,
      refDate: thrRefDate,
      includeInPayroll: bulkIncludePayroll,
      entries: bulkRows.map((row) => {
        const cleanNom = Math.max(0, Math.round(Number(row.nominalStr.replace(/[^\d]/g, "")) || 0));
        return {
          karyawanId: row.emp.id,
          scheme: row.scheme,
          nominalThr: row.scheme === "custom" ? cleanNom : row.scheme === "permenaker" ? row.formulaNominal : 0,
          catatan: row.catatan.trim() || undefined,
        };
      }),
    });
    if (res.ok) {
      setBulkModalOpen(false);
      setSelectedEmpIds([]);
    } else if (res.error) {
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
          { header: "Kategori", kind: "text" },
          { header: "Lokasi", kind: "text" },
          { header: "Bank", kind: "text" },
          { header: "No Rekening", kind: "text" },
          { header: "Tgl Join", kind: "date" },
          { header: "Masa Kerja (Bln)", kind: "integer" },
          { header: "Basis 1 Bln Upah", kind: "currency" },
          { header: "Skema THR", kind: "text" },
          { header: "Nominal THR", kind: "currency" },
          { header: "Status", kind: "text", align: "center" },
          { header: "Keterangan", kind: "text" },
        ],
        rows: thrRows.map(({ emp, locName, preview, saved, effectiveScheme, nominal }) => [
          emp.nik,
          emp.nama,
          emp.isInternalStaff ? "Staff Internal" : "Karyawan Mitra",
          locName,
          emp.bank,
          emp.noRek,
          emp.tglJoin,
          saved ? saved.masaKerjaBulan : preview.masaKerjaBulan,
          saved ? saved.basisUpah : preview.basisUpah,
          effectiveScheme === "disabled"
            ? "Nonaktif (Tidak Ada THR)"
            : effectiveScheme === "custom"
            ? "Custom / Manual"
            : "Otomatis (Permenaker)",
          nominal,
          saved
            ? saved.status
            : effectiveScheme === "disabled"
            ? "Nonaktif"
            : nominal > 0
            ? "Estimasi"
            : "Belum Diatur",
          saved?.catatan ||
            (effectiveScheme === "disabled"
              ? "Tidak menerima THR periode ini"
              : effectiveScheme === "custom"
              ? "Nominal Kebijakan Perusahaan (Custom)"
              : preview.formulaNote),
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
      {/* Filter Grup (Staff Internal / Mitra), Lokasi & Pencarian Nama */}
      <div className="bg-white border border-slate-200 rounded-lg px-3.5 sm:px-4 py-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
            {canSeeInternal && (
              <div className="grid grid-cols-3 sm:inline-flex items-center w-full sm:w-auto p-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs">
                {(
                  [
                    { id: "all", label: "Semua" },
                    { id: "internal", label: "Staff Internal" },
                    { id: "mitra", label: "Karyawan Mitra" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGroupFilter(g.id)}
                    className={`w-full sm:w-auto text-center px-1.5 sm:px-2.5 py-1.5 sm:py-1 rounded text-[11px] sm:text-xs font-medium cursor-pointer transition truncate ${
                      groupFilter === g.id
                        ? "bg-white text-brand font-semibold shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            )}
            <div className="text-xs text-slate-600 shrink-0">
              Menampilkan <strong className="text-slate-900 tabular">{activeEmps.length} karyawan</strong>{" "}
              &middot; <strong className="text-slate-900">{fmtMonthId(periodeBulan || CURRENT_PERIOD)}</strong>
            </div>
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
                    <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{r.emp.nama}</span>
                      {r.emp.isInternalStaff && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                          Internal
                        </span>
                      )}
                    </div>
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
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <span>{r.emp.nama}</span>
                        {r.emp.isInternalStaff && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand">
                            Internal
                          </span>
                        )}
                      </div>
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
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200 space-y-3.5">
            <div className="space-y-2">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2 min-w-0">
                    <Gift className="w-4 h-4 text-brand shrink-0" />
                    <span className="truncate">Kalkulator THR</span>
                  </h2>
                  <button
                    type="button"
                    aria-label="Tampilkan keterangan Kalkulator THR"
                    aria-expanded={showThrInfo}
                    onClick={() => setShowThrInfo((v) => !v)}
                    className="w-6 h-6 rounded-full bg-amber-100 border border-amber-300 text-amber-700 hover:bg-amber-200 flex items-center justify-center shrink-0 cursor-pointer transition"
                    title="Klik untuk melihat keterangan"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyExport}
                    onClick={handleExportThr}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" /> {busyExport ? "Menyusun..." : "Export Excel"}
                  </button>
                  {canEdit && savedDraftCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        disburseAllThrForPeriod(
                          thrPeriode,
                          activeEmps.map((e) => e.id)
                        )
                      }
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-teal-300 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Cairkan Semua ({savedDraftCount})
                    </button>
                  )}
                </div>
              </div>

              {showThrInfo && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 leading-relaxed">
                  Pilih satu, beberapa, atau semua karyawan melalui kotak ceklis di bawah untuk menetapkan skema THR sekaligus (beda-beda per orang, isi sama rata, ikut Permenaker, atau nonaktifkan Rp 0), atau klik <strong>Edit</strong> pada baris karyawan tertentu.
                </p>
              )}
            </div>

            {/* Parameter Periode & Opsi Slip Gaji */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="min-w-0">
                <label className="block font-medium text-slate-600 mb-1">Tahun THR</label>
                <input
                  type="number"
                  min={2024}
                  max={2035}
                  value={thrYear}
                  onChange={(e) => setThrYear(Number(e.target.value) || 2026)}
                  className="field-compact-match w-full h-9 px-2.5 sm:px-3 rounded-md border border-slate-300 bg-white font-medium text-slate-900 tabular"
                />
              </div>
              <div className="min-w-0">
                <label className="block font-medium text-slate-600 mb-1">Periode Pencairan</label>
                <MonthPicker
                  value={thrPeriode}
                  onChange={(ym) => setThrPeriode(ym)}
                  ariaLabel="Pilih periode pencairan THR"
                  title="Pilih Periode Pencairan"
                  align="right"
                  className="w-full"
                  heightClass="h-9"
                />
              </div>
              <div className="min-w-0">
                <label className="block font-medium text-slate-600 mb-1">Tgl Acuan Hari Raya</label>
                <SingleDatePicker
                  value={thrRefDate}
                  onChange={(iso) => setThrRefDate(iso)}
                  ariaLabel="Pilih tanggal acuan hari raya"
                  title="Pilih Tanggal Acuan Hari Raya"
                  className="w-full"
                  heightClass="h-9"
                />
              </div>
              <div className="min-w-0 lg:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">Catatan Batch THR</label>
                <input
                  type="text"
                  value={thrNote}
                  onChange={(e) => setThrNote(e.target.value)}
                  placeholder="Contoh: THR Idul Fitri"
                  className="field-compact-match w-full h-9 px-2.5 sm:px-3 rounded-md border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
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

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/70">
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Total THR ({fmtMonthId(thrPeriode)})
              </div>
              <div className="text-lg font-bold tabular text-slate-900 mt-0.5">{fmtRp(totalEstThr)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {activeReceiversCount} penerima aktif
                {disabledCount > 0 ? ` · ${disabledCount} nonaktif (Rp 0)` : ""}
              </div>
            </div>
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Status Batch Tersimpan
              </div>
              <div className="text-lg font-bold tabular text-slate-900 mt-0.5">
                {thrRows.filter((r) => r.saved).length}{" "}
                <span className="text-xs font-normal text-slate-500">/ {activeEmps.length} tercatat</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {savedDraftCount} Draft &middot;{" "}
                {thrRows.filter((r) => r.saved?.status === "Dicairkan").length} Dicairkan
              </div>
            </div>
            <div className="p-3.5 sm:px-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Total THR Sudah Dicairkan
              </div>
              <div className="text-lg font-bold tabular text-teal-700 mt-0.5">{fmtRp(savedDisbursedTotal)}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Centang karyawan di bawah untuk aksi massal / edit beda-beda
              </div>
            </div>
          </div>

          {/* Bar Aksi Massal untuk Karyawan yang Dicentang */}
          {canEdit && visibleSelectedIds.length > 0 && (
            <div className="px-3.5 sm:px-5 py-2.5 bg-brand/5 border-b border-brand/20 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
              <div className="flex items-center justify-between sm:justify-start gap-2 text-xs">
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-brand text-white font-semibold tabular">
                  {visibleSelectedIds.length} dipilih
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedEmpIds([])}
                  className="text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Batal pilih
                </button>
              </div>
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5">
                <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => openBulkEditModal("per_person", true)}
                    className="inline-flex items-center justify-center gap-1 h-8 px-2 sm:px-2.5 rounded-md bg-brand text-white text-[11px] sm:text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap truncate"
                  >
                    <Pencil className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span className="sm:hidden">Edit Skema</span>
                    <span className="hidden sm:inline">Edit Nominal / Skema</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openBulkEditModal("flat_all", true)}
                    className="inline-flex items-center justify-center gap-1 h-8 px-2 sm:px-2.5 rounded-md border border-slate-300 bg-white text-[11px] sm:text-xs font-medium text-slate-800 hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap truncate"
                  >
                    <span className="sm:hidden">Sama Rata</span>
                    <span className="hidden sm:inline">Isi Sama Rata</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkDisableSelected}
                    className="inline-flex items-center justify-center gap-1 h-8 px-2 sm:px-2.5 rounded-md border border-slate-300 bg-white text-[11px] sm:text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap truncate"
                  >
                    <Ban className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span className="sm:hidden">Nonaktif</span>
                    <span className="hidden sm:inline">Nonaktifkan (Rp 0)</span>
                  </button>
                </div>
                {(selectedDraftIds.length > 0 || selectedSavedIds.length > 0) && (
                  <div className="flex items-center gap-1.5">
                    {selectedDraftIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleBulkDisburseSelected}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-md border border-teal-300 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
                      >
                        <Wallet className="w-3.5 h-3.5" /> Cairkan ({selectedDraftIds.length})
                      </button>
                    )}
                    {selectedSavedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleBulkDeleteSelected}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-md border border-red-200 bg-white text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hapus ({selectedSavedIds.length})
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Mobile Select-All Bar */}
          {canEdit && thrRows.length > 0 && (
            <div className="md:hidden px-3.5 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAllVisible}
                  className="w-4 h-4 accent-[#0F2D52] rounded"
                />
                <span>Pilih Semua ({thrRows.length} karyawan)</span>
              </label>
              {visibleSelectedIds.length > 0 && (
                <span className="text-brand font-semibold tabular">
                  {visibleSelectedIds.length} terpilih
                </span>
              )}
            </div>
          )}

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-200">
            {pgThr.rows.map((row) => {
              const { emp, locName, preview, saved, effectiveScheme, nominal } = row;
              const isChecked = selectedSet.has(emp.id);
              const canEditRow = canEdit && saved?.status !== "Dicairkan";
              return (
                <div
                  key={emp.id}
                  className={`p-3.5 space-y-2.5 text-xs ${isChecked ? "bg-brand/[0.03]" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {canEdit && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectEmp(emp.id)}
                          aria-label={`Pilih ${emp.nama}`}
                          className="mt-0.5 w-4 h-4 accent-[#0F2D52] rounded shrink-0 cursor-pointer"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{emp.nama}</span>
                          {emp.isInternalStaff && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                              Internal
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{locName}</div>
                      </div>
                    </div>
                    <div className="shrink-0">
                      {saved ? (
                        <StatusBadge status={saved.status} />
                      ) : effectiveScheme === "disabled" ? (
                        <StatusBadge status="Nonaktif" />
                      ) : nominal > 0 ? (
                        <span className="text-[11px] font-medium text-slate-500 px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                          Estimasi
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {effectiveScheme === "custom" ? "Belum Diatur" : "Belum Berhak"}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-100 rounded-md p-2.5 tabular">
                    <div>
                      <div className="text-[10.5px] text-slate-500">Masa Kerja</div>
                      <div className="font-semibold text-slate-900">{preview.masaKerjaBulan} bulan</div>
                      <div className="text-[10px] text-slate-500">Join {fmtDateId(emp.tglJoin)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10.5px] text-slate-500">Nominal THR</div>
                      <div
                        className={`text-sm font-bold ${
                          effectiveScheme === "disabled" ? "text-slate-400" : "text-slate-900"
                        }`}
                      >
                        {fmtRp(nominal)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Basis {fmtRp(saved ? saved.basisUpah : preview.basisUpah)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-600 min-w-0">
                      {effectiveScheme === "disabled" ? (
                        <span className="text-slate-500 font-medium">
                          Nonaktif (Tidak Dapat THR)
                        </span>
                      ) : effectiveScheme === "custom" ? (
                        <span className="text-amber-800 font-medium">
                          Custom{saved?.catatan ? ` · ${saved.catatan}` : " · Nominal Manual"}
                        </span>
                      ) : (
                        <span className="text-slate-700">{preview.formulaNote}</span>
                      )}
                      {saved?.includeInPayroll && saved.nominalThr > 0 && effectiveScheme !== "disabled" && (
                        <span className="ml-1.5 text-brand font-medium">· Masuk Slip</span>
                      )}
                    </span>
                    {canEdit && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {canEditRow && (
                          <button
                            type="button"
                            onClick={() => openEditThrModal(row)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:border-brand hover:text-brand cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                        )}
                        {saved && saved.status === "Draft" && saved.nominalThr > 0 && (
                          <button
                            type="button"
                            onClick={() => disburseThrRecord(saved.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-brand text-white text-[11px] font-semibold hover:bg-brand-hover cursor-pointer"
                          >
                            <Wallet className="w-3 h-3" /> Cairkan
                          </button>
                        )}
                        {saved && (
                          <button
                            type="button"
                            onClick={() => deleteThrRecord(saved.id)}
                            aria-label="Hapus catatan THR"
                            className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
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
                  {canEdit && (
                    <th className="py-2.5 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Pilih semua karyawan"
                        className="w-4 h-4 accent-[#0F2D52] rounded cursor-pointer align-middle"
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-3 font-semibold">Karyawan &amp; Lokasi</th>
                  <th className="py-2.5 px-3 font-semibold">Masa Kerja</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Basis 1 Bln Upah</th>
                  <th className="py-2.5 px-3 font-semibold">Skema THR</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Nominal THR</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  {canEdit && <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pgThr.rows.map((row) => {
                  const { emp, locName, preview, saved, effectiveScheme, nominal } = row;
                  const isChecked = selectedSet.has(emp.id);
                  const canEditRow = canEdit && saved?.status !== "Dicairkan";
                  return (
                    <tr
                      key={emp.id}
                      className={`hover:bg-slate-50/70 ${isChecked ? "bg-brand/[0.03]" : ""}`}
                    >
                      {canEdit && (
                        <td className="py-2.5 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectEmp(emp.id)}
                            aria-label={`Pilih ${emp.nama}`}
                            className="w-4 h-4 accent-[#0F2D52] rounded cursor-pointer align-middle"
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{emp.nama}</span>
                          {emp.isInternalStaff && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand">
                              Internal
                            </span>
                          )}
                        </div>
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
                        {effectiveScheme === "disabled" ? (
                          <div>
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium text-[11px]">
                              Nonaktif (Tidak Dapat THR)
                            </span>
                            {saved?.catatan && (
                              <div className="text-[11px] text-slate-400 mt-0.5">{saved.catatan}</div>
                            )}
                          </div>
                        ) : effectiveScheme === "custom" ? (
                          <div>
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200/70 font-medium text-[11px]">
                              Custom / Nominal Pribadi
                            </span>
                            {saved?.catatan && (
                              <div className="text-[11px] text-slate-500 mt-0.5">{saved.catatan}</div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-brand/10 text-brand font-medium text-[11px]">
                              Permenaker
                            </span>
                            <div className="text-[11px] text-slate-500 mt-0.5">{preview.formulaNote}</div>
                          </div>
                        )}
                        {saved?.includeInPayroll && saved.nominalThr > 0 && effectiveScheme !== "disabled" && (
                          <div className="text-[11px] text-brand font-medium mt-0.5">Masuk Slip Gaji</div>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right tabular font-bold whitespace-nowrap ${
                          effectiveScheme === "disabled" ? "text-slate-400" : "text-slate-900"
                        }`}
                      >
                        {fmtRp(nominal)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {saved ? (
                          <StatusBadge status={saved.status} />
                        ) : effectiveScheme === "disabled" ? (
                          <StatusBadge status="Nonaktif" />
                        ) : nominal > 0 ? (
                          <span className="text-xs text-slate-500">Estimasi</span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {effectiveScheme === "custom" ? "Belum Diatur" : "Belum Berhak"}
                          </span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canEditRow && (
                              <button
                                type="button"
                                onClick={() => openEditThrModal(row)}
                                title="Edit Skema & Nominal THR"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:border-brand hover:text-brand cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" /> Edit
                              </button>
                            )}
                            {saved && saved.status === "Draft" && saved.nominalThr > 0 && (
                              <button
                                type="button"
                                onClick={() => disburseThrRecord(saved.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                              >
                                <Wallet className="w-3 h-3" /> Cairkan
                              </button>
                            )}
                            {saved && (
                              <button
                                type="button"
                                onClick={() => deleteThrRecord(saved.id)}
                                aria-label="Hapus catatan THR"
                                title="Hapus catatan & kembalikan ke default kelompok"
                                className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {pgThr.rows.length === 0 && (
                  <tr>
                    <td colSpan={canEdit ? 8 : 6} className="py-6 text-center text-slate-500">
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

      {/* Modal Edit Skema & Nominal THR Per-1 Karyawan */}
      {editThrTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setEditThrTarget(null)}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="min-w-0">
                <h3 className="font-semibold text-sm text-slate-900 truncate">
                  Atur THR — {editThrTarget.emp.nama}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Periode {fmtMonthId(thrPeriode)} · Pengaturan khusus karyawan ini saja
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setEditThrTarget(null)}
                className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCustomThr} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1.5">Skema THR Karyawan Ini</label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200">
                  {(
                    [
                      { id: "permenaker", label: "Permenaker" },
                      { id: "custom", label: "Custom" },
                      { id: "disabled", label: "Nonaktif" },
                    ] as { id: ThrPolicyMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setEditThrScheme(opt.id);
                        if (opt.id === "permenaker") {
                          setEditThrNominal(String(editThrTarget.formulaNominal));
                        } else if (opt.id === "disabled") {
                          setEditThrNominal("0");
                        }
                      }}
                      className={`py-1.5 px-2 rounded-md font-medium cursor-pointer transition ${
                        editThrScheme === opt.id
                          ? opt.id === "disabled"
                            ? "bg-slate-800 text-white font-semibold"
                            : "bg-white text-brand font-semibold shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {editThrScheme === "disabled" ? (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 leading-relaxed">
                  Karyawan ini akan ditandai <strong>Nonaktif (Rp 0)</strong> untuk periode {fmtMonthId(thrPeriode)} dan tidak dimasukkan ke slip gaji.
                </div>
              ) : editThrScheme === "permenaker" ? (
                <div className="p-3 rounded-lg bg-brand/5 border border-brand/20 space-y-1">
                  <div className="text-slate-600">Estimasi Otomatis Rumus Permenaker:</div>
                  <div className="text-lg font-bold tabular text-brand">
                    {fmtRp(editThrTarget.formulaNominal)}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nominal THR Custom (Rp)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-slate-400">
                      Rp
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={25000}
                      value={editThrNominal}
                      onChange={(e) => setEditThrNominal(e.target.value)}
                      placeholder="0"
                      className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 bg-white text-sm font-bold tabular"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {editThrTarget.formulaNominal > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditThrNominal(String(editThrTarget.formulaNominal))}
                        className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-700 hover:border-brand hover:text-brand cursor-pointer"
                      >
                        Acuan Rumus ({fmtRp(editThrTarget.formulaNominal)})
                      </button>
                    )}
                    {editThrTarget.groupFlat > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditThrNominal(String(editThrTarget.groupFlat))}
                        className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-700 hover:border-brand hover:text-brand cursor-pointer"
                      >
                        Flat Grup ({fmtRp(editThrTarget.groupFlat)})
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 mb-1">Catatan (Opsional)</label>
                <input
                  type="text"
                  value={editThrNote}
                  onChange={(e) => setEditThrNote(e.target.value)}
                  placeholder="Misal: Kebijakan khusus pimpinan / Bonus hari raya"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                />
              </div>

              {editThrScheme !== "disabled" && (
                <label className="flex items-start gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={editThrIncludePayroll}
                    onChange={(e) => setEditThrIncludePayroll(e.target.checked)}
                    className="mt-0.5 accent-[#0F2D52]"
                  />
                  <span>
                    <strong>Gabungkan ke Slip Gaji</strong> periode {fmtMonthId(thrPeriode)} (hapus centang bila dibayar terpisah)
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditThrTarget(null)}
                  className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  Simpan THR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Input Massal: Sama Rata / Beda-Beda Per Karyawan / Permenaker */}
      {bulkModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-2.5 sm:p-4"
          onClick={(e) => e.target === e.currentTarget && setBulkModalOpen(false)}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90dvh] flex flex-col shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="min-w-0">
                <h3 className="font-semibold text-sm text-slate-900 truncate">{bulkModalTitle}</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Periode {fmtMonthId(thrPeriode)} · Bisa gabungkan skema Permenaker, Custom beda-beda, dan Nonaktif sekaligus
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setBulkModalOpen(false)}
                className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBulkModal} className="flex flex-col flex-1 min-h-0">
              <div className="px-5 pt-3.5 pb-2.5 border-b border-slate-200 space-y-2.5 shrink-0">
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 text-xs">
                  {(
                    [
                      { id: "per_person", label: "Beda-Beda (Per Orang)" },
                      { id: "flat_all", label: "Sama Rata (Flat)" },
                      { id: "permenaker", label: "Ikut Permenaker" },
                    ] as { id: BulkEditTab; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBulkTab(t.id)}
                      className={`py-1.5 px-2 rounded-md font-medium cursor-pointer transition ${
                        bulkTab === t.id
                          ? "bg-white text-brand font-semibold shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {bulkTab === "per_person" && (() => {
                  const allCustom = bulkRows.length > 0 && bulkRows.every((r) => r.scheme === "custom");
                  const allPermenaker = bulkRows.length > 0 && bulkRows.every((r) => r.scheme === "permenaker");
                  const allDisabled = bulkRows.length > 0 && bulkRows.every((r) => r.scheme === "disabled");
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>Ubah skema &amp; nominal masing-masing karyawan di bawah:</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          aria-pressed={allCustom}
                          onClick={() =>
                            setBulkRows((prev) =>
                              prev.map((r) => ({ ...r, scheme: "custom" }))
                            )
                          }
                          className={`px-2.5 py-1 rounded border cursor-pointer transition ${
                            allCustom
                              ? "bg-amber-500 border-amber-500 text-white font-semibold shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-amber-400 hover:text-amber-700"
                          }`}
                        >
                          Semua Custom
                        </button>
                        <button
                          type="button"
                          aria-pressed={allPermenaker}
                          onClick={() =>
                            setBulkRows((prev) =>
                              prev.map((r) => ({
                                ...r,
                                scheme: "permenaker",
                                nominalStr: String(r.formulaNominal),
                              }))
                            )
                          }
                          className={`px-2.5 py-1 rounded border cursor-pointer transition ${
                            allPermenaker
                              ? "bg-brand border-brand text-white font-semibold shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-brand hover:text-brand"
                          }`}
                        >
                          Semua Permenaker
                        </button>
                        <button
                          type="button"
                          aria-pressed={allDisabled}
                          onClick={() =>
                            setBulkRows((prev) =>
                              prev.map((r) => ({ ...r, scheme: "disabled", nominalStr: "0" }))
                            )
                          }
                          className={`px-2.5 py-1 rounded border cursor-pointer transition ${
                            allDisabled
                              ? "bg-slate-800 border-slate-800 text-white font-semibold shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-slate-500 hover:text-slate-900"
                          }`}
                        >
                          Semua Nonaktif
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="flex-1 overflow-y-auto p-5 text-xs">
                {bulkTab === "flat_all" && (
                  <div className="space-y-3.5 max-w-md">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Nominal THR Sama Rata untuk {bulkRows.length} Karyawan (Rp)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-slate-400">
                          Rp
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={50000}
                          value={bulkFlatStr}
                          onChange={(e) => setBulkFlatStr(e.target.value)}
                          placeholder="Misal: 500000"
                          className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 bg-white text-sm font-bold tabular"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Catatan (Opsional)</label>
                      <input
                        type="text"
                        value={bulkFlatNote}
                        onChange={(e) => setBulkFlatNote(e.target.value)}
                        placeholder="Misal: Bonus Hari Raya Sama Rata"
                        className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                      />
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                      Total estimasi untuk {bulkRows.length} karyawan:{" "}
                      <strong className="text-slate-900 tabular">
                        {fmtRp(
                          bulkRows.length *
                            Math.max(0, Math.round(Number(bulkFlatStr.replace(/[^\d]/g, "")) || 0))
                        )}
                      </strong>
                    </div>
                  </div>
                )}

                {bulkTab === "permenaker" && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-lg bg-brand/5 border border-brand/20 text-slate-700 leading-relaxed">
                      Semua <strong>{bulkRows.length} karyawan</strong> terpilih akan dihitung otomatis mengikuti rumus <strong>Permenaker 6/2016</strong> (masa kerja ≥ 12 bulan = 100% basis upah, 1–11 bulan prorata).
                    </div>
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                      {bulkRows.map((row) => (
                        <div
                          key={row.emp.id}
                          className="px-3.5 py-2 flex items-center justify-between gap-2 bg-white"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{row.emp.nama}</div>
                            <div className="text-[11px] text-slate-500 truncate">{row.locName}</div>
                          </div>
                          <div className="font-bold tabular text-slate-900 shrink-0">
                            {fmtRp(row.formulaNominal)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {bulkTab === "per_person" && (
                  <div className="space-y-2">
                    {bulkRows.map((row, idx) => (
                      <div
                        key={row.emp.id}
                        className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <div className="sm:col-span-4 min-w-0">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{row.emp.nama}</span>
                            {row.emp.isInternalStaff && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                                Internal
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {row.locName} · Rumus {fmtRp(row.formulaNominal)}
                          </div>
                        </div>
                        <div className="sm:col-span-4">
                          <Select
                            value={row.scheme}
                            onChange={(e) => {
                              const nextScheme = e.target.value as ThrPolicyMode;
                              setBulkRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        scheme: nextScheme,
                                        nominalStr:
                                          nextScheme === "disabled"
                                            ? "0"
                                            : nextScheme === "permenaker"
                                            ? String(item.formulaNominal)
                                            : item.nominalStr === "0"
                                            ? String(item.formulaNominal || 0)
                                            : item.nominalStr,
                                      }
                                    : item
                                )
                              );
                            }}
                            className="w-full h-8 px-2 rounded-md border border-slate-300 bg-white text-xs"
                          >
                            <option value="custom">Custom (Nominal Pribadi)</option>
                            <option value="permenaker">Otomatis (Permenaker)</option>
                            <option value="disabled">Nonaktif (Rp 0)</option>
                          </Select>
                        </div>
                        <div className="sm:col-span-4">
                          {row.scheme === "custom" ? (
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400">
                                Rp
                              </span>
                              <input
                                type="number"
                                min={0}
                                step={25000}
                                value={row.nominalStr}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setBulkRows((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, nominalStr: val } : item
                                    )
                                  );
                                }}
                                placeholder="0"
                                className="w-full h-8 pl-8 pr-2.5 rounded-md border border-slate-300 bg-white text-xs font-bold tabular"
                              />
                            </div>
                          ) : row.scheme === "permenaker" ? (
                            <div className="h-8 px-2.5 rounded-md border border-brand/20 bg-brand/5 flex items-center justify-between text-brand font-bold tabular">
                              <span className="text-[11px] font-normal">Rumus</span>
                              <span>{fmtRp(row.formulaNominal)}</span>
                            </div>
                          ) : (
                            <div className="h-8 px-2.5 rounded-md border border-slate-200 bg-slate-100 flex items-center justify-between text-slate-500 tabular">
                              <span className="text-[11px]">Tidak Dapat</span>
                              <span className="font-semibold">Rp 0</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={bulkIncludePayroll}
                    onChange={(e) => setBulkIncludePayroll(e.target.checked)}
                    className="accent-[#0F2D52]"
                  />
                  <span>Gabungkan ke Slip Gaji {fmtMonthId(thrPeriode)}</span>
                </label>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkModalOpen(false)}
                    className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    Simpan ({bulkRows.length} Karyawan)
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { fmtRp } from "@/lib/seed";
import type { Employee, StaffCustomAllowance, StaffSalaryPackage } from "@/lib/types";
import { isStaffEnrolledBpjs, resolveStaffDeductionPolicy } from "@/lib/payrollConfig";
import { ATTENDANCE_GPS_MODE_LABELS } from "@/lib/staffConfig";
import Pager, { usePaged } from "./Pager";

interface AllowanceDraft {
  id: string;
  nama: string;
  nominal: string;
}

interface PolicyRoutineDraft {
  id: string;
  nama: string;
  nominal: string;
  active: boolean;
}

interface PolicyFormDraft {
  deductAlpaProrata: boolean;
  monthlyWorkingDays: string;
  bpjsJhtEnabled: boolean;
  bpjsJhtPercent: string;
  bpjsKesEnabled: boolean;
  bpjsKesPercent: string;
  bpjsJpEnabled: boolean;
  bpjsJpPercent: string;
  routineDeductions: PolicyRoutineDraft[];
}

interface SalaryModalDraft {
  emp: Employee;
  monthlyBaseSalary: string;
  allowances: AllowanceDraft[];
  allowOvertime: boolean;
  overtimeHourlyRate: string;
  enrollBpjs: boolean;
}

const ALLOWANCE_SUGGESTIONS = [
  "Tunjangan Jabatan",
  "Tunjangan BBM & Transport",
  "Tunjangan Makan",
  "Tunjangan Pulsa & Komunikasi",
  "Tunjangan Lapangan",
];

const ROUTINE_DEDUCTION_SUGGESTIONS = [
  "Admin Bank",
  "Iuran Koperasi Staff",
  "Tabungan Hari Raya",
];

interface BulkStaffModalDraft {
  applyBaseSalary: boolean;
  monthlyBaseSalary: string;
  applyAllowances: boolean;
  allowanceMode: "add" | "replace";
  allowances: AllowanceDraft[];
  applyOvertime: boolean;
  allowOvertime: boolean;
  overtimeHourlyRate: string;
  applyBpjs: boolean;
  enrollBpjs: boolean;
}

export function StaffSalaryPayrollPanel() {
  const {
    data,
    updateStaffSalaryPackage,
    bulkUpdateStaffSalaryPackages,
    updateStaffDeductionPolicy,
    showToast,
  } = useApp();

  const activePolicy = useMemo(
    () => resolveStaffDeductionPolicy(data.settings),
    [data.settings]
  );

  // Katalog tunggal dari Master Komponen Gaji (berlaku bersama untuk Mitra & Staff Internal)
  const masterComponents = useMemo(
    () => (data.salaryComponents || []).filter((c) => c.active),
    [data.salaryComponents]
  );

  const masterEarnings = useMemo(() => {
    const items = masterComponents.filter((c) => c.kategori === "earning");
    const seen = new Set(items.map((c) => c.nama.toLowerCase()));
    const extras = ALLOWANCE_SUGGESTIONS.filter((s) => !seen.has(s.toLowerCase())).map((nama) => ({
      nama,
      defaultNominal: 0,
      fromMaster: false,
    }));
    return [
      ...items.map((c) => ({
        nama: c.nama,
        defaultNominal: c.calcType === "fixed_monthly" ? c.defaultValue : 0,
        fromMaster: true,
      })),
      ...extras,
    ];
  }, [masterComponents]);

  const masterRoutineDeductions = useMemo(() => {
    const isBpjs = (nama: string) => /bpjs|jht|jkk|jkm|bpu|pensiun/i.test(nama);
    const items = masterComponents.filter(
      (c) => c.kategori === "deduction" && !isBpjs(c.nama)
    );
    const seen = new Set(items.map((c) => c.nama.toLowerCase()));
    const extras = ROUTINE_DEDUCTION_SUGGESTIONS.filter((s) => !seen.has(s.toLowerCase())).map(
      (nama) => ({
        nama,
        defaultNominal: 0,
        fromMaster: false,
      })
    );
    return [
      ...items.map((c) => ({
        nama: c.nama,
        defaultNominal: c.calcType === "fixed_monthly" ? c.defaultValue : 0,
        fromMaster: true,
      })),
      ...extras,
    ];
  }, [masterComponents]);

  const syncBpjsFromMaster = () => {
    const jht = masterComponents.find((c) => c.id === "cmp-bpjs-jht" || /jht/i.test(c.nama));
    const kes = masterComponents.find((c) => c.id === "cmp-bpjs-kes" || /kesehatan/i.test(c.nama));
    const jp = masterComponents.find((c) => c.id === "cmp-bpjs-jp" || /pensiun/i.test(c.nama));
    setPolicyDraft((prev) => ({
      ...prev,
      bpjsJhtEnabled: jht ? jht.defaultValue > 0 : prev.bpjsJhtEnabled,
      bpjsJhtPercent: jht ? String(jht.defaultValue) : prev.bpjsJhtPercent,
      bpjsKesEnabled: kes ? kes.defaultValue > 0 : prev.bpjsKesEnabled,
      bpjsKesPercent: kes ? String(kes.defaultValue) : prev.bpjsKesPercent,
      bpjsJpEnabled: jp ? jp.defaultValue > 0 : prev.bpjsJpEnabled,
      bpjsJpPercent: jp ? String(jp.defaultValue) : prev.bpjsJpPercent,
    }));
    showToast("Tarif BPJS disinkronkan dari Master Komponen Gaji.");
  };

  const internalEmps = useMemo(
    () =>
      data.employees
        .filter((e) => e.isInternalStaff && e.status !== "Resign")
        .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" })),
    [data.employees]
  );

  const [search, setSearch] = useState("");
  const [pkgFilter, setPkgFilter] = useState<"all" | "configured" | "unconfigured">("all");
  const [policyOpen, setPolicyOpen] = useState(false);
  const [policyDraft, setPolicyDraft] = useState<PolicyFormDraft>(() => ({
    deductAlpaProrata: activePolicy.deductAlpaProrata,
    monthlyWorkingDays: String(activePolicy.monthlyWorkingDays),
    bpjsJhtEnabled: activePolicy.bpjsJhtEnabled,
    bpjsJhtPercent: String(activePolicy.bpjsJhtPercent),
    bpjsKesEnabled: activePolicy.bpjsKesEnabled,
    bpjsKesPercent: String(activePolicy.bpjsKesPercent),
    bpjsJpEnabled: activePolicy.bpjsJpEnabled,
    bpjsJpPercent: String(activePolicy.bpjsJpPercent),
    routineDeductions: activePolicy.routineDeductions.map((r) => ({
      id: r.id,
      nama: r.nama,
      nominal: String(r.nominal),
      active: r.active,
    })),
  }));

  const [editModal, setEditModal] = useState<SalaryModalDraft | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [bulkModal, setBulkModal] = useState<BulkStaffModalDraft | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const openPolicyEditor = () => {
    if (!policyOpen) {
      setPolicyDraft({
        deductAlpaProrata: activePolicy.deductAlpaProrata,
        monthlyWorkingDays: String(activePolicy.monthlyWorkingDays),
        bpjsJhtEnabled: activePolicy.bpjsJhtEnabled,
        bpjsJhtPercent: String(activePolicy.bpjsJhtPercent),
        bpjsKesEnabled: activePolicy.bpjsKesEnabled,
        bpjsKesPercent: String(activePolicy.bpjsKesPercent),
        bpjsJpEnabled: activePolicy.bpjsJpEnabled,
        bpjsJpPercent: String(activePolicy.bpjsJpPercent),
        routineDeductions: activePolicy.routineDeductions.map((r) => ({
          id: r.id,
          nama: r.nama,
          nominal: String(r.nominal),
          active: r.active,
        })),
      });
    }
    setPolicyOpen((v) => !v);
  };

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    updateStaffDeductionPolicy({
      deductAlpaProrata: policyDraft.deductAlpaProrata,
      monthlyWorkingDays: Math.max(1, Math.min(31, Number(policyDraft.monthlyWorkingDays) || 25)),
      bpjsJhtEnabled: policyDraft.bpjsJhtEnabled,
      bpjsJhtPercent: Math.max(0, Number(policyDraft.bpjsJhtPercent) || 0),
      bpjsKesEnabled: policyDraft.bpjsKesEnabled,
      bpjsKesPercent: Math.max(0, Number(policyDraft.bpjsKesPercent) || 0),
      bpjsJpEnabled: policyDraft.bpjsJpEnabled,
      bpjsJpPercent: Math.max(0, Number(policyDraft.bpjsJpPercent) || 0),
      routineDeductions: policyDraft.routineDeductions
        .map((r) => ({
          id: r.id,
          nama: r.nama.trim(),
          nominal: Math.max(0, Number(r.nominal.replace(/[^\d]/g, "")) || 0),
          active: r.active,
        }))
        .filter((r) => r.nama.length > 0 && r.nominal > 0),
    });
    setPolicyOpen(false);
  };

  const configuredCount = internalEmps.filter(
    (e) => (e.staffSalaryPackage?.monthlyBaseSalary || 0) > 0
  ).length;
  const unconfiguredCount = internalEmps.length - configuredCount;
  const totalFixedPayroll = internalEmps.reduce((sum, e) => {
    const pkg = e.staffSalaryPackage;
    if (!pkg || pkg.monthlyBaseSalary <= 0) return sum;
    const alw = (pkg.allowances || []).reduce((s, a) => s + (a.nominal || 0), 0);
    return sum + pkg.monthlyBaseSalary + alw;
  }, 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return internalEmps.filter((e) => {
      const configured = (e.staffSalaryPackage?.monthlyBaseSalary || 0) > 0;
      if (pkgFilter === "configured" && !configured) return false;
      if (pkgFilter === "unconfigured" && configured) return false;
      if (
        q &&
        !(
          e.nama.toLowerCase().includes(q) ||
          e.nik.includes(q) ||
          (e.jabatan || "").toLowerCase().includes(q) ||
          (e.bagian || "").toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [internalEmps, search, pkgFilter]);

  const pg = usePaged(filtered, 10);

  const validSelectedIds = useMemo(
    () => selectedEmpIds.filter((id) => internalEmps.some((e) => e.id === id)),
    [selectedEmpIds, internalEmps]
  );
  const selectedIdSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((e) => selectedIdSet.has(e.id));

  const toggleSelectEmp = (empId: string) => {
    setSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filtered.map((e) => e.id);
    if (allFilteredSelected) {
      const fSet = new Set(filteredIds);
      setSelectedEmpIds((prev) => prev.filter((id) => !fSet.has(id)));
    } else {
      setSelectedEmpIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const openBulkEditor = () => {
    if (validSelectedIds.length === 0) return;
    setBulkError(null);
    setBulkModal({
      applyBaseSalary: false,
      monthlyBaseSalary: "",
      applyAllowances: false,
      allowanceMode: "add",
      allowances: [],
      applyOvertime: false,
      allowOvertime: false,
      overtimeHourlyRate: "",
      applyBpjs: false,
      enrollBpjs: true,
    });
  };

  const addBulkAllowanceRow = (presetName = "", defaultNominal = 0) => {
    setBulkModal((prev) =>
      prev
        ? {
            ...prev,
            allowances: [
              ...prev.allowances,
              {
                id: `balw-${Date.now()}-${prev.allowances.length}`,
                nama: presetName,
                nominal: defaultNominal > 0 ? String(defaultNominal) : "",
              },
            ],
          }
        : prev
    );
  };

  const handleSaveBulkModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkModal) return;
    setBulkError(null);

    if (
      !bulkModal.applyBaseSalary &&
      !bulkModal.applyAllowances &&
      !bulkModal.applyOvertime &&
      !bulkModal.applyBpjs
    ) {
      setBulkError("Centang minimal satu pengaturan yang ingin diterapkan ke staff terpilih.");
      return;
    }

    const baseNum = Number(bulkModal.monthlyBaseSalary.replace(/[^\d]/g, "")) || 0;
    if (bulkModal.applyBaseSalary && baseNum <= 0) {
      setBulkError("Gaji Pokok Bulanan wajib diisi (> Rp 0).");
      return;
    }

    const otRateNum = bulkModal.allowOvertime
      ? Number(bulkModal.overtimeHourlyRate.replace(/[^\d]/g, "")) || 0
      : 0;
    if (bulkModal.applyOvertime && bulkModal.allowOvertime && otRateNum <= 0) {
      setBulkError("Tarif Lembur per Jam wajib diisi (> Rp 0) jika dipilih Dibayar.");
      return;
    }

    const cleanAllowances: StaffCustomAllowance[] = [];
    if (bulkModal.applyAllowances) {
      for (const row of bulkModal.allowances) {
        const nama = row.nama.trim();
        const nom = Number(row.nominal.replace(/[^\d]/g, "")) || 0;
        if (nama && nom <= 0) {
          setBulkError(`Nominal untuk "${nama}" wajib lebih dari Rp 0 atau hapus barisnya.`);
          return;
        }
        if (!nama && nom > 0) {
          setBulkError("Nama tunjangan wajib diisi jika nominal sudah dimasukkan.");
          return;
        }
        if (nama && nom > 0) {
          cleanAllowances.push({ id: row.id, nama, nominal: nom });
        }
      }
      if (bulkModal.allowanceMode === "add" && cleanAllowances.length === 0) {
        setBulkError("Tambahkan minimal 1 item tunjangan (> Rp 0) atau pilih mode Timpa.");
        return;
      }
    }

    const res = bulkUpdateStaffSalaryPackages(validSelectedIds, {
      monthlyBaseSalary: bulkModal.applyBaseSalary ? baseNum : undefined,
      allowanceMode: bulkModal.applyAllowances ? bulkModal.allowanceMode : "keep",
      allowances: bulkModal.applyAllowances ? cleanAllowances : undefined,
      overtime: bulkModal.applyOvertime
        ? { allowOvertime: bulkModal.allowOvertime, overtimeHourlyRate: otRateNum }
        : undefined,
      enrollBpjs: bulkModal.applyBpjs ? bulkModal.enrollBpjs : undefined,
    });
    if (!res.ok) {
      setBulkError(res.error || "Gagal memperbarui paket gaji secara massal.");
      return;
    }
    setBulkModal(null);
    setSelectedEmpIds([]);
  };

  const openSalaryEditor = (emp: Employee) => {
    const pkg = emp.staffSalaryPackage;
    setEditError(null);
    setEditModal({
      emp,
      monthlyBaseSalary: pkg?.monthlyBaseSalary ? String(pkg.monthlyBaseSalary) : "",
      allowances: (pkg?.allowances || []).map((a) => ({
        id: a.id,
        nama: a.nama,
        nominal: String(a.nominal),
      })),
      allowOvertime: pkg ? pkg.allowOvertime : false,
      overtimeHourlyRate: pkg?.overtimeHourlyRate ? String(pkg.overtimeHourlyRate) : "",
      enrollBpjs: pkg ? isStaffEnrolledBpjs(pkg) : true,
    });
  };

  const addAllowanceRow = (presetName = "", defaultNominal = 0) => {
    setEditModal((prev) =>
      prev
        ? {
            ...prev,
            allowances: [
              ...prev.allowances,
              {
                id: `alw-${Date.now()}-${prev.allowances.length}`,
                nama: presetName,
                nominal: defaultNominal > 0 ? String(defaultNominal) : "",
              },
            ],
          }
        : prev
    );
  };

  const updateAllowanceRow = (id: string, field: "nama" | "nominal", val: string) => {
    setEditModal((prev) =>
      prev
        ? {
            ...prev,
            allowances: prev.allowances.map((a) => (a.id === id ? { ...a, [field]: val } : a)),
          }
        : prev
    );
  };

  const removeAllowanceRow = (id: string) => {
    setEditModal((prev) =>
      prev ? { ...prev, allowances: prev.allowances.filter((a) => a.id !== id) } : prev
    );
  };

  const handleSaveSalaryModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;
    setEditError(null);

    const baseNum = Number(editModal.monthlyBaseSalary.replace(/[^\d]/g, "")) || 0;
    if (baseNum <= 0) {
      setEditError("Gaji Pokok Bulanan wajib diisi (> Rp 0).");
      return;
    }
    const otRateNum = editModal.allowOvertime
      ? Number(editModal.overtimeHourlyRate.replace(/[^\d]/g, "")) || 0
      : 0;
    if (editModal.allowOvertime && otRateNum <= 0) {
      setEditError("Tarif Lembur per Jam wajib diisi (> Rp 0) jika aturan lembur dipilih Dibayar.");
      return;
    }

    const cleanAllowances: StaffCustomAllowance[] = [];
    for (const row of editModal.allowances) {
      const nama = row.nama.trim();
      const nom = Number(row.nominal.replace(/[^\d]/g, "")) || 0;
      if (nama && nom <= 0) {
        setEditError(`Nominal untuk "${nama}" wajib lebih dari Rp 0 atau hapus barisnya.`);
        return;
      }
      if (!nama && nom > 0) {
        setEditError("Nama tunjangan wajib diisi jika nominal sudah dimasukkan.");
        return;
      }
      if (nama && nom > 0) {
        cleanAllowances.push({ id: row.id, nama, nominal: nom });
      }
    }

    const pkg: StaffSalaryPackage = {
      monthlyBaseSalary: baseNum,
      allowances: cleanAllowances,
      allowOvertime: editModal.allowOvertime,
      overtimeHourlyRate: otRateNum,
      enrollBpjs: editModal.enrollBpjs,
    };

    const res = updateStaffSalaryPackage(editModal.emp.id, pkg);
    if (!res.ok) {
      setEditError(res.error || "Gagal menyimpan paket gaji staff.");
      return;
    }
    setEditModal(null);
  };

  const activeBpjsSummary = [
    activePolicy.bpjsJhtEnabled && activePolicy.bpjsJhtPercent > 0
      ? `JHT ${activePolicy.bpjsJhtPercent}%`
      : null,
    activePolicy.bpjsKesEnabled && activePolicy.bpjsKesPercent > 0
      ? `Kes ${activePolicy.bpjsKesPercent}%`
      : null,
    activePolicy.bpjsJpEnabled && activePolicy.bpjsJpPercent > 0
      ? `JP ${activePolicy.bpjsJpPercent}%`
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-4 text-sm">
      {/* KPI Ringkasan Penggajian Staff Internal */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2 sm:px-4 sm:py-3 min-w-0">
          <div className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-slate-500 truncate">
            <span className="sm:hidden">Total Staff</span>
            <span className="hidden sm:inline">Total Staff Internal Aktif</span>
          </div>
          <div className="text-sm sm:text-xl font-bold tabular text-slate-900 mt-0.5 flex flex-wrap items-baseline gap-x-1">
            <span>{internalEmps.length}</span>
            <span className="text-[10.5px] sm:text-xs font-normal text-slate-500">
              <span className="sm:hidden">({configuredCount} siap)</span>
              <span className="hidden sm:inline">
                ({configuredCount} siap payroll{unconfiguredCount > 0 ? `, ${unconfiguredCount} belum diatur` : ""})
              </span>
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2 sm:px-4 sm:py-3 min-w-0">
          <div className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-slate-500 truncate">
            <span className="sm:hidden">Estimasi Gaji/Bln</span>
            <span className="hidden sm:inline">Estimasi Gaji Tetap Bulanan</span>
          </div>
          <div className="text-sm sm:text-xl font-bold tabular text-brand mt-0.5 truncate">
            {fmtRp(totalFixedPayroll)}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 sm:px-4 sm:py-3 flex sm:block items-center justify-between gap-2 min-w-0">
          <div className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-slate-500 shrink-0">
            <span className="sm:hidden">Potongan</span>
            <span className="hidden sm:inline">Kebijakan Potongan Berlaku</span>
          </div>
          <div className="text-[11px] sm:text-xs font-medium text-slate-700 sm:mt-1 flex flex-wrap items-center justify-end sm:justify-start gap-x-1.5 sm:gap-x-2 gap-y-0.5 truncate">
            <span className="whitespace-nowrap">
              Alpa:{" "}
              <strong>
                {activePolicy.deductAlpaProrata ? `÷${activePolicy.monthlyWorkingDays} hr` : "Penuh"}
              </strong>
            </span>
            <span className="text-slate-300">&bull;</span>
            <span className="truncate">
              BPJS: <strong>{activeBpjsSummary || "Nonaktif"}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* PANEL TERPUSAT: KEBIJAKAN POTONGAN STAFF INTERNAL */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <div className="font-semibold text-[13px] sm:text-sm text-slate-900 flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-brand shrink-0" />
              Kebijakan Potongan &amp; Aturan Staff Internal (Terpusat)
            </div>
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span>
                Alpa:{" "}
                <strong className="text-slate-800">
                  {activePolicy.deductAlpaProrata
                    ? `Prorata ÷${activePolicy.monthlyWorkingDays} hr`
                    : "Tidak dipotong"}
                </strong>
              </span>
              <span className="text-slate-300">&bull;</span>
              <span>
                BPJS Kantor: <strong className="text-slate-800">{activeBpjsSummary || "Nonaktif"}</strong>
              </span>
              <span className="text-slate-300">&bull;</span>
              <span>
                Potongan Rutin Seragam:{" "}
                <strong className="text-slate-800">
                  {activePolicy.routineDeductions.filter((r) => r.active && r.nominal > 0).length} item
                </strong>
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={openPolicyEditor}
            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:border-brand hover:text-brand text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
          >
            <Sliders className="w-3.5 h-3.5" />
            {policyOpen ? "Tutup Pengaturan" : "Atur Kebijakan Potongan"}
          </button>
        </div>

        {policyOpen && (
          <form onSubmit={handleSavePolicy} className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-4 text-xs">
            <p className="text-slate-600 leading-relaxed">
              Aturan potongan di sini berlaku otomatis ke seluruh <strong>Staff Internal</strong>. Untuk potongan insidental/bulanan tertentu (Kasbon, Seragam, Claim), gunakan tab <strong>Potongan Gaji</strong>.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Aturan Alpa */}
              <div className="bg-white border border-slate-200 rounded-md p-3 space-y-2.5">
                <div className="font-semibold text-slate-800">1. Aturan Potongan Alpa (Seragam)</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPolicyDraft({ ...policyDraft, deductAlpaProrata: true })}
                    className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                      policyDraft.deductAlpaProrata
                        ? "border-brand bg-brand/5 text-brand font-semibold"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Potong Prorata
                  </button>
                  <button
                    type="button"
                    onClick={() => setPolicyDraft({ ...policyDraft, deductAlpaProrata: false })}
                    className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                      !policyDraft.deductAlpaProrata
                        ? "border-brand bg-brand/5 text-brand font-semibold"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Tetap Penuh
                  </button>
                </div>
                {policyDraft.deductAlpaProrata && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <label className="text-slate-600">Pembagi hari kerja (Gaji Pokok ÷ hari)</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={policyDraft.monthlyWorkingDays}
                      onChange={(e) =>
                        setPolicyDraft({ ...policyDraft, monthlyWorkingDays: e.target.value })
                      }
                      className="w-20 px-2.5 py-1 rounded border border-slate-300 text-right tabular font-semibold"
                    />
                  </div>
                )}
              </div>

              {/* Tarif BPJS */}
              <div className="bg-white border border-slate-200 rounded-md p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-800">2. Tarif BPJS Karyawan (Standar Kantor)</div>
                  <button
                    type="button"
                    onClick={syncBpjsFromMaster}
                    className="text-[11px] font-semibold text-brand hover:underline cursor-pointer shrink-0"
                  >
                    Ikuti Master Komponen
                  </button>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={policyDraft.bpjsJhtEnabled}
                        onChange={(e) =>
                          setPolicyDraft({ ...policyDraft, bpjsJhtEnabled: e.target.checked })
                        }
                        className="accent-brand"
                      />
                      <span>BPJS TK — JHT Karyawan</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={20}
                        disabled={!policyDraft.bpjsJhtEnabled}
                        value={policyDraft.bpjsJhtPercent}
                        onChange={(e) =>
                          setPolicyDraft({ ...policyDraft, bpjsJhtPercent: e.target.value })
                        }
                        className="w-16 px-2 py-1 rounded border border-slate-300 text-right tabular disabled:bg-slate-100"
                      />
                      <span className="text-slate-500">%</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={policyDraft.bpjsKesEnabled}
                        onChange={(e) =>
                          setPolicyDraft({ ...policyDraft, bpjsKesEnabled: e.target.checked })
                        }
                        className="accent-brand"
                      />
                      <span>BPJS Kesehatan Karyawan</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={20}
                        disabled={!policyDraft.bpjsKesEnabled}
                        value={policyDraft.bpjsKesPercent}
                        onChange={(e) =>
                          setPolicyDraft({ ...policyDraft, bpjsKesPercent: e.target.value })
                        }
                        className="w-16 px-2 py-1 rounded border border-slate-300 text-right tabular disabled:bg-slate-100"
                      />
                      <span className="text-slate-500">%</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={policyDraft.bpjsJpEnabled}
                        onChange={(e) =>
                          setPolicyDraft({ ...policyDraft, bpjsJpEnabled: e.target.checked })
                        }
                        className="accent-brand"
                      />
                      <span>BPJS TK — Jaminan Pensiun</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={20}
                        disabled={!policyDraft.bpjsJpEnabled}
                        value={policyDraft.bpjsJpPercent}
                        onChange={(e) =>
                          setPolicyDraft({ ...policyDraft, bpjsJpPercent: e.target.value })
                        }
                        className="w-16 px-2 py-1 rounded border border-slate-300 text-right tabular disabled:bg-slate-100"
                      />
                      <span className="text-slate-500">%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Potongan Rutin Seragam */}
            <div className="bg-white border border-slate-200 rounded-md p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-800">
                    3. Potongan Rutin Seragam Bulanan (Opsional — Berlaku ke Semua Staff)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Contoh: Admin Bank atau Iuran Koperasi tetap yang dipotong rutin dari semua staff internal tiap bulan.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPolicyDraft({
                      ...policyDraft,
                      routineDeductions: [
                        ...policyDraft.routineDeductions,
                        { id: `rd-${Date.now()}`, nama: "", nominal: "", active: true },
                      ],
                    })
                  }
                  className="text-brand font-semibold hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Baris
                </button>
              </div>

              {policyDraft.routineDeductions.length === 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span>Pilih cepat dari Master Komponen / saran:</span>
                  {masterRoutineDeductions.map((sug) => (
                    <button
                      key={sug.nama}
                      type="button"
                      onClick={() =>
                        setPolicyDraft({
                          ...policyDraft,
                          routineDeductions: [
                            ...policyDraft.routineDeductions,
                            {
                              id: `rd-${Date.now()}`,
                              nama: sug.nama,
                              nominal: sug.defaultNominal > 0 ? String(sug.defaultNominal) : "",
                              active: true,
                            },
                          ],
                        })
                      }
                      className={`px-2 py-0.5 rounded border cursor-pointer transition ${
                        sug.fromMaster
                          ? "border-brand/30 bg-brand/5 text-brand font-medium hover:bg-brand/10"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-brand/40 hover:text-brand"
                      }`}
                    >
                      + {sug.nama}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {policyDraft.routineDeductions.map((rd) => (
                    <div key={rd.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={rd.nama}
                        onChange={(e) =>
                          setPolicyDraft({
                            ...policyDraft,
                            routineDeductions: policyDraft.routineDeductions.map((x) =>
                              x.id === rd.id ? { ...x, nama: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Nama potongan rutin"
                        className="col-span-7 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs"
                      />
                      <div className="col-span-4 relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                          Rp
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={rd.nominal}
                          onChange={(e) =>
                            setPolicyDraft({
                              ...policyDraft,
                              routineDeductions: policyDraft.routineDeductions.map((x) =>
                                x.id === rd.id ? { ...x, nominal: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Nominal"
                          className="w-full pl-7 pr-2 py-1.5 rounded border border-slate-300 bg-white text-xs tabular"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPolicyDraft({
                            ...policyDraft,
                            routineDeductions: policyDraft.routineDeductions.filter((x) => x.id !== rd.id),
                          })
                        }
                        className="col-span-1 p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                        title="Hapus potongan rutin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPolicyOpen(false)}
                className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer"
              >
                Simpan Kebijakan Potongan
              </button>
            </div>
          </form>
        )}
      </div>

      {/* DAFTAR PAKET GAJI INDIVIDUAL STAFF INTERNAL */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-brand shrink-0" />
              Paket Gaji Bulanan Tetap — Staff Internal ({filtered.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tetapkan gaji pokok bulanan, tunjangan tetap, lembur, dan kepesertaan BPJS secara individual per Staff Internal.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, NIK, jabatan..."
                className="w-full pl-8 pr-3 py-1.5 rounded-md border border-slate-300 text-xs"
              />
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md text-xs">
              {(
                [
                  { id: "all", label: "Semua" },
                  { id: "configured", label: "Sudah Diatur" },
                  { id: "unconfigured", label: `Belum (${unconfiguredCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPkgFilter(f.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition whitespace-nowrap ${
                    pkgFilter === f.id
                      ? "bg-white text-brand font-semibold shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Baris Pilih Semua & Aksi Massal */}
        {filtered.length > 0 && (
          <div
            className={`px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs transition ${
              validSelectedIds.length > 0 ? "bg-brand/[0.05]" : "bg-slate-50/70"
            }`}
          >
            <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-slate-700">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAllFiltered}
                className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] cursor-pointer"
              />
              <span>
                {allFilteredSelected
                  ? `Semua terpilih (${filtered.length})`
                  : `Pilih Semua (${filtered.length})`}
              </span>
            </label>
            {validSelectedIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-brand/10 text-brand font-semibold tabular">
                  {validSelectedIds.length} dipilih
                </span>
                <button
                  type="button"
                  onClick={openBulkEditor}
                  className="px-3 py-1.5 rounded-md bg-brand text-white hover:bg-brand-hover font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Pencil className="w-3.5 h-3.5" /> Atur Paket Massal ({validSelectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEmpIds([])}
                  className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                >
                  Batal
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">
                Ceklis beberapa atau semua staff untuk menetapkan aturan paket sekaligus
              </span>
            )}
          </div>
        )}

        {pg.rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tidak ada data Staff Internal yang cocok dengan filter ini. Tambahkan Staff Internal baru dari menu <strong>Karyawan</strong>.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {pg.rows.map((emp) => {
                const pkg = emp.staffSalaryPackage;
                const hasPkg = Boolean(pkg && pkg.monthlyBaseSalary > 0);
                const isSelected = selectedIdSet.has(emp.id);
                const alwTotal = (pkg?.allowances || []).reduce((s, a) => s + (a.nominal || 0), 0);
                const sh = data.shifts.find((s) => s.id === emp.defaultShiftId) || data.shifts[0];
                const loc = data.locations.find((l) => l.id === emp.lokasiId);
                return (
                  <div
                    key={emp.id}
                    className={`p-3.5 space-y-2.5 transition ${isSelected ? "bg-brand/[0.03]" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectEmp(emp.id)}
                          aria-label={`Pilih ${emp.nama}`}
                          className="w-4 h-4 mt-0.5 rounded border-slate-300 accent-[#0F2D52] shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{emp.nama}</div>
                          <div className="text-xs text-slate-500 truncate">
                            {emp.jabatan || "Staff Internal"} &middot; {loc?.nama || "-"}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular mt-0.5">
                            Shift: {sh ? `${sh.nama} (${sh.jamMasuk}–${sh.jamPulang})` : "-"} &middot;{" "}
                            {ATTENDANCE_GPS_MODE_LABELS[emp.attendanceGpsMode || "locked"].shortLabel}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openSalaryEditor(emp)}
                        className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition ${
                          hasPkg
                            ? "border-slate-300 bg-white text-slate-700 hover:border-brand hover:text-brand"
                            : "border-brand/40 bg-brand/5 text-brand hover:bg-brand/10"
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {hasPkg ? "Edit Paket" : "Atur Paket"}
                      </button>
                    </div>
                    {hasPkg && pkg ? (
                      <div className="rounded-md bg-slate-50 border border-slate-200/80 p-2.5 text-xs tabular space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Gaji Pokok Bulanan</span>
                          <strong className="text-slate-900">{fmtRp(pkg.monthlyBaseSalary)}</strong>
                        </div>
                        {alwTotal > 0 && (
                          <div className="flex justify-between">
                            <span className="text-slate-500">
                              Tunjangan Tetap ({pkg.allowances.length} item)
                            </span>
                            <span className="text-emerald-700 font-medium">+{fmtRp(alwTotal)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                          <span>
                            {pkg.allowOvertime ? `Lembur ${fmtRp(pkg.overtimeHourlyRate)}/jam` : "Lembur All-in"}
                          </span>
                          <span>{isStaffEnrolledBpjs(pkg) ? "Ikut BPJS Kantor" : "Non-BPJS"}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800 font-medium">
                        Paket gaji bulanan belum diatur — klik &quot;Atur Paket&quot;.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        aria-label="Pilih semua staff"
                        className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3 font-semibold">Staff Internal &amp; Jabatan</th>
                    <th className="py-3 px-4 font-semibold">Shift &amp; GPS</th>
                    <th className="py-3 px-4 font-semibold text-right">Gaji Pokok / Bln</th>
                    <th className="py-3 px-4 font-semibold text-right">Tunjangan Tetap</th>
                    <th className="py-3 px-4 font-semibold">Lembur &amp; BPJS</th>
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pg.rows.map((emp) => {
                    const pkg = emp.staffSalaryPackage;
                    const hasPkg = Boolean(pkg && pkg.monthlyBaseSalary > 0);
                    const isSelected = selectedIdSet.has(emp.id);
                    const alwTotal = (pkg?.allowances || []).reduce((s, a) => s + (a.nominal || 0), 0);
                    const sh = data.shifts.find((s) => s.id === emp.defaultShiftId) || data.shifts[0];
                    const loc = data.locations.find((l) => l.id === emp.lokasiId);
                    return (
                      <tr
                        key={emp.id}
                        className={`transition ${isSelected ? "bg-brand/[0.04]" : "hover:bg-slate-50/70"}`}
                      >
                        <td className="py-3 pl-4 pr-2 align-middle">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectEmp(emp.id)}
                            aria-label={`Pilih ${emp.nama}`}
                            className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span>{emp.nama}</span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand">
                              Internal
                            </span>
                          </div>
                          <div className="text-slate-600 mt-0.5">
                            {emp.jabatan || "Staff Internal"} &bull; {loc?.nama || "-"}
                          </div>
                          <div className="text-[11px] font-mono tabular text-slate-400">NIK {emp.nik}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">
                            {sh ? `${sh.nama} (${sh.jamMasuk}–${sh.jamPulang})` : "-"}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ATTENDANCE_GPS_MODE_LABELS[emp.attendanceGpsMode || "locked"].shortLabel}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right tabular">
                          {hasPkg && pkg ? (
                            <span className="font-bold text-slate-900">{fmtRp(pkg.monthlyBaseSalary)}</span>
                          ) : (
                            <span className="text-amber-700 font-semibold">Belum Diatur</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right tabular">
                          {pkg && alwTotal > 0 ? (
                            <div>
                              <div className="font-semibold text-emerald-700">+{fmtRp(alwTotal)}</div>
                              <div className="text-[10.5px] text-slate-500">
                                {pkg.allowances.length} item tunjangan
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Rp 0</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {hasPkg && pkg ? (
                            <div className="space-y-0.5">
                              <div className="text-slate-700 font-medium">
                                {pkg.allowOvertime
                                  ? `Dibayar ${fmtRp(pkg.overtimeHourlyRate)}/jam`
                                  : "All-in (Rp 0)"}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {isStaffEnrolledBpjs(pkg) ? "Ikut BPJS Kantor" : "Non-BPJS"}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openSalaryEditor(emp)}
                            className={`px-3 py-1.5 rounded-md border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                              hasPkg
                                ? "border-slate-300 bg-white text-slate-700 hover:border-brand hover:text-brand"
                                : "border-brand/40 bg-brand/5 text-brand hover:bg-brand/10"
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            {hasPkg ? "Edit Paket" : "Atur Paket"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <Pager p={pg.pager} />

      {/* MODAL EDITOR PAKET GAJI INDIVIDUAL STAFF INTERNAL */}
      {editModal && (() => {
        const previewBase = Number(editModal.monthlyBaseSalary.replace(/[^\d]/g, "")) || 0;
        const previewAllow = editModal.allowances.reduce(
          (s, a) => s + (a.nama.trim() ? Number(a.nominal.replace(/[^\d]/g, "")) || 0 : 0),
          0
        );
        const previewKotor = previewBase + previewAllow;
        const previewBpjsJht =
          editModal.enrollBpjs && activePolicy.bpjsJhtEnabled
            ? Math.round((previewBase * activePolicy.bpjsJhtPercent) / 100)
            : 0;
        const previewBpjsJp =
          editModal.enrollBpjs && activePolicy.bpjsJpEnabled
            ? Math.round((previewBase * activePolicy.bpjsJpPercent) / 100)
            : 0;
        const previewBpjsKes =
          editModal.enrollBpjs && activePolicy.bpjsKesEnabled
            ? Math.round((previewBase * activePolicy.bpjsKesPercent) / 100)
            : 0;
        const previewBpjsTotal = previewBpjsJht + previewBpjsJp + previewBpjsKes;
        const previewRoutineTotal = activePolicy.routineDeductions
          .filter((r) => r.active && r.nominal > 0)
          .reduce((s, r) => s + r.nominal, 0);
        const previewBersih = Math.max(0, previewKotor - previewBpjsTotal - previewRoutineTotal);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            onClick={(e) => e.target === e.currentTarget && setEditModal(null)}
          >
            <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-xl my-auto max-h-[92vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-base text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
                    Paket Gaji Bulanan — {editModal.emp.nama}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {editModal.emp.jabatan || "Staff Internal"} &middot; NIK {editModal.emp.nik}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditModal(null)}
                  className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveSalaryModal} className="overflow-y-auto p-5 space-y-4 text-sm">
                {editError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2 text-xs flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{editError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Gaji Pokok Bulanan (Rp) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                      Rp
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={editModal.monthlyBaseSalary}
                      onChange={(e) =>
                        setEditModal({ ...editModal, monthlyBaseSalary: e.target.value })
                      }
                      placeholder="Misal: 4500000"
                      className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 bg-white text-sm font-semibold tabular focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                    />
                  </div>
                  {previewBase > 0 && (
                    <div className="text-[11px] text-slate-500 mt-1 tabular">
                      Terbaca: <strong className="text-slate-800">{fmtRp(previewBase)}</strong> / bulan
                    </div>
                  )}
                </div>

                {/* Tunjangan Tetap Bulanan */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-700">
                      Tunjangan Tetap Bulanan{" "}
                      <span className="font-normal text-slate-400">(opsional — kosong = Rp 0)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => addAllowanceRow("")}
                      className="text-[11px] font-semibold text-brand hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Baris
                    </button>
                  </div>

                  {editModal.allowances.length === 0 ? (
                    <div className="border border-dashed border-slate-300 rounded-md p-2.5 bg-slate-50/50 text-[11px] text-slate-500 space-y-2">
                      <div>Pilih dari <strong>Master Komponen Gaji</strong> atau klik Tambah Baris:</div>
                      <div className="flex flex-wrap gap-1.5">
                        {masterEarnings.map((sug) => (
                          <button
                            key={sug.nama}
                            type="button"
                            onClick={() => addAllowanceRow(sug.nama, sug.defaultNominal)}
                            className={`px-2 py-0.5 rounded border cursor-pointer transition ${
                              sug.fromMaster
                                ? "border-brand/30 bg-brand/5 text-brand font-medium hover:bg-brand/10"
                                : "border-slate-200 bg-white text-slate-600 hover:border-brand/40 hover:text-brand"
                            }`}
                          >
                            + {sug.nama}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-slate-500">Dari Master Komponen:</span>
                        {masterEarnings
                          .filter(
                            (sug) =>
                              !editModal.allowances.some(
                                (a) => a.nama.trim().toLowerCase() === sug.nama.toLowerCase()
                              )
                          )
                          .slice(0, 6)
                          .map((sug) => (
                            <button
                              key={sug.nama}
                              type="button"
                              onClick={() => addAllowanceRow(sug.nama, sug.defaultNominal)}
                              className={`px-2 py-0.5 rounded border cursor-pointer transition ${
                                sug.fromMaster
                                  ? "border-brand/30 bg-brand/5 text-brand font-medium hover:bg-brand/10"
                                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-brand/40 hover:text-brand"
                              }`}
                            >
                              + {sug.nama}
                            </button>
                          ))}
                      </div>
                      {editModal.allowances.map((row) => (
                        <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            value={row.nama}
                            onChange={(e) => updateAllowanceRow(row.id, "nama", e.target.value)}
                            placeholder="Nama tunjangan"
                            className="col-span-7 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs"
                          />
                          <div className="col-span-4 relative">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={25000}
                              value={row.nominal}
                              onChange={(e) => updateAllowanceRow(row.id, "nominal", e.target.value)}
                              placeholder="Nominal"
                              className="w-full pl-7 pr-2 py-1.5 rounded border border-slate-300 bg-white text-xs tabular"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeAllowanceRow(row.id)}
                            className="col-span-1 p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                            title="Hapus tunjangan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Lembur & BPJS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
                    <div className="text-xs font-semibold text-slate-800">Aturan Lembur Staff Ini</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditModal({ ...editModal, allowOvertime: false, overtimeHourlyRate: "" })
                        }
                        className={`px-2 py-1.5 rounded border text-[11px] font-medium cursor-pointer transition ${
                          !editModal.allowOvertime
                            ? "border-brand bg-white text-brand font-semibold"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        All-in (Rp 0)
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditModal({ ...editModal, allowOvertime: true })}
                        className={`px-2 py-1.5 rounded border text-[11px] font-medium cursor-pointer transition ${
                          editModal.allowOvertime
                            ? "border-brand bg-white text-brand font-semibold"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        Dibayar / Jam
                      </button>
                    </div>
                    {editModal.allowOvertime && (
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Tarif Lembur / Jam (Rp) <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={editModal.overtimeHourlyRate}
                          onChange={(e) =>
                            setEditModal({ ...editModal, overtimeHourlyRate: e.target.value })
                          }
                          placeholder="Misal: 25000"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs tabular"
                        />
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2 flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">Kepesertaan BPJS Kantor</div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        Tarif BPJS, Alpa prorata, &amp; potongan rutin mengikuti Kebijakan Potongan di atas.
                      </p>
                    </div>
                    <label className="flex items-start gap-2 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={editModal.enrollBpjs}
                        onChange={(e) =>
                          setEditModal({ ...editModal, enrollBpjs: e.target.checked })
                        }
                        className="mt-0.5 accent-brand"
                      />
                      <div>
                        <div className="font-semibold text-slate-800">Ikut BPJS Kantor</div>
                        <div className="text-[11px] text-slate-500 tabular">
                          {activeBpjsSummary
                            ? editModal.enrollBpjs
                              ? `${activeBpjsSummary}${previewBase > 0 ? ` (−${fmtRp(previewBpjsTotal)})` : ""}`
                              : "Tidak dipotong (mis. masa probation)"
                            : "BPJS kantor sedang nonaktif"}
                        </div>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Live Summary */}
                <div className="rounded-md bg-brand/[0.04] border border-brand/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-semibold text-brand">
                      Estimasi Gaji Bulanan (Hadir Penuh)
                    </div>
                    <div className="text-[11px] text-slate-600 tabular">
                      Pokok {fmtRp(previewBase)} + Tunjangan {fmtRp(previewAllow)}
                      {previewBpjsTotal > 0 ? ` − BPJS ${fmtRp(previewBpjsTotal)}` : ""}
                      {previewRoutineTotal > 0 ? ` − Rutin ${fmtRp(previewRoutineTotal)}` : ""}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10.5px] text-slate-500">Estimasi Terima Bersih</div>
                    <div className="text-base font-bold text-slate-900 tabular">{fmtRp(previewBersih)}</div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEditModal(null)}
                    className="px-4 py-2 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-brand text-white hover:bg-brand-hover text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Simpan Paket Gaji
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL ATUR PAKET GAJI MASSAL STAFF INTERNAL */}
      {bulkModal && (() => {
        const selectedEmps = internalEmps.filter((e) => selectedIdSet.has(e.id));
        const previewNames = selectedEmps
          .slice(0, 4)
          .map((e) => e.nama)
          .join(", ");
        const extraCount = Math.max(0, selectedEmps.length - 4);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            onClick={(e) => e.target === e.currentTarget && setBulkModal(null)}
          >
            <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-xl my-auto max-h-[92vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-base text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
                    Atur Paket Massal — {selectedEmps.length} Staff Internal
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {previewNames}
                    {extraCount > 0 ? ` +${extraCount} lainnya` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkModal(null)}
                  className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveBulkModal} className="overflow-y-auto p-5 space-y-3.5 text-xs">
                <div className="rounded-md bg-sky-50 border border-sky-200 px-3 py-2 text-sky-900 leading-relaxed">
                  Centang hanya aturan yang ingin diubah sekaligus. Bagian yang <strong>tidak dicentang</strong> akan tetap mempertahankan paket masing-masing staff.
                </div>

                {bulkError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{bulkError}</span>
                  </div>
                )}

                {/* 1. Gaji Pokok */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkModal.applyBaseSalary}
                      onChange={(e) =>
                        setBulkModal({ ...bulkModal, applyBaseSalary: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#0F2D52]"
                    />
                    <span>1. Tetapkan Gaji Pokok Bulanan Seragam</span>
                  </label>
                  {bulkModal.applyBaseSalary && (
                    <div className="relative pl-6">
                      <span className="absolute left-9 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                        Rp
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={bulkModal.monthlyBaseSalary}
                        onChange={(e) =>
                          setBulkModal({ ...bulkModal, monthlyBaseSalary: e.target.value })
                        }
                        placeholder="Misal: 4500000"
                        className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 bg-white text-sm font-semibold tabular"
                      />
                    </div>
                  )}
                </div>

                {/* 2. Tunjangan Tetap */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkModal.applyAllowances}
                      onChange={(e) =>
                        setBulkModal({ ...bulkModal, applyAllowances: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#0F2D52]"
                    />
                    <span>2. Atur Tunjangan Tetap Bulanan</span>
                  </label>
                  {bulkModal.applyAllowances && (
                    <div className="pl-6 space-y-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBulkModal({ ...bulkModal, allowanceMode: "add" })}
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            bulkModal.allowanceMode === "add"
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Tambahkan / Perbarui
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkModal({ ...bulkModal, allowanceMode: "replace" })}
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            bulkModal.allowanceMode === "replace"
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          Timpa Semua Tunjangan
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-slate-500">Master Komponen:</span>
                        {masterEarnings
                          .filter(
                            (sug) =>
                              !bulkModal.allowances.some(
                                (a) => a.nama.trim().toLowerCase() === sug.nama.toLowerCase()
                              )
                          )
                          .slice(0, 6)
                          .map((sug) => (
                            <button
                              key={sug.nama}
                              type="button"
                              onClick={() => addBulkAllowanceRow(sug.nama, sug.defaultNominal)}
                              className={`px-2 py-0.5 rounded border cursor-pointer transition ${
                                sug.fromMaster
                                  ? "border-brand/30 bg-brand/5 text-brand font-medium hover:bg-brand/10"
                                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-brand/40"
                              }`}
                            >
                              + {sug.nama}
                            </button>
                          ))}
                        <button
                          type="button"
                          onClick={() => addBulkAllowanceRow("")}
                          className="text-brand font-semibold hover:underline inline-flex items-center gap-0.5 cursor-pointer ml-auto"
                        >
                          <Plus className="w-3.5 h-3.5" /> Baris Baru
                        </button>
                      </div>

                      {bulkModal.allowances.length === 0 ? (
                        <div className="text-[11px] text-slate-500 italic">
                          {bulkModal.allowanceMode === "replace"
                            ? "Kosongkan daftar ini untuk menghapus seluruh tunjangan tetap staff terpilih."
                            : "Pilih komponen di atas atau klik Baris Baru untuk menambahkan tunjangan."}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {bulkModal.allowances.map((row) => (
                            <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                              <input
                                type="text"
                                value={row.nama}
                                onChange={(e) =>
                                  setBulkModal({
                                    ...bulkModal,
                                    allowances: bulkModal.allowances.map((a) =>
                                      a.id === row.id ? { ...a, nama: e.target.value } : a
                                    ),
                                  })
                                }
                                placeholder="Nama tunjangan"
                                className="col-span-7 px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs"
                              />
                              <div className="col-span-4 relative">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                                  Rp
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  step={25000}
                                  value={row.nominal}
                                  onChange={(e) =>
                                    setBulkModal({
                                      ...bulkModal,
                                      allowances: bulkModal.allowances.map((a) =>
                                        a.id === row.id ? { ...a, nominal: e.target.value } : a
                                      ),
                                    })
                                  }
                                  placeholder="Nominal"
                                  className="w-full pl-7 pr-2 py-1.5 rounded border border-slate-300 bg-white text-xs tabular"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setBulkModal({
                                    ...bulkModal,
                                    allowances: bulkModal.allowances.filter((a) => a.id !== row.id),
                                  })
                                }
                                className="col-span-1 p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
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
                    <span>3. Ubah Aturan Lembur</span>
                  </label>
                  {bulkModal.applyOvertime && (
                    <div className="pl-6 space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setBulkModal({ ...bulkModal, allowOvertime: false, overtimeHourlyRate: "" })
                          }
                          className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                            !bulkModal.allowOvertime
                              ? "border-brand bg-brand/5 text-brand font-semibold"
                              : "border-slate-200 text-slate-600"
                          }`}
                        >
                          All-in (Rp 0)
                        </button>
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
                      </div>
                      {bulkModal.allowOvertime && (
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={bulkModal.overtimeHourlyRate}
                          onChange={(e) =>
                            setBulkModal({ ...bulkModal, overtimeHourlyRate: e.target.value })
                          }
                          placeholder="Tarif lembur per jam (Rp), misal: 25000"
                          className="w-full px-3 py-1.5 rounded border border-slate-300 bg-white text-xs tabular"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Kepesertaan BPJS */}
                <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkModal.applyBpjs}
                      onChange={(e) =>
                        setBulkModal({ ...bulkModal, applyBpjs: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#0F2D52]"
                    />
                    <span>4. Ubah Kepesertaan BPJS Kantor</span>
                  </label>
                  {bulkModal.applyBpjs && (
                    <div className="pl-6 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBulkModal({ ...bulkModal, enrollBpjs: true })}
                        className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                          bulkModal.enrollBpjs
                            ? "border-brand bg-brand/5 text-brand font-semibold"
                            : "border-slate-200 text-slate-600"
                        }`}
                      >
                        Ikut BPJS Kantor
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkModal({ ...bulkModal, enrollBpjs: false })}
                        className={`px-2.5 py-1.5 rounded border font-medium cursor-pointer transition ${
                          !bulkModal.enrollBpjs
                            ? "border-brand bg-brand/5 text-brand font-semibold"
                            : "border-slate-200 text-slate-600"
                        }`}
                      >
                        Non-BPJS
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setBulkModal(null)}
                    className="px-4 py-2 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-brand text-white hover:bg-brand-hover font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Terapkan ke {selectedEmps.length} Staff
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

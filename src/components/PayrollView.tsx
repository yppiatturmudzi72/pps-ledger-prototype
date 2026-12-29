"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Briefcase,
  Building2,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Lock,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, fmtDateId, fmtMonthId, fmtRp, getPayrollSummary } from "@/lib/seed";
import { downloadExcel } from "@/lib/excel";
import { downloadFullExcelReport } from "@/lib/fullReportExcel";
import { downloadBackupZip, formatBytes } from "@/lib/backupZip";
import {
  getMatchingStructureDeductionLabels,
  getPreviousMonthStr,
  getStructureBpjsInfo,
  isBpjsDeductionName,
  resolveActivePayrollPeriod,
  resolveDeductionPresets,
} from "@/lib/payrollConfig";
import type { DeductionRecord } from "@/lib/types";
import { canViewInternalStaff, getSessionScopedLocationIds } from "@/lib/staffConfig";
import { NumericInput } from "./NumericInput";
import {
  PayrollPeriodsPanel,
  SalaryComponentsPanel,
  SalaryStructuresPanel,
} from "./PayrollConfigPanels";
import { PayrollThrPphPanel } from "./PayrollThrPphPanel";
import { PayrollReportModal } from "./PayrollReportModal";
import { StaffSalaryPayrollPanel } from "./StaffSalaryPayrollPanel";
import { MonthPicker } from "./DateRangePicker";

type PayrollSubTab = "rekap" | "struktur" | "potongan" | "thr" | "pph21" | "komponen" | "periode";

export function PayrollView({ initialTab }: { initialTab?: string }) {
  const {
    data,
    togglePayrollLock,
    recordBackupDownloaded,
    applySelectedDeductions,
    copyRoutineDeductionsFromPrevMonth,
    cleanupDuplicateBpjsDeductions,
    deleteDeduction,
    saveDeductionPreset,
    deleteDeductionPreset,
    setSlipEmpId,
    showToast,
  } = useApp();
  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);
  const [lockBackupBusy, setLockBackupBusy] = useState(false);
  const [fullReportBusy, setFullReportBusy] = useState(false);
  const [payMenuOpen, setPayMenuOpen] = useState(false);
  const [payReportOpen, setPayReportOpen] = useState(false);
  const [payReportMode, setPayReportMode] = useState<"interactive" | "pdf">("interactive");
  const [payDlState, setPayDlState] = useState<"idle" | "downloading" | "done">("idle");
  const payTimersRef = useRef<number[]>([]);
  const session = data.session!;

  useEffect(() => {
    return () => {
      payTimersRef.current.forEach((id) => window.clearTimeout(id));
      payTimersRef.current = [];
    };
  }, []);

  const triggerPayReportDownload = () => {
    if (payDlState !== "idle") return;
    payTimersRef.current.forEach((id) => window.clearTimeout(id));
    payTimersRef.current = [];
    setPayDlState("downloading");
    const t1 = window.setTimeout(() => {
      setPayDlState("done");
      const t2 = window.setTimeout(() => {
        setPayMenuOpen(true);
        setPayDlState("idle");
      }, 550);
      payTimersRef.current.push(t2);
    }, 850);
    payTimersRef.current.push(t1);
  };
  const periods = data.payrollPeriods || [];
  const activePeriod = resolveActivePayrollPeriod(data);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(() => activePeriod?.id || "");
  const currentPeriodObj =
    periods.find((p) => p.id === selectedPeriodId) || activePeriod || null;
  const locked =
    currentPeriodObj
      ? currentPeriodObj.status === "Terkunci" || currentPeriodObj.status === "Dibayar"
      : data.settings.payrollLocked;

  const parseInitialTab = (t?: string): PayrollSubTab =>
    t === "thr_pph21"
      ? "thr"
      : t === "staff_gaji"
      ? "struktur"
      : t === "potongan" || t === "thr" || t === "pph21" || t === "periode" || t === "komponen" || t === "struktur"
      ? t
      : "rekap";

  const [subTab, setSubTab] = useState<PayrollSubTab>(() => parseInitialTab(initialTab));
  const [strukturMode, setStrukturMode] = useState<"unit" | "staff">(() =>
    initialTab === "staff_gaji" ? "staff" : "unit"
  );
  const [locFilter, setLocFilter] = useState("");
  const [staffGroupFilter, setStaffGroupFilter] = useState<"all" | "internal" | "mitra">("all");
  const canSeeInternal = canViewInternalStaff(session);
  const scopedLocIds = getSessionScopedLocationIds(session);

  // Filter tab Potongan Gaji: bulanan, lokasi, perorangan, dan jenis (dari klik kartu ringkasan)
  const [potMonth, setPotMonth] = useState<string>(currentPeriodObj?.periodeBulan || CURRENT_PERIOD);
  const [potLocFilter, setPotLocFilter] = useState<string>("");
  const [potEmpFilter, setPotEmpFilter] = useState<string>("");
  const [potJenisFilter, setPotJenisFilter] = useState<string>("");

  // Preset jenis potongan kustom (persisted di settings.deductionPresets)
  const deductionPresets = useMemo(
    () => resolveDeductionPresets(data.settings.deductionPresets),
    [data.settings.deductionPresets]
  );
  const [addPresetOpen, setAddPresetOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState("");
  const [newPresetNominal, setNewPresetNominal] = useState("");
  const [presetErr, setPresetErr] = useState<string | null>(null);
  const [deleteTargetDed, setDeleteTargetDed] = useState<DeductionRecord | null>(null);
  const potFormRef = useRef<HTMLFormElement | null>(null);

  // State form terpadu (1 kotak untuk 1 orang maupun banyak dengan sistem ceklis)
  const [pickSearch, setPickSearch] = useState("");
  const [pickLoc, setPickLoc] = useState("");
  const [pickGroup, setPickGroup] = useState<"all" | "internal" | "mitra">("all");
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [formJenis, setFormJenis] = useState<string>(() => deductionPresets[0]?.nama || "");
  const [formValueMode, setFormValueMode] = useState<"nominal" | "percent">("nominal");
  const [formNominal, setFormNominal] = useState<string>("");
  const [formKeterangan, setFormKeterangan] = useState<string>("");
  const [formErr, setFormErr] = useState<string | null>(null);
  const [showPotInputInfo, setShowPotInputInfo] = useState(false);
  const [showPotPeriodInfo, setShowPotPeriodInfo] = useState(false);

  useEffect(() => {
    if (initialTab === "thr_pph21") {
      setSubTab("thr");
      return;
    }
    if (initialTab === "staff_gaji") {
      setSubTab("struktur");
      setStrukturMode("staff");
      return;
    }
    if (initialTab === "struktur") {
      setSubTab("struktur");
      setStrukturMode("unit");
      return;
    }
    if (
      initialTab === "rekap" ||
      initialTab === "potongan" ||
      initialTab === "thr" ||
      initialTab === "pph21" ||
      initialTab === "periode" ||
      initialTab === "komponen"
    ) {
      setSubTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (activePeriod?.id && !periods.some((p) => p.id === selectedPeriodId)) {
      setSelectedPeriodId(activePeriod.id);
    }
  }, [activePeriod?.id, periods, selectedPeriodId]);

  // Sinkronkan pilihan ceklis bila filter perorangan dipilih agar langsung praktis untuk koreksi 1 orang
  useEffect(() => {
    if (potEmpFilter) {
      setSelectedEmpIds([potEmpFilter]);
    }
  }, [potEmpFilter]);

  const activeEmployees = useMemo(
    () =>
      data.employees.filter((e) => {
        if (e.status === "Resign") return false;
        if (!canSeeInternal && e.isInternalStaff) return false;
        if (scopedLocIds && !scopedLocIds.includes(e.lokasiId)) return false;
        return true;
      }),
    [data.employees, canSeeInternal, scopedLocIds]
  );

  // --- Data Rekap Payroll ---
  const effectiveLocFilter = currentPeriodObj?.lokasiId || locFilter;
  const locEmps = activeEmployees.filter((e) => !effectiveLocFilter || e.lokasiId === effectiveLocFilter);
  const internalEmpCount = locEmps.filter((e) => e.isInternalStaff).length;
  const mitraEmpCount = locEmps.filter((e) => !e.isInternalStaff).length;
  const emps = locEmps.filter((e) => {
    if (canSeeInternal && staffGroupFilter === "internal") return Boolean(e.isInternalStaff);
    if (canSeeInternal && staffGroupFilter === "mitra") return !e.isInternalStaff;
    return true;
  });
  let totKotor = 0;
  let totLembur = 0;
  let totTunjangan = 0;
  let totThr = 0;
  let totPph21 = 0;
  let totPotNon = 0;
  let totDenda = 0;
  let totKasbon = 0;
  let totBersih = 0;
  let totBersihInternal = 0;
  let totBersihMitra = 0;
  const rows = emps.map((emp) => {
    const sum = getPayrollSummary(
      data,
      emp.id,
      currentPeriodObj?.periodeBulan || CURRENT_PERIOD,
      currentPeriodObj?.id
    );
    const pph21Potong = sum.pph21Method === "gross" ? sum.pph21Nominal || 0 : 0;
    totKotor += sum.gajiKotor;
    totLembur += sum.upahLembur;
    totTunjangan += sum.tunjanganTotal;
    totThr += sum.thrNominal || 0;
    totPph21 += pph21Potong;
    totPotNon += sum.potNonKasbon + sum.dendaTelat + sum.potonganStrukturTotal + (sum.potonganAlpa || 0) + pph21Potong;
    totDenda += sum.dendaTelat;
    totKasbon += sum.potKasbon;
    totBersih += sum.gajiBersih;
    if (emp.isInternalStaff) totBersihInternal += sum.gajiBersih;
    else totBersihMitra += sum.gajiBersih;
    return { emp, sum };
  });

  // --- Data Potongan Gaji (terfilter bulanan + lokasi + perorangan) ---
  const potEmployeesPool = useMemo(
    () => activeEmployees.filter((e) => !potLocFilter || e.lokasiId === potLocFilter),
    [activeEmployees, potLocFilter]
  );

  // Reset filter perorangan bila lokasi berubah dan karyawan tsb tidak di lokasi tersebut
  useEffect(() => {
    if (potEmpFilter && !potEmployeesPool.some((e) => e.id === potEmpFilter)) {
      setPotEmpFilter("");
    }
  }, [potEmpFilter, potEmployeesPool]);

  const filteredPots = useMemo(() => {
    const allowedEmpIds = potEmpFilter
      ? new Set([potEmpFilter])
      : new Set(potEmployeesPool.map((e) => e.id));
    return data.deductions.filter((d) => d.periode === potMonth && allowedEmpIds.has(d.karyawanId));
  }, [data.deductions, potMonth, potEmpFilter, potEmployeesPool]);

  // Ringkasan kategori mengikuti preset custom aktif + entri potongan aktual + Kasbon Koperasi di akhir
  const orderedSummary = useMemo(() => {
    const map = new Map<string, { jenis: string; total: number; count: number; isSystem: boolean; sampleKet: string }>();
    deductionPresets.forEach((p) => {
      const k = p.nama.trim().toLowerCase();
      if (!k || k === "kasbon koperasi") return;
      if (!map.has(k)) {
        map.set(k, {
          jenis: p.nama,
          total: 0,
          count: 0,
          isSystem: false,
          sampleKet: "",
        });
      }
    });

    filteredPots.forEach((p) => {
      const key = p.jenis.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.total += p.nominal;
        existing.count += 1;
        if (!existing.sampleKet && p.keterangan) existing.sampleKet = p.keterangan;
      } else {
        map.set(key, {
          jenis: p.jenis,
          total: p.nominal,
          count: 1,
          isSystem: p.isSystemKasbon,
          sampleKet: p.keterangan || "",
        });
      }
    });

    if (!map.has("kasbon koperasi")) {
      map.set("kasbon koperasi", {
        jenis: "Kasbon Koperasi",
        total: 0,
        count: 0,
        isSystem: true,
        sampleKet: "",
      });
    }

    const presetKeys = deductionPresets
      .map((p) => p.nama.trim().toLowerCase())
      .filter((k) => k && k !== "kasbon koperasi");
    const presetKeySet = new Set(presetKeys);
    const presetItems = presetKeys
      .filter((k, idx) => presetKeys.indexOf(k) === idx && map.has(k))
      .map((k) => map.get(k)!);
    const extraItems = Array.from(map.entries())
      .filter(([k]) => !presetKeySet.has(k) && k !== "kasbon koperasi")
      .map(([, v]) => v);
    const kasbonItem = map.get("kasbon koperasi")!;
    return [...presetItems, ...extraItems, kasbonItem];
  }, [filteredPots, deductionPresets]);

  const totalFilteredPot = useMemo(
    () => filteredPots.reduce((s, d) => s + d.nominal, 0),
    [filteredPots]
  );

  const allInternalCount = useMemo(
    () => activeEmployees.filter((e) => e.isInternalStaff).length,
    [activeEmployees]
  );
  const allMitraCount = activeEmployees.length - allInternalCount;

  // Daftar karyawan untuk ceklis di kotak input terpadu
  const pickCandidates = useMemo(() => {
    const q = pickSearch.trim().toLowerCase();
    return activeEmployees.filter((e) => {
      if (canSeeInternal && pickGroup === "internal" && !e.isInternalStaff) return false;
      if (canSeeInternal && pickGroup === "mitra" && e.isInternalStaff) return false;
      if (pickLoc && e.lokasiId !== pickLoc) return false;
      if (q && !(e.nama.toLowerCase().includes(q) || e.nik.includes(q))) return false;
      return true;
    });
  }, [activeEmployees, canSeeInternal, pickGroup, pickLoc, pickSearch]);

  // Nilai potongan saat ini per karyawan untuk jenis & bulan yang sedang diisi
  const currentJenisMap = useMemo(() => {
    const m = new Map<string, number>();
    const targetJenis = formJenis.trim().toLowerCase();
    if (!targetJenis) return m;
    data.deductions.forEach((d) => {
      if (d.periode === potMonth && d.jenis.toLowerCase() === targetJenis) {
        m.set(d.karyawanId, (m.get(d.karyawanId) || 0) + d.nominal);
      }
    });
    return m;
  }, [data.deductions, potMonth, formJenis]);

  // Peta proteksi anti-dobel BPJS per karyawan (berdasarkan Struktur Gaji aktif masing-masing)
  const structureBpjsMap = useMemo(() => {
    const m = new Map<string, { hasBpjs: boolean; structureName: string; labels: string[] }>();
    activeEmployees.forEach((emp) => {
      m.set(emp.id, getStructureBpjsInfo(data, emp));
    });
    return m;
  }, [activeEmployees, data]);

  const isFormBpjs = isBpjsDeductionName(formJenis);

  // Deteksi peringatan duplikat umum (non-BPJS) terhadap komponen potongan aktif di Struktur Gaji
  const duplicateStructureWarnings = useMemo(() => {
    if (isFormBpjs) return [];
    const clean = formJenis.trim();
    if (clean.length < 3 || selectedEmpIds.length === 0) return [];
    const hits: { empName: string; structureName: string; labels: string[] }[] = [];
    selectedEmpIds.forEach((id) => {
      const emp = activeEmployees.find((e) => e.id === id);
      if (!emp) return;
      const match = getMatchingStructureDeductionLabels(data, emp, clean);
      if (match.labels.length > 0) {
        hits.push({ empName: emp.nama, structureName: match.structureName, labels: match.labels });
      }
    });
    return hits;
  }, [isFormBpjs, formJenis, selectedEmpIds, activeEmployees, data]);

  // Daftar rincian potongan aktif bulan terpilih (terfilter lokasi, perorangan, dan kartu jenis)
  const activeDedRows = useMemo(() => {
    const qJenis = potJenisFilter.trim().toLowerCase();
    const list = qJenis
      ? filteredPots.filter((d) => d.jenis.toLowerCase() === qJenis)
      : filteredPots;
    const empMap = new Map(activeEmployees.map((e) => [e.id, e]));
    return [...list]
      .sort((a, b) => {
        if (a.isSystemKasbon !== b.isSystemKasbon) return a.isSystemKasbon ? 1 : -1;
        const nA = empMap.get(a.karyawanId)?.nama || "";
        const nB = empMap.get(b.karyawanId)?.nama || "";
        return nA.localeCompare(nB, "id") || a.jenis.localeCompare(b.jenis, "id");
      })
      .map((ded) => {
        const emp = empMap.get(ded.karyawanId);
        const locName = emp ? data.locations.find((l) => l.id === emp.lokasiId)?.nama || "-" : "-";
        return { ded, emp, locName };
      });
  }, [filteredPots, potJenisFilter, activeEmployees, data.locations]);

  const dedPg = usePaged(activeDedRows);

  // Deteksi bila ada potongan BPJS manual lama yang menabrak BPJS otomatis Struktur Gaji pada bulan terpilih
  const duplicateBpjsCount = useMemo(() => {
    return data.deductions.filter((d) => {
      if (d.periode !== potMonth || d.isSystemKasbon || !isBpjsDeductionName(d.jenis)) return false;
      return Boolean(structureBpjsMap.get(d.karyawanId)?.hasBpjs);
    }).length;
  }, [data.deductions, potMonth, structureBpjsMap]);

  // Saat user memilih jenis BPJS, otomatis keluarkan karyawan yang sudah punya BPJS otomatis di Struktur Gaji (kecuali untuk hapus record ganda)
  useEffect(() => {
    if (!isFormBpjs) return;
    setSelectedEmpIds((prev) =>
      prev.filter((id) => {
        const hasStruct = structureBpjsMap.get(id)?.hasBpjs;
        const hasExistingManual = (currentJenisMap.get(id) || 0) > 0;
        return !hasStruct || hasExistingManual;
      })
    );
  }, [isFormBpjs, structureBpjsMap, currentJenisMap]);

  const selectableCandidates = useMemo(() => {
    if (!isFormBpjs) return pickCandidates;
    return pickCandidates.filter((e) => !structureBpjsMap.get(e.id)?.hasBpjs);
  }, [isFormBpjs, pickCandidates, structureBpjsMap]);

  const allCandidatesSelected =
    selectableCandidates.length > 0 && selectableCandidates.every((e) => selectedEmpIds.includes(e.id));

  const toggleOneEmp = (empId: string) => {
    setSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const selectAllCandidates = () => {
    const ids = selectableCandidates.map((e) => e.id);
    setSelectedEmpIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const deselectCurrentCandidates = () => {
    const candSet = new Set(selectableCandidates.map((e) => e.id));
    setSelectedEmpIds((prev) => prev.filter((id) => !candSet.has(id)));
  };

  const clearSelected = () => setSelectedEmpIds([]);

  const selectedFilterEmp = potEmpFilter ? activeEmployees.find((e) => e.id === potEmpFilter) : null;

  const handleSaveUnifiedDeduction = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const nom = formNominal === "" ? 0 : Number(formNominal);
    const res = applySelectedDeductions(
      selectedEmpIds,
      potMonth,
      formJenis,
      nom,
      formKeterangan || `Potongan ${fmtMonthId(potMonth)}`,
      formValueMode
    );
    if (!res.ok) {
      setFormErr(res.error || "Gagal menyimpan potongan.");
      return;
    }
    setFormNominal("");
    setFormKeterangan("");
  };

  const handleCopyPrevMonth = () => {
    setFormErr(null);
    const res = copyRoutineDeductionsFromPrevMonth(potMonth, potLocFilter || undefined);
    if (!res.ok && res.error) {
      showToast(res.error);
    }
  };

  const handleAddCustomPreset = () => {
    setPresetErr(null);
    const parsedNom = newPresetNominal.trim() ? Number(newPresetNominal) : undefined;
    const res = saveDeductionPreset({
      nama: newPresetName,
      defaultNominal: parsedNom && Number.isFinite(parsedNom) ? parsedNom : undefined,
    });
    if (!res.ok) {
      setPresetErr(res.error || "Gagal menyimpan jenis potongan.");
      return;
    }
    setFormJenis(newPresetName.trim());
    if (parsedNom && parsedNom > 0 && formValueMode === "nominal") {
      setFormNominal(String(Math.round(parsedNom)));
    }
    setNewPresetName("");
    setNewPresetNominal("");
    setAddPresetOpen(false);
  };

  const handleEditDeductionRow = (ded: DeductionRecord) => {
    if (ded.isSystemKasbon || locked) return;
    setFormErr(null);
    setSelectedEmpIds([ded.karyawanId]);
    setFormJenis(ded.jenis);
    setFormValueMode("nominal");
    setFormNominal(String(ded.nominal));
    setFormKeterangan(ded.keterangan || "");
    potFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const pg = usePaged(rows);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {(
          [
            { id: "rekap", label: "Rekap & Proses Gaji" },
            {
              id: "struktur",
              label: canSeeInternal
                ? "Struktur & Paket Gaji"
                : `Struktur Gaji (${(data.salaryStructures || []).length})`,
            },
            { id: "potongan", label: "Potongan Gaji" },
            { id: "thr", label: "THR" },
            { id: "pph21", label: "PPh 21" },
            { id: "komponen", label: `Komponen Gaji (${(data.salaryComponents || []).length})` },
            { id: "periode", label: `Periode Penggajian (${periods.length})` },
          ] as { id: PayrollSubTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              subTab === t.id
                ? "bg-white text-brand font-semibold shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "thr" && (
        <PayrollThrPphPanel
          mode="thr"
          periodeBulan={currentPeriodObj?.periodeBulan || CURRENT_PERIOD}
          periodId={currentPeriodObj?.id}
        />
      )}

      {subTab === "pph21" && (
        <PayrollThrPphPanel
          mode="pph21"
          periodeBulan={currentPeriodObj?.periodeBulan || CURRENT_PERIOD}
          periodId={currentPeriodObj?.id}
        />
      )}

      {subTab === "periode" && (
        <PayrollPeriodsPanel
          onSelectForRecap={(pid) => {
            setSelectedPeriodId(pid);
            setSubTab("rekap");
          }}
        />
      )}

      {subTab === "komponen" && <SalaryComponentsPanel />}

      {subTab === "struktur" && (
        <div className="space-y-4">
          {canSeeInternal && (
            <div className="bg-white border border-slate-200 rounded-lg p-1.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setStrukturMode("unit")}
                className={`text-left px-2.5 py-2 sm:px-3 sm:py-1.5 rounded-md border transition cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 min-w-0 ${
                  strukturMode === "unit"
                    ? "bg-brand/[0.07] border-brand/40 shadow-2xs"
                    : "bg-slate-50/70 border-transparent hover:bg-slate-100/80"
                }`}
              >
                <div
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded flex items-center justify-center shrink-0 ${
                    strukturMode === "unit" ? "bg-brand text-white" : "bg-slate-200/80 text-slate-600"
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-xs font-semibold truncate ${
                      strukturMode === "unit" ? "text-brand" : "text-slate-800"
                    }`}
                  >
                    <span className="sm:hidden">
                      {data.settings.businessMode === "direct" ? "Struktur Unit" : "Struktur Mitra"} (
                      {(data.salaryStructures || []).length})
                    </span>
                    <span className="hidden sm:inline">
                      {data.settings.businessMode === "direct" ? "Struktur Unit / Lokasi" : "Struktur Lokasi / Mitra"} (
                      {(data.salaryStructures || []).length})
                    </span>
                  </div>
                  <div className="hidden sm:block text-[11px] text-slate-500 leading-tight truncate">
                    Template gaji, tunjangan &amp; potongan seragam per lokasi kerja
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setStrukturMode("staff")}
                className={`text-left px-2.5 py-2 sm:px-3 sm:py-1.5 rounded-md border transition cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 min-w-0 ${
                  strukturMode === "staff"
                    ? "bg-brand/[0.07] border-brand/40 shadow-2xs"
                    : "bg-slate-50/70 border-transparent hover:bg-slate-100/80"
                }`}
              >
                <div
                  className={`w-6 h-6 sm:w-7 sm:h-7 rounded flex items-center justify-center shrink-0 ${
                    strukturMode === "staff" ? "bg-brand text-white" : "bg-slate-200/80 text-slate-600"
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-xs font-semibold truncate ${
                      strukturMode === "staff" ? "text-brand" : "text-slate-800"
                    }`}
                  >
                    <span className="sm:hidden">
                      Paket Staff (
                      {data.employees.filter((e) => e.isInternalStaff && e.status !== "Resign").length})
                    </span>
                    <span className="hidden sm:inline">
                      Paket Staff Internal (
                      {data.employees.filter((e) => e.isInternalStaff && e.status !== "Resign").length})
                    </span>
                  </div>
                  <div className="hidden sm:block text-[11px] text-slate-500 leading-tight truncate">
                    Gaji bulanan individual &amp; kebijakan potongan terpusat kantor
                  </div>
                </div>
              </button>
            </div>
          )}

          {!canSeeInternal || strukturMode === "unit" ? (
            <SalaryStructuresPanel />
          ) : (
            <StaffSalaryPayrollPanel />
          )}
        </div>
      )}

      {subTab === "rekap" && (
        <div className="space-y-3.5">
          {canSeeInternal && internalEmpCount > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 sm:px-4 sm:py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 w-full lg:w-auto">
                {[
                  { id: "all" as const, short: `Semua (${locEmps.length})`, full: `Semua (${locEmps.length})` },
                  { id: "internal" as const, short: `Staff Internal (${internalEmpCount})`, full: `Staff Internal (${internalEmpCount})` },
                  { id: "mitra" as const, short: `Mitra (${mitraEmpCount})`, full: `Karyawan Mitra (${mitraEmpCount})` },
                ].map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setStaffGroupFilter(seg.id)}
                    className={`flex-auto lg:flex-none text-center px-2 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-medium cursor-pointer transition whitespace-nowrap ${
                      staffGroupFilter === seg.id
                        ? "bg-brand text-white"
                        : "bg-slate-100 text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <span className="sm:hidden">{seg.short}</span>
                    <span className="hidden sm:inline">{seg.full}</span>
                  </button>
                ))}
              </div>
              {staffGroupFilter === "all" && (
                <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-md bg-slate-50 border border-slate-200/80 py-1.5 lg:flex lg:items-center lg:bg-transparent lg:border-0 lg:py-0 text-[11px] text-slate-600 tabular">
                  <div className="px-2.5 lg:px-0 lg:pr-3 flex flex-col lg:flex-row lg:items-center lg:gap-1 min-w-0">
                    <span className="text-[10.5px] lg:text-[11px] text-slate-500 lg:text-slate-600 truncate">
                      Staff Internal<span className="hidden lg:inline">:</span>
                    </span>
                    <strong className="text-xs lg:text-[11px] text-brand font-bold truncate">
                      {fmtRp(totBersihInternal)}
                    </strong>
                  </div>
                  <div className="px-2.5 lg:px-0 lg:pl-3 flex flex-col lg:flex-row lg:items-center lg:gap-1 min-w-0">
                    <span className="text-[10.5px] lg:text-[11px] text-slate-500 lg:text-slate-600 truncate">
                      Karyawan Mitra<span className="hidden lg:inline">:</span>
                    </span>
                    <strong className="text-xs lg:text-[11px] text-slate-900 font-bold truncate">
                      {fmtRp(totBersihMitra)}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 text-[13px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:flex xl:items-center gap-2 min-w-0 flex-1">
              {periods.length > 0 && (
                <Select
                  value={currentPeriodObj?.id || ""}
                  onChange={(e) => {
                    setSelectedPeriodId(e.target.value);
                    const picked = periods.find((p) => p.id === e.target.value);
                    if (picked) setPotMonth(picked.periodeBulan);
                  }}
                  className="w-full xl:w-72 rounded-md border border-slate-300 bg-white font-medium text-slate-900"
                >
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nama} ({p.status})
                    </option>
                  ))}
                </Select>
              )}
              <Select
                disabled={Boolean(currentPeriodObj?.lokasiId)}
                value={effectiveLocFilter}
                onChange={(e) => setLocFilter(e.target.value)}
                className="w-full xl:w-64 rounded-md border border-slate-300 bg-white disabled:bg-slate-50"
              >
                <option value="">Semua Perusahaan ({rows.length} org)</option>
                {data.locations.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
              </Select>
              {currentPeriodObj && (
                <span className="sm:col-span-2 xl:col-span-1 text-xs text-slate-500 tabular whitespace-nowrap">
                  Cut-off: {fmtDateId(currentPeriodObj.startDate)} – {fmtDateId(currentPeriodObj.endDate)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={async () => {
                  try {
                    const sorted = [...rows].sort((a, b) => a.emp.bank.localeCompare(b.emp.bank));
                    const periodKode = currentPeriodObj?.kode || CURRENT_PERIOD;
                    await downloadExcel({
                      filename: `payroll_siap_transfer_${periodKode}.xlsx`,
                      sheetName: "Payroll Transfer",
                      title: `Payroll Siap Transfer — ${fmtMonthId(periodKode)}`,
                      subtitle: `${data.settings.companyName}${currentPeriodObj ? ` • Cut-off ${fmtDateId(currentPeriodObj.startDate)} s.d. ${fmtDateId(currentPeriodObj.endDate)}` : ""}`,
                      columns: [
                        { header: "Bank", kind: "text" },
                        { header: "No Rekening", kind: "text" },
                        { header: "Nama", kind: "text" },
                        { header: "NIK", kind: "text" },
                        { header: "Lokasi", kind: "text" },
                        { header: "Struktur Gaji", kind: "text" },
                        { header: "Hadir", kind: "integer" },
                        { header: "Jam", kind: "decimal" },
                        { header: "Jam Lembur", kind: "decimal" },
                        { header: "Upah Pokok", kind: "currency" },
                        { header: "Upah Lembur", kind: "currency" },
                        { header: "Tunjangan Struktur", kind: "currency" },
                        { header: "Gaji Kotor", kind: "currency" },
                        { header: "Denda Telat", kind: "currency" },
                        { header: "Pot. Struktur", kind: "currency" },
                        { header: "Pot. Lain", kind: "currency" },
                        { header: "Kasbon", kind: "currency" },
                        { header: "Gaji Bersih", kind: "currency" },
                      ],
                      rows: sorted.map(({ emp, sum }) => [
                        emp.bank,
                        emp.noRek,
                        emp.nama,
                        emp.nik,
                        data.locations.find((l) => l.id === emp.lokasiId)?.nama || "",
                        sum.structureName || "",
                        sum.hadir,
                        sum.totalJam,
                        sum.totalJamLembur,
                        sum.upahPokok,
                        sum.upahLembur,
                        sum.tunjanganTotal,
                        sum.gajiKotor,
                        sum.dendaTelat,
                        sum.potonganStrukturTotal,
                        sum.potNonKasbon,
                        sum.potKasbon,
                        sum.gajiBersih,
                      ]),
                    });
                    showToast("Export payroll Excel (.xlsx) siap-transfer berhasil diunduh.");
                  } catch {
                    showToast("Gagal membuat file Excel. Coba ulangi.");
                  }
                }}
                className="btn-field gap-1.5 px-3.5 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" /> Export Excel
              </button>
              <button
                type="button"
                disabled={fullReportBusy}
                onClick={async () => {
                  setFullReportBusy(true);
                  try {
                    const periodKode = currentPeriodObj?.kode || CURRENT_PERIOD;
                    const res = await downloadFullExcelReport(data, {
                      periode: periodKode,
                      periodId: currentPeriodObj?.id,
                    });
                    showToast(`Laporan Lengkap Excel (${res.sheetCount} sheet berumus) berhasil diunduh.`);
                  } catch {
                    showToast("Gagal membuat Laporan Lengkap Excel. Coba ulangi.");
                  } finally {
                    setFullReportBusy(false);
                  }
                }}
                className="btn-field gap-1.5 px-3.5 rounded-md border border-slate-300 bg-white font-medium text-slate-800 hover:border-brand hover:text-brand disabled:opacity-55 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                {fullReportBusy ? "Menyusun..." : "Laporan Lengkap"}
              </button>
              <button
                type="button"
                disabled={payDlState !== "idle"}
                onClick={triggerPayReportDownload}
                className={`btn-field gap-1.5 px-3.5 rounded-md font-semibold cursor-pointer whitespace-nowrap transition ${
                  payDlState === "done"
                    ? "bg-emerald-600 text-white"
                    : "bg-brand text-white hover:bg-brand-hover"
                }`}
              >
                {payDlState === "done" ? (
                  <Check className="w-4 h-4 shrink-0 animate-check-pop" />
                ) : (
                  <Download
                    className={`w-4 h-4 shrink-0 ${
                      payDlState === "downloading" ? "animate-download-bob" : ""
                    }`}
                  />
                )}
                <span>
                  {payDlState === "done"
                    ? "Siap Diunduh"
                    : payDlState === "downloading"
                    ? "Menyiapkan..."
                    : "Unduh Laporan"}
                </span>
              </button>
              {!locked ? (
                <button
                  type="button"
                  onClick={() => setLockConfirmOpen(true)}
                  className="btn-field gap-1.5 px-3.5 rounded-md border border-slate-300 bg-white text-slate-800 font-semibold hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" /> Kunci Periode
                </button>
              ) : session.role === "super_admin" ? (
                <button
                  onClick={() => togglePayrollLock(false)}
                  className="btn-field gap-1.5 px-3.5 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer whitespace-nowrap"
                >
                  <Unlock className="w-4 h-4" /> Buka Kunci
                </button>
              ) : (
                <span className="btn-field gap-1.5 px-3 rounded-md bg-red-50 text-red-700 border border-red-200 font-medium whitespace-nowrap">
                  <Lock className="w-4 h-4" /> Terkunci
                </span>
              )}
            </div>
          </div>

          {/* Totals + Cards (< xl so 8-column payroll table never overflows horizontally) */}
          <div className="xl:hidden space-y-2.5 text-sm">
            <div className="bg-slate-900 text-white rounded-lg p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-slate-300">Total Gaji Bersih ({rows.length} org)</div>
                <div className="text-xl sm:text-2xl font-bold tabular mt-0.5">{fmtRp(totBersih)}</div>
              </div>
              <div className="text-right text-xs text-slate-300 tabular shrink-0 space-y-0.5">
                <div>Kotor {fmtRp(totKotor)}</div>
                {totTunjangan > 0 && <div className="text-emerald-300">Tunjangan +{fmtRp(totTunjangan)}</div>}
                {totLembur > 0 && <div className="text-emerald-300">Lembur +{fmtRp(totLembur)}</div>}
                {totThr > 0 && <div className="text-emerald-300">THR +{fmtRp(totThr)}</div>}
                {totPph21 > 0 && <div className="text-amber-300">PPh 21 -{fmtRp(totPph21)}</div>}
                <div>Potongan -{fmtRp(totPotNon + totKasbon)}</div>
              </div>
            </div>
            {pg.rows.map(({ emp, sum }) => {
              const pph21Potong = sum.pph21Method === "gross" ? sum.pph21Nominal || 0 : 0;
              const potNonDanDenda =
                sum.potNonKasbon + sum.dendaTelat + sum.potonganStrukturTotal + (sum.potonganAlpa || 0) + pph21Potong;
              return (
                <div key={emp.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{emp.nama}</span>
                        {emp.isInternalStaff && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                            Staff Internal
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        {emp.jabatan ? `${emp.jabatan} • ` : ""}
                        {data.locations.find((l) => l.id === emp.lokasiId)?.nama} &bull; {sum.hadir} hr
                        {sum.isIndividualStaffPackage ? (
                          (sum.monthlyBaseSalary || 0) > 0 ? (
                            <span className="text-brand font-medium"> · Paket Individual</span>
                          ) : canSeeInternal ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSubTab("struktur");
                                setStrukturMode("staff");
                              }}
                              className="text-amber-700 font-semibold hover:underline cursor-pointer"
                            >
                              {" "}· Atur Paket Gaji →
                            </button>
                          ) : (
                            <span className="text-amber-700 font-semibold"> · Paket Gaji Belum Diatur</span>
                          )
                        ) : sum.salaryType === "monthly_fixed" ? (
                          " · Bulanan Tetap"
                        ) : (
                          ` (${sum.totalJam} j${sum.totalJamLembur > 0 ? ` +${sum.totalJamLembur}j lembur` : ""})`
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs text-slate-500">Gaji Bersih</div>
                      <div className="text-[15px] font-bold tabular text-slate-900">{fmtRp(sum.gajiBersih)}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 tabular text-[13px]">
                    <div>
                      <div className="text-xs text-slate-500">Kotor</div>
                      <div className="text-slate-800">{fmtRp(sum.gajiKotor)}</div>
                      {sum.tunjanganTotal > 0 && (
                        <div className="text-[11px] text-emerald-700">+{fmtRp(sum.tunjanganTotal)} tunj.</div>
                      )}
                      {sum.upahLembur > 0 && (
                        <div className="text-[11px] text-emerald-700">+{fmtRp(sum.upahLembur)} lembur</div>
                      )}
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Potongan</div>
                      <div className="text-slate-700">-{fmtRp(potNonDanDenda)}</div>
                      {sum.potonganStrukturTotal > 0 && (
                        <div className="text-[11px] text-slate-500">Struktur -{fmtRp(sum.potonganStrukturTotal)}</div>
                      )}
                      {sum.dendaTelat > 0 && (
                        <div className="text-[11px] text-amber-800">Denda -{fmtRp(sum.dendaTelat)}</div>
                      )}
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Kasbon</div>
                      <div className={sum.potKasbon > 0 ? "font-semibold text-slate-900" : "text-slate-500"}>
                        {sum.potKasbon > 0 ? `-${fmtRp(sum.potKasbon)}` : "Rp 0"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1.5">
                    <span className="text-xs text-slate-500 tabular">{emp.bank} &bull; {emp.noRek}</span>
                    <button onClick={() => setSlipEmpId(emp.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">
                      <Printer className="w-3.5 h-3.5" /> Slip PDF
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= xl, 8 columns, zero horizontal scroll) */}
          <div className="hidden xl:block bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 text-left">
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Karyawan &amp; Bank</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Lokasi</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Hadir/Jam</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Gaji Kotor</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Potongan</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Kasbon</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Gaji Bersih</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pg.rows.map(({ emp, sum }) => {
                  const potNonDanDenda =
                    sum.potNonKasbon + sum.dendaTelat + sum.potonganStrukturTotal + (sum.potonganAlpa || 0);
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50">
                      <td className="py-3 px-2.5 2xl:px-3.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{emp.nama}</span>
                          {emp.isInternalStaff && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand">
                              Internal
                            </span>
                          )}
                        </div>
                        {emp.jabatan && (
                          <div className="text-[11px] text-slate-600">{emp.jabatan}</div>
                        )}
                        <div className="text-xs text-slate-500 tabular">{emp.bank} &bull; {emp.noRek}</div>
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-slate-700">
                        <div>{data.locations.find((l) => l.id === emp.lokasiId)?.nama}</div>
                        {sum.isIndividualStaffPackage ? (
                          (sum.monthlyBaseSalary || 0) > 0 ? (
                            <div className="text-[11px] font-medium text-brand">
                              Paket Individual ({fmtRp(sum.monthlyBaseSalary || 0)})
                            </div>
                          ) : canSeeInternal ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSubTab("struktur");
                                setStrukturMode("staff");
                              }}
                              className="text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                            >
                              Paket Gaji Belum Diatur — Atur di Struktur &amp; Paket Gaji →
                            </button>
                          ) : (
                            <div className="text-[11px] font-semibold text-amber-700">
                              Paket Gaji Belum Diatur
                            </div>
                          )
                        ) : sum.salaryType === "monthly_fixed" ? (
                          <div className="text-[11px] font-medium text-brand">Bulanan Tetap</div>
                        ) : null}
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-700">
                        <div>{sum.hadir} hr / {sum.totalJam} j</div>
                        {sum.totalJamLembur > 0 && !sum.isAllInOvertime && (
                          <div className="text-[11px] text-emerald-700">+{sum.totalJamLembur}j lembur</div>
                        )}
                        {sum.isAllInOvertime && (
                          <div className="text-[11px] text-slate-400">All-in</div>
                        )}
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-800">
                        <div>{fmtRp(sum.gajiKotor)}</div>
                        {sum.tunjanganTotal > 0 && (
                          <div className="text-[11px] text-emerald-700">+{fmtRp(sum.tunjanganTotal)} tunj.</div>
                        )}
                        {sum.upahLembur > 0 && (
                          <div className="text-[11px] text-emerald-700">+{fmtRp(sum.upahLembur)} lembur</div>
                        )}
                        {(sum.thrNominal || 0) > 0 && (
                          <div className="text-[11px] text-teal-700">+{fmtRp(sum.thrNominal || 0)} THR</div>
                        )}
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-500">
                        <div>- {fmtRp(potNonDanDenda + (sum.pph21Method === "gross" ? sum.pph21Nominal || 0 : 0))}</div>
                        {(sum.potonganAlpa || 0) > 0 && (
                          <div className="text-[11px] text-red-700">Alpa -{fmtRp(sum.potonganAlpa || 0)}</div>
                        )}
                        {sum.potonganStrukturTotal > 0 && (
                          <div className="text-[11px] text-slate-500">BPJS/Str -{fmtRp(sum.potonganStrukturTotal)}</div>
                        )}
                        {(sum.pph21Nominal || 0) > 0 && (
                          <div className="text-[11px] text-slate-600">
                            PPh 21 {sum.pph21Method === "company_borne" ? "(PT)" : `-${fmtRp(sum.pph21Nominal || 0)}`}
                          </div>
                        )}
                        {sum.dendaTelat > 0 && (
                          <div className="text-[11px] text-amber-800">Telat -{fmtRp(sum.dendaTelat)}</div>
                        )}
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap font-medium text-slate-800">{sum.potKasbon > 0 ? `- ${fmtRp(sum.potKasbon)}` : "Rp 0"}</td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap font-bold text-slate-900">{fmtRp(sum.gajiBersih)}</td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right whitespace-nowrap">
                        <button onClick={() => setSlipEmpId(emp.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium hover:bg-slate-100 cursor-pointer">
                          <Printer className="w-3.5 h-3.5" /> PDF
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-300 font-bold text-slate-900">
                  <td colSpan={3} className="py-3 px-2.5 2xl:px-3.5">TOTAL ({rows.length} Karyawan)</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">
                    <div>{fmtRp(totKotor)}</div>
                    {totTunjangan > 0 && <div className="text-[11px] font-medium text-emerald-700">+{fmtRp(totTunjangan)} tunjangan</div>}
                    {totLembur > 0 && <div className="text-[11px] font-medium text-emerald-700">+{fmtRp(totLembur)} lembur</div>}
                    {totThr > 0 && <div className="text-[11px] font-medium text-teal-700">+{fmtRp(totThr)} THR</div>}
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">
                    <div>- {fmtRp(totPotNon)}</div>
                    {totPph21 > 0 && <div className="text-[11px] font-medium text-slate-600">PPh 21 -{fmtRp(totPph21)}</div>}
                    {totDenda > 0 && <div className="text-[11px] font-medium text-amber-800">Denda -{fmtRp(totDenda)}</div>}
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">- {fmtRp(totKasbon)}</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">{fmtRp(totBersih)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <Pager p={pg.pager} />
        </div>
      )}

      {subTab === "potongan" && (
        <div className="space-y-4">
          {locked && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" /> Periode terkunci. Perubahan potongan dinonaktifkan.
            </div>
          )}

          {duplicateBpjsCount > 0 && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-[13px] text-amber-900 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Terdeteksi <strong>{duplicateBpjsCount} potongan BPJS manual</strong> pada karyawan yang sudah mengikuti BPJS otomatis di Struktur Gaji / Kebijakan Staff Internal.
                </span>
              </div>
              {!locked && (
                <button
                  type="button"
                  onClick={() => cleanupDuplicateBpjsDeductions(potMonth)}
                  className="px-3 py-1.5 rounded-md bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer whitespace-nowrap"
                >
                  Bersihkan {duplicateBpjsCount} BPJS Ganda
                </button>
              )}
            </div>
          )}

          {/* KARTU HASIL POTONGAN: KOMPAK DI HP (2+2+1 penuh), DITUKAR KE ATAS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3">
            {orderedSummary.map((info, idx) => {
              const isActiveCard =
                potJenisFilter.trim().toLowerCase() === info.jenis.trim().toLowerCase();
              const isOddLast =
                orderedSummary.length % 2 === 1 && idx === orderedSummary.length - 1;
              return (
                <button
                  key={info.jenis}
                  type="button"
                  onClick={() =>
                    setPotJenisFilter((prev) =>
                      prev.trim().toLowerCase() === info.jenis.trim().toLowerCase()
                        ? ""
                        : info.jenis
                    )
                  }
                  className={`text-left bg-white rounded-lg px-3 py-2.5 sm:p-4 transition cursor-pointer border ${
                    isOddLast ? "col-span-2 sm:col-span-1 flex sm:block items-center justify-between gap-2" : ""
                  } ${
                    isActiveCard
                      ? "border-brand ring-1 ring-brand bg-brand/5"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] sm:text-xs text-slate-600 font-semibold truncate">
                        {info.jenis}
                      </span>
                      {info.isSystem && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold shrink-0">
                          Auto
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] sm:text-xs text-slate-500 tabular mt-0.5 truncate sm:hidden">
                      {selectedFilterEmp
                        ? info.total > 0
                          ? info.sampleKet || "Tercatat"
                          : "Tidak ada"
                        : `${info.count} karyawan`}
                    </div>
                  </div>
                  <div
                    className={`text-sm sm:text-lg font-bold tabular sm:mt-1 shrink-0 ${
                      info.total > 0 ? "text-slate-900" : "text-slate-400"
                    }`}
                  >
                    {fmtRp(info.total)}
                  </div>
                  <div className="hidden sm:block text-xs text-slate-500 tabular mt-0.5 truncate">
                    {selectedFilterEmp
                      ? info.total > 0
                        ? info.sampleKet || "Tercatat"
                        : "Tidak ada potongan"
                      : `${info.count} karyawan`}
                  </div>
                </button>
              );
            })}
          </div>

          {/* BAR FILTER BULANAN, LOKASI & PERORANGAN */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-base tracking-tight text-slate-900">
                  Ringkasan Potongan — {fmtMonthId(potMonth)}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedFilterEmp
                    ? `Menampilkan rincian perorangan: ${selectedFilterEmp.nama} (${data.locations.find((l) => l.id === selectedFilterEmp.lokasiId)?.nama || "-"})`
                    : `Pusat potongan operasional (${potEmployeesPool.length} org): Admin Bank, BPJS non-struktur, Seragam, Claim, & Kasbon Koperasi`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={locked}
                  onClick={handleCopyPrevMonth}
                  title={`Salin Admin Bank & BPJS rutin dari ${fmtMonthId(getPreviousMonthStr(potMonth))}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-brand hover:text-brand disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" /> Salin Rutin {fmtMonthId(getPreviousMonthStr(potMonth))}
                </button>
                {(potMonth !== CURRENT_PERIOD || potLocFilter || potEmpFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPotMonth(CURRENT_PERIOD);
                      setPotLocFilter("");
                      setPotEmpFilter("");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reset
                  </button>
                )}
                <div className="text-right pl-2 border-l border-slate-200">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500 font-medium">Total Potongan</div>
                  <div className="text-base font-bold tabular text-brand">{fmtRp(totalFilteredPot)}</div>
                </div>
              </div>
            </div>

            <div className="compact-controls grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Periode Bulan</label>
                <MonthPicker
                  value={potMonth}
                  onChange={(ym) => {
                    if (ym) setPotMonth(ym);
                  }}
                  ariaLabel="Filter periode bulan potongan"
                  title="Pilih Bulan Potongan"
                  heightClass="h-[38px] sm:h-9"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Filter Lokasi</label>
                <Select
                  value={potLocFilter}
                  onChange={(e) => setPotLocFilter(e.target.value)}
                  aria-label="Filter lokasi potongan"
                  className="w-full border border-slate-300 bg-white"
                >
                  <option value="">Semua Lokasi</option>
                  {data.locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.nama}</option>
                  ))}
                </Select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Filter Perorangan</label>
                <Select
                  value={potEmpFilter}
                  onChange={(e) => setPotEmpFilter(e.target.value)}
                  aria-label="Filter karyawan perorangan"
                  className="w-full border border-slate-300 bg-white"
                >
                  <option value="">Semua Karyawan ({potEmployeesPool.length} org)</option>
                  {potEmployeesPool.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nama} — {data.locations.find((l) => l.id === e.lokasiId)?.kode || ""}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          {/* SATU KOTAK TERPADU: INPUT POTONGAN MASSAL & KOREKSI 1 KARYAWAN (SISTEM CEKLIS) */}
          <form
            ref={potFormRef}
            onSubmit={handleSaveUnifiedDeduction}
            className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm scroll-mt-20"
          >
            <div className="space-y-2 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="font-semibold text-base tracking-tight text-slate-900">
                    Input &amp; Koreksi Potongan Gaji
                  </h3>
                  <button
                    type="button"
                    aria-label="Tampilkan keterangan Input & Koreksi Potongan Gaji"
                    aria-expanded={showPotInputInfo}
                    onClick={() => setShowPotInputInfo((v) => !v)}
                    className="w-6 h-6 rounded-full bg-amber-100 border border-amber-300 text-amber-700 hover:bg-amber-200 flex items-center justify-center shrink-0 cursor-pointer transition"
                    title="Klik untuk melihat keterangan"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 text-brand text-xs font-semibold tabular">
                    Periode: {fmtMonthId(potMonth)}
                  </span>
                  <button
                    type="button"
                    aria-label="Tampilkan keterangan periode potongan"
                    aria-expanded={showPotPeriodInfo}
                    onClick={() => setShowPotPeriodInfo((v) => !v)}
                    className="w-6 h-6 rounded-full bg-amber-100 border border-amber-300 text-amber-700 hover:bg-amber-200 flex items-center justify-center shrink-0 cursor-pointer transition"
                    title="Klik untuk melihat keterangan periode"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showPotInputInfo && (
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 leading-relaxed">
                  Ceklis 1 karyawan untuk koreksi perorangan, atau ceklis banyak karyawan sekaligus untuk potongan massal. Gunakan preset custom atau ketik jenis bebas (mis. APD, Materai, Name Tag).
                </p>
              )}

              {showPotPeriodInfo && (
                <div className="px-3 py-2 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2 leading-relaxed">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Khusus bulan terpilih ({fmtMonthId(potMonth)})</strong> — tidak otomatis terbawa ke bulan depan, dan bersifat <strong>rahasia / tidak tampil di UCC maupun Portal Mitra</strong>. Untuk potongan rutin bulanan tetap, gunakan tab <em>Struktur &amp; Paket Gaji</em> (pilih <em>Struktur Lokasi / Mitra</em> atau <em>Paket Staff Internal</em>).
                  </span>
                </div>
              )}
            </div>

            {formErr && (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">{formErr}</div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* KIRI: DAFTAR CEKLIS KARYAWAN (1 ORANG ATAU BANYAK) */}
              <div className="lg:col-span-6 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[13px] font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-brand" />
                    Pilih Karyawan
                    <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand text-xs font-semibold tabular">
                      {selectedEmpIds.length} dipilih
                    </span>
                  </div>
                  {selectedEmpIds.length > 0 && !allCandidatesSelected && (
                    <button
                      type="button"
                      disabled={locked}
                      onClick={clearSelected}
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs text-slate-500 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>

                {/* Filter kelompok (full-width rapih di HP hingga PC) + tombol Pilih Semua / Batal di bawah */}
                <div className="space-y-2">
                  {canSeeInternal && allInternalCount > 0 && (
                    <div className="grid grid-cols-3 gap-1 w-full p-1 bg-slate-100 rounded-lg text-[11px]">
                      {[
                        { id: "all" as const, label: `Semua (${activeEmployees.length})` },
                        { id: "internal" as const, label: `Staff Internal (${allInternalCount})` },
                        { id: "mitra" as const, label: `Mitra (${allMitraCount})` },
                      ].map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          disabled={locked}
                          onClick={() => setPickGroup(g.id)}
                          className={`w-full text-center px-1.5 sm:px-2.5 py-1.5 rounded-md font-medium transition cursor-pointer disabled:opacity-50 truncate ${
                            pickGroup === g.id
                              ? "bg-brand text-white shadow-2xs font-semibold"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={locked || selectableCandidates.length === 0}
                    onClick={allCandidatesSelected ? deselectCurrentCandidates : selectAllCandidates}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                      allCandidatesSelected
                        ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200/80"
                        : "border-brand/30 bg-brand/5 text-brand hover:bg-brand/10"
                    }`}
                  >
                    {allCandidatesSelected ? (
                      <>
                        <Square className="w-3.5 h-3.5" /> Batal
                      </>
                    ) : (
                      <>
                        <CheckSquare className="w-3.5 h-3.5" /> Pilih Semua ({selectableCandidates.length})
                      </>
                    )}
                  </button>
                </div>

                {/* Filter pencarian & lokasi khusus daftar ceklis */}
                <div className="compact-controls grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      disabled={locked}
                      value={pickSearch}
                      onChange={(e) => setPickSearch(e.target.value)}
                      placeholder="Cari nama / NIK..."
                      className="w-full pl-8 pr-2.5 border border-slate-300 bg-white"
                    />
                  </div>
                  <Select
                    disabled={locked}
                    value={pickLoc}
                    onChange={(e) => setPickLoc(e.target.value)}
                    aria-label="Filter lokasi daftar ceklis"
                    className="w-full border border-slate-300 bg-white"
                  >
                    <option value="">Semua Lokasi</option>
                    {data.locations.map((l) => (
                      <option key={l.id} value={l.id}>{l.nama}</option>
                    ))}
                  </Select>
                </div>

                {isFormBpjs && pickCandidates.some((e) => structureBpjsMap.get(e.id)?.hasBpjs) && (
                  <div className="px-3 py-2 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                    <span>
                      Proteksi anti-dobel aktif: karyawan yang sudah ikut <strong>BPJS Struktur Gaji / Kebijakan Kantor</strong> otomatis dikunci agar tidak terpotong 2×.
                    </span>
                  </div>
                )}

                {/* Daftar Ceklis Karyawan */}
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-64 overflow-y-auto overflow-x-hidden bg-white">
                  {pickCandidates.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Tidak ada karyawan yang sesuai pencarian.
                    </div>
                  ) : (
                    pickCandidates.map((emp) => {
                      const checked = selectedEmpIds.includes(emp.id);
                      const locName = data.locations.find((l) => l.id === emp.lokasiId)?.nama || "-";
                      const curVal = currentJenisMap.get(emp.id) || 0;
                      const bpjsStruct = structureBpjsMap.get(emp.id);
                      const isBlockedBpjs = isFormBpjs && Boolean(bpjsStruct?.hasBpjs) && curVal === 0;
                      return (
                        <label
                          key={emp.id}
                          title={
                            bpjsStruct?.hasBpjs
                              ? `BPJS otomatis dari ${bpjsStruct.structureName}: ${bpjsStruct.labels.join(", ")}`
                              : undefined
                          }
                          className={`flex items-center justify-between gap-2.5 px-3 py-2.5 transition ${
                            isBlockedBpjs
                              ? "bg-slate-50/70 opacity-75 cursor-not-allowed"
                              : checked
                                ? "bg-brand/5 cursor-pointer"
                                : "hover:bg-slate-50 cursor-pointer"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              disabled={locked || isBlockedBpjs}
                              checked={checked}
                              onChange={() => !isBlockedBpjs && toggleOneEmp(emp.id)}
                              className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-medium text-[13px] text-slate-900 truncate">{emp.nama}</span>
                                {emp.isInternalStaff && (
                                  <span className="px-1.5 py-0.5 rounded bg-brand/10 text-brand text-[10px] font-semibold shrink-0">
                                    Internal
                                  </span>
                                )}
                                {isFormBpjs && bpjsStruct?.hasBpjs && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold shrink-0">
                                    {emp.isInternalStaff ? "BPJS Kantor" : "BPJS Struktur"}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {locName}
                                {isFormBpjs && bpjsStruct?.hasBpjs ? ` · ${bpjsStruct.labels.join(", ")}` : ""}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`text-xs font-semibold tabular ${curVal > 0 ? "text-slate-900" : "text-slate-400"}`}>
                              {isBlockedBpjs ? "Otomatis" : fmtRp(curVal)}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[90px]">
                              {isBlockedBpjs
                                ? emp.isInternalStaff
                                  ? "BPJS Kantor"
                                  : "Struktur Gaji"
                                : formJenis.trim() || "Saat ini"}
                            </div>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* KANAN: DETAIL POTONGAN (JENIS, MODE RP/%, NOMINAL, KETERANGAN, SIMPAN) */}
              <div className="lg:col-span-6 space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[13px] font-medium text-slate-700">Jenis Potongan*</label>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        setPresetErr(null);
                        setAddPresetOpen((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Jenis Custom
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {deductionPresets.map((p) => {
                      const active = formJenis.trim().toLowerCase() === p.nama.trim().toLowerCase();
                      return (
                        <div
                          key={p.id}
                          className={`inline-flex items-center rounded-md border text-xs font-medium transition ${
                            active
                              ? "border-brand bg-brand text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => {
                              setFormJenis(p.nama);
                              if (p.defaultNominal && p.defaultNominal > 0 && formValueMode === "nominal") {
                                setFormNominal(String(p.defaultNominal));
                              }
                            }}
                            className="px-2.5 py-1.5 cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1"
                          >
                            <span>{p.nama}</span>
                            {p.defaultNominal && p.defaultNominal > 0 && (
                              <span
                                className={`text-[10px] tabular ${
                                  active ? "text-white/80" : "text-slate-400"
                                }`}
                              >
                                ({fmtRp(p.defaultNominal)})
                              </span>
                            )}
                          </button>
                          {!locked && (
                            <button
                              type="button"
                              aria-label={`Hapus preset ${p.nama}`}
                              title={`Hapus "${p.nama}" dari daftar cepat`}
                              onClick={() => deleteDeductionPreset(p.id)}
                              className={`pr-2 pl-0.5 py-1.5 cursor-pointer transition ${
                                active
                                  ? "text-white/75 hover:text-white"
                                  : "text-slate-400 hover:text-red-600"
                              }`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {deductionPresets.length === 0 && (
                      <span className="text-xs text-slate-400 italic py-1">
                        Belum ada preset cepat — klik &ldquo;+ Jenis Custom&rdquo; atau ketik langsung di bawah.
                      </span>
                    )}
                  </div>

                  {addPresetOpen && !locked && (
                    <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="text-xs font-semibold text-slate-700">
                        Tambah Jenis Potongan Custom ke Daftar Cepat
                      </div>
                      {presetErr && (
                        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                          {presetErr}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newPresetName}
                          onChange={(e) => setNewPresetName(e.target.value)}
                          placeholder="Nama jenis (mis. APD, Materai, Name Tag)"
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                        />
                        <NumericInput
                          value={newPresetNominal}
                          onValueChange={setNewPresetNominal}
                          maxLength={8}
                          formatThousands
                          prefix="Rp"
                          placeholder="Default opsional"
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAddPresetOpen(false);
                            setPresetErr(null);
                          }}
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={handleAddCustomPreset}
                          className="px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                        >
                          Simpan Jenis
                        </button>
                      </div>
                    </div>
                  )}

                  <input
                    type="text"
                    required
                    disabled={locked}
                    value={formJenis}
                    onChange={(e) => setFormJenis(e.target.value)}
                    placeholder="Atau ketik jenis potongan lain (mis. APD / Materai / Name Tag)"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                  />

                  {duplicateStructureWarnings.length > 0 && (
                    <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold">
                          Peringatan potensi dobel dengan Struktur Gaji:
                        </div>
                        <div className="mt-0.5 text-[11px] leading-relaxed">
                          {duplicateStructureWarnings.slice(0, 3).map((w, idx) => (
                            <span key={`${w.empName}-${idx}`} className="block">
                              • <strong>{w.empName}</strong> sudah memiliki komponen{" "}
                              <em>{w.labels.join(", ")}</em> di {w.structureName}.
                            </span>
                          ))}
                          {duplicateStructureWarnings.length > 3 && (
                            <span className="block">
                              • ...dan {duplicateStructureWarnings.length - 3} karyawan lainnya.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-slate-500">
                    Kategori <strong>Kasbon Koperasi</strong> dikunci dan terisi otomatis dari pencairan pinjaman.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[13px] font-medium text-slate-700">
                      {formValueMode === "percent" ? "Tarif Potongan (%)*" : "Nominal Potongan (Rp)*"}
                    </label>
                    <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          setFormValueMode("nominal");
                          setFormNominal("");
                        }}
                        className={`px-2.5 py-1 rounded font-medium cursor-pointer transition ${
                          formValueMode === "nominal"
                            ? "bg-white text-brand shadow-xs font-semibold"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Nominal (Rp)
                      </button>
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          setFormValueMode("percent");
                          setFormNominal("");
                        }}
                        className={`px-2.5 py-1 rounded font-medium cursor-pointer transition ${
                          formValueMode === "percent"
                            ? "bg-white text-brand shadow-xs font-semibold"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Persen (%)
                      </button>
                    </div>
                  </div>
                  {formValueMode === "nominal" ? (
                    <NumericInput
                      value={formNominal}
                      onValueChange={setFormNominal}
                      maxLength={8}
                      formatThousands
                      prefix="Rp"
                      required
                      disabled={locked}
                      placeholder="16.800 (isi 0 untuk hapus)"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                    />
                  ) : (
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        required
                        disabled={locked}
                        value={formNominal}
                        onChange={(e) => setFormNominal(e.target.value)}
                        placeholder="Contoh: 2 (untuk 2% dari Upah Pokok)"
                        className="w-full px-3 pr-9 py-2 rounded-md border border-slate-300 bg-white tabular"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">%</span>
                    </div>
                  )}
                  {formValueMode === "percent" && (
                    <p className="text-[11px] text-slate-500">
                      Otomatis menghitung persentase dari <strong>Upah Pokok</strong> masing-masing karyawan di periode {fmtMonthId(potMonth)}. Isi <strong>0</strong> untuk menghapus.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Keterangan</label>
                  <input
                    type="text"
                    disabled={locked}
                    value={formKeterangan}
                    onChange={(e) => setFormKeterangan(e.target.value)}
                    placeholder={`Potongan ${fmtMonthId(potMonth)} / alasan koreksi...`}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                  />
                </div>

                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="text-xs text-slate-500">
                    {selectedEmpIds.length === 0
                      ? "Belum ada karyawan yang diceklis."
                      : selectedEmpIds.length === 1
                        ? `Target: ${activeEmployees.find((e) => e.id === selectedEmpIds[0])?.nama || "1 karyawan"}`
                        : `Target: ${selectedEmpIds.length} karyawan terpilih`}
                  </div>
                  <button
                    disabled={locked || selectedEmpIds.length === 0}
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    {selectedEmpIds.length === 0
                      ? "Pilih Karyawan Dulu"
                      : Number(formNominal || 0) === 0 && formNominal !== ""
                        ? `Hapus Potongan (${selectedEmpIds.length} Org)`
                        : selectedEmpIds.length === 1
                          ? "Simpan Potongan (1 Org)"
                          : `Terapkan ke ${selectedEmpIds.length} Karyawan`}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* DAFTAR RINCIAN POTONGAN AKTIF BULAN TERPILIH (EDIT & HAPUS LANGSUNG) */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden text-sm">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-semibold text-base tracking-tight text-slate-900">
                  Daftar Rincian Potongan Aktif — {fmtMonthId(potMonth)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menampilkan {activeDedRows.length} entri potongan
                  {potJenisFilter ? ` untuk jenis "${potJenisFilter}"` : ""}. Klik kartu ringkasan di atas untuk memfilter jenis.
                </p>
              </div>
              {potJenisFilter && (
                <button
                  type="button"
                  onClick={() => setPotJenisFilter("")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-brand/30 bg-brand/5 text-brand text-xs font-semibold hover:bg-brand/10 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" /> Reset Filter: {potJenisFilter}
                </button>
              )}
            </div>

            {activeDedRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada potongan tercatat pada periode {fmtMonthId(potMonth)}
                {potJenisFilter ? ` untuk jenis "${potJenisFilter}"` : ""}.
              </div>
            ) : (
              <>
                {/* Mobile cards (< md) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {dedPg.rows.map(({ ded, emp, locName }) => (
                    <div key={ded.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {emp?.nama || ded.karyawanId}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {emp?.nik || "-"} · {locName}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-slate-900 tabular">{fmtRp(ded.nominal)}</div>
                          <div className="text-[11px] font-medium text-brand mt-0.5">
                            {ded.jenis}
                          </div>
                        </div>
                      </div>
                      {ded.keterangan && (
                        <div className="text-xs text-slate-600 bg-slate-50 rounded px-2.5 py-1.5 border border-slate-100">
                          {ded.keterangan}
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        {ded.isSystemKasbon ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-semibold">
                            <Lock className="w-3 h-3" /> Auto Sistem
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Potongan bulan ini</span>
                        )}
                        {!ded.isSystemKasbon && !locked && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleEditDeductionRow(ded)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTargetDed(ded)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-red-50 text-red-700 text-xs font-medium hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Hapus
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3 whitespace-nowrap">Karyawan</th>
                        <th className="px-4 py-3 whitespace-nowrap">Lokasi</th>
                        <th className="px-4 py-3 whitespace-nowrap">Jenis Potongan</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">Nominal</th>
                        <th className="px-4 py-3">Keterangan</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dedPg.rows.map(({ ded, emp, locName }) => (
                        <tr key={ded.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{emp?.nama || ded.karyawanId}</div>
                            <div className="text-xs text-slate-500 tabular">{emp?.nik || "-"}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{locName}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                              {ded.jenis}
                              {ded.isSystemKasbon && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-semibold">
                                  Auto
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular whitespace-nowrap">
                            {fmtRp(ded.nominal)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                            {ded.keterangan || "-"}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {ded.isSystemKasbon ? (
                              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                                <Lock className="w-3.5 h-3.5" /> Sistem
                              </span>
                            ) : locked ? (
                              <span className="text-xs text-slate-400">Terkunci</span>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleEditDeductionRow(ded)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" /> Edit
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus potongan ${ded.jenis}`}
                                  onClick={() => setDeleteTargetDed(ded)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-red-50 text-red-700 text-xs font-medium hover:bg-red-100 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/50">
                  <Pager p={dedPg.pager} compact />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS POTONGAN */}
      {deleteTargetDed && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setDeleteTargetDed(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md overflow-hidden text-sm shadow-xl">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Trash2 className="w-4 h-4 text-red-600 shrink-0" />
                <h3 className="font-semibold text-base text-slate-900 truncate">
                  Hapus Potongan Gaji
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetDed(null)}
                aria-label="Tutup"
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3 text-[13px] text-slate-600 leading-relaxed">
              <p>
                Yakin ingin menghapus potongan{" "}
                <strong className="text-slate-900">{deleteTargetDed.jenis}</strong> sebesar{" "}
                <strong className="text-slate-900 tabular">{fmtRp(deleteTargetDed.nominal)}</strong>{" "}
                untuk{" "}
                <strong className="text-slate-900">
                  {activeEmployees.find((e) => e.id === deleteTargetDed.karyawanId)?.nama ||
                    deleteTargetDed.karyawanId}
                </strong>{" "}
                pada periode <strong className="text-slate-900">{fmtMonthId(deleteTargetDed.periode)}</strong>?
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTargetDed(null)}
                  className="px-4 py-2 rounded-md border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteDeduction(deleteTargetDed.id);
                    setDeleteTargetDed(null);
                  }}
                  className="px-4 py-2 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                >
                  Ya, Hapus
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI KUNCI PERIODE + OPSI BACKUP ZIP OTOMATIS */}
      {lockConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && !lockBackupBusy && setLockConfirmOpen(false)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md overflow-hidden text-sm">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 text-brand shrink-0" />
                <h3 className="font-semibold text-base text-slate-900 truncate">
                  Kunci Periode Payroll
                </h3>
              </div>
              <button
                type="button"
                disabled={lockBackupBusy}
                onClick={() => setLockConfirmOpen(false)}
                aria-label="Tutup"
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 text-[13px] text-slate-600 leading-relaxed">
              <p>
                Mengunci periode <strong className="text-slate-900">{currentPeriodObj?.nama || fmtMonthId(CURRENT_PERIOD)}</strong> akan menonaktifkan perubahan absensi, potongan, dan pengajuan kasbon, lalu menerbitkan <strong className="text-slate-900">Slip Gaji Resmi</strong>.
              </p>
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
                <Archive className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                <span>
                  Disarankan mengunduh <strong className="text-slate-900">Backup ZIP + Laporan Lengkap Excel</strong> sekaligus sebelum mengunci agar perusahaan memiliki arsip tutup buku bulanan yang siap dipulihkan kapan saja.
                </span>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col gap-2">
              <button
                type="button"
                disabled={lockBackupBusy}
                onClick={async () => {
                  setLockBackupBusy(true);
                  try {
                    const periodKode = currentPeriodObj?.kode || CURRENT_PERIOD;
                    const res = await downloadBackupZip(data, {
                      includeExcelReport: true,
                      periode: periodKode,
                      periodId: currentPeriodObj?.id,
                    });
                    recordBackupDownloaded(
                      res.filename,
                      `Arsip tutup periode ${periodKode} (${formatBytes(res.sizeBytes)})`
                    );
                    togglePayrollLock(true);
                    setLockConfirmOpen(false);
                  } catch {
                    showToast("Gagal membuat Backup ZIP sebelum mengunci periode.");
                  } finally {
                    setLockBackupBusy(false);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover disabled:opacity-55 cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                {lockBackupBusy ? "Menyiapkan Backup ZIP & Mengunci..." : "Backup ZIP & Kunci Periode"}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={lockBackupBusy}
                  onClick={() => {
                    togglePayrollLock(true);
                    setLockConfirmOpen(false);
                  }}
                  className="px-3 py-2 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Kunci Tanpa Backup
                </button>
                <button
                  type="button"
                  disabled={lockBackupBusy}
                  onClick={() => setLockConfirmOpen(false)}
                  className="px-3 py-2 rounded-md border border-slate-200 bg-white text-slate-500 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {payMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setPayMenuOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl p-4 sm:p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Pilih Format Laporan Payroll &amp; Gaji
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih tampilan interaktif modern atau dokumen PDF resmi ber-kop surat.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setPayMenuOpen(false)}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setPayMenuOpen(false);
                  setPayReportMode("interactive");
                  setPayReportOpen(true);
                }}
                className="w-full text-left rounded-xl border border-slate-200 hover:border-brand hover:bg-slate-50 p-3.5 flex items-start gap-3 transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-brand text-white flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-bold text-slate-900">
                    Laporan Interaktif Modern
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Grafik komposisi gaji &amp; potongan, distribusi unit, kesiapan transfer, rincian per karyawan &amp; unduh file HTML offline.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPayMenuOpen(false);
                  setPayReportMode("pdf");
                  setPayReportOpen(true);
                }}
                className="w-full text-left rounded-xl border border-slate-200 hover:border-brand hover:bg-slate-50 p-3.5 flex items-start gap-3 transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-brand flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-bold text-slate-900">
                    Laporan PDF Resmi
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Rekapitulasi payroll lengkap per karyawan beserta rekening, total potongan, kesiapan transfer &amp; tanda tangan ber-kop surat.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      <PayrollReportModal
        open={payReportOpen}
        mode={payReportMode}
        onModeChange={setPayReportMode}
        onClose={() => setPayReportOpen(false)}
        data={data}
        rows={rows}
        periodKode={currentPeriodObj?.kode || CURRENT_PERIOD}
        periodLabel={
          currentPeriodObj?.nama ||
          fmtMonthId(currentPeriodObj?.periodeBulan || CURRENT_PERIOD)
        }
        filterLabel={`${
          effectiveLocFilter
            ? data.locations.find((l) => l.id === effectiveLocFilter)?.nama || "Unit Terpilih"
            : "Semua Perusahaan"
        }${
          canSeeInternal && staffGroupFilter !== "all"
            ? staffGroupFilter === "internal"
              ? " • Karyawan Internal"
              : " • Personel Mitra"
            : ""
        }`}
        locked={locked}
        preparedBy={session.name || "HR & Payroll"}
      />
    </div>
  );
}

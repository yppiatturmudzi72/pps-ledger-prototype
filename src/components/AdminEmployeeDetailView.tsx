"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  HeartPulse,
  Image as ImageIcon,
  Layers,
  MapPin,
  Pencil,
  Phone,
  Printer,
  RefreshCw,
  Trash2,
  User,
  Wallet,
  XCircle,
  CreditCard,
  Upload,
  X,
  AlertCircle,
  Navigation,
  ShieldCheck,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { MonthPicker, SingleDatePicker } from "./DateRangePicker";
import { getMissingEmployeeFields } from "@/lib/employeeExcelValidator";
import { CURRENT_PERIOD, TODAY_DATE, fmtDateId, fmtMonthId, fmtRp, getPayrollSummary } from "@/lib/seed";
import type {
  AttendanceGpsMode,
  AttendanceRecord,
  BpjsKesStatus,
  BpjsTkSegment,
  ContractType,
  Employee,
  EmployeeStatus,
  GenderCode,
  PtkpStatus,
  ReligionType,
  ShirtSize,
} from "@/lib/types";
import { ATTENDANCE_GPS_MODE_LABELS } from "@/lib/staffConfig";
import {
  CONTRACT_TYPE_LABELS,
  PTKP_OPTIONS,
  addMonthsToIsoDate,
  getAnnualLeaveBalance,
  getEmployeeContractStatus,
} from "@/lib/hrPayrollExtras";
import {
  BPJS_KES_OPTIONS,
  BPJS_TK_OPTIONS,
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  PTKP_OPTIONS as PTKP_CODE_OPTIONS,
  RELIGION_OPTIONS,
  SHIRT_SIZE_OPTIONS,
  computeAgeYears,
  computeTenureLabel,
  formatBpjsKesLabel,
  formatBpjsTkLabel,
} from "@/lib/employeeMeta";
import {
  formatLatePenaltySummary,
  getShiftsForLocation,
  resolveEmployeeWorkRule,
  resolveLocationDefaultWorkRule,
  resolveWorkRuleForLocation,
} from "@/lib/workRules";
import { formatFileSize, readAndCompressAvatar, readKtpFileAsDataUrl, readPdfAsDataUrl } from "@/lib/imageUtils";
import { AttendanceHistoryPdfModal, AttendancePhotoModal, CvPdfPreviewModal, KtpPreviewModal, StatusBadge } from "./ui";
import { NumericInput } from "./NumericInput";
import Pager, { usePaged } from "./Pager";
import Select from "./Select";

const EDIT_PROFILE_STEPS = [
  { id: 1, title: "Identitas & Kerja" },
  { id: 2, title: "Data Pribadi" },
  { id: 3, title: "Bank & Atribut" },
  { id: 4, title: "BPJS" },
] as const;

const DAYS_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function fmtDayNameId(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? "-" : DAYS_ID[d.getDay()];
}

function DetailRow({ label, value, mono = false }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="rounded-md bg-slate-50 border border-slate-200/75 px-3.5 py-2.5 flex items-start justify-between gap-4">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 shrink-0 pt-0.5 w-[38%] sm:w-[40%]">
        {label}
      </span>
      <span className={`text-[13px] font-medium text-slate-900 text-right break-words min-w-0 flex-1 ${mono ? "tabular" : ""}`}>
        {value || "-"}
      </span>
    </div>
  );
}

export function AdminEmployeeDetailView({
  emp,
  canEdit,
  onBack,
}: {
  emp: Employee;
  canEdit: boolean;
  onBack: () => void;
}) {
  const {
    data,
    resetEmployeePassword,
    setSlipEmpId,
    updateEmployeeWorkConfig,
    updateEmployeeHrProfile,
    updateEmployeePhoto,
    updateEmployeeStatus,
    updateEmployeeCv,
    updateEmployeeKtp,
    navigateTo,
    showToast,
  } = useApp();
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const cvInputRef = useRef<HTMLInputElement | null>(null);
  const ktpInputRef = useRef<HTMLInputElement | null>(null);

  const loc = data.locations.find((l) => l.id === emp.lokasiId) || data.locations[0];
  const locShifts = getShiftsForLocation(data.shifts, loc);
  const companyDefaultRule = resolveLocationDefaultWorkRule(data.workRules, loc);
  const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
  const isCustomRule = Boolean(emp.workRuleId);
  const isInternal = Boolean(emp.isInternalStaff);
  const defaultShift = data.shifts.find((s) => s.id === emp.defaultShiftId) || locShifts[0] || data.shifts[0];
  const shiftChoices = isInternal
    ? data.shifts
    : defaultShift && !locShifts.some((s) => s.id === defaultShift.id)
      ? [defaultShift, ...locShifts]
      : locShifts;
  const paySum = getPayrollSummary(data, emp.id);
  const isMonthlyFixed = isInternal || paySum.salaryType === "monthly_fixed";
  const tenureText = useMemo(
    () => computeTenureLabel(emp.tglJoin, emp.tglKeluar, TODAY_DATE),
    [emp.tglJoin, emp.tglKeluar]
  );
  const ageText = useMemo(() => computeAgeYears(emp.tglLahir, TODAY_DATE), [emp.tglLahir]);

  // 2 main tabs: Detail Karyawan (default) & Riwayat Absen
  const [activeTab, setActiveTab] = useState<"detail" | "absensi">("detail");
  const [selectedMonth, setSelectedMonth] = useState<string>(CURRENT_PERIOD);
  const [statusFilter, setStatusFilter] = useState<"all" | "hadir" | "izin_sakit" | "libur" | "alpa">("all");
  const [photoRec, setPhotoRec] = useState<AttendanceRecord | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfDlState, setPdfDlState] = useState<"idle" | "downloading" | "done">("idle");
  const [pdfDlSource, setPdfDlSource] = useState<"header" | "history" | null>(null);
  const pdfTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      pdfTimersRef.current.forEach((id) => window.clearTimeout(id));
      pdfTimersRef.current = [];
    };
  }, []);

  const triggerPdfDownload = (source: "header" | "history") => {
    if (pdfDlState !== "idle") return;
    pdfTimersRef.current.forEach((id) => window.clearTimeout(id));
    pdfTimersRef.current = [];
    setPdfDlSource(source);
    setPdfDlState("downloading");
    const t1 = window.setTimeout(() => {
      setPdfDlState("done");
      const t2 = window.setTimeout(() => {
        setPdfOpen(true);
        setPdfDlState("idle");
        setPdfDlSource(null);
      }, 550);
      pdfTimersRef.current.push(t2);
    }, 850);
    pdfTimersRef.current.push(t1);
  };
  const [cvPreviewOpen, setCvPreviewOpen] = useState(false);
  const [cvError, setCvError] = useState<string | null>(null);
  const [ktpPreviewOpen, setKtpPreviewOpen] = useState(false);
  const [ktpError, setKtpError] = useState<string | null>(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState<EmployeeStatus>("Nonaktif");
  const [statusReasonInput, setStatusReasonInput] = useState("");

  // Edit full profile wizard modal (4 steps with progress bar)
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editStep, setEditStep] = useState(1);
  const [editErr, setEditErr] = useState<string | null>(null);
  const [epNoId, setEpNoId] = useState(emp.noId || "");
  const [epNik, setEpNik] = useState(emp.nik || "");
  const [epLokasiId, setEpLokasiId] = useState(emp.lokasiId || "");
  const [epNama, setEpNama] = useState(emp.nama);
  const [epBagian, setEpBagian] = useState(emp.bagian || "");
  const [epJabatan, setEpJabatan] = useState(emp.jabatan || "");
  const [epTglJoin, setEpTglJoin] = useState(emp.tglJoin);
  const [epTglKeluar, setEpTglKeluar] = useState(emp.tglKeluar || "");
  const [epStatusReason, setEpStatusReason] = useState(emp.statusReason || "");
  const [epNoKk, setEpNoKk] = useState(emp.noKk);
  const [epNoHp, setEpNoHp] = useState(emp.noHp);
  const [epEmail, setEpEmail] = useState(emp.email || "");
  const [epTempatLahir, setEpTempatLahir] = useState(emp.tempatLahir);
  const [epTglLahir, setEpTglLahir] = useState(emp.tglLahir);
  const [epPendidikan, setEpPendidikan] = useState(emp.pendidikan);
  const [epAgama, setEpAgama] = useState<ReligionType | "">(emp.agama || "");
  const [epGender, setEpGender] = useState<GenderCode | "">(emp.jenisKelamin || "");
  const [epAlamat, setEpAlamat] = useState(emp.alamat);
  const [epIbu, setEpIbu] = useState(emp.ibuKandung);
  const [epPtkp, setEpPtkp] = useState<PtkpStatus>(emp.ptkpStatus || "TK/0");
  const [epBank, setEpBank] = useState(emp.bank || "");
  const [epNoRek, setEpNoRek] = useState(emp.noRek || "");
  const [epNamaRek, setEpNamaRek] = useState(emp.namaRek || "");
  const [epShirtSize, setEpShirtSize] = useState<ShirtSize | "">(emp.ukuranBaju || "");
  const [epSeragam, setEpSeragam] = useState(Boolean(emp.seragamSudah));
  const [epNameTag, setEpNameTag] = useState(Boolean(emp.nameTagSudah));
  const [epBpjsTkSeg, setEpBpjsTkSeg] = useState<BpjsTkSegment>(emp.bpjsTkSegment || "none");
  const [epBpjsTkNo, setEpBpjsTkNo] = useState(emp.bpjsTkNumber || "");
  const [epBpjsKesStat, setEpBpjsKesStat] = useState<BpjsKesStatus>(emp.bpjsKesStatus || "none");
  const [epBpjsKesNo, setEpBpjsKesNo] = useState(emp.bpjsKesNumber || "");

  const missingFields = useMemo(() => getMissingEmployeeFields(emp), [emp]);

  const openEditProfileModal = () => {
    setEditStep(1);
    setEditErr(null);
    setEpNoId(emp.noId || "");
    setEpNik(emp.nik || "");
    setEpLokasiId(emp.lokasiId || "");
    setEpNama(emp.nama);
    setEpBagian(emp.bagian || "");
    setEpJabatan(emp.jabatan || "");
    setEpTglJoin(emp.tglJoin);
    setEpTglKeluar(emp.tglKeluar || "");
    setEpStatusReason(emp.statusReason || "");
    setEpNoKk(emp.noKk);
    setEpNoHp(emp.noHp);
    setEpEmail(emp.email || "");
    setEpTempatLahir(emp.tempatLahir);
    setEpTglLahir(emp.tglLahir);
    setEpPendidikan(emp.pendidikan);
    setEpAgama(emp.agama || "");
    setEpGender(emp.jenisKelamin || "");
    setEpAlamat(emp.alamat);
    setEpIbu(emp.ibuKandung);
    setEpPtkp(emp.ptkpStatus || "TK/0");
    setEpBank(emp.bank || "");
    setEpNoRek(emp.noRek || "");
    setEpNamaRek(emp.namaRek || "");
    setEpShirtSize(emp.ukuranBaju || "");
    setEpSeragam(Boolean(emp.seragamSudah));
    setEpNameTag(Boolean(emp.nameTagSudah));
    setEpBpjsTkSeg(emp.bpjsTkSegment || "none");
    setEpBpjsTkNo(emp.bpjsTkNumber || "");
    setEpBpjsKesStat(emp.bpjsKesStatus || "none");
    setEpBpjsKesNo(emp.bpjsKesNumber || "");
    setEditProfileOpen(true);
  };

  const handleSaveFullProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (editStep < 4) {
      setEditErr(null);
      setEditStep((s) => Math.min(4, s + 1));
      return;
    }
    if (!epNama.trim()) {
      setEditStep(1);
      setEditErr("Nama lengkap wajib diisi.");
      return;
    }
    const cleanNik = epNik.replace(/\D/g, "");
    if (cleanNik.length > 0 && cleanNik.length !== 16) {
      setEditStep(1);
      setEditErr("NIK wajib tepat 16 digit angka (atau kosongkan dulu).");
      return;
    }
    const cleanKk = epNoKk.replace(/\D/g, "");
    if (cleanKk.length > 0 && cleanKk.length !== 16) {
      setEditStep(2);
      setEditErr("No KK wajib tepat 16 digit angka (atau kosongkan dulu).");
      return;
    }
    const cleanHp = epNoHp.replace(/\D/g, "");
    if (cleanHp.length > 0 && (cleanHp.length < 10 || cleanHp.length > 15)) {
      setEditStep(2);
      setEditErr("No HP / WA wajib 10–15 digit angka (atau kosongkan dulu).");
      return;
    }
    if (epNoRek.trim() && epNoRek.trim().length < 6) {
      setEditStep(3);
      setEditErr("Jika diisi, No Rekening minimal 6 digit angka (atau kosongkan).");
      return;
    }
    setEditErr(null);
    const res = updateEmployeeHrProfile(emp.id, {
      noId: epNoId.trim() || undefined,
      nik: cleanNik,
      lokasiId: epLokasiId,
      nama: epNama.trim(),
      bagian: epBagian.trim() || undefined,
      jabatan: epJabatan.trim() || undefined,
      tglJoin: epTglJoin,
      tglKeluar: epTglKeluar || undefined,
      statusReason: epStatusReason.trim() || undefined,
      noKk: cleanKk,
      noHp: cleanHp,
      email: epEmail.trim() || undefined,
      tempatLahir: epTempatLahir.trim(),
      tglLahir: epTglLahir,
      pendidikan: epPendidikan,
      agama: epAgama || "",
      jenisKelamin: epGender || "",
      alamat: epAlamat.trim(),
      ibuKandung: epIbu.trim(),
      ptkpStatus: epPtkp,
      bank: epBank.trim(),
      noRek: epNoRek.trim(),
      namaRek: epNamaRek.trim() || undefined,
      ukuranBaju: epShirtSize || "",
      seragamSudah: epSeragam,
      nameTagSudah: epNameTag,
      bpjsTkSegment: epBpjsTkSeg,
      bpjsTkNumber: epBpjsTkNo.trim() || undefined,
      bpjsKesStatus: epBpjsKesStat,
      bpjsKesNumber: epBpjsKesNo.trim() || undefined,
    });
    if (!res.ok) {
      setEditStep(1);
      setEditErr(res.error || "Gagal menyimpan profil karyawan.");
      return;
    }
    setEditProfileOpen(false);
  };

  // Editable salary structure, work rule, default shift & GPS mode (Staff Internal)
  const [editStructId, setEditStructId] = useState<string>(emp.salaryStructureId || "");
  const [editRuleId, setEditRuleId] = useState<string>(emp.workRuleId || "");
  const [editShiftId, setEditShiftId] = useState<string>(emp.defaultShiftId || defaultShift?.id || "");
  const [editGpsMode, setEditGpsMode] = useState<AttendanceGpsMode>(emp.attendanceGpsMode || "locked");
  const [editAllowedLocIds, setEditAllowedLocIds] = useState<string[]>(
    emp.allowedAttendanceLokasiIds ? [...emp.allowedAttendanceLokasiIds] : []
  );

  // Editable HR Profile: Kontrak, PTKP, Kuota Cuti Tahunan
  const defaultContractType: ContractType = emp.contractType || (emp.isInternalStaff ? "PKWTT" : "PKWT");
  const defaultPtkp: PtkpStatus = emp.ptkpStatus || "TK/0";
  const defaultQuota = emp.annualLeaveQuota ?? (data.settings.defaultAnnualLeaveQuota ?? 12);
  const [editContractType, setEditContractType] = useState<ContractType>(defaultContractType);
  const [editContractNo, setEditContractNo] = useState<string>(emp.contractNumber || "");
  const [editContractStart, setEditContractStart] = useState<string>(emp.contractStartDate || emp.tglJoin);
  const [editContractEnd, setEditContractEnd] = useState<string>(emp.contractEndDate || "");
  const [editPtkp, setEditPtkp] = useState<PtkpStatus>(defaultPtkp);
  const [editLeaveQuota, setEditLeaveQuota] = useState<number>(defaultQuota);

  useEffect(() => {
    setEditStructId(emp.salaryStructureId || "");
    setEditRuleId(emp.workRuleId || "");
    setEditShiftId(emp.defaultShiftId || defaultShift?.id || "");
    setEditGpsMode(emp.attendanceGpsMode || "locked");
    setEditAllowedLocIds(emp.allowedAttendanceLokasiIds ? [...emp.allowedAttendanceLokasiIds] : []);
    setEditContractType(emp.contractType || (emp.isInternalStaff ? "PKWTT" : "PKWT"));
    setEditContractNo(emp.contractNumber || "");
    setEditContractStart(emp.contractStartDate || emp.tglJoin);
    setEditContractEnd(emp.contractEndDate || "");
    setEditPtkp(emp.ptkpStatus || "TK/0");
    setEditLeaveQuota(emp.annualLeaveQuota ?? (data.settings.defaultAnnualLeaveQuota ?? 12));
    setCvError(null);
    setKtpError(null);
  }, [
    emp.id,
    emp.salaryStructureId,
    emp.workRuleId,
    emp.defaultShiftId,
    emp.attendanceGpsMode,
    emp.allowedAttendanceLokasiIds,
    defaultShift?.id,
    emp.contractType,
    emp.contractNumber,
    emp.contractStartDate,
    emp.contractEndDate,
    emp.ptkpStatus,
    emp.annualLeaveQuota,
    emp.isInternalStaff,
    emp.tglJoin,
    data.settings.defaultAnnualLeaveQuota,
  ]);

  const origAllowedKey = (emp.allowedAttendanceLokasiIds || []).slice().sort().join(",");
  const editAllowedKey = editAllowedLocIds.slice().sort().join(",");
  const workConfigDirty = isInternal
    ? editShiftId !== (emp.defaultShiftId || defaultShift?.id || "") ||
      editGpsMode !== (emp.attendanceGpsMode || "locked") ||
      (editGpsMode === "multi" && editAllowedKey !== origAllowedKey)
    : editStructId !== (emp.salaryStructureId || "") ||
      editRuleId !== (emp.workRuleId || "") ||
      editShiftId !== (emp.defaultShiftId || defaultShift?.id || "");

  const hrProfileDirty =
    editContractType !== defaultContractType ||
    editContractNo.trim() !== (emp.contractNumber || "") ||
    editContractStart !== (emp.contractStartDate || emp.tglJoin) ||
    (editContractType !== "PKWTT" && editContractEnd !== (emp.contractEndDate || "")) ||
    editPtkp !== defaultPtkp ||
    editLeaveQuota !== defaultQuota;

  const contractStatus = useMemo(() => getEmployeeContractStatus(emp, TODAY_DATE), [emp]);
  const leaveBalance = useMemo(
    () => getAnnualLeaveBalance(data, emp.id, Number(TODAY_DATE.slice(0, 4))),
    [data, emp.id]
  );

  const handleQuickExtendContract = (months: number) => {
    const baseDate =
      editContractEnd && editContractEnd > TODAY_DATE ? editContractEnd : TODAY_DATE;
    const nextEnd = addMonthsToIsoDate(baseDate, months);
    setEditContractEnd(nextEnd);
    if (editContractType === "PKWTT") setEditContractType("PKWT");
  };

  const activeStructures = (data.salaryStructures || []).filter(
    (s) => s.active && (!s.lokasiId || s.lokasiId === emp.lokasiId)
  );
  const currentStruct =
    activeStructures.find((s) => s.id === emp.salaryStructureId) ||
    activeStructures.find((s) => s.isDefaultForLocation && s.lokasiId === emp.lokasiId) ||
    activeStructures[0];

  // Semua catatan absensi karyawan ini pada bulan terpilih (terbaru di atas)
  const monthRecords = useMemo(() => {
    return data.attendance
      .filter((a) => a.karyawanId === emp.id && a.tanggal.startsWith(selectedMonth))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [data.attendance, emp.id, selectedMonth]);

  const filteredRecords = useMemo(() => {
    return monthRecords.filter((a) => {
      if (statusFilter === "hadir")
        return a.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(a.status);
      if (statusFilter === "izin_sakit") return ["Izin", "Sakit", "Cuti"].includes(a.status);
      if (statusFilter === "libur") return a.status === "Libur";
      if (statusFilter === "alpa") return a.status === "Alpa";
      return true;
    });
  }, [monthRecords, statusFilter]);

  const pg = usePaged(filteredRecords, 10);

  const stats = useMemo(() => {
    let totalJam = 0;
    let totalUpah = 0;
    let totalLemburJam = 0;
    let totalDenda = 0;
    let hariHadir = 0;
    let hariTelat = 0;
    let izin = 0;
    let sakit = 0;
    let cuti = 0;
    let alpa = 0;
    monthRecords.forEach((r) => {
      totalJam += r.durasiJam;
      totalUpah += r.nominalUpah;
      totalLemburJam += r.overtimeHours || 0;
      totalDenda += r.nominalDendaTelat || 0;
      if (r.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(r.status)) hariHadir += 1;
      if ((r.lateMinutes || 0) > 0) hariTelat += 1;
      if (r.status === "Izin") izin += 1;
      if (r.status === "Sakit") sakit += 1;
      if (r.status === "Cuti") cuti += 1;
      if (r.status === "Alpa") alpa += 1;
    });
    return { totalJam, totalUpah, totalLemburJam, totalDenda, hariHadir, hariTelat, izin, sakit, cuti, alpa };
  }, [monthRecords]);

  const initialLetter = (emp.nama.trim()[0] || "K").toUpperCase();

  const copyText = (value: string, label: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value).then(
      () => showToast(`${label} disalin: ${value}`),
      () => showToast(`Gagal menyalin ${label}.`)
    );
  };

  return (
    <div className="space-y-4">
      {/* HEADER BAR NAVIGASI & AKSI — Tetap satu jajar rapi di HP, tablet & PC */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 flex-nowrap">
        <button
          type="button"
          onClick={onBack}
          title="Kembali ke Data Karyawan"
          aria-label="Kembali ke Data Karyawan"
          className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-md border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Kembali ke Data Karyawan</span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={() => triggerPdfDownload("header")}
            disabled={pdfDlState !== "idle"}
            title="Unduh PDF Absensi"
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 sm:h-auto sm:py-2 rounded-md border text-xs sm:text-[13px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition ${
              pdfDlSource === "header" && pdfDlState === "done"
                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {pdfDlSource === "header" && pdfDlState === "done" ? (
              <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0 animate-check-pop" />
            ) : (
              <Download
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand shrink-0 ${
                  pdfDlSource === "header" && pdfDlState === "downloading" ? "animate-download-bob" : ""
                }`}
              />
            )}
            <span>
              PDF<span className="hidden sm:inline"> Absensi</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSlipEmpId(emp.id)}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 sm:h-auto sm:py-2 rounded-md bg-brand text-white text-xs sm:text-[13px] font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Slip Gaji</span>
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={openEditProfileModal}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 sm:h-auto sm:py-2 rounded-md border border-slate-300 bg-white text-xs sm:text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3.5 h-3.5 text-brand shrink-0" />
                <span>Edit<span className="hidden sm:inline"> Profil</span></span>
              </button>
              <button
                type="button"
                onClick={() => resetEmployeePassword(emp.id)}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 sm:h-auto sm:py-2 rounded-md border border-slate-200 bg-white text-xs sm:text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                Reset PW
              </button>
            </>
          )}
        </div>
      </div>

      {/* KARTU HEADER PROFIL (RAPI DI HP, TABLET & DESKTOP) */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-3.5 sm:gap-5">
          {/* Avatar Bulat + Upload Foto */}
          <div className="flex flex-col items-center gap-1 shrink-0">
            <div className="relative w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full">
              {emp.photo ? (
                <img
                  src={emp.photo}
                  alt={`Foto profil ${emp.nama}`}
                  width={96}
                  height={96}
                  className="w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full object-cover border-2 border-slate-200 bg-slate-100"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full bg-brand text-white font-bold text-xl sm:text-2xl lg:text-3xl flex items-center justify-center border-2 border-slate-200">
                  {initialLetter}
                </div>
              )}
              {canEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    title="Upload / ganti foto profil"
                    aria-label="Upload foto profil"
                    className="absolute -bottom-0.5 -right-0.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-brand text-white border-2 border-white flex items-center justify-center hover:bg-brand-hover cursor-pointer shadow-xs"
                  >
                    <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      try {
                        const compressed = await readAndCompressAvatar(file);
                        updateEmployeePhoto(emp.id, compressed);
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : "Gagal mengunggah foto profil.");
                      }
                    }}
                  />
                </>
              )}
            </div>
            {canEdit && emp.photo && (
              <button
                type="button"
                onClick={() => updateEmployeePhoto(emp.id, undefined)}
                className="text-[11px] font-medium text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" /> Hapus
              </button>
            )}
          </div>

          {/* Nama & Toggle Status */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate flex items-center gap-2">
              <span className="truncate">{emp.nama}</span>
              {emp.isInternalStaff && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                  Staff Internal
                </span>
              )}
            </h2>
            {emp.jabatan && (
              <div className="text-xs font-medium text-slate-600 truncate">{emp.jabatan}</div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {canEdit ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={emp.status === "Aktif"}
                  aria-label={emp.status === "Aktif" ? "Nonaktifkan karyawan" : "Aktifkan karyawan"}
                  onClick={() => {
                    if (emp.status === "Aktif") {
                      setTargetStatus("Nonaktif");
                      setStatusReasonInput("");
                    } else {
                      setTargetStatus("Aktif");
                      setStatusReasonInput("");
                    }
                    setStatusModalOpen(true);
                  }}
                  className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full text-xs font-medium border transition cursor-pointer whitespace-nowrap ${
                    emp.status === "Aktif"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                      : emp.status === "Cuti"
                        ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
                        : "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
                  }`}
                >
                  <span
                    className={`relative inline-flex w-7 h-4 rounded-full transition-colors shrink-0 ${
                      emp.status === "Aktif"
                        ? "bg-emerald-500"
                        : emp.status === "Cuti"
                          ? "bg-amber-500"
                          : "bg-slate-400"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow-xs transition-transform ${
                        emp.status === "Aktif" ? "translate-x-3.5" : "translate-x-0.5"
                      }`}
                    />
                  </span>
                  <span>{emp.status}</span>
                </button>
              ) : (
                <StatusBadge status={emp.status} />
              )}
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${
                  isMonthlyFixed
                    ? "bg-brand/10 text-brand border-brand/25"
                    : isCustomRule
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-sky-50 text-sky-800 border-sky-200"
                }`}
              >
                {isMonthlyFixed
                  ? "Gaji Bulanan Tetap"
                  : isCustomRule
                    ? "Skema Khusus"
                    : "Skema Default"}
              </span>
            </div>
            <div className="hidden sm:block text-[11px] text-slate-500 truncate">
              {loc?.nama || "-"} &bull; Bergabung {fmtDateId(emp.tglJoin)}
              {emp.status !== "Aktif" && emp.statusReason ? ` • ${emp.statusReason}` : ""}
            </div>
          </div>
        </div>

        {/* Ringkasan Cepat (lebih kecil & ringan agar tidak menyamai kartu detail lengkap di bawah) */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border tabular ${
              emp.nik
                ? "bg-slate-50 border-slate-200/80"
                : "bg-amber-50 border-amber-200 text-amber-800 font-semibold"
            }`}
          >
            <CreditCard className={`w-3 h-3 shrink-0 ${emp.nik ? "text-slate-400" : "text-amber-600"}`} />
            <span>{emp.nik || "NIK belum diisi"}</span>
            {emp.nik && (
              <button
                type="button"
                onClick={() => copyText(emp.nik, "NIK")}
                aria-label="Salin NIK"
                className="text-slate-400 hover:text-brand cursor-pointer"
              >
                <Copy className="w-3 h-3" />
              </button>
            )}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border tabular ${
              emp.noHp
                ? "bg-slate-50 border-slate-200/80"
                : "bg-amber-50 border-amber-200 text-amber-800 font-semibold"
            }`}
          >
            <Phone className={`w-3 h-3 shrink-0 ${emp.noHp ? "text-slate-400" : "text-amber-600"}`} />
            <span>{emp.noHp || "No HP belum diisi"}</span>
            {emp.noHp && (
              <button
                type="button"
                onClick={() => copyText(emp.noHp, "No HP")}
                aria-label="Salin No HP"
                className="text-slate-400 hover:text-brand cursor-pointer"
              >
                <Copy className="w-3 h-3" />
              </button>
            )}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${
              loc
                ? "bg-slate-50 border-slate-200/80"
                : "bg-amber-50 border-amber-200 text-amber-800 font-semibold"
            }`}
          >
            <MapPin className={`w-3 h-3 shrink-0 ${loc ? "text-brand/70" : "text-amber-600"}`} />
            <span className="truncate max-w-[170px]">{loc?.nama || "Lokasi belum dipilih"}</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-50 border border-slate-200/80 tabular">
            <Wallet className="w-3 h-3 text-slate-400 shrink-0" />
            <span>
              {emp.bank?.trim() || emp.noRek?.trim()
                ? [emp.bank?.trim(), emp.noRek?.trim()].filter(Boolean).join(" ")
                : "Belum ada rekening"}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-50 border border-slate-200/80 tabular">
            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
            <span>{tenureText}</span>
          </span>
          {emp.cvDataUrl && (
            <button
              type="button"
              onClick={() => setCvPreviewOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-brand/5 border border-brand/25 text-brand font-medium hover:bg-brand/10 cursor-pointer"
            >
              <FileText className="w-3 h-3 shrink-0" />
              <span>CV PDF</span>
            </button>
          )}
          {emp.ktpDataUrl && (
            <button
              type="button"
              onClick={() => setKtpPreviewOpen(true)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-brand/5 border border-brand/25 text-brand font-medium hover:bg-brand/10 cursor-pointer"
            >
              <CreditCard className="w-3 h-3 shrink-0" />
              <span>KTP</span>
            </button>
          )}
        </div>

        {missingFields.length > 0 && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-semibold">Data belum lengkap:</span>{" "}
                <span>{missingFields.join(", ")}</span>. Lengkapi secara manual agar data karyawan valid untuk login dan payroll.
              </div>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={openEditProfileModal}
                className="px-3 py-1.5 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                Lengkapi Sekarang
              </button>
            )}
          </div>
        )}
      </section>

      {/* 2 TAB UTAMA: DETAIL KARYAWAN | RIWAYAT ABSEN (gaya segmented tanpa ikon, seragam UCC) */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto w-fit max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab("detail")}
          className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
            activeTab === "detail"
              ? "bg-white text-brand font-semibold shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Detail Karyawan
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("absensi")}
          className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
            activeTab === "absensi"
              ? "bg-white text-brand font-semibold shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <span>Riwayat Absen</span>
          <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 tabular">
            {monthRecords.length}
          </span>
        </button>
      </div>

      {/* TAB 1: DETAIL KARYAWAN (2 KOLOM PRIBADI & PEKERJAAN + RINGKASAN GAJI & KONFIGURASI) */}
      {activeTab === "detail" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Kartu Kiri: Detail Pribadi */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-1">
                <h3 className="font-semibold text-[15px] text-slate-900">Detail Pribadi</h3>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                  Personal
                </span>
              </div>
              <div className="space-y-2">
                <DetailRow label="NIK" value={emp.nik} mono />
                <DetailRow label="No KK" value={emp.noKk} mono />
                <DetailRow label="Nama Lengkap" value={emp.nama} />
                <DetailRow label="Tempat, Tgl Lahir" value={`${emp.tempatLahir}, ${fmtDateId(emp.tglLahir)}`} />
                <DetailRow label="Usia (Otomatis)" value={ageText} mono />
                <DetailRow label="Agama" value={emp.agama || "-"} />
                <DetailRow
                  label="Jenis Kelamin"
                  value={emp.jenisKelamin === "L" ? "Laki-laki (L)" : emp.jenisKelamin === "P" ? "Perempuan (P)" : "-"}
                />
                <DetailRow label="No HP / WA" value={emp.noHp} mono />
                <DetailRow label="Email" value={emp.email || "-"} />
                <DetailRow label="Pendidikan" value={emp.pendidikan} />
                <DetailRow label="Ibu Kandung" value={emp.ibuKandung} />
                <DetailRow label="Status PTKP" value={emp.ptkpStatus || "TK/0"} mono />
                <DetailRow label="Alamat" value={emp.alamat} />
                <div
                  className={`rounded-md border px-3.5 py-2.5 transition ${
                    cvError
                      ? "bg-red-50 border-red-400"
                      : "bg-slate-50 border-slate-200/75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wide shrink-0 w-[38%] sm:w-[40%] ${
                        cvError ? "text-red-700" : "text-slate-500"
                      }`}
                    >
                      Dokumen CV
                    </span>
                    <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1">
                      {emp.cvDataUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setCvPreviewOpen(true)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-brand/30 bg-white text-xs font-semibold text-brand hover:bg-brand/5 cursor-pointer max-w-full"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{emp.cvFileName || "CV.pdf"}</span>
                            <span className="text-[10px] font-normal text-slate-500 tabular shrink-0">
                              ({formatFileSize(emp.cvSize)})
                            </span>
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setCvError(null);
                                updateEmployeeCv(emp.id, undefined);
                              }}
                              aria-label="Hapus CV"
                              title="Hapus CV"
                              className="p-1.5 rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className={`text-xs ${cvError ? "text-red-600 font-medium" : "text-slate-400"}`}>
                            {cvError ? "Gagal upload" : "Belum diunggah"}
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => cvInputRef.current?.click()}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border bg-white text-xs font-medium cursor-pointer transition ${
                                cvError
                                  ? "border-red-300 text-red-700 hover:bg-red-50"
                                  : "border-slate-300 text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              <Upload className={`w-3 h-3 ${cvError ? "text-red-600" : "text-brand"}`} /> Upload PDF
                            </button>
                          )}
                        </div>
                      )}
                      <input
                        ref={cvInputRef}
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          setCvError(null);
                          try {
                            const pdf = await readPdfAsDataUrl(file, 2 * 1024 * 1024);
                            updateEmployeeCv(emp.id, pdf);
                          } catch (err) {
                            const msg = err instanceof Error ? err.message : "Gagal mengunggah CV PDF.";
                            setCvError(msg);
                          }
                        }}
                      />
                    </div>
                  </div>
                  {cvError && (
                    <p
                      role="alert"
                      className="mt-2 pt-2 border-t border-red-200/80 flex items-start gap-1.5 text-[11px] font-medium text-red-700 leading-relaxed"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600" />
                      <span>{cvError}</span>
                    </p>
                  )}
                </div>

                {/* Baris Upload & Pratinjau Foto / Scan KTP */}
                <div
                  className={`rounded-md border px-3.5 py-2.5 transition ${
                    ktpError
                      ? "bg-red-50 border-red-400"
                      : "bg-slate-50 border-slate-200/75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wide shrink-0 w-[38%] sm:w-[40%] ${
                        ktpError ? "text-red-700" : "text-slate-500"
                      }`}
                    >
                      Foto / Scan KTP
                    </span>
                    <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1">
                      {emp.ktpDataUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setKtpPreviewOpen(true)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-brand/30 bg-white text-xs font-semibold text-brand hover:bg-brand/5 cursor-pointer max-w-full"
                          >
                            <CreditCard className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{emp.ktpFileName || "KTP"}</span>
                            <span className="text-[10px] font-normal text-slate-500 tabular shrink-0">
                              ({formatFileSize(emp.ktpSize)})
                            </span>
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setKtpError(null);
                                updateEmployeeKtp(emp.id, undefined);
                              }}
                              aria-label="Hapus KTP"
                              title="Hapus KTP"
                              className="p-1.5 rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className={`text-xs ${ktpError ? "text-red-600 font-medium" : "text-slate-400"}`}>
                            {ktpError ? "Gagal upload" : "Belum diunggah"}
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => ktpInputRef.current?.click()}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border bg-white text-xs font-medium cursor-pointer transition ${
                                ktpError
                                  ? "border-red-300 text-red-700 hover:bg-red-50"
                                  : "border-slate-300 text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              <Upload className={`w-3 h-3 ${ktpError ? "text-red-600" : "text-brand"}`} /> Upload KTP
                            </button>
                          )}
                        </div>
                      )}
                      <input
                        ref={ktpInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          setKtpError(null);
                          try {
                            const ktp = await readKtpFileAsDataUrl(file, 2 * 1024 * 1024);
                            updateEmployeeKtp(emp.id, ktp);
                          } catch (err) {
                            const msg = err instanceof Error ? err.message : "Gagal mengunggah dokumen KTP.";
                            setKtpError(msg);
                          }
                        }}
                      />
                    </div>
                  </div>
                  {ktpError && (
                    <p
                      role="alert"
                      className="mt-2 pt-2 border-t border-red-200/80 flex items-start gap-1.5 text-[11px] font-medium text-red-700 leading-relaxed"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600" />
                      <span>{ktpError}</span>
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Kartu Kanan: Detail Pekerjaan & Upah */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-1">
                <h3 className="font-semibold text-[15px] text-slate-900">Detail Pekerjaan &amp; Upah</h3>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                  Pekerjaan
                </span>
              </div>
              <div className="space-y-2">
                <DetailRow label="No. ID" value={emp.noId || "-"} mono />
                <DetailRow label="Perusahaan" value={data.settings.companyName} />
                <DetailRow label="Lokasi Unit" value={loc?.nama || "-"} />
                <DetailRow label="Bagian / Divisi" value={emp.bagian || "-"} />
                <DetailRow label="Jabatan" value={emp.jabatan || "-"} />
                <DetailRow label="Status" value={emp.status} />
                {emp.tglKeluar && <DetailRow label="Tgl Keluar (OFF)" value={fmtDateId(emp.tglKeluar)} mono />}
                {emp.status !== "Aktif" && emp.statusReason && (
                  <DetailRow label="Alasan Status" value={emp.statusReason} />
                )}
                <DetailRow label="Tgl Bergabung" value={fmtDateId(emp.tglJoin)} mono />
                <DetailRow label="Lama Bekerja" value={tenureText} mono />
                <DetailRow
                  label="Shift Default"
                  value={
                    defaultShift ? (
                      <div className="space-y-0.5">
                        <div>{defaultShift.nama}</div>
                        <div className="text-xs text-slate-500 tabular">
                          {defaultShift.jamMasuk}–{defaultShift.jamPulang} WIB
                        </div>
                      </div>
                    ) : (
                      "-"
                    )
                  }
                />
                <DetailRow label="Struktur Gaji" value={currentStruct?.nama || rule.nama} />
                <DetailRow
                  label="Skema Upah"
                  value={rule.wageMode === "block" ? "Gaji Blok" : "Per Jam"}
                />
                {emp.bank?.trim() || emp.noRek?.trim() ? (
                  <>
                    <DetailRow label="Bank" value={emp.bank || "-"} />
                    <DetailRow label="No. Rekening" value={emp.noRek || "-"} mono />
                    {emp.namaRek?.trim() && (
                      <DetailRow label="Nama di Rekening" value={emp.namaRek} />
                    )}
                  </>
                ) : (
                  <DetailRow label="Rekening Payroll" value="Belum ada rekening" />
                )}
                <DetailRow label="Ukuran Baju" value={emp.ukuranBaju || "-"} />
                <DetailRow label="Seragam" value={emp.seragamSudah ? "Sudah Diterima" : "Belum Diterima"} />
                <DetailRow label="Name Tag" value={emp.nameTagSudah ? "Sudah Diterima" : "Belum Diterima"} />
                <DetailRow label="BPJS TK" value={formatBpjsTkLabel(emp.bpjsTkSegment)} />
                {emp.bpjsTkNumber?.trim() && (
                  <DetailRow label="No. BPJS TK" value={emp.bpjsTkNumber} mono />
                )}
                <DetailRow label="BPJS Kesehatan" value={formatBpjsKesLabel(emp.bpjsKesStatus)} />
                {emp.bpjsKesNumber?.trim() && (
                  <DetailRow label="No. BPJS Kesehatan" value={emp.bpjsKesNumber} mono />
                )}
              </div>
            </section>
          </div>

          {/* Kontrak Kerja, Pajak PTKP & Saldo Cuti Tahunan */}
          <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h3 className="font-semibold text-[15px] text-slate-900">
                  Kontrak Kerja, Pajak PTKP &amp; Saldo Cuti Tahunan
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola masa berlaku PKWT/PKWTT, status PTKP untuk PPh 21 TER, dan kuota cuti tahun {leaveBalance.year}.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md text-xs font-semibold tabular border ${
                  contractStatus.level === "expired" || contractStatus.level === "critical"
                    ? "bg-red-50 text-red-700 border-red-200"
                    : contractStatus.level === "warning"
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : contractStatus.level === "permanent"
                        ? "bg-teal-50 text-teal-800 border-teal-200"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                {contractStatus.contractType} &middot; {contractStatus.label}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Form Kontrak & PTKP */}
              <div className="lg:col-span-8 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Jenis Kontrak</label>
                    <Select
                      disabled={!canEdit}
                      value={editContractType}
                      onChange={(e) => setEditContractType(e.target.value as ContractType)}
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs disabled:bg-slate-50"
                    >
                      {(["PKWT", "PKWTT", "Harian"] as ContractType[]).map((ct) => (
                        <option key={ct} value={ct}>
                          {CONTRACT_TYPE_LABELS[ct]}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Nomor Kontrak</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={editContractNo}
                      onChange={(e) => setEditContractNo(e.target.value)}
                      placeholder="Contoh: PKWT/2026/001"
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Status PTKP (PPh 21)</label>
                    <Select
                      disabled={!canEdit}
                      value={editPtkp}
                      onChange={(e) => setEditPtkp(e.target.value as PtkpStatus)}
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs disabled:bg-slate-50"
                    >
                      {PTKP_OPTIONS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Mulai Kontrak</label>
                    <SingleDatePicker
                      value={editContractStart}
                      onChange={setEditContractStart}
                      disabled={!canEdit}
                      title="Pilih Tanggal Mulai Kontrak"
                      ariaLabel="Tanggal Mulai Kontrak"
                      placeholder="Pilih Tanggal"
                      className="w-full"
                      heightClass="h-[34px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Tanggal Berakhir {editContractType === "PKWTT" ? "(Tetap)" : ""}
                    </label>
                    <SingleDatePicker
                      value={editContractType === "PKWTT" ? "" : editContractEnd}
                      onChange={setEditContractEnd}
                      disabled={!canEdit || editContractType === "PKWTT"}
                      allowClear
                      clearLabel="Kosongkan"
                      title="Pilih Tanggal Berakhir Kontrak"
                      ariaLabel="Tanggal Berakhir Kontrak"
                      placeholder={editContractType === "PKWTT" ? "Karyawan Tetap" : "Pilih Tanggal"}
                      className="w-full"
                      heightClass="h-[34px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Kuota Cuti / Tahun (Hari)</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      disabled={!canEdit}
                      value={editLeaveQuota}
                      onChange={(e) => setEditLeaveQuota(Math.max(0, Math.min(60, Number(e.target.value) || 0)))}
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs tabular disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {editContractType !== "PKWTT" ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-500">Perpanjang cepat:</span>
                        {[3, 6, 12].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleQuickExtendContract(m)}
                            className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:border-brand hover:text-brand text-xs font-medium tabular cursor-pointer whitespace-nowrap"
                          >
                            +{m} Bln
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">PKWTT tidak memiliki tanggal berakhir kontrak.</span>
                    )}

                    <button
                      type="button"
                      disabled={!hrProfileDirty}
                      onClick={() =>
                        updateEmployeeHrProfile(emp.id, {
                          contractType: editContractType,
                          contractNumber: editContractNo.trim() || undefined,
                          contractStartDate: editContractStart || undefined,
                          contractEndDate: editContractType === "PKWTT" ? undefined : editContractEnd || undefined,
                          ptkpStatus: editPtkp,
                          annualLeaveQuota: editLeaveQuota,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" /> Simpan Profil HR
                    </button>
                  </div>
                )}
              </div>

              {/* Kartu Saldo Cuti Tahunan */}
              <div className="lg:col-span-4 rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Saldo Cuti {leaveBalance.year}
                  </span>
                  <span
                    className={`text-sm font-bold tabular ${
                      leaveBalance.remaining <= 2 ? "text-amber-700" : "text-brand"
                    }`}
                  >
                    Sisa {leaveBalance.remaining} / {leaveBalance.quota} hr
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      leaveBalance.usedApproved >= leaveBalance.quota ? "bg-red-500" : "bg-brand"
                    }`}
                    style={{
                      width: `${
                        leaveBalance.quota > 0
                          ? Math.min(100, Math.round((leaveBalance.usedApproved / leaveBalance.quota) * 100))
                          : 100
                      }%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center pt-0.5 tabular">
                  <div className="bg-white border border-slate-200 rounded p-1.5">
                    <div className="text-[11px] text-slate-500">Kuota</div>
                    <div className="font-bold text-slate-900">{leaveBalance.quota}</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded p-1.5">
                    <div className="text-[11px] text-slate-500">Terpakai</div>
                    <div className="font-bold text-slate-900">{leaveBalance.usedApproved}</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded p-1.5">
                    <div className="text-[11px] text-slate-500">Menunggu</div>
                    <div className="font-bold text-amber-700">{leaveBalance.pendingDays}</div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {/* Ringkasan Gaji Periode Berjalan */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-[15px] text-slate-900 inline-flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-brand shrink-0" />
                  <span>Ringkasan Gaji Periode Ini</span>
                </div>
                <span className="text-xs text-slate-500">{fmtMonthId(CURRENT_PERIOD)}</span>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                {isMonthlyFixed ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Kehadiran Periode Ini</span>
                      <span className="tabular font-medium text-slate-900">
                        {paySum.hadir} hari hadir{(paySum.alpaDays || 0) > 0 ? ` · ${paySum.alpaDays} alpa` : ""}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Skema Penggajian</span>
                      <span className="text-brand font-semibold">
                        Gaji Bulanan Tetap{paySum.isAllInOvertime ? " (All-in)" : ""}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Gaji Pokok Bulanan</span>
                      <span className="tabular text-slate-900 font-medium">{fmtRp(paySum.upahPokok)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Hadir / Total Jam</span>
                      <span className="tabular font-medium text-slate-900">
                        {paySum.hadir} hari ({paySum.totalJam} jam)
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Tarif Harian</span>
                      <span className="tabular text-slate-800">{fmtRp(rule.dailyRate)} / hari</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Upah Pokok</span>
                      <span className="tabular text-slate-900 font-medium">{fmtRp(paySum.upahPokok)}</span>
                    </div>
                  </>
                )}
                {paySum.upahLembur > 0 && (
                  <div className="flex justify-between gap-2 text-teal-700">
                    <span>Upah Lembur ({paySum.totalJamLembur} jam)</span>
                    <span className="tabular font-medium">+ {fmtRp(paySum.upahLembur)}</span>
                  </div>
                )}
                {paySum.tunjanganTotal > 0 && (
                  <div className="flex justify-between gap-2 text-teal-700">
                    <span>{isMonthlyFixed ? "Tunjangan Tetap Bulanan" : "Tunjangan Struktur"}</span>
                    <span className="tabular font-medium">+ {fmtRp(paySum.tunjanganTotal)}</span>
                  </div>
                )}
                {(paySum.thrNominal || 0) > 0 && (
                  <div className="flex justify-between gap-2 text-teal-700">
                    <span>THR Keagamaan</span>
                    <span className="tabular font-medium">+ {fmtRp(paySum.thrNominal || 0)}</span>
                  </div>
                )}
                {(paySum.potonganAlpa || 0) > 0 && (
                  <div className="flex justify-between gap-2 text-red-700">
                    <span>Potongan Alpa Prorata ({paySum.alpaDays || 0} hari)</span>
                    <span className="tabular font-medium">- {fmtRp(paySum.potonganAlpa || 0)}</span>
                  </div>
                )}
                {paySum.dendaTelat > 0 && (
                  <div className="flex justify-between gap-2 text-red-700">
                    <span>Denda Telat ({paySum.totalMenitTelat} mnt)</span>
                    <span className="tabular font-medium">- {fmtRp(paySum.dendaTelat)}</span>
                  </div>
                )}
                {paySum.potonganStrukturTotal > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">{isMonthlyFixed ? "Potongan BPJS & Rutin Kantor" : "Potongan Struktur / BPJS"}</span>
                    <span className="tabular text-slate-800">- {fmtRp(paySum.potonganStrukturTotal)}</span>
                  </div>
                )}
                {(paySum.pph21Nominal || 0) > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">
                      PPh 21 TER ({paySum.ptkpStatus} &middot; {paySum.pph21RatePercent}%)
                    </span>
                    <span className="tabular text-slate-800">
                      {paySum.pph21Method === "company_borne"
                        ? `${fmtRp(paySum.pph21Nominal || 0)} (Ditanggung PT)`
                        : `- ${fmtRp(paySum.pph21Nominal || 0)}`}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Potongan Non-Kasbon</span>
                  <span className="tabular text-slate-800">- {fmtRp(paySum.potNonKasbon)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Potongan Kasbon</span>
                  <span className="tabular text-slate-800">- {fmtRp(paySum.potKasbon)}</span>
                </div>
                <div className="flex justify-between gap-2 font-bold text-base pt-2.5 border-t border-slate-200 text-slate-900">
                  <span>Gaji Bersih</span>
                  <span className="tabular text-brand">{fmtRp(paySum.gajiBersih)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSlipEmpId(emp.id)}
                className="w-full py-2.5 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Lihat / Cetak Slip Gaji PDF
              </button>
            </section>

            {/* Konfigurasi Jadwal Shift, GPS & Paket Gaji (Staff Internal) ATAU Skema Kerja & Shift (Mitra) */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-[15px] text-slate-900 inline-flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand shrink-0" />
                  <span>
                    {isInternal ? "Jadwal Shift, GPS & Paket Gaji" : "Konfigurasi Skema Kerja & Shift"}
                  </span>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                    isInternal
                      ? "bg-brand/10 text-brand border-brand/25"
                      : isCustomRule
                        ? "bg-amber-50 text-amber-800 border-amber-200"
                        : "bg-sky-50 text-sky-800 border-sky-200"
                  }`}
                >
                  {isInternal ? "Staff Internal" : isCustomRule ? "Pengecualian" : "Default"}
                </span>
              </div>

              {isInternal ? (
                <div className="space-y-3 pt-1">
                  {canEdit ? (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Shift Default (acuan jam masuk, pulang &amp; keterlambatan)
                        </label>
                        <Select
                          value={editShiftId}
                          onChange={(e) => setEditShiftId(e.target.value)}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                        >
                          {shiftChoices.map((sh) => (
                            <option key={sh.id} value={sh.id}>
                              {sh.nama} ({sh.jamMasuk}–{sh.jamPulang})
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1 flex items-center gap-1">
                          <Navigation className="w-3.5 h-3.5 text-brand" /> Mode Radius GPS Absensi
                        </label>
                        <Select
                          value={editGpsMode}
                          onChange={(e) => setEditGpsMode(e.target.value as AttendanceGpsMode)}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                        >
                          {(["locked", "multi", "mobile"] as AttendanceGpsMode[]).map((m) => (
                            <option key={m} value={m}>
                              {ATTENDANCE_GPS_MODE_LABELS[m].shortLabel} — {ATTENDANCE_GPS_MODE_LABELS[m].desc}
                            </option>
                          ))}
                        </Select>
                      </div>
                      {editGpsMode === "multi" && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                          <div className="text-xs font-medium text-slate-700">Lokasi Tambahan yang Diizinkan Absen:</div>
                          <div className="flex flex-wrap gap-1.5">
                            {data.locations
                              .filter((l) => l.id !== emp.lokasiId)
                              .map((l) => {
                                const active = editAllowedLocIds.includes(l.id);
                                return (
                                  <button
                                    key={l.id}
                                    type="button"
                                    onClick={() =>
                                      setEditAllowedLocIds((prev) =>
                                        active ? prev.filter((id) => id !== l.id) : [...prev, l.id]
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer transition ${
                                      active
                                        ? "border-brand bg-brand/10 text-brand"
                                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                                    }`}
                                  >
                                    {l.nama}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      )}
                      {workConfigDirty && (
                        <button
                          type="button"
                          onClick={() =>
                            updateEmployeeWorkConfig(emp.id, {
                              defaultShiftId: editShiftId,
                              attendanceGpsMode: editGpsMode,
                              allowedAttendanceLokasiIds: editGpsMode === "multi" ? editAllowedLocIds : [],
                            })
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                        >
                          <Check className="w-4 h-4" /> Simpan Shift &amp; Aturan GPS
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <DetailRow
                        label="Shift Default"
                        value={defaultShift ? `${defaultShift.nama} (${defaultShift.jamMasuk}–${defaultShift.jamPulang})` : "-"}
                        mono
                      />
                      <DetailRow
                        label="Mode GPS Absensi"
                        value={ATTENDANCE_GPS_MODE_LABELS[emp.attendanceGpsMode || "locked"].shortLabel}
                      />
                    </div>
                  )}

                  {/* Ringkasan Paket Gaji Bulanan Tetap + Pintasan ke Menu Payroll */}
                  <div className="rounded-lg bg-brand/[0.04] border border-brand/20 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-brand inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" /> Paket Gaji Bulanan Tetap
                      </span>
                      <span className="text-xs font-bold tabular text-slate-900">
                        {(emp.staffSalaryPackage?.monthlyBaseSalary || 0) > 0
                          ? `${fmtRp(emp.staffSalaryPackage!.monthlyBaseSalary)}/bln`
                          : "Belum Diatur"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Staff internal memakai gaji bulanan tetap (bukan upah harian/jam). Jam masuk &amp; pulang dipakai untuk monitoring kedisiplinan, lembur (jika dibayar), dan prorata Alpa.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateTo({ page: "payroll", subTab: "staff_gaji" })}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5" /> Atur Paket Gaji di Menu Payroll &rarr;
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {canEdit ? (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Struktur Gaji (Tunjangan &amp; BPJS Otomatis)
                        </label>
                        <Select
                          value={editStructId}
                          onChange={(e) => setEditStructId(e.target.value)}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                        >
                          <option value="">
                            Ikuti Default Perusahaan{currentStruct ? ` — ${currentStruct.nama}` : ""}
                          </option>
                          {activeStructures.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.nama} ({fmtRp(st.dailyRate)}/hr)
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">Skema Kerja &amp; Upah</label>
                        <Select
                          value={editRuleId}
                          onChange={(e) => setEditRuleId(e.target.value)}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                        >
                          <option value="">
                            Ikuti Default Perusahaan — {companyDefaultRule.nama} ({fmtRp(companyDefaultRule.dailyRate)})
                          </option>
                          {data.workRules.map((wr) => {
                            const eff = resolveWorkRuleForLocation(wr, loc);
                            return (
                              <option key={wr.id} value={wr.id}>
                                Pengecualian: {wr.nama} ({fmtRp(eff.dailyRate)})
                              </option>
                            );
                          })}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Shift Default (jika tidak ada di Roster)
                        </label>
                        <Select
                          value={editShiftId}
                          onChange={(e) => setEditShiftId(e.target.value)}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                        >
                          {shiftChoices.map((sh) => (
                            <option key={sh.id} value={sh.id}>
                              {sh.nama} ({sh.jamMasuk}–{sh.jamPulang})
                            </option>
                          ))}
                        </Select>
                      </div>
                      {workConfigDirty && (
                        <button
                          type="button"
                          onClick={() =>
                            updateEmployeeWorkConfig(emp.id, {
                              salaryStructureId: editStructId,
                              workRuleId: editRuleId,
                              defaultShiftId: editShiftId,
                            })
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                        >
                          <Check className="w-4 h-4" /> Simpan Konfigurasi Karyawan
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 pt-1">
                      <DetailRow label="Struktur Gaji" value={currentStruct?.nama || "Default Perusahaan"} />
                      <DetailRow label="Skema Kerja" value={`${rule.nama} (${isCustomRule ? "Pengecualian" : "Default"})`} />
                      <DetailRow
                        label="Shift Default"
                        value={defaultShift ? `${defaultShift.nama} (${defaultShift.jamMasuk}–${defaultShift.jamPulang})` : "-"}
                        mono
                      />
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-slate-100 text-xs text-slate-500 space-y-1 leading-relaxed">
                    <div>
                      Denda telat: <span className="text-slate-700 font-medium">{formatLatePenaltySummary(rule)}</span>
                    </div>
                    {rule.overtimeEnabled && (
                      <div>
                        Lembur:{" "}
                        <span className="text-slate-700 font-medium tabular">
                          {fmtRp(rule.overtimeHourlyRate)}/jam (wajib approval)
                        </span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: RIWAYAT ABSEN (KHUSUS ABSENSI: KPI + FILTER + TABEL PC / KARTU HP) */}
      {activeTab === "absensi" && (
        <div className="space-y-3.5">
          {/* Bar Filter Bulan & Status */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h3 className="font-semibold text-sm sm:text-base text-slate-900 truncate">
                  Riwayat Absensi &mdash; {fmtMonthId(selectedMonth)}
                </h3>
                <p className="text-xs text-slate-500 tabular mt-0.5">
                  {filteredRecords.length} dari {monthRecords.length} catatan ditampilkan &middot; {stats.hariHadir} hari hadir
                </p>
              </div>
              <div className="compact-controls flex flex-wrap items-center gap-2 shrink-0">
                <div className="min-w-0 flex-1 sm:flex-none sm:w-44">
                  <MonthPicker
                    value={selectedMonth}
                    onChange={(ym) => {
                      if (ym) setSelectedMonth(ym);
                    }}
                    ariaLabel="Pilih periode bulan absensi"
                    title="Pilih Bulan Riwayat"
                    align="right"
                    heightClass="h-[38px] sm:h-9"
                  />
                </div>
                {selectedMonth !== CURRENT_PERIOD && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(CURRENT_PERIOD)}
                    className="btn-field inline-flex items-center gap-1 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-brand hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" /> Bulan Aktif
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => triggerPdfDownload("history")}
                  disabled={pdfDlState !== "idle"}
                  aria-label="Unduh PDF Riwayat Absensi"
                  className={`btn-field inline-flex items-center justify-center gap-1.5 px-3 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition min-w-[116px] ${
                    pdfDlSource === "history" && pdfDlState === "done"
                      ? "bg-emerald-600 text-white"
                      : "bg-brand text-white hover:bg-brand-hover"
                  }`}
                >
                  {pdfDlSource === "history" && pdfDlState === "done" ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0 animate-check-pop" />
                      <span>Siap Unduh</span>
                    </>
                  ) : pdfDlSource === "history" && pdfDlState === "downloading" ? (
                    <>
                      <Download className="w-3.5 h-3.5 shrink-0 animate-download-bob" />
                      <span>Menyiapkan</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>Unduh PDF</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ["all", "Semua"],
                  ["hadir", "Hadir"],
                  ["izin_sakit", "Izin/Sakit"],
                  ["libur", "Libur"],
                  ["alpa", "Alpa"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 rounded-md border font-medium cursor-pointer transition ${
                    statusFilter === key
                      ? "bg-brand text-white border-brand"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* KPI Kehadiran: Staff Internal fokus kehadiran & kedisiplinan (tanpa upah harian) */}
          {isMonthlyFixed ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-brand" /> Hari Hadir
                  </div>
                  <div className="text-xl font-bold tabular text-brand mt-0.5">{stats.hariHadir} hr</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-700" /> Terlambat
                  </div>
                  <div className="text-xl font-bold tabular text-amber-700 mt-0.5">{stats.hariTelat} hr</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-sky-700" /> Izin / Cuti
                  </div>
                  <div className="text-xl font-bold tabular text-sky-700 mt-0.5">{stats.izin + stats.cuti}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                    <HeartPulse className="w-3.5 h-3.5 text-orange-700" /> Sakit
                  </div>
                  <div className="text-xl font-bold tabular text-orange-700 mt-0.5">{stats.sakit}</div>
                </div>
                <div className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5 text-red-600" /> Alpa
                  </div>
                  <div className="text-xl font-bold tabular text-red-600 mt-0.5">{stats.alpa}</div>
                </div>
              </div>
              <div className="rounded-lg bg-brand/[0.04] border border-brand/20 px-3.5 py-2 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Skema <strong className="text-brand">Gaji Bulanan Tetap</strong> — absensi mencatat kedisiplinan jam kerja &amp; potongan Alpa prorata (bukan upah harian per tanggal).
                </span>
                {stats.totalLemburJam > 0 && (
                  <span className="font-semibold text-teal-700 tabular">Lembur: +{stats.totalLemburJam} jam</span>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-teal-700" /> Total Jam
                </div>
                <div className="text-xl font-bold tabular text-teal-700 mt-0.5">{stats.totalJam}j</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-amber-700" /> Izin / Cuti
                </div>
                <div className="text-xl font-bold tabular text-amber-700 mt-0.5">{stats.izin + stats.cuti}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                  <HeartPulse className="w-3.5 h-3.5 text-orange-700" /> Sakit
                </div>
                <div className="text-xl font-bold tabular text-orange-700 mt-0.5">{stats.sakit}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5 text-red-600" /> Alpa
                </div>
                <div className="text-xl font-bold tabular text-red-600 mt-0.5">{stats.alpa}</div>
              </div>
              <div className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-lg p-3">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Estimasi Upah</div>
                <div className="text-lg font-bold tabular text-brand mt-0.5 truncate">{fmtRp(stats.totalUpah)}</div>
              </div>
            </div>
          )}

          {pg.rows.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2.5 text-sm text-slate-500">
              <div className="font-medium text-slate-700">
                Belum ada catatan absensi pada periode {fmtMonthId(selectedMonth)}
                {statusFilter !== "all" ? " untuk filter status ini" : ""}.
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {statusFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter("all")}
                    className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Tampilkan Semua Status
                  </button>
                )}
                {selectedMonth !== CURRENT_PERIOD && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth(CURRENT_PERIOD);
                      setStatusFilter("all");
                    }}
                    className="px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    Lihat Periode {fmtMonthId(CURRENT_PERIOD)}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Kartu Khusus HP (< md) */}
              <div className="md:hidden space-y-2.5">
                {pg.rows.map((rec) => {
                  const isWorking =
                    rec.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(rec.status);
                  const hasPhoto = Boolean(rec.photoIn || rec.photoOut);
                  const hasArchivedPhoto = Boolean(
                    !hasPhoto && (rec.archivedEvidence?.photoIn || rec.archivedEvidence?.photoOut)
                  );
                  return (
                    <div key={rec.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 tabular">{fmtDateId(rec.tanggal)}</div>
                          <div className="text-xs text-slate-500">
                            {fmtDayNameId(rec.tanggal)}
                            {rec.shiftName ? ` · ${rec.shiftName}` : ""}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <StatusBadge status={rec.status} />
                          {rec.manualOverride && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 whitespace-nowrap">
                              Override Admin
                            </span>
                          )}
                        </div>
                      </div>

                      {isWorking && (
                        <div className="grid grid-cols-2 gap-2 text-xs tabular">
                          <div className="rounded bg-slate-50 border border-slate-200/75 px-2.5 py-1.5">
                            <span className="text-slate-500">Masuk: </span>
                            <strong className="text-slate-900">
                              {rec.jamMasuk && rec.jamMasuk !== "-" ? `${rec.jamMasuk}` : "--:--"}
                            </strong>
                          </div>
                          <div className="rounded bg-slate-50 border border-slate-200/75 px-2.5 py-1.5">
                            <span className="text-slate-500">Pulang: </span>
                            <strong className="text-slate-900">
                              {rec.jamPulang && rec.jamPulang !== "-" ? `${rec.jamPulang}` : "--:--"}
                            </strong>
                          </div>
                        </div>
                      )}

                      {((rec.overtimeHours || 0) > 0 || (rec.lateMinutes || 0) > 0) && (
                        <div className="flex flex-wrap gap-x-3 text-xs tabular">
                          {(rec.overtimeHours || 0) > 0 && (
                            <span className="text-teal-700 font-medium">Lembur +{rec.overtimeHours}j</span>
                          )}
                          {(rec.lateMinutes || 0) > 0 && (
                            <span className="text-red-700 font-medium">
                              Telat {rec.lateMinutes} mnt{(rec.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(rec.nominalDendaTelat || 0)})` : ""}
                            </span>
                          )}
                        </div>
                      )}

                      {rec.manualOverride && rec.manualOverrideReason && (
                        <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 leading-snug">
                          <strong>{rec.manualOverrideBy || "Admin"}:</strong> {rec.manualOverrideReason}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        {isMonthlyFixed ? (
                          <div className="text-xs font-medium tabular">
                            {rec.status === "Alpa" ? (
                              <span className="text-red-700 font-semibold">Alpa (Prorata)</span>
                            ) : (rec.lateMinutes || 0) > 0 ? (
                              <span className="text-amber-800 font-semibold">Telat {rec.lateMinutes} mnt</span>
                            ) : isWorking ? (
                              <span className="text-emerald-700 font-semibold">
                                Tepat Waktu{rec.durasiJam > 0 ? ` · ${rec.durasiJam}j` : ""}
                              </span>
                            ) : (
                              <span className="text-slate-500">{rec.status}</span>
                            )}
                          </div>
                        ) : (
                          <div className="font-bold text-sm tabular text-slate-900">
                            {fmtRp(rec.nominalUpah)}
                            {rec.durasiJam > 0 && (
                              <span className="text-xs font-normal text-slate-500 ml-1">({rec.durasiJam}j)</span>
                            )}
                          </div>
                        )}
                        {hasPhoto ? (
                          <button
                            type="button"
                            onClick={() => setPhotoRec(rec)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-teal-200 bg-teal-50 text-xs font-medium text-teal-800 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5" /> Foto
                          </button>
                        ) : hasArchivedPhoto ? (
                          <button
                            type="button"
                            onClick={() => setPhotoRec(rec)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-xs font-medium text-amber-900 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5" /> Arsip Bukti
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Tanpa foto</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tabel Penuh Tablet / PC (>= md) */}
              <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-600">
                        <th className="py-3 px-3.5 whitespace-nowrap">Tanggal &amp; Catatan</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Shift &amp; Jam Kerja</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Lembur / Telat</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Status</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Bukti</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">
                          {isMonthlyFixed ? "Kedisiplinan" : "Upah"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pg.rows.map((rec) => {
                        const hasPhoto = Boolean(rec.photoIn || rec.photoOut);
                        const hasArchivedPhoto = Boolean(
                          !hasPhoto && (rec.archivedEvidence?.photoIn || rec.archivedEvidence?.photoOut)
                        );
                        return (
                          <tr key={rec.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3.5">
                              <div className="font-semibold text-slate-900 tabular whitespace-nowrap">
                                {fmtDateId(rec.tanggal)}
                                <span className="font-normal text-xs text-slate-500 ml-1.5">
                                  ({fmtDayNameId(rec.tanggal)})
                                </span>
                              </div>
                              {rec.catatan && (
                                <div className="text-xs text-slate-500 truncate max-w-[260px]" title={rec.catatan}>
                                  {rec.catatan}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <div className="tabular text-slate-800 font-medium">
                                {rec.durasiJam > 0
                                  ? `${rec.jamMasuk}–${rec.jamPulang} WIB`
                                  : rec.status === "Masuk"
                                    ? `Masuk ${rec.jamMasuk} WIB`
                                    : "-"}
                              </div>
                              <div className="text-xs text-slate-500">
                                {rec.shiftName || (rec.durasiJam > 0 ? `${rec.durasiJam} jam kerja` : "-")}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap tabular text-xs">
                              {(rec.overtimeHours || 0) > 0 || (rec.lateMinutes || 0) > 0 ? (
                                <div className="space-y-0.5">
                                  {(rec.overtimeHours || 0) > 0 && (
                                    <div className="text-teal-700 font-medium">
                                      Lembur +{rec.overtimeHours}j (+{fmtRp(rec.nominalLembur || 0)})
                                    </div>
                                  )}
                                  {(rec.lateMinutes || 0) > 0 && (
                                    <div className="text-red-700 font-medium">
                                      Telat {rec.lateMinutes} mnt
                                      {(rec.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(rec.nominalDendaTelat || 0)})` : ""}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <StatusBadge status={rec.status} />
                                {rec.manualOverride && (
                                  <span
                                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800"
                                    title={rec.manualOverrideReason || `Diubah manual oleh ${rec.manualOverrideBy || "Admin"}`}
                                  >
                                    Override Admin
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              {hasPhoto ? (
                                <button
                                  type="button"
                                  onClick={() => setPhotoRec(rec)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-teal-200 bg-teal-50 text-xs font-medium text-teal-800 hover:bg-teal-100 cursor-pointer"
                                >
                                  <Camera className="w-3.5 h-3.5" /> Foto
                                </button>
                              ) : hasArchivedPhoto ? (
                                <button
                                  type="button"
                                  onClick={() => setPhotoRec(rec)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
                                >
                                  <Camera className="w-3.5 h-3.5" /> Arsip Bukti
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">Input Korlap</span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap text-right tabular">
                              {isMonthlyFixed ? (
                                rec.status === "Alpa" ? (
                                  <span className="text-xs font-semibold text-red-700">Alpa (Prorata)</span>
                                ) : (rec.lateMinutes || 0) > 0 ? (
                                  <span className="text-xs font-semibold text-amber-800">
                                    Telat {rec.lateMinutes} mnt
                                  </span>
                                ) : rec.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(rec.status) ? (
                                  <span className="text-xs font-semibold text-emerald-700">
                                    Tepat Waktu{rec.durasiJam > 0 ? ` · ${rec.durasiJam}j` : ""}
                                  </span>
                                ) : (
                                  <span className="text-xs text-slate-500">{rec.status}</span>
                                )
                              ) : (
                                <span className="font-semibold text-slate-900">{fmtRp(rec.nominalUpah)}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
                <Pager p={pg.pager} compact />
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal Foto Selfie & GPS */}
      {photoRec && (
        <AttendancePhotoModal
          record={photoRec}
          empName={emp.nama}
          location={loc}
          onClose={() => setPhotoRec(null)}
        />
      )}

      {/* Modal Konfirmasi Ubah Status (Aktif <-> Nonaktif / Resign / Cuti) */}
      {statusModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print"
          onClick={(e) => e.target === e.currentTarget && setStatusModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (targetStatus !== "Aktif" && !statusReasonInput.trim()) return;
              updateEmployeeStatus(emp.id, targetStatus, statusReasonInput);
              setStatusModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-3.5 text-sm shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-slate-900">
                {emp.status === "Aktif" ? "Nonaktifkan Status Karyawan" : "Aktifkan Kembali Karyawan"}
              </h3>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setStatusModalOpen(false)}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[13px] text-slate-600">
              Karyawan: <strong className="text-slate-900">{emp.nama}</strong> ({emp.nik})
            </p>

            {emp.status === "Aktif" ? (
              <>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Pilih Status Baru*</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["Nonaktif", "Resign", "Cuti"] as EmployeeStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setTargetStatus(st)}
                        className={`py-2 rounded-md border text-xs font-semibold cursor-pointer transition ${
                          targetStatus === st
                            ? "border-brand bg-brand text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Alasan Perubahan Status*</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {["Mengundurkan diri", "Habis kontrak", "Cuti panjang", "Evaluasi kinerja"].map((quick) => (
                      <button
                        key={quick}
                        type="button"
                        onClick={() => setStatusReasonInput(quick)}
                        className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] text-slate-600 hover:border-brand/40 hover:text-brand cursor-pointer"
                      >
                        {quick}
                      </button>
                    ))}
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={statusReasonInput}
                    onChange={(e) => setStatusReasonInput(e.target.value)}
                    placeholder="Jelaskan alasan menonaktifkan akun karyawan ini..."
                    className="w-full p-3 rounded-md border border-slate-300"
                  />
                </div>
              </>
            ) : (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-[13px] text-emerald-800 leading-relaxed">
                Status karyawan akan dikembalikan menjadi <strong>Aktif</strong> sehingga akun dapat digunakan kembali untuk login dan absensi.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStatusModalOpen(false)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className={`px-4 py-2 rounded-md text-white text-[13px] font-semibold cursor-pointer ${
                  emp.status === "Aktif"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {emp.status === "Aktif" ? `Simpan (${targetStatus})` : "Aktifkan Kembali"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Pratinjau Dokumen CV (PDF) */}
      {cvPreviewOpen && emp.cvDataUrl && (
        <CvPdfPreviewModal
          title={`Dokumen CV — ${emp.nama}`}
          fileName={emp.cvFileName}
          dataUrl={emp.cvDataUrl}
          onClose={() => setCvPreviewOpen(false)}
        />
      )}

      {/* Modal Pratinjau Foto / Scan KTP */}
      {ktpPreviewOpen && emp.ktpDataUrl && (
        <KtpPreviewModal
          title={`Dokumen KTP — ${emp.nama}`}
          fileName={emp.ktpFileName}
          dataUrl={emp.ktpDataUrl}
          mimeType={emp.ktpMimeType}
          onClose={() => setKtpPreviewOpen(false)}
        />
      )}

      {/* Modal Cetak / Unduh PDF Riwayat Absensi Bulanan */}
      {pdfOpen && loc && (
        <AttendanceHistoryPdfModal
          emp={emp}
          loc={loc}
          monthYm={selectedMonth}
          records={monthRecords}
          companyName={data.settings.companyName}
          onClose={() => setPdfOpen(false)}
        />
      )}
      {/* Modal Edit Profil Lengkap (4 Langkah dengan Progress Bar) */}
      {editProfileOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 overflow-hidden overscroll-none no-print"
          onClick={(e) => e.target === e.currentTarget && setEditProfileOpen(false)}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 pt-4 pb-3 border-b border-slate-200 space-y-3 shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-base text-slate-900">Edit Profil Karyawan</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Langkah {editStep} dari {EDIT_PROFILE_STEPS.length} &bull;{" "}
                    <span className="font-medium text-brand">{EDIT_PROFILE_STEPS[editStep - 1].title}</span>
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => setEditProfileOpen(false)}
                  className="p-2 -m-1 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brand transition-all duration-200"
                    style={{ width: `${Math.round((editStep / EDIT_PROFILE_STEPS.length) * 100)}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {EDIT_PROFILE_STEPS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setEditErr(null);
                        setEditStep(st.id);
                      }}
                      className={`text-left text-[10px] sm:text-[11px] truncate py-0.5 cursor-pointer ${
                        editStep === st.id
                          ? "font-semibold text-brand"
                          : editStep > st.id
                            ? "font-medium text-emerald-700"
                            : "text-slate-400"
                      }`}
                    >
                      {st.id}. {st.title}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveFullProfile} noValidate className="flex flex-col flex-1 min-h-0">
              <div className="p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm flex-1">
                {editErr && (
                  <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">
                    {editErr}
                  </div>
                )}

                {editStep === 1 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">No. ID (Opsional)</label>
                      <input
                        value={epNoId}
                        onChange={(e) => setEpNoId(e.target.value)}
                        placeholder="Contoh: 10042"
                        className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Lengkap*</label>
                      <input
                        value={epNama}
                        onChange={(e) => setEpNama(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        NIK KTP (16 Digit)
                        {!epNik.trim() && (
                          <span className="ml-1.5 text-[11px] font-semibold text-amber-700">Belum diisi</span>
                        )}
                      </label>
                      <NumericInput
                        value={epNik}
                        onValueChange={setEpNik}
                        exactLength={16}
                        showCounter
                        placeholder="320401xxxxxxxxxx"
                        className={`w-full px-3 py-2 rounded-md border ${
                          !epNik.trim() ? "border-amber-300 bg-amber-50/40" : "border-slate-300"
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Lokasi / Unit Penempatan
                        {!epLokasiId && (
                          <span className="ml-1.5 text-[11px] font-semibold text-amber-700">Belum dipilih</span>
                        )}
                      </label>
                      <Select
                        value={epLokasiId}
                        onChange={(e) => setEpLokasiId(e.target.value)}
                        className={`w-full px-3 py-2 rounded-md border bg-white ${
                          !epLokasiId ? "border-amber-300" : "border-slate-300"
                        }`}
                      >
                        <option value="">-- Pilih Lokasi / Unit --</option>
                        {data.locations.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.nama}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Bagian / Divisi</label>
                      <input
                        value={epBagian}
                        onChange={(e) => setEpBagian(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Jabatan / Posisi</label>
                      <input
                        value={epJabatan}
                        onChange={(e) => setEpJabatan(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Tanggal Join</label>
                      <SingleDatePicker
                        value={epTglJoin}
                        onChange={setEpTglJoin}
                        title="Pilih Tanggal Join"
                        ariaLabel="Tanggal Join"
                        placeholder="Pilih Tanggal Join"
                        className="w-full"
                        heightClass="h-[38px]"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Tanggal Keluar / OFF (Opsional)</label>
                      <SingleDatePicker
                        value={epTglKeluar}
                        onChange={setEpTglKeluar}
                        allowClear
                        clearLabel="Kosongkan"
                        title="Pilih Tanggal Keluar / OFF"
                        ariaLabel="Tanggal Keluar"
                        placeholder="Belum keluar"
                        className="w-full"
                        heightClass="h-[38px]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Alasan Keluar / Catatan Status (Opsional)</label>
                      <input
                        value={epStatusReason}
                        onChange={(e) => setEpStatusReason(e.target.value)}
                        placeholder="Diisi bila karyawan resign / nonaktif"
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div className="sm:col-span-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                      Lama bekerja (otomatis):{" "}
                      <strong className="text-slate-800 tabular">
                        {computeTenureLabel(epTglJoin, epTglKeluar || undefined, TODAY_DATE)}
                      </strong>
                    </div>
                  </div>
                )}

                {editStep === 2 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Tempat Lahir</label>
                      <input
                        value={epTempatLahir}
                        onChange={(e) => setEpTempatLahir(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[13px] font-medium text-slate-700">Tanggal Lahir</label>
                        <span className="text-[11px] font-medium text-brand tabular">
                          {computeAgeYears(epTglLahir, TODAY_DATE)}
                        </span>
                      </div>
                      <SingleDatePicker
                        value={epTglLahir}
                        onChange={setEpTglLahir}
                        allowClear
                        clearLabel="Kosongkan"
                        title="Pilih Tanggal Lahir"
                        ariaLabel="Tanggal Lahir"
                        placeholder="Pilih Tanggal Lahir"
                        className="w-full"
                        heightClass="h-[38px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Pendidikan</label>
                      <Select
                        value={epPendidikan}
                        onChange={(e) => setEpPendidikan(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                      >
                        {EDUCATION_OPTIONS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Agama</label>
                      <Select
                        value={epAgama}
                        onChange={(e) => setEpAgama(e.target.value as ReligionType | "")}
                        className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                      >
                        <option value="">-- Pilih Agama --</option>
                        {RELIGION_OPTIONS.map((a) => (
                          <option key={a} value={a}>{a}</option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Jenis Kelamin (L/P)</label>
                      <Select
                        value={epGender}
                        onChange={(e) => setEpGender(e.target.value as GenderCode | "")}
                        className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                      >
                        <option value="">-- Pilih --</option>
                        {GENDER_OPTIONS.map((g) => (
                          <option key={g.value} value={g.value}>{g.label}</option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">No HP / WA*</label>
                      <NumericInput
                        value={epNoHp}
                        onValueChange={setEpNoHp}
                        minLength={10}
                        maxLength={15}
                        showCounter
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Alamat Lengkap</label>
                      <textarea
                        rows={2}
                        value={epAlamat}
                        onChange={(e) => setEpAlamat(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Email (Opsional)</label>
                      <input
                        type="email"
                        value={epEmail}
                        onChange={(e) => setEpEmail(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">No KK (16 Digit)*</label>
                      <NumericInput
                        value={epNoKk}
                        onValueChange={setEpNoKk}
                        exactLength={16}
                        showCounter
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Ibu Kandung</label>
                      <input
                        value={epIbu}
                        onChange={(e) => setEpIbu(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">Status PTKP</label>
                      <Select
                        value={epPtkp}
                        onChange={(e) => setEpPtkp(e.target.value as PtkpStatus)}
                        className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                      >
                        {PTKP_CODE_OPTIONS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </Select>
                    </div>
                  </div>
                )}

                {editStep === 3 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Bank (Opsional)</label>
                        <Select
                          value={epBank}
                          onChange={(e) => {
                            const v = e.target.value;
                            setEpBank(v);
                            if (!v) {
                              setEpNoRek("");
                              setEpNamaRek("");
                            }
                          }}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                        >
                          <option value="">Belum Punya / Kosongkan</option>
                          {data.banks.map((b) => (
                            <option key={b} value={b}>{b}</option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">No Rekening (Opsional)</label>
                        <NumericInput
                          value={epNoRek}
                          onValueChange={setEpNoRek}
                          maxLength={20}
                          showCounter
                          placeholder="Kosongkan jika belum punya"
                          className="w-full px-3 py-2 rounded-md border border-slate-300"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama di Rekening (Opsional)</label>
                        <input
                          value={epNamaRek}
                          onChange={(e) => setEpNamaRek(e.target.value)}
                          className="w-full px-3 py-2 rounded-md border border-slate-300"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Ukuran Baju</label>
                        <Select
                          value={epShirtSize}
                          onChange={(e) => setEpShirtSize(e.target.value as ShirtSize | "")}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                        >
                          <option value="">-- Belum Diisi --</option>
                          {SHIRT_SIZE_OPTIONS.map((sz) => (
                            <option key={sz} value={sz}>{sz}</option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Seragam</label>
                        <Select
                          value={epSeragam ? "sudah" : "belum"}
                          onChange={(e) => setEpSeragam(e.target.value === "sudah")}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                        >
                          <option value="belum">Belum Diterima</option>
                          <option value="sudah">Sudah Diterima</option>
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Name Tag</label>
                        <Select
                          value={epNameTag ? "sudah" : "belum"}
                          onChange={(e) => setEpNameTag(e.target.value === "sudah")}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                        >
                          <option value="belum">Belum Diterima</option>
                          <option value="sudah">Sudah Diterima</option>
                        </Select>
                      </div>
                    </div>
                  </div>
                )}

                {editStep === 4 && (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
                      <h4 className="font-semibold text-[13px] text-slate-900">BPJS Ketenagakerjaan (TK)</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 mb-1">Segmen</label>
                          <Select
                            value={epBpjsTkSeg}
                            onChange={(e) => setEpBpjsTkSeg(e.target.value as BpjsTkSegment)}
                            className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                          >
                            {BPJS_TK_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </Select>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {BPJS_TK_OPTIONS.find((o) => o.value === epBpjsTkSeg)?.desc}
                          </p>
                        </div>
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 mb-1">No. KPJ / BPJS TK</label>
                          <input
                            value={epBpjsTkNo}
                            onChange={(e) => setEpBpjsTkNo(e.target.value)}
                            className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
                      <h4 className="font-semibold text-[13px] text-slate-900">BPJS Kesehatan</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 mb-1">Status</label>
                          <Select
                            value={epBpjsKesStat}
                            onChange={(e) => setEpBpjsKesStat(e.target.value as BpjsKesStatus)}
                            className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                          >
                            {BPJS_KES_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </Select>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {BPJS_KES_OPTIONS.find((o) => o.value === epBpjsKesStat)?.desc}
                          </p>
                        </div>
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 mb-1">No. Kartu BPJS Kes</label>
                          <input
                            value={epBpjsKesNo}
                            onChange={(e) => setEpBpjsKesNo(e.target.value)}
                            className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditErr(null);
                    if (editStep === 1) setEditProfileOpen(false);
                    else setEditStep((s) => Math.max(1, s - 1));
                  }}
                  className="btn-field px-3.5 rounded-md border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {editStep === 1 ? "Batal" : "Sebelumnya"}
                </button>
                {editStep < 4 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditErr(null);
                      setEditStep((s) => Math.min(4, s + 1));
                    }}
                    className="btn-field px-4 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    Lanjut &rarr;
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="btn-field px-4 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    Simpan Perubahan
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

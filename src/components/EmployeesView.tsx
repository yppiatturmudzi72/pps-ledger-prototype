"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useMemo, useRef, useState } from "react";
import { Plus, Search, Upload, X, Download, Layers, Check, FileText, UserCheck, UserX, CreditCard, Zap, ClipboardList, Trash2, ShieldCheck, Navigation, Wallet, MessageCircle, AlertTriangle, AlertCircle, CheckCircle2, Copy, ExternalLink } from "lucide-react";
import { useApp, type EmployeeExcelImportRow } from "@/lib/store";
import { TODAY_DATE, fmtDateId, fmtRp } from "@/lib/seed";
import { downloadExcel, readExcelFile } from "@/lib/excel";
import { formatFileSize } from "@/lib/imageUtils";
import { getMissingEmployeeFields, validateEmployeeExcelRows } from "@/lib/employeeExcelValidator";
import { SingleDatePicker } from "./DateRangePicker";
import {
  getShiftsForLocation,
  resolveEmployeeWorkRule,
  resolveLocationDefaultWorkRule,
  resolveWorkRuleForLocation,
} from "@/lib/workRules";
import {
  BPJS_KES_OPTIONS,
  BPJS_TK_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  EDUCATION_OPTIONS,
  EMPLOYEE_STATUS_OPTIONS,
  GENDER_OPTIONS,
  PTKP_OPTIONS,
  RELIGION_OPTIONS,
  SHIRT_SIZE_OPTIONS,
  computeAgeYears,
  computeTenureLabel,
  formatBankDisplay,
  formatBpjsKesLabel,
  formatBpjsTkLabel,
} from "@/lib/employeeMeta";
import type {
  AttendanceGpsMode,
  BpjsKesStatus,
  BpjsTkSegment,
  ContractType,
  Employee,
  EmployeeStatus,
  GenderCode,
  PtkpStatus,
  ReligionType,
  ShirtSize,
  StaffRoleTemplate,
  StaffSalaryPackage,
} from "@/lib/types";
import {
  ATTENDANCE_GPS_MODE_LABELS,
  canViewInternalStaff,
  getSessionScopedLocationIds,
  getStaffRoleMeta,
} from "@/lib/staffConfig";
import { resolveEmployeeSalaryStructure } from "@/lib/payrollConfig";
import { getEmployeeContractStatus } from "@/lib/hrPayrollExtras";
import { CvPdfPreviewModal, KtpPreviewModal, StatusBadge } from "./ui";
import { NumericInput } from "./NumericInput";
import { AdminEmployeeDetailView } from "./AdminEmployeeDetailView";

type WaApplicantTemplateType = "accepted" | "rejected" | "followup";

function formatWhatsAppPhone(raw?: string): string | null {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length < 9) return null;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

function buildApplicantWaTemplate(
  type: WaApplicantTemplateType,
  params: {
    nama: string;
    nik?: string;
    companyName: string;
    lokasiName: string;
    reason?: string;
  }
): string {
  const nama = params.nama.trim() || "Calon Karyawan";
  const company = params.companyName.trim() || "Perusahaan";
  const unit = params.lokasiName.trim() || "Unit Penempatan";
  if (type === "accepted") {
    return [
      `Halo ${nama},`,
      ``,
      `Selamat! Pendaftaran Anda sebagai karyawan di ${company} (Penempatan: ${unit}) telah DITERIMA / DISETUJUI.`,
      ``,
      `Akun Anda sudah aktif dan dapat masuk ke aplikasi menggunakan:`,
      `- NIK: ${params.nik || "(sesuai NIK 16 digit yang didaftarkan)"}`,
      `- Password: sesuai password yang Anda buat saat mendaftar`,
      ``,
      `Mohon konfirmasi kesiapan dan jadwal mulai kerja Anda kepada tim HR/Korlap. Terima kasih.`,
    ].join("\n");
  }
  if (type === "rejected") {
    const reasonText = params.reason?.trim()
      ? ` dikarenakan: ${params.reason.trim()}`
      : "";
    return [
      `Halo ${nama},`,
      ``,
      `Terima kasih telah mendaftar dan melamar di ${company} (Penempatan: ${unit}).`,
      ``,
      `Setelah dilakukan peninjauan terhadap berkas pendaftaran Anda, mohon maaf untuk saat ini Anda BELUM DAPAT KAMI TERIMA${reasonText}.`,
      ``,
      `Terima kasih atas minat dan waktu Anda. Semoga sukses di kesempatan berikutnya.`,
    ].join("\n");
  }
  return [
    `Halo ${nama},`,
    ``,
    `Kami dari tim HR ${company} telah menerima pendaftaran Anda untuk penempatan ${unit}.`,
    ``,
    `Saat ini berkas pendaftaran Anda sedang dalam tahap verifikasi. Mohon kesediaannya untuk konfirmasi data / jadwal tindak lanjut bersama tim kami. Terima kasih.`,
  ].join("\n");
}

const ADD_WIZARD_STEPS = [
  { id: 1, title: "Identitas & Status" },
  { id: 2, title: "Data Pribadi" },
  { id: 3, title: "Bank & Atribut" },
  { id: 4, title: "BPJS" },
  { id: 5, title: "Payroll & Kontrak" },
] as const;

type AddEmployeeFormState = {
  isInternalStaff: boolean;
  noId: string;
  nama: string;
  nik: string;
  status: EmployeeStatus | "";
  lokasiId: string;
  contractType: ContractType | "";
  bagian: string;
  jabatan: string;
  tglJoin: string;
  tglKeluar: string;
  statusReason: string;
  tempatLahir: string;
  tglLahir: string;
  pendidikan: string;
  agama: ReligionType | "";
  jenisKelamin: GenderCode | "";
  alamat: string;
  noHp: string;
  email: string;
  noKk: string;
  ibuKandung: string;
  ptkpStatus: PtkpStatus | "";
  bank: string;
  noRek: string;
  namaRek: string;
  ukuranBaju: ShirtSize | "";
  seragamSudah: boolean;
  nameTagSudah: boolean;
  bpjsTkSegment: BpjsTkSegment;
  bpjsTkNumber: string;
  bpjsKesStatus: BpjsKesStatus;
  bpjsKesNumber: string;
  salaryStructureId: string;
  workRuleId: string;
  defaultShiftId: string;
  attendanceGpsMode: AttendanceGpsMode;
  allowedAttendanceLokasiIds: string[];
  monthlyBaseSalary: string;
  allowOvertime: boolean;
  overtimeHourlyRate: string;
  enrollBpjs: boolean;
  grantDashboardAccess: boolean;
  dashboardRole: StaffRoleTemplate;
  dashboardLokasiIds: string[];
  dashboardPassword: string;
  contractNumber: string;
  contractStartDate: string;
  contractEndDate: string;
  annualLeaveQuota: string;
};

function makeInitialAddForm(isInternal = false): AddEmployeeFormState {
  return {
    isInternalStaff: isInternal,
    noId: "",
    nama: "",
    nik: "",
    status: "",
    lokasiId: "",
    contractType: "",
    bagian: "",
    jabatan: "",
    tglJoin: "",
    tglKeluar: "",
    statusReason: "",
    tempatLahir: "",
    tglLahir: "",
    pendidikan: "",
    agama: "",
    jenisKelamin: "",
    alamat: "",
    noHp: "",
    email: "",
    noKk: "",
    ibuKandung: "",
    ptkpStatus: "",
    bank: "",
    noRek: "",
    namaRek: "",
    ukuranBaju: "",
    seragamSudah: false,
    nameTagSudah: false,
    bpjsTkSegment: "none",
    bpjsTkNumber: "",
    bpjsKesStatus: "none",
    bpjsKesNumber: "",
    salaryStructureId: "",
    workRuleId: "",
    defaultShiftId: "",
    attendanceGpsMode: "locked",
    allowedAttendanceLokasiIds: [],
    monthlyBaseSalary: "",
    allowOvertime: false,
    overtimeHourlyRate: "",
    enrollBpjs: true,
    grantDashboardAccess: false,
    dashboardRole: "hr_admin",
    dashboardLokasiIds: [],
    dashboardPassword: "",
    contractNumber: "",
    contractStartDate: "",
    contractEndDate: "",
    annualLeaveQuota: "",
  };
}

export function EmployeesView({ initialLokasi }: { initialLokasi?: string }) {
  const {
    data,
    addEmployee,
    deleteEmployees,
    approveEmployee,
    rejectEmployee,
    bulkUpdateEmployeeWorkRule,
    importEmployeesFromExcel,
    resetEmployeePassword,
    showToast,
  } = useApp();
  const session = data.session!;
  const isKorlap = session.role === "korlap";
  const canEdit = session.role === "super_admin" || session.role === "hr_admin" || isKorlap;
  const canSeeInternal = canViewInternalStaff(session);
  const scopedLocIds = getSessionScopedLocationIds(session);

  const [listTab, setListTab] = useState<"master" | "pending">("master");
  const [groupFilter, setGroupFilter] = useState<"all" | "internal" | "mitra">("all");
  const [search, setSearch] = useState("");
  const [lokasi, setLokasi] = useState(
    scopedLocIds && scopedLocIds.length === 1 ? scopedLocIds[0] : initialLokasi || ""
  );
  const [statusFilter, setStatusFilter] = useState("");
  const [contractFilter, setContractFilter] = useState<"" | "expiring" | "expired" | "PKWT" | "PKWTT">("");
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Employee | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewCvEmp, setPreviewCvEmp] = useState<Employee | null>(null);
  const [previewKtpEmp, setPreviewKtpEmp] = useState<Employee | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importMode, setImportMode] = useState<"cepat" | "lengkap" | null>(null);
  const [importInputKey, setImportInputKey] = useState(0);
  const [importFileName, setImportFileName] = useState("");
  const [importRows, setImportRows] = useState<EmployeeExcelImportRow[]>([]);
  const [importPreviewFilter, setImportPreviewFilter] = useState<"all" | "invalid" | "valid">("all");
  const [importParseErr, setImportParseErr] = useState<string | null>(null);
  const [importResultErrors, setImportResultErrors] = useState<string[]>([]);
  const [addError, setAddError] = useState<string | null>(null);
  const [addErrorField, setAddErrorField] = useState<keyof AddEmployeeFormState | null>(null);
  const addFormRef = useRef<HTMLFormElement | null>(null);

  // WhatsApp chat modal for registered applicants (Diterima / Belum Diterima / Konfirmasi)
  const [waChatEmp, setWaChatEmp] = useState<Employee | null>(null);
  const [waTemplateType, setWaTemplateType] = useState<WaApplicantTemplateType>("accepted");
  const [waMessage, setWaMessage] = useState("");
  const [waCopied, setWaCopied] = useState(false);

  const openWaChatModal = (emp: Employee, defaultType: WaApplicantTemplateType, overrideReason?: string) => {
    const locName = data.locations.find((l) => l.id === emp.lokasiId)?.nama || "Unit Penempatan";
    const companyName = data.settings.companyName || "Perusahaan";
    setWaChatEmp(emp);
    setWaTemplateType(defaultType);
    setWaCopied(false);
    setWaMessage(
      buildApplicantWaTemplate(defaultType, {
        nama: emp.nama,
        nik: emp.nik,
        companyName,
        lokasiName: locName,
        reason: overrideReason ?? emp.statusReason,
      })
    );
  };

  // Bulk work rule assignment & delete selection
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [bulkRuleId, setBulkRuleId] = useState<string>("");
  const [deleteConfirmIds, setDeleteConfirmIds] = useState<string[] | null>(null);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);

  // 5-step Add Employee Wizard state (controlled so step switching preserves inputs)
  const [addStep, setAddStep] = useState<number>(1);
  const [addForm, setAddForm] = useState<AddEmployeeFormState>(() =>
    makeInitialAddForm(false)
  );
  const updateAddField = <K extends keyof AddEmployeeFormState>(
    key: K,
    value: AddEmployeeFormState[K]
  ) => {
    setAddForm((prev) => ({ ...prev, [key]: value }));
    if (addErrorField === key) {
      setAddError(null);
      setAddErrorField(null);
    }
  };

  const focusAddField = (field: keyof AddEmployeeFormState, delayMs = 40) => {
    window.setTimeout(() => {
      const formEl = addFormRef.current;
      if (!formEl) return;
      const wrapper = formEl.querySelector<HTMLElement>(`[data-field="${String(field)}"]`);
      if (!wrapper) return;
      wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
      const target = wrapper.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
      );
      if (target) {
        try {
          target.focus({ preventScroll: true });
        } catch {
          target.focus();
        }
      }
    }, delayMs);
  };

  const triggerAddError = (
    field: keyof AddEmployeeFormState | null,
    message: string,
    targetStep?: number
  ) => {
    const stepChanged = typeof targetStep === "number" && targetStep !== addStep;
    if (typeof targetStep === "number") setAddStep(targetStep);
    setAddError(message);
    setAddErrorField(field);
    showToast(message, "error");
    if (field) {
      focusAddField(field, stepChanged ? 90 : 30);
    }
  };

  const addErrBorder = (field: keyof AddEmployeeFormState) =>
    addErrorField === field
      ? "border-red-500 ring-2 ring-red-200/80 focus:border-red-500"
      : "border-slate-300";

  const renderAddFieldError = (field: keyof AddEmployeeFormState) =>
    addErrorField === field && addError ? (
      <p className="mt-1 text-xs font-medium text-red-600 flex items-center gap-1">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{addError}</span>
      </p>
    ) : null;

  const scopedLocs = scopedLocIds
    ? data.locations.filter((l) => scopedLocIds.includes(l.id))
    : data.locations;

  const validatedImportRows = useMemo(() => {
    if (!importMode || importRows.length === 0) return [];
    const defaultLocId =
      scopedLocs[0]?.id || session.lokasiId || data.locations[0]?.id || "";
    return validateEmployeeExcelRows(importRows, {
      mode: importMode,
      existingEmployees: data.employees,
      availableLocations: scopedLocs,
      allLocations: data.locations,
      defaultLocId,
      banks: data.banks,
      salaryStructures: data.salaryStructures || [],
      workRules: data.workRules,
      shifts: data.shifts,
    });
  }, [
    importMode,
    importRows,
    scopedLocs,
    session.lokasiId,
    data.locations,
    data.employees,
    data.banks,
    data.salaryStructures,
    data.workRules,
    data.shifts,
  ]);

  const importValidCount = useMemo(
    () => validatedImportRows.filter((r) => r.valid).length,
    [validatedImportRows]
  );
  const importInvalidCount = validatedImportRows.length - importValidCount;
  const filteredValidatedImportRows = useMemo(() => {
    if (importPreviewFilter === "invalid") return validatedImportRows.filter((r) => !r.valid);
    if (importPreviewFilter === "valid") return validatedImportRows.filter((r) => r.valid);
    return validatedImportRows;
  }, [validatedImportRows, importPreviewFilter]);

  const allScoped = data.employees.filter((e) => {
    if (!canSeeInternal && e.isInternalStaff) return false;
    if (scopedLocIds && e.lokasiId && !scopedLocIds.includes(e.lokasiId)) return false;
    return true;
  });
  const pendingList = allScoped
    .filter((e) => e.status === "Menunggu ACC")
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));
  const rejectedList = allScoped
    .filter((e) => e.status === "Ditolak")
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));
  const base = allScoped
    .filter((e) => e.status !== "Menunggu ACC" && e.status !== "Ditolak")
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));

  const internalCount = base.filter((e) => e.isInternalStaff).length;
  const mitraEmpCount = base.filter((e) => !e.isInternalStaff).length;

  const q = search.toLowerCase();
  const filtered = base
    .filter((e) => {
      if (canSeeInternal && groupFilter === "internal" && !e.isInternalStaff) return false;
      if (canSeeInternal && groupFilter === "mitra" && e.isInternalStaff) return false;
      if (lokasi && e.lokasiId !== lokasi) return false;
      if (statusFilter && e.status !== statusFilter) return false;
      if (contractFilter) {
        const cs = getEmployeeContractStatus(e, TODAY_DATE);
        if (contractFilter === "expiring" && !(cs.level === "expired" || cs.level === "critical" || cs.level === "warning")) return false;
        if (contractFilter === "expired" && cs.level !== "expired") return false;
        if (contractFilter === "PKWT" && cs.contractType !== "PKWT") return false;
        if (contractFilter === "PKWTT" && cs.contractType !== "PKWTT") return false;
      }
      if (
        q &&
        !(
          e.nama.toLowerCase().includes(q) ||
          e.nik.includes(q) ||
          e.noKk.includes(q) ||
          (e.noId || "").toLowerCase().includes(q) ||
          (e.bagian || "").toLowerCase().includes(q) ||
          (e.jabatan || "").toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));

  const aktif = base.filter((e) => e.status === "Aktif").length;
  const cuti = base.filter((e) => e.status === "Cuti").length;
  const nonaktif = base.filter((e) => e.status === "Resign" || e.status === "Nonaktif").length;

  const selectedEmp = selectedEmpId ? data.employees.find((e) => e.id === selectedEmpId) : null;

  const openAddModal = () => {
    setAddError(null);
    setAddErrorField(null);
    setAddStep(1);
    const preferInternal = canSeeInternal && groupFilter === "internal";
    setAddForm(makeInitialAddForm(preferInternal));
    setShowAdd(true);
  };

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleCheckAllVisible = (visibleIds: string[]) => {
    const allChecked = visibleIds.length > 0 && visibleIds.every((id) => checkedIds.includes(id));
    if (allChecked) {
      setCheckedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setCheckedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleApplyBulkRule = () => {
    if (checkedIds.length === 0) return;
    const res = bulkUpdateEmployeeWorkRule(checkedIds, bulkRuleId);
    if (res.ok) {
      setCheckedIds([]);
      setBulkRuleId("");
    }
  };

  const validateAddStep = (
    step: number
  ): { field: keyof AddEmployeeFormState; message: string } | null => {
    if (step === 1) {
      if (!addForm.status) return { field: "status", message: "Status karyawan wajib dipilih." };
      if (!addForm.nama.trim()) return { field: "nama", message: "Nama lengkap wajib diisi." };
      if (addForm.nik.length !== 16) return { field: "nik", message: "NIK wajib tepat 16 digit angka." };
      if (!addForm.lokasiId) return { field: "lokasiId", message: "Lokasi penempatan wajib dipilih." };
      if (!addForm.contractType) return { field: "contractType", message: "Status pekerja wajib dipilih." };
      if (addForm.isInternalStaff && !addForm.jabatan.trim()) {
        return { field: "jabatan", message: "Jabatan / Posisi wajib diisi untuk Staff Internal." };
      }
      if (!addForm.tglJoin) return { field: "tglJoin", message: "Tanggal join wajib diisi." };
    } else if (step === 2) {
      if (!addForm.tempatLahir.trim()) return { field: "tempatLahir", message: "Tempat lahir wajib diisi." };
      if (!addForm.tglLahir) return { field: "tglLahir", message: "Tanggal lahir wajib diisi." };
      if (!addForm.pendidikan) return { field: "pendidikan", message: "Pendidikan terakhir wajib dipilih." };
      if (addForm.noHp.length < 10) return { field: "noHp", message: "No HP / WA minimal 10 digit angka." };
      if (!addForm.isInternalStaff && !addForm.alamat.trim()) {
        return { field: "alamat", message: "Alamat lengkap wajib diisi." };
      }
      if (!addForm.isInternalStaff && addForm.noKk.length !== 16) {
        return { field: "noKk", message: "No KK wajib tepat 16 digit angka." };
      }
      if (addForm.isInternalStaff && addForm.noKk.length > 0 && addForm.noKk.length !== 16) {
        return { field: "noKk", message: "Jika diisi, No KK wajib tepat 16 digit angka." };
      }
      if (!addForm.isInternalStaff && !addForm.ibuKandung.trim()) {
        return { field: "ibuKandung", message: "Nama ibu kandung wajib diisi." };
      }
      if (!addForm.ptkpStatus) return { field: "ptkpStatus", message: "Status PTKP wajib dipilih." };
    } else if (step === 3) {
      if (addForm.noRek.trim() && addForm.noRek.trim().length < 6) {
        return {
          field: "noRek",
          message: "Jika diisi, No Rekening minimal 6 digit angka (atau kosongkan jika belum punya).",
        };
      }
    } else if (step === 5 && addForm.isInternalStaff) {
      const baseNum = Number(addForm.monthlyBaseSalary.replace(/[^\d]/g, "")) || 0;
      if (baseNum > 0 && addForm.allowOvertime) {
        const otRate = Number(addForm.overtimeHourlyRate.replace(/[^\d]/g, "")) || 0;
        if (otRate <= 0) {
          return {
            field: "overtimeHourlyRate",
            message: "Tarif Lembur per Jam wajib diisi (> Rp 0) jika aturan lembur dipilih Dibayar.",
          };
        }
      }
      if (addForm.grantDashboardAccess && addForm.dashboardPassword.trim().length > 0 && addForm.dashboardPassword.trim().length < 4) {
        return {
          field: "dashboardPassword",
          message: "Password akses dashboard minimal 4 karakter (atau kosongkan untuk default 12345).",
        };
      }
    }
    return null;
  };

  const goNextAddStep = () => {
    const err = validateAddStep(addStep);
    if (err) {
      triggerAddError(err.field, err.message);
      return;
    }
    setAddError(null);
    setAddErrorField(null);
    setAddStep((s) => Math.min(5, s + 1));
  };

  const handleAdd = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (addStep < 5) {
      goNextAddStep();
      return;
    }
    for (const s of [1, 2, 3, 5]) {
      const err = validateAddStep(s);
      if (err) {
        triggerAddError(err.field, err.message, s);
        return;
      }
    }
    setAddError(null);
    setAddErrorField(null);
    const resolvedStatus: EmployeeStatus = addForm.status || "Aktif";
    const resolvedContractType: ContractType = addForm.contractType || (addForm.isInternalStaff ? "PKWTT" : "PKWT");
    const resolvedPtkp: PtkpStatus = addForm.ptkpStatus || "TK/0";
    const resolvedQuota =
      addForm.annualLeaveQuota.trim() === ""
        ? (data.settings.defaultAnnualLeaveQuota ?? 12)
        : Math.max(0, Math.min(60, Number(addForm.annualLeaveQuota) || 0));
    const isOff = resolvedStatus === "Resign" || resolvedStatus === "Nonaktif";
    const baseSalNum = Number(addForm.monthlyBaseSalary.replace(/[^\d]/g, "")) || 0;
    const staffPkg: StaffSalaryPackage | undefined =
      addForm.isInternalStaff && baseSalNum > 0
        ? {
            monthlyBaseSalary: baseSalNum,
            allowances: [],
            allowOvertime: addForm.allowOvertime,
            overtimeHourlyRate: addForm.allowOvertime
              ? Number(addForm.overtimeHourlyRate.replace(/[^\d]/g, "")) || 0
              : 0,
            enrollBpjs: addForm.enrollBpjs,
          }
        : undefined;

    const res = addEmployee({
      noId: addForm.noId.trim() || undefined,
      nik: addForm.nik,
      noKk: addForm.noKk || (addForm.isInternalStaff ? addForm.nik : ""),
      nama: addForm.nama.trim(),
      status: resolvedStatus,
      lokasiId: addForm.lokasiId,
      contractType: resolvedContractType,
      bagian: addForm.bagian.trim() || undefined,
      jabatan: addForm.jabatan.trim() || undefined,
      tglJoin: addForm.tglJoin,
      tglKeluar: isOff ? addForm.tglKeluar || undefined : undefined,
      statusReason: isOff ? addForm.statusReason.trim() || undefined : undefined,
      tempatLahir: addForm.tempatLahir.trim() || "-",
      tglLahir: addForm.tglLahir,
      pendidikan: addForm.pendidikan,
      agama: addForm.agama || undefined,
      jenisKelamin: addForm.jenisKelamin || undefined,
      alamat: addForm.alamat.trim() || "-",
      noHp: addForm.noHp,
      email: addForm.email.trim() || undefined,
      ibuKandung: addForm.ibuKandung.trim() || "-",
      ptkpStatus: resolvedPtkp,
      bank: addForm.bank.trim(),
      noRek: addForm.noRek.trim(),
      namaRek: addForm.namaRek.trim() || undefined,
      ukuranBaju: addForm.ukuranBaju || undefined,
      seragamSudah: addForm.seragamSudah,
      nameTagSudah: addForm.nameTagSudah,
      bpjsTkSegment: addForm.bpjsTkSegment,
      bpjsTkNumber: addForm.bpjsTkNumber.trim() || undefined,
      bpjsKesStatus: addForm.bpjsKesStatus,
      bpjsKesNumber: addForm.bpjsKesNumber.trim() || undefined,
      isInternalStaff: addForm.isInternalStaff || undefined,
      attendanceGpsMode: addForm.isInternalStaff ? addForm.attendanceGpsMode : undefined,
      allowedAttendanceLokasiIds:
        addForm.isInternalStaff && addForm.attendanceGpsMode === "multi"
          ? Array.from(new Set([addForm.lokasiId, ...addForm.allowedAttendanceLokasiIds]))
          : undefined,
      staffSalaryPackage: staffPkg,
      salaryStructureId: addForm.isInternalStaff ? undefined : addForm.salaryStructureId || undefined,
      workRuleId: addForm.isInternalStaff ? "wr-8h-block" : addForm.workRuleId || undefined,
      defaultShiftId: addForm.defaultShiftId || undefined,
      contractNumber: addForm.contractNumber.trim() || undefined,
      contractStartDate: addForm.contractStartDate || addForm.tglJoin,
      contractEndDate:
        resolvedContractType === "PKWTT" ? undefined : addForm.contractEndDate || undefined,
      annualLeaveQuota: resolvedQuota,
      dashboardAccess:
        addForm.isInternalStaff && session.role === "super_admin" && addForm.grantDashboardAccess
          ? {
              role: addForm.dashboardRole,
              lokasiIds: addForm.dashboardLokasiIds.length > 0 ? addForm.dashboardLokasiIds : undefined,
              password: addForm.dashboardPassword.trim() || "12345",
            }
          : undefined,
    });
    if (!res.ok) {
      const msg = res.error || "Gagal menyimpan";
      const low = msg.toLowerCase();
      if (low.includes("nik")) triggerAddError("nik", msg, 1);
      else if (low.includes("no id") || low.includes("no. id")) triggerAddError("noId", msg, 1);
      else if (low.includes("lokasi")) triggerAddError("lokasiId", msg, 1);
      else if (low.includes("kk")) triggerAddError("noKk", msg, 2);
      else if (low.includes("hp") || low.includes("telepon")) triggerAddError("noHp", msg, 2);
      else if (low.includes("email")) triggerAddError("email", msg, 2);
      else if (low.includes("rekening")) triggerAddError("noRek", msg, 3);
      else triggerAddError(null, msg);
    } else {
      setAddError(null);
      setAddErrorField(null);
      setShowAdd(false);
    }
  };

  const pg = usePaged(filtered);

  if (selectedEmp) {
    return (
      <AdminEmployeeDetailView
        emp={selectedEmp}
        canEdit={canEdit}
        onBack={() => setSelectedEmpId(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Ringkasan Status Karyawan (ramping, bukan kotak besar) */}
      <div className="bg-white border border-slate-200 rounded-lg px-3.5 sm:px-4 py-2.5 grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-x-5 gap-y-1.5 sm:gap-x-0 text-[13px]">
        <div className="flex items-center justify-between sm:justify-start gap-2 sm:pr-4 sm:border-r sm:border-slate-200">
          <span className="text-xs font-medium text-slate-500">Total</span>
          <span className="font-bold tabular text-slate-900">{base.length}</span>
        </div>
        <div className="flex items-center justify-between sm:justify-start gap-2 sm:px-4 sm:border-r sm:border-slate-200">
          <span className="text-xs font-medium text-slate-500">Aktif</span>
          <span className="font-bold tabular text-emerald-700">{aktif}</span>
        </div>
        <div className="flex items-center justify-between sm:justify-start gap-2 sm:px-4 sm:border-r sm:border-slate-200">
          <span className="text-xs font-medium text-slate-500">Cuti</span>
          <span className="font-bold tabular text-amber-700">{cuti}</span>
        </div>
        <div className="flex items-center justify-between sm:justify-start gap-2 sm:pl-4">
          <span className="text-xs font-medium text-slate-500">Nonaktif / Resign</span>
          <span className="font-bold tabular text-slate-700">{nonaktif}</span>
        </div>
      </div>

      {/* Sub-tab: Data Karyawan (A-Z) | Menunggu ACC Pendaftaran */}
      {canEdit && (
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setListTab("master")}
            className={`px-3.5 py-1.5 rounded-md text-[13px] transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              listTab === "master"
                ? "bg-white text-brand font-semibold shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>Data Karyawan</span>
            <span className="text-[11px] font-bold tabular text-slate-500">({base.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setListTab("pending")}
            className={`px-3.5 py-1.5 rounded-md text-[13px] transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              listTab === "pending"
                ? "bg-white text-brand font-semibold shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>Menunggu ACC</span>
            {pendingList.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] tabular leading-none font-bold bg-amber-100 text-amber-800">
                {pendingList.length}
              </span>
            )}
          </button>
        </div>
      )}

      {listTab === "pending" && canEdit ? (
        <div className="space-y-4">
          {pendingList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-1">
              <div className="font-semibold text-slate-800 text-sm">Tidak ada pendaftaran baru</div>
              <div className="text-xs text-slate-500">
                Pendaftaran mandiri dari halaman login karyawan akan tampil di sini untuk di-ACC Admin.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {pendingList.map((e) => {
                const loc = data.locations.find((l) => l.id === e.lokasiId);
                return (
                  <div key={e.id} className="bg-white border border-amber-200 rounded-xl p-4 space-y-3 text-sm">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 font-bold text-sm flex items-center justify-center shrink-0">
                          {(e.nama.trim()[0] || "K").toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[15px] text-slate-900 truncate">{e.nama}</div>
                          <div className="text-xs text-slate-500 tabular truncate">
                            NIK {e.nik} &bull; Daftar: {e.registeredAt || fmtDateId(e.tglJoin)}
                          </div>
                        </div>
                      </div>
                      <StatusBadge status={e.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-2.5 border-t border-slate-100">
                      <div><span className="text-slate-500">No KK:</span> <span className="tabular font-medium text-slate-800">{e.noKk}</span></div>
                      <div><span className="text-slate-500">No HP:</span> <span className="tabular font-medium text-slate-800">{e.noHp}</span></div>
                      <div><span className="text-slate-500">Unit:</span> <span className="font-medium text-slate-800">{loc?.nama || "-"}</span></div>
                      <div><span className="text-slate-500">Pendidikan:</span> <span className="font-medium text-slate-800">{e.pendidikan}</span></div>
                      <div className="col-span-2"><span className="text-slate-500">Rekening:</span> <span className="tabular font-medium text-slate-800">{formatBankDisplay(e.bank, e.noRek, e.namaRek)}</span></div>
                      <div className="col-span-2"><span className="text-slate-500">Alamat:</span> <span className="text-slate-800">{e.alamat}</span></div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {e.cvDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewCvEmp(e)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-brand" />
                            <span>CV PDF</span>
                            <span className="text-[10px] text-slate-500 tabular">({formatFileSize(e.cvSize)})</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Tidak ada CV</span>
                        )}
                        {e.ktpDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewKtpEmp(e)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5 text-brand" />
                            <span>KTP</span>
                            <span className="text-[10px] text-slate-500 tabular">({formatFileSize(e.ktpSize)})</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">&bull; Tanpa KTP</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => openWaChatModal(e, "accepted")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> Chat WA
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget(e);
                            setRejectReason("");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <UserX className="w-3.5 h-3.5" /> Tolak
                        </button>
                        <button
                          type="button"
                          onClick={() => approveEmployee(e.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Setujui (ACC)
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {rejectedList.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Riwayat Pendaftaran Ditolak ({rejectedList.length})
              </div>
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                {rejectedList.map((e) => (
                  <div key={e.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 text-[13px] truncate">{e.nama}</div>
                      <div className="text-slate-500 tabular">
                        NIK {e.nik} {e.statusReason ? `• Alasan: ${e.statusReason}` : ""}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openWaChatModal(e, "rejected")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Chat WA
                      </button>
                      {e.cvDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewCvEmp(e)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-brand" /> CV
                        </button>
                      )}
                      {e.ktpDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewKtpEmp(e)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-brand" /> KTP
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => approveEmployee(e.id)}
                        className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100 cursor-pointer"
                      >
                        ACC Sekarang
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-[13px]">
        {canSeeInternal && internalCount > 0 && (
          <div className="flex items-center gap-1.5 pb-2.5 border-b border-slate-100 flex-wrap sm:flex-nowrap">
            {[
              { id: "all" as const, short: `Semua (${base.length})`, full: `Semua (${base.length})` },
              { id: "internal" as const, short: `Staff Internal (${internalCount})`, full: `Staff Internal (${internalCount})` },
              { id: "mitra" as const, short: `Lapangan (${mitraEmpCount})`, full: `Karyawan Lapangan / Mitra (${mitraEmpCount})` },
            ].map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setGroupFilter(seg.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 ${
                  groupFilter === seg.id
                    ? "bg-brand text-white"
                    : "bg-slate-100 text-slate-600 hover:text-slate-900"
                }`}
              >
                <span className="sm:hidden">{seg.short}</span>
                <span className="hidden sm:inline">{seg.full}</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:flex 2xl:flex-nowrap items-center gap-2 flex-1 min-w-0">
          <div className="relative 2xl:w-56 2xl:shrink-0">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, jabatan, NIK..."
              className="w-full pl-9 pr-3 rounded-md border border-slate-300 focus:outline-none focus:border-brand"
            />
          </div>
          <Select
            disabled={Boolean(scopedLocIds && scopedLocIds.length === 1)}
            value={lokasi}
            onChange={(e) => setLokasi(e.target.value)}
            className="w-full 2xl:w-48 px-3 rounded-md border border-slate-300 bg-white disabled:bg-slate-50"
          >
            <option value="">Semua Lokasi</option>
            {scopedLocs.map((l) => (
              <option key={l.id} value={l.id}>{l.nama}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full 2xl:w-40 px-3 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Status</option>
            {["Aktif", "Cuti", "Nonaktif", "Resign"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select
            value={contractFilter}
            onChange={(e) => setContractFilter(e.target.value as "" | "expiring" | "expired" | "PKWT" | "PKWTT")}
            className="w-full 2xl:w-44 px-3 rounded-md border border-slate-300 bg-white"
          >
            <option value="">Semua Kontrak</option>
            <option value="expiring">Kontrak Segera Habis / Expired</option>
            <option value="expired">Kontrak Sudah Habis</option>
            <option value="PKWT">PKWT (Kontrak)</option>
            <option value="PKWTT">PKWTT (Tetap)</option>
          </Select>
        </div>

        {canEdit && (
          <div className="grid grid-cols-3 sm:flex sm:flex-nowrap items-center sm:justify-end gap-1.5 sm:gap-2 shrink-0 sm:ml-auto w-full 2xl:w-auto">
            <button
              onClick={async () => {
                try {
                  await downloadExcel({
                    filename: `daftar_karyawan_${TODAY_DATE}.xlsx`,
                    sheetName: "Data Karyawan",
                    title: "Daftar Master Karyawan",
                    subtitle: `${data.settings.companyName} • Diekspor pada ${fmtDateId(TODAY_DATE)}`,
                    columns: [
                      { header: "No. ID", kind: "text" },
                      { header: "Nama Lengkap", kind: "text" },
                      { header: "NIK", kind: "text" },
                      { header: "Status", kind: "text", align: "center" },
                      { header: "Unit / Lokasi", kind: "text" },
                      { header: "Status Pekerja", kind: "text" },
                      { header: "Bagian", kind: "text" },
                      { header: "Jabatan", kind: "text" },
                      { header: "Tanggal Join", kind: "date" },
                      { header: "Lama Bekerja", kind: "text" },
                      { header: "Tanggal Keluar", kind: "date" },
                      { header: "Alasan Keluar", kind: "text" },
                      { header: "Tempat Lahir", kind: "text" },
                      { header: "Tanggal Lahir", kind: "date" },
                      { header: "Usia", kind: "text" },
                      { header: "Pendidikan", kind: "text" },
                      { header: "Agama", kind: "text" },
                      { header: "L/P", kind: "text", align: "center" },
                      { header: "Alamat", kind: "text" },
                      { header: "No HP", kind: "text" },
                      { header: "Email", kind: "text" },
                      { header: "No KK", kind: "text" },
                      { header: "Ibu Kandung", kind: "text" },
                      { header: "PTKP", kind: "text", align: "center" },
                      { header: "Bank", kind: "text" },
                      { header: "No Rekening", kind: "text" },
                      { header: "Nama di Rekening", kind: "text" },
                      { header: "Ukuran Baju", kind: "text", align: "center" },
                      { header: "Seragam", kind: "text", align: "center" },
                      { header: "Name Tag", kind: "text", align: "center" },
                      { header: "BPJS TK Segmen", kind: "text" },
                      { header: "No BPJS TK", kind: "text" },
                      { header: "BPJS Kes Status", kind: "text" },
                      { header: "No BPJS Kes", kind: "text" },
                      { header: "No Kontrak", kind: "text" },
                      { header: "Mulai Kontrak", kind: "date" },
                      { header: "Berakhir Kontrak", kind: "date" },
                      { header: "Kuota Cuti", kind: "text", align: "center" },
                    ],
                    rows: filtered.map((e) => [
                      e.noId || "",
                      e.nama,
                      e.nik,
                      e.status,
                      data.locations.find((l) => l.id === e.lokasiId)?.nama || "",
                      e.contractType || (e.isInternalStaff ? "PKWTT" : "PKWT"),
                      e.bagian || "",
                      e.jabatan || "",
                      e.tglJoin,
                      computeTenureLabel(e.tglJoin, e.tglKeluar, TODAY_DATE),
                      e.tglKeluar || "",
                      e.statusReason || "",
                      e.tempatLahir,
                      e.tglLahir,
                      computeAgeYears(e.tglLahir, TODAY_DATE),
                      e.pendidikan,
                      e.agama || "",
                      e.jenisKelamin || "",
                      e.alamat,
                      e.noHp,
                      e.email || "",
                      e.noKk,
                      e.ibuKandung,
                      e.ptkpStatus || "TK/0",
                      e.bank || "",
                      e.noRek || "",
                      e.namaRek || "",
                      e.ukuranBaju || "",
                      e.seragamSudah ? "Sudah" : "Belum",
                      e.nameTagSudah ? "Sudah" : "Belum",
                      formatBpjsTkLabel(e.bpjsTkSegment),
                      e.bpjsTkNumber || "",
                      formatBpjsKesLabel(e.bpjsKesStatus),
                      e.bpjsKesNumber || "",
                      e.contractNumber || "",
                      e.contractStartDate || "",
                      e.contractEndDate || "",
                      String(e.annualLeaveQuota ?? data.settings.defaultAnnualLeaveQuota ?? 12),
                    ]),
                  });
                  showToast("Daftar karyawan Excel (.xlsx) berhasil diunduh.");
                } catch {
                  showToast("Gagal membuat file Excel. Coba ulangi.");
                }
              }}
              className="btn-field inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 rounded-md border border-slate-300 bg-white font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap text-xs sm:text-[13px] min-w-0"
            >
              <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">Export</span>
              <span className="hidden sm:inline">Export Excel</span>
            </button>
            <button
              onClick={() => {
                setImportMode(null);
                setImportInputKey((k) => k + 1);
                setImportFileName("");
                setImportRows([]);
                setImportParseErr(null);
                setImportResultErrors([]);
                setShowImport(true);
              }}
              className="btn-field inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 rounded-md border border-slate-300 bg-white font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap text-xs sm:text-[13px] min-w-0"
            >
              <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="sm:hidden">Import</span>
              <span className="hidden sm:inline">Import Excel</span>
            </button>
            <button
              onClick={openAddModal}
              className="btn-field inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap text-xs sm:text-[13px] min-w-0"
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Tambah</span>
            </button>
          </div>
        )}
        </div>
      </div>

      {/* Bar Aksi Massal (muncul saat ada karyawan diceklis) */}
      {canEdit && checkedIds.length > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-[13px]">
          <div className="flex items-center gap-2 text-slate-800">
            <Layers className="w-4 h-4 text-brand shrink-0" />
            <span>
              <strong className="tabular text-brand">{checkedIds.length} karyawan</strong> dipilih — ubah skema kerja atau hapus terpilih:
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={bulkRuleId}
              onChange={(e) => setBulkRuleId(e.target.value)}
              className="w-full sm:w-64 px-3 rounded-md border border-slate-300 bg-white text-xs"
            >
              <option value="">Ikuti Default Perusahaan Masing-Masing</option>
              {data.workRules.map((wr) => (
                <option key={wr.id} value={wr.id}>
                  Pengecualian: {wr.nama}
                  {wr.useCustomDailyRate ? ` (Tarif Khusus ${fmtRp(wr.dailyRate)})` : " (Ikuti Tarif Perusahaan)"}
                </option>
              ))}
            </Select>
            <button
              type="button"
              onClick={handleApplyBulkRule}
              className="btn-field inline-flex items-center gap-1.5 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" /> Terapkan Skema
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteErr(null);
                setDeleteConfirmIds([...checkedIds]);
              }}
              className="btn-field inline-flex items-center gap-1.5 px-3.5 rounded-md border border-red-200 bg-white text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" /> Hapus Terpilih ({checkedIds.length})
            </button>
            <button
              type="button"
              onClick={() => setCheckedIds([])}
              className="btn-field px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-700 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Cards (< xl so 7-column table never overflows horizontally) */}
      <div className="xl:hidden space-y-2.5 text-sm">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">Tidak ada karyawan sesuai filter.</div>
        ) : (
          pg.rows.map((e) => {
            const loc = data.locations.find((l) => l.id === e.lokasiId);
            const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
            const isCustom = Boolean(e.workRuleId);
            const isChecked = checkedIds.includes(e.id);
            return (
              <div key={e.id} onClick={() => setSelectedEmpId(e.id)} className={`bg-white border rounded-lg p-4 space-y-2.5 cursor-pointer transition ${isChecked ? "border-brand ring-1 ring-brand/20" : "border-slate-200 hover:border-slate-300"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {canEdit && (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(ev) => ev.stopPropagation()}
                        onChange={() => toggleCheck(e.id)}
                        aria-label={`Pilih ${e.nama}`}
                        className="mt-1 accent-[#0F2D52] cursor-pointer shrink-0"
                      />
                    )}
                    {e.photo ? (
                      <img
                        src={e.photo}
                        alt={e.nama}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {(e.nama.trim()[0] || "K").toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{e.nama || "(Nama belum diisi)"}</span>
                        {e.isInternalStaff && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                            Staff Internal
                          </span>
                        )}
                      </div>
                      {e.jabatan && (
                        <div className="text-xs font-medium text-slate-600 truncate">{e.jabatan}</div>
                      )}
                      <div className="text-xs tabular mt-0.5 flex flex-wrap items-center gap-1.5">
                        {e.nik ? (
                          <span className="text-slate-500">NIK: {e.nik}</span>
                        ) : (
                          <span className="text-amber-700 font-semibold">NIK belum diisi</span>
                        )}
                        {getMissingEmployeeFields(e).length > 0 && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800">
                            Perlu dilengkapi
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={e.status} />
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-100 text-[13px]">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">Lokasi &amp; Skema</div>
                    <div className={`font-medium truncate ${loc ? "text-slate-900" : "text-amber-700"}`}>
                      {loc?.nama || "Lokasi belum dipilih"}
                    </div>
                    <div className="text-xs text-slate-500 tabular truncate">
                      {e.isInternalStaff ? (
                        e.staffSalaryPackage && e.staffSalaryPackage.monthlyBaseSalary > 0 ? (
                          <span className="text-brand font-medium">
                            Paket Individual &middot; {fmtRp(e.staffSalaryPackage.monthlyBaseSalary)}/bln
                          </span>
                        ) : (
                          <span className="text-amber-700 font-semibold">Paket Gaji Belum Diatur</span>
                        )
                      ) : resolveEmployeeSalaryStructure(data, e)?.salaryType === "monthly_fixed" ? (
                        <span className="text-brand font-medium">Gaji Bulanan Tetap</span>
                      ) : (
                        <>
                          {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot;{" "}
                          <span className={isCustom ? "text-amber-700 font-semibold" : "text-slate-500"}>
                            {isCustom ? "Khusus" : "Default"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">Rekening &amp; Kontrak</div>
                    <div className="tabular text-slate-800 truncate">{formatBankDisplay(e.bank, e.noRek)}</div>
                    {(() => {
                      const cs = getEmployeeContractStatus(e, TODAY_DATE);
                      const cls =
                        cs.level === "expired" || cs.level === "critical"
                          ? "text-red-700 font-semibold"
                          : cs.level === "warning"
                            ? "text-amber-700 font-semibold"
                            : "text-slate-500";
                      return (
                        <div className={`text-xs tabular truncate ${cls}`}>
                          {cs.contractType} &middot; {cs.label}
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1 text-[13px]" onClick={(ev) => ev.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setSelectedEmpId(e.id)}
                    className="flex-1 py-2 px-3 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Detail
                  </button>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => resetEmployeePassword(e.id)}
                        className="py-2 px-3 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        Reset PW
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteErr(null);
                          setDeleteConfirmIds([e.id]);
                        }}
                        className="py-2 px-3 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hapus
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (>= xl, zero horizontal scroll) */}
      <div className="hidden xl:block bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 text-left">
              {canEdit && (
                <th scope="col" className="py-3 pl-3 pr-1 w-8">
                  <input
                    type="checkbox"
                    checked={pg.rows.length > 0 && pg.rows.every((e) => checkedIds.includes(e.id))}
                    onChange={() => toggleCheckAllVisible(pg.rows.map((e) => e.id))}
                    aria-label="Pilih semua karyawan di halaman ini"
                    className="accent-[#0F2D52] cursor-pointer"
                  />
                </th>
              )}
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Karyawan &amp; NIK</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Lokasi &amp; Skema</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Kontak &amp; Bank</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Pend.</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Join</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Status</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {pg.rows.map((e) => {
              const loc = data.locations.find((l) => l.id === e.lokasiId);
              const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
              const isCustom = Boolean(e.workRuleId);
              const isChecked = checkedIds.includes(e.id);
              return (
                <tr key={e.id} onClick={() => setSelectedEmpId(e.id)} className={`hover:bg-slate-50 cursor-pointer ${isChecked ? "bg-sky-50/40" : ""}`}>
                  {canEdit && (
                    <td className="py-3 pl-3 pr-1" onClick={(ev) => ev.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleCheck(e.id)}
                        aria-label={`Pilih ${e.nama}`}
                        className="accent-[#0F2D52] cursor-pointer"
                      />
                    </td>
                  )}
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className="flex items-center gap-2.5">
                      {e.photo ? (
                        <img
                          src={e.photo}
                          alt={e.nama}
                          className="w-8 h-8 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {(e.nama.trim()[0] || "K").toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <span className="truncate">{e.nama || "(Nama belum diisi)"}</span>
                          {e.isInternalStaff && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                              Internal
                            </span>
                          )}
                          {getMissingEmployeeFields(e).length > 0 && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 shrink-0">
                              Belum lengkap
                            </span>
                          )}
                        </div>
                        {e.jabatan && (
                          <div className="text-[11px] font-medium text-slate-600 truncate">{e.jabatan}</div>
                        )}
                        <div className={`text-xs tabular ${e.nik ? "text-slate-500" : "text-amber-700 font-semibold"}`}>
                          {e.nik || "NIK belum diisi"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className={loc ? "text-slate-900" : "text-amber-700 font-medium"}>
                      {loc?.nama || "Lokasi belum dipilih"}
                    </div>
                    <div className="text-xs text-slate-500 tabular">
                      {(() => {
                        if (e.isInternalStaff) {
                          const pkg = e.staffSalaryPackage;
                          if (pkg && pkg.monthlyBaseSalary > 0) {
                            return (
                              <span className="text-brand font-medium">
                                Paket Individual &middot; {fmtRp(pkg.monthlyBaseSalary)}/bln
                              </span>
                            );
                          }
                          return (
                            <span className="text-amber-700 font-semibold">
                              Paket Gaji Belum Diatur
                            </span>
                          );
                        }
                        const empStr = resolveEmployeeSalaryStructure(data, e);
                        if (empStr?.salaryType === "monthly_fixed") {
                          return (
                            <span className="text-brand font-medium">
                              Bulanan Tetap &middot; {fmtRp(empStr.monthlyBaseSalary || 0)}/bln
                            </span>
                          );
                        }
                        return (
                          <>
                            {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot; {fmtRp(rule.dailyRate)}/hr &middot;{" "}
                            <span className={isCustom ? "text-amber-700 font-semibold" : "text-slate-500"}>
                              {isCustom ? "Khusus" : "Default"}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className="tabular text-slate-900">{e.noHp}</div>
                    <div className="text-xs text-slate-500 tabular truncate">{formatBankDisplay(e.bank, e.noRek)}</div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap text-slate-700">{e.pendidikan}</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap">
                    <div className="tabular text-slate-700">{fmtDateId(e.tglJoin)}</div>
                    {(() => {
                      const cs = getEmployeeContractStatus(e, TODAY_DATE);
                      const cls =
                        cs.level === "expired" || cs.level === "critical"
                          ? "text-red-700 font-semibold"
                          : cs.level === "warning"
                            ? "text-amber-700 font-semibold"
                            : "text-slate-500";
                      return (
                        <div className={`text-[11px] tabular ${cls}`}>
                          {cs.contractType} &middot; {cs.label}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap"><StatusBadge status={e.status} /></td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right whitespace-nowrap" onClick={(ev) => ev.stopPropagation()}>
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedEmpId(e.id)}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Detail
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => resetEmployeePassword(e.id)}
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Reset PW
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteErr(null);
                              setDeleteConfirmIds([e.id]);
                            }}
                            title={`Hapus ${e.nama}`}
                            className="px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Pager p={pg.pager} />
        </>
      )}

      {/* Reject Registration Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setRejectTarget(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              rejectEmployee(rejectTarget.id, rejectReason);
              setRejectTarget(null);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-3.5 text-sm shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-slate-900">Tolak Pendaftaran Karyawan</h3>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-slate-600">
              Pendaftar: <strong className="text-slate-900">{rejectTarget.nama}</strong> ({rejectTarget.nik})
            </p>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1">Alasan Penolakan*</label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Dokumen CV kurang lengkap / NIK tidak sesuai..."
                className="w-full p-3 rounded-md border border-slate-300"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = rejectTarget;
                  const reason = rejectReason.trim();
                  if (!reason) {
                    showToast("Isi alasan penolakan terlebih dahulu.");
                    return;
                  }
                  rejectEmployee(target.id, reason);
                  setRejectTarget(null);
                  openWaChatModal(target, "rejected", reason);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-[13px] font-semibold hover:bg-emerald-100 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Tolak &amp; Chat WA
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700 cursor-pointer"
              >
                Tolak Pendaftaran
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Chat WhatsApp Calon Karyawan (Template Diterima / Belum Diterima) */}
      {waChatEmp && (() => {
        const waPhone = formatWhatsAppPhone(waChatEmp.noHp);
        const locName = data.locations.find((l) => l.id === waChatEmp.lokasiId)?.nama || "Unit Penempatan";
        const companyName = data.settings.companyName || "Perusahaan";
        const waUrl = waPhone
          ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMessage)}`
          : null;
        const switchTemplate = (nextType: WaApplicantTemplateType) => {
          setWaTemplateType(nextType);
          setWaCopied(false);
          setWaMessage(
            buildApplicantWaTemplate(nextType, {
              nama: waChatEmp.nama,
              nik: waChatEmp.nik,
              companyName,
              lokasiName: locName,
              reason: waChatEmp.statusReason,
            })
          );
        };
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && setWaChatEmp(null)}
          >
            <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl text-sm">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-base text-slate-900 truncate">
                      Chat WhatsApp Calon Karyawan
                    </h3>
                    <div className="text-xs text-slate-500 truncate tabular">
                      {waChatEmp.nama} &bull; {waChatEmp.noHp || "Nomor WA belum diisi"} &bull; {locName}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => setWaChatEmp(null)}
                  className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-3.5 flex-1">
                {!waPhone && (
                  <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      Nomor HP/WA pendaftar belum valid atau belum diisi. Anda tetap dapat menyalin pesan di bawah ini secara manual.
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-600">Pilih Template Jawaban:</div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => switchTemplate("accepted")}
                      className={`px-2.5 py-2 rounded-md text-xs font-semibold cursor-pointer transition ${
                        waTemplateType === "accepted"
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                      }`}
                    >
                      Diterima (ACC)
                    </button>
                    <button
                      type="button"
                      onClick={() => switchTemplate("rejected")}
                      className={`px-2.5 py-2 rounded-md text-xs font-semibold cursor-pointer transition ${
                        waTemplateType === "rejected"
                          ? "bg-red-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                      }`}
                    >
                      Belum Diterima
                    </button>
                    <button
                      type="button"
                      onClick={() => switchTemplate("followup")}
                      className={`px-2.5 py-2 rounded-md text-xs font-semibold cursor-pointer transition ${
                        waTemplateType === "followup"
                          ? "bg-brand text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                      }`}
                    >
                      Konfirmasi Data
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Isi Pesan WhatsApp (dapat diubah sebelum dikirim):
                    </label>
                    <button
                      type="button"
                      onClick={() => switchTemplate(waTemplateType)}
                      className="text-[11px] font-medium text-brand hover:underline cursor-pointer"
                    >
                      Reset Template
                    </button>
                  </div>
                  <textarea
                    rows={8}
                    value={waMessage}
                    onChange={(e) => {
                      setWaMessage(e.target.value);
                      setWaCopied(false);
                    }}
                    className="w-full p-3 rounded-lg border border-slate-300 text-[13px] leading-relaxed text-slate-800 focus:border-brand focus:ring-2 focus:ring-brand/15 outline-none"
                  />
                </div>
              </div>

              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== "undefined" && navigator.clipboard) {
                      navigator.clipboard.writeText(waMessage).then(() => {
                        setWaCopied(true);
                        showToast("Pesan WhatsApp berhasil disalin.");
                      });
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {waCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {waCopied ? "Tersalin" : "Salin Pesan"}
                </button>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setWaChatEmp(null)}
                    className="px-3.5 py-2 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Tutup
                  </button>
                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Buka Chat WhatsApp
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-300 text-slate-500 text-xs font-semibold cursor-not-allowed"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Nomor WA Tidak Valid
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {previewCvEmp?.cvDataUrl && (
        <CvPdfPreviewModal
          title={`Dokumen CV — ${previewCvEmp.nama}`}
          fileName={previewCvEmp.cvFileName}
          dataUrl={previewCvEmp.cvDataUrl}
          onClose={() => setPreviewCvEmp(null)}
        />
      )}

      {previewKtpEmp?.ktpDataUrl && (
        <KtpPreviewModal
          title={`Dokumen KTP — ${previewKtpEmp.nama}`}
          fileName={previewKtpEmp.ktpFileName}
          dataUrl={previewKtpEmp.ktpDataUrl}
          mimeType={previewKtpEmp.ktpMimeType}
          onClose={() => setPreviewKtpEmp(null)}
        />
      )}

      {/* Add Employee 5-Step Wizard Modal */}
      {showAdd && (() => {
        const chosenLoc = data.locations.find((l) => l.id === addForm.lokasiId);
        const defRule = resolveLocationDefaultWorkRule(data.workRules, chosenLoc);
        const locShifts = getShiftsForLocation(data.shifts, chosenLoc);
        const locStructures = (data.salaryStructures || []).filter(
          (s) => s.active && (!s.lokasiId || s.lokasiId === addForm.lokasiId)
        );
        const isOffStatus = addForm.status === "Resign" || addForm.status === "Nonaktif";
        const progressPct = Math.round((addStep / ADD_WIZARD_STEPS.length) * 100);
        const activeMeta = ADD_WIZARD_STEPS[addStep - 1];
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 overflow-hidden overscroll-none"
            onClick={(e) => e.target === e.currentTarget && setShowAdd(false)}
          >
            <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
              {/* Header + Progress Bar */}
              <div className="px-5 pt-4 pb-3 border-b border-slate-200 space-y-3 shrink-0">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-base text-slate-900">
                      {addForm.isInternalStaff ? "Tambah Staff Internal Baru" : "Tambah Karyawan Baru"}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Langkah {addStep} dari {ADD_WIZARD_STEPS.length} &bull;{" "}
                      <span className="font-medium text-brand">{activeMeta.title}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdd(false)}
                    aria-label="Tutup"
                    className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-200"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {ADD_WIZARD_STEPS.map((st) => {
                      const done = addStep > st.id;
                      const current = addStep === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            if (st.id <= addStep) {
                              setAddError(null);
                              setAddErrorField(null);
                              setAddStep(st.id);
                            } else if (st.id === addStep + 1) {
                              goNextAddStep();
                            }
                          }}
                          className={`text-left text-[10px] sm:text-[11px] truncate py-0.5 cursor-pointer transition ${
                            current
                              ? "font-semibold text-brand"
                              : done
                                ? "font-medium text-emerald-700"
                                : "text-slate-400"
                          }`}
                          title={st.title}
                        >
                          {st.id}. {st.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <form
                ref={addFormRef}
                onSubmit={handleAdd}
                autoComplete="off"
                className="flex flex-col flex-1 min-h-0"
                noValidate
              >
                <div className="p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm flex-1">
                  {addError && !addErrorField && (
                    <div className="p-3 rounded-md bg-red-50 text-red-700 border border-red-200 text-[13px] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{addError}</span>
                    </div>
                  )}

                  {addStep === 1 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {canSeeInternal && (
                        <div className="sm:col-span-2">
                          <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                            Kategori Karyawan*
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setAddForm((prev) => ({
                                  ...prev,
                                  isInternalStaff: false,
                                  grantDashboardAccess: false,
                                }));
                              }}
                              className={`text-left px-3 py-2.5 rounded-lg border transition cursor-pointer ${
                                !addForm.isInternalStaff
                                  ? "border-brand bg-brand/5 ring-1 ring-brand/20"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div className="text-[13px] font-semibold text-slate-900">
                                Karyawan Mitra / Lapangan
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Upah harian/shift sesuai lokasi penempatan &amp; masuk tagihan UCC mitra.
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAddForm((prev) => ({
                                  ...prev,
                                  isInternalStaff: true,
                                }));
                              }}
                              className={`text-left px-3 py-2.5 rounded-lg border transition cursor-pointer ${
                                addForm.isInternalStaff
                                  ? "border-brand bg-brand/5 ring-1 ring-brand/20"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div className="text-[13px] font-semibold text-slate-900">
                                Staff Internal / Kantor
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Gaji bulanan tetap, shift fleksibel, dikecualikan dari UCC &amp; invoice mitra.
                              </div>
                            </button>
                          </div>
                        </div>
                      )}
                      <div data-field="noId">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">No. ID (Opsional)</label>
                        <input
                          name="emp_add_noid"
                          autoComplete="off"
                          value={addForm.noId}
                          onChange={(e) => updateAddField("noId", e.target.value)}
                          placeholder="Contoh: 10042 / ID absensi"
                          className={`w-full px-3 py-2 rounded-md border tabular ${addErrBorder("noId")}`}
                        />
                        {renderAddFieldError("noId")}
                      </div>
                      <div data-field="status">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Status Karyawan*</label>
                        <Select
                          value={addForm.status}
                          onChange={(e) => updateAddField("status", e.target.value as EmployeeStatus | "")}
                          className={`w-full px-3 py-2 rounded-md border bg-white ${addErrBorder("status")}`}
                        >
                          <option value="">-- Pilih Status Karyawan --</option>
                          {EMPLOYEE_STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </Select>
                        {renderAddFieldError("status")}
                      </div>
                      <div data-field="nama" className="sm:col-span-2">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Lengkap*</label>
                        <input
                          name="emp_add_nama"
                          autoComplete="off"
                          value={addForm.nama}
                          onChange={(e) => updateAddField("nama", e.target.value)}
                          placeholder="Nama sesuai KTP"
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("nama")}`}
                        />
                        {renderAddFieldError("nama")}
                      </div>
                      <div data-field="nik">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">
                          NIK (16 Digit)*{" "}
                          {addForm.isInternalStaff && (
                            <span className="text-[11px] font-normal text-slate-500">· sekaligus login</span>
                          )}
                        </label>
                        <NumericInput
                          name="emp_add_nik"
                          value={addForm.nik}
                          onValueChange={(v) => updateAddField("nik", v)}
                          exactLength={16}
                          showCounter
                          placeholder="320401xxxxxxxxxx"
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("nik")}`}
                        />
                        {renderAddFieldError("nik")}
                      </div>
                      <div data-field="lokasiId">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">
                          {addForm.isInternalStaff ? "Unit / Lokasi Utama Absen*" : "Unit / Lokasi*"}
                        </label>
                        <Select
                          value={addForm.lokasiId}
                          onChange={(e) => {
                            const nextLocId = e.target.value;
                            setAddForm((prev) => ({
                              ...prev,
                              lokasiId: nextLocId,
                              defaultShiftId: "",
                              salaryStructureId: "",
                            }));
                            if (addErrorField === "lokasiId") {
                              setAddError(null);
                              setAddErrorField(null);
                            }
                          }}
                          className={`w-full px-3 py-2 rounded-md border bg-white ${addErrBorder("lokasiId")}`}
                        >
                          <option value="">-- Pilih Unit / Lokasi --</option>
                          {scopedLocs.map((l) => (
                            <option key={l.id} value={l.id}>{l.nama}</option>
                          ))}
                        </Select>
                        {renderAddFieldError("lokasiId")}
                      </div>
                      <div data-field="contractType">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Status Pekerja*</label>
                        <Select
                          value={addForm.contractType}
                          onChange={(e) => updateAddField("contractType", e.target.value as ContractType | "")}
                          className={`w-full px-3 py-2 rounded-md border bg-white ${addErrBorder("contractType")}`}
                        >
                          <option value="">-- Pilih Status Pekerja --</option>
                          {CONTRACT_TYPE_OPTIONS.map((ct) => (
                            <option key={ct.value} value={ct.value}>{ct.label}</option>
                          ))}
                        </Select>
                        {renderAddFieldError("contractType")}
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Bagian / Divisi (Opsional)</label>
                        <input
                          name="emp_add_bagian"
                          autoComplete="off"
                          value={addForm.bagian}
                          onChange={(e) => updateAddField("bagian", e.target.value)}
                          placeholder={addForm.isInternalStaff ? "Misal: HR & GA / Keuangan / Operasional" : "Misal: Operasional / Gudang"}
                          className="w-full px-3 py-2 rounded-md border border-slate-300"
                        />
                      </div>
                      <div data-field="jabatan">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">
                          {addForm.isInternalStaff ? "Jabatan / Posisi*" : "Jabatan / Posisi (Opsional)"}
                        </label>
                        <input
                          name="emp_add_jabatan"
                          autoComplete="off"
                          value={addForm.jabatan}
                          onChange={(e) => updateAddField("jabatan", e.target.value)}
                          placeholder={addForm.isInternalStaff ? "Misal: Admin HR, Staff Finance, Korlap" : "Misal: Operator Gudang / Admin"}
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("jabatan")}`}
                        />
                        {renderAddFieldError("jabatan")}
                      </div>
                      <div data-field="tglJoin" className="min-w-0">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Tanggal Join*</label>
                        <SingleDatePicker
                          value={addForm.tglJoin}
                          onChange={(iso) => updateAddField("tglJoin", iso)}
                          title="Pilih Tanggal Join"
                          ariaLabel="Tanggal Join"
                          placeholder="Pilih Tanggal Join"
                          borderClass={addErrorField === "tglJoin" ? "border-red-500 ring-2 ring-red-200/80" : undefined}
                          className="w-full"
                          heightClass="h-[38px]"
                        />
                        {renderAddFieldError("tglJoin")}
                      </div>
                      {isOffStatus && (
                        <>
                          <div className="min-w-0">
                            <label className="block text-[13px] font-medium text-red-700 mb-1">Tanggal Keluar (OFF)</label>
                            <SingleDatePicker
                              value={addForm.tglKeluar}
                              onChange={(iso) => updateAddField("tglKeluar", iso)}
                              allowClear
                              clearLabel="Kosongkan"
                              title="Pilih Tanggal Keluar (OFF)"
                              ariaLabel="Tanggal Keluar"
                              placeholder="Pilih Tanggal Keluar"
                              borderClass="border-red-300 hover:border-red-400"
                              className="w-full"
                              heightClass="h-[38px]"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[13px] font-medium text-red-700 mb-1">Alasan Keluar (OFF)</label>
                            <input
                              name="emp_add_status_reason"
                              autoComplete="off"
                              value={addForm.statusReason}
                              onChange={(e) => updateAddField("statusReason", e.target.value)}
                              placeholder="Contoh: Mengundurkan diri / Habis kontrak"
                              className="w-full px-3 py-2 rounded-md border border-red-300"
                            />
                          </div>
                        </>
                      )}
                      <div className="sm:col-span-2 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                        Lama bekerja akan dihitung otomatis:{" "}
                        <strong className="text-slate-800 tabular">
                          {addForm.tglJoin
                            ? computeTenureLabel(addForm.tglJoin, isOffStatus ? addForm.tglKeluar : undefined, TODAY_DATE)
                            : "-"}
                        </strong>
                      </div>
                    </div>
                  )}

                  {addStep === 2 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div data-field="tempatLahir">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Tempat Lahir*</label>
                        <input
                          name="emp_add_tempat_lahir"
                          autoComplete="off"
                          value={addForm.tempatLahir}
                          onChange={(e) => updateAddField("tempatLahir", e.target.value)}
                          placeholder="Contoh: Bandung"
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("tempatLahir")}`}
                        />
                        {renderAddFieldError("tempatLahir")}
                      </div>
                      <div data-field="tglLahir" className="min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[13px] font-medium text-slate-700">Tanggal Lahir*</label>
                          {addForm.tglLahir && (
                            <span className="text-[11px] font-medium text-brand tabular">
                              Usia: {computeAgeYears(addForm.tglLahir, TODAY_DATE)}
                            </span>
                          )}
                        </div>
                        <SingleDatePicker
                          value={addForm.tglLahir}
                          onChange={(iso) => updateAddField("tglLahir", iso)}
                          title="Pilih Tanggal Lahir"
                          ariaLabel="Tanggal Lahir"
                          placeholder="Pilih Tanggal Lahir"
                          borderClass={addErrorField === "tglLahir" ? "border-red-500 ring-2 ring-red-200/80" : undefined}
                          className="w-full"
                          heightClass="h-[38px]"
                        />
                        {renderAddFieldError("tglLahir")}
                      </div>
                      <div data-field="pendidikan">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Pendidikan*</label>
                        <Select
                          value={addForm.pendidikan}
                          onChange={(e) => updateAddField("pendidikan", e.target.value)}
                          className={`w-full px-3 py-2 rounded-md border bg-white ${addErrBorder("pendidikan")}`}
                        >
                          <option value="">-- Pilih Pendidikan --</option>
                          {EDUCATION_OPTIONS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </Select>
                        {renderAddFieldError("pendidikan")}
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Agama (Opsional)</label>
                        <Select
                          value={addForm.agama}
                          onChange={(e) => updateAddField("agama", e.target.value as ReligionType | "")}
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
                          value={addForm.jenisKelamin}
                          onChange={(e) => updateAddField("jenisKelamin", e.target.value as GenderCode | "")}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                        >
                          <option value="">-- Pilih --</option>
                          {GENDER_OPTIONS.map((g) => (
                            <option key={g.value} value={g.value}>{g.label}</option>
                          ))}
                        </Select>
                      </div>
                      <div data-field="noHp">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">No HP / WA*</label>
                        <NumericInput
                          name="emp_add_nohp"
                          value={addForm.noHp}
                          onValueChange={(v) => updateAddField("noHp", v)}
                          minLength={10}
                          maxLength={15}
                          showCounter
                          placeholder="08xxxxxxxxxx"
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("noHp")}`}
                        />
                        {renderAddFieldError("noHp")}
                      </div>
                      <div data-field="alamat" className="sm:col-span-2">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">
                          {addForm.isInternalStaff ? "Alamat Lengkap (Opsional)" : "Alamat Lengkap*"}
                        </label>
                        <textarea
                          name="emp_add_alamat"
                          autoComplete="off"
                          rows={2}
                          value={addForm.alamat}
                          onChange={(e) => updateAddField("alamat", e.target.value)}
                          placeholder="Alamat sesuai KTP / domisili"
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("alamat")}`}
                        />
                        {renderAddFieldError("alamat")}
                      </div>
                      <div data-field="email">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Email (Opsional)</label>
                        <input
                          type="email"
                          name="emp_add_email"
                          autoComplete="new-password"
                          value={addForm.email}
                          onChange={(e) => updateAddField("email", e.target.value)}
                          placeholder="nama@email.com"
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("email")}`}
                        />
                        {renderAddFieldError("email")}
                      </div>
                      <div data-field="noKk">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">
                          {addForm.isInternalStaff ? "No KK (16 Digit, Opsional)" : "No KK (16 Digit)*"}
                        </label>
                        <NumericInput
                          name="emp_add_nokk"
                          value={addForm.noKk}
                          onValueChange={(v) => updateAddField("noKk", v)}
                          exactLength={16}
                          showCounter
                          placeholder="320401xxxxxxxxxx"
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("noKk")}`}
                        />
                        {renderAddFieldError("noKk")}
                      </div>
                      <div data-field="ibuKandung">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">
                          {addForm.isInternalStaff ? "Nama Ibu Kandung (Opsional)" : "Nama Ibu Kandung*"}
                        </label>
                        <input
                          name="emp_add_ibu_kandung"
                          autoComplete="off"
                          value={addForm.ibuKandung}
                          onChange={(e) => updateAddField("ibuKandung", e.target.value)}
                          placeholder="Nama lengkap ibu kandung"
                          className={`w-full px-3 py-2 rounded-md border ${addErrBorder("ibuKandung")}`}
                        />
                        {renderAddFieldError("ibuKandung")}
                      </div>
                      <div data-field="ptkpStatus">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Status PTKP (PPh 21)*</label>
                        <Select
                          value={addForm.ptkpStatus}
                          onChange={(e) => updateAddField("ptkpStatus", e.target.value as PtkpStatus | "")}
                          className={`w-full px-3 py-2 rounded-md border bg-white ${addErrBorder("ptkpStatus")}`}
                        >
                          <option value="">-- Pilih Status PTKP --</option>
                          {PTKP_OPTIONS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </Select>
                        {renderAddFieldError("ptkpStatus")}
                      </div>
                    </div>
                  )}

                  {addStep === 3 && (
                    <div className="space-y-4">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            Rekening Bank (Opsional)
                          </h4>
                          <span className="text-[11px] text-slate-500">Boleh dikosongkan</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Bank (Opsional)</label>
                            <Select
                              value={addForm.bank}
                              onChange={(e) => {
                                const v = e.target.value;
                                setAddForm((prev) => ({
                                  ...prev,
                                  bank: v,
                                  noRek: v ? prev.noRek : "",
                                  namaRek: v ? prev.namaRek : "",
                                }));
                              }}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              <option value="">Belum Punya / Kosongkan</option>
                              {data.banks.map((b) => (
                                <option key={b} value={b}>{b}</option>
                              ))}
                            </Select>
                          </div>
                          <div data-field="noRek">
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">No Rekening (Opsional)</label>
                            <NumericInput
                              value={addForm.noRek}
                              onValueChange={(v) => updateAddField("noRek", v)}
                              maxLength={20}
                              showCounter
                              placeholder="Kosongkan jika belum punya"
                              className={`w-full px-3 py-2 rounded-md border ${addErrBorder("noRek")}`}
                            />
                            {renderAddFieldError("noRek")}
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Pemilik Rekening (Opsional)</label>
                            <input
                              name="emp_add_nama_rek"
                              autoComplete="off"
                              value={addForm.namaRek}
                              onChange={(e) => updateAddField("namaRek", e.target.value)}
                              placeholder="Diisi bila berbeda dengan nama karyawan"
                              className="w-full px-3 py-2 rounded-md border border-slate-300"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 pt-1">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600 border-b border-slate-100 pb-1.5">
                          Atribut Kerja
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Ukuran Baju</label>
                            <Select
                              value={addForm.ukuranBaju}
                              onChange={(e) => updateAddField("ukuranBaju", e.target.value as ShirtSize | "")}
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
                              value={addForm.seragamSudah ? "sudah" : "belum"}
                              onChange={(e) => updateAddField("seragamSudah", e.target.value === "sudah")}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              <option value="belum">Belum Diterima</option>
                              <option value="sudah">Sudah Diterima</option>
                            </Select>
                          </div>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Name Tag</label>
                            <Select
                              value={addForm.nameTagSudah ? "sudah" : "belum"}
                              onChange={(e) => updateAddField("nameTagSudah", e.target.value === "sudah")}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              <option value="belum">Belum Diterima</option>
                              <option value="sudah">Sudah Diterima</option>
                            </Select>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {addStep === 4 && (
                    <div className="space-y-4">
                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
                        <div>
                          <h4 className="font-semibold text-[13px] text-slate-900">BPJS Ketenagakerjaan (TK)</h4>
                          <p className="text-xs text-slate-500">Pilih segmen kepesertaan sesuai aturan pemerintah.</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Segmen BPJS TK</label>
                            <Select
                              value={addForm.bpjsTkSegment}
                              onChange={(e) => updateAddField("bpjsTkSegment", e.target.value as BpjsTkSegment)}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              {BPJS_TK_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </Select>
                            <p className="text-[11px] text-slate-500 mt-1">
                              {BPJS_TK_OPTIONS.find((o) => o.value === addForm.bpjsTkSegment)?.desc}
                            </p>
                          </div>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">No. KPJ / BPJS TK (Opsional)</label>
                            <input
                              name="emp_add_bpjstk"
                              autoComplete="off"
                              value={addForm.bpjsTkNumber}
                              onChange={(e) => updateAddField("bpjsTkNumber", e.target.value)}
                              placeholder="Contoh: 23045678901"
                              className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-3">
                        <div>
                          <h4 className="font-semibold text-[13px] text-slate-900">BPJS Kesehatan</h4>
                          <p className="text-xs text-slate-500">Pisahkan status PPU (potong payroll) dengan Mandiri/PBI.</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Status BPJS Kesehatan</label>
                            <Select
                              value={addForm.bpjsKesStatus}
                              onChange={(e) => updateAddField("bpjsKesStatus", e.target.value as BpjsKesStatus)}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              {BPJS_KES_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </Select>
                            <p className="text-[11px] text-slate-500 mt-1">
                              {BPJS_KES_OPTIONS.find((o) => o.value === addForm.bpjsKesStatus)?.desc}
                            </p>
                          </div>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">No. Kartu BPJS Kes (Opsional)</label>
                            <input
                              name="emp_add_bpjskes"
                              autoComplete="off"
                              value={addForm.bpjsKesNumber}
                              onChange={(e) => updateAddField("bpjsKesNumber", e.target.value)}
                              placeholder="13 digit nomor kartu"
                              className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {addStep === 5 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {addForm.isInternalStaff ? (
                        <>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">
                              Shift Default Staff Internal
                            </label>
                            <Select
                              value={addForm.defaultShiftId}
                              onChange={(e) => updateAddField("defaultShiftId", e.target.value)}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              <option value="">-- Pilih Shift (Opsional) --</option>
                              {data.shifts.map((sh) => (
                                <option key={sh.id} value={sh.id}>
                                  {sh.nama} ({sh.jamMasuk}–{sh.jamPulang})
                                </option>
                              ))}
                            </Select>
                          </div>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">
                              Mode Radius GPS Absensi
                            </label>
                            <Select
                              value={addForm.attendanceGpsMode}
                              onChange={(e) =>
                                updateAddField("attendanceGpsMode", e.target.value as AttendanceGpsMode)
                              }
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              {(["locked", "multi", "mobile"] as AttendanceGpsMode[]).map((m) => (
                                <option key={m} value={m}>
                                  {ATTENDANCE_GPS_MODE_LABELS[m].shortLabel}
                                </option>
                              ))}
                            </Select>
                          </div>
                          {addForm.attendanceGpsMode === "multi" && (
                            <div className="sm:col-span-2 rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                              <div className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                                <Navigation className="w-3.5 h-3.5 text-brand" />
                                Lokasi Tambahan yang Diizinkan Absen GPS
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {data.locations
                                  .filter((l) => l.id !== addForm.lokasiId)
                                  .map((loc) => {
                                    const active = addForm.allowedAttendanceLokasiIds.includes(loc.id);
                                    return (
                                      <button
                                        key={loc.id}
                                        type="button"
                                        onClick={() =>
                                          updateAddField(
                                            "allowedAttendanceLokasiIds",
                                            active
                                              ? addForm.allowedAttendanceLokasiIds.filter((id) => id !== loc.id)
                                              : [...addForm.allowedAttendanceLokasiIds, loc.id]
                                          )
                                        }
                                        className={`px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer transition ${
                                          active
                                            ? "border-brand bg-brand/10 text-brand"
                                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                        }`}
                                      >
                                        {loc.nama}
                                      </button>
                                    );
                                  })}
                              </div>
                            </div>
                          )}

                          {/* Paket Gaji Bulanan Tetap (Opsional — dapat diatur/diubah kapan saja di Payroll -> Gaji Staff Internal) */}
                          <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                            <div>
                              <div className="text-[13px] font-semibold text-slate-900 flex items-center gap-1.5">
                                <Wallet className="w-4 h-4 text-brand" />
                                Paket Gaji Bulanan Tetap (Opsional)
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Isi langsung sekarang atau kosongkan jika ingin diatur belakangan oleh Finance/HR di menu{" "}
                                <strong>Payroll → Struktur &amp; Paket Gaji (Paket Staff Internal)</strong>.
                              </p>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                  Gaji Pokok Bulanan (Rp)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step={50000}
                                  value={addForm.monthlyBaseSalary}
                                  onChange={(e) => updateAddField("monthlyBaseSalary", e.target.value)}
                                  placeholder="Contoh: 4500000 (atau kosongkan)"
                                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px] tabular"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-slate-700 mb-1">
                                  Aturan Lembur
                                </label>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      updateAddField("allowOvertime", false);
                                      updateAddField("overtimeHourlyRate", "");
                                    }}
                                    className={`px-2.5 py-2 rounded-md border text-xs font-medium cursor-pointer transition ${
                                      !addForm.allowOvertime
                                        ? "border-brand bg-brand/5 text-brand font-semibold"
                                        : "border-slate-200 bg-white text-slate-600"
                                    }`}
                                  >
                                    All-in (Rp 0)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateAddField("allowOvertime", true)}
                                    className={`px-2.5 py-2 rounded-md border text-xs font-medium cursor-pointer transition ${
                                      addForm.allowOvertime
                                        ? "border-brand bg-brand/5 text-brand font-semibold"
                                        : "border-slate-200 bg-white text-slate-600"
                                    }`}
                                  >
                                    Dibayar / Jam
                                  </button>
                                </div>
                              </div>
                              {addForm.allowOvertime && (
                                <div data-field="overtimeHourlyRate">
                                  <label className="block text-xs font-medium text-slate-700 mb-1">
                                    Tarif Lembur per Jam (Rp)*
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step={1000}
                                    value={addForm.overtimeHourlyRate}
                                    onChange={(e) => updateAddField("overtimeHourlyRate", e.target.value)}
                                    placeholder="Contoh: 25000"
                                    className={`w-full px-3 py-2 rounded-md border bg-white text-[13px] tabular ${addErrBorder("overtimeHourlyRate")}`}
                                  />
                                  {renderAddFieldError("overtimeHourlyRate")}
                                </div>
                              )}
                              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer self-center">
                                <input
                                  type="checkbox"
                                  checked={addForm.enrollBpjs}
                                  onChange={(e) => updateAddField("enrollBpjs", e.target.checked)}
                                  className="accent-brand"
                                />
                                <span>Ikut potongan BPJS standar kantor</span>
                              </label>
                            </div>
                          </div>

                          {/* Akses Login Dashboard Pengelola (Opsional — khusus Super Admin) */}
                          {session.role === "super_admin" && (
                            <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
                              <label className="flex items-start justify-between gap-3 cursor-pointer">
                                <div>
                                  <div className="text-[13px] font-semibold text-slate-900 flex items-center gap-1.5">
                                    <ShieldCheck className="w-4 h-4 text-brand" />
                                    Berikan Akses Login Dashboard Pengelola (Opsional)
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Aktifkan hanya jika staff ini juga bertugas mengelola sistem (HR Admin, Korlap, Finance, atau Super Admin). Login menggunakan NIK 16 digit yang sama.
                                  </p>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={addForm.grantDashboardAccess}
                                  onChange={(e) => updateAddField("grantDashboardAccess", e.target.checked)}
                                  className="mt-1 w-4 h-4 accent-brand shrink-0"
                                />
                              </label>
                              {addForm.grantDashboardAccess && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                                  <div>
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      Role Dashboard*
                                    </label>
                                    <Select
                                      value={addForm.dashboardRole}
                                      onChange={(e) =>
                                        updateAddField("dashboardRole", e.target.value as StaffRoleTemplate)
                                      }
                                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                                    >
                                      {(["hr_admin", "korlap", "finance", "super_admin"] as StaffRoleTemplate[]).map(
                                        (r) => (
                                          <option key={r} value={r}>
                                            {getStaffRoleMeta(r, data.settings.businessMode || "hybrid").label}
                                          </option>
                                        )
                                      )}
                                    </Select>
                                  </div>
                                  <div data-field="dashboardPassword">
                                    <label className="block text-xs font-medium text-slate-700 mb-1">
                                      Password Awal (Opsional)
                                    </label>
                                    <input
                                      type="text"
                                      name="emp_add_dash_pw"
                                      autoComplete="new-password"
                                      value={addForm.dashboardPassword}
                                      onChange={(e) => updateAddField("dashboardPassword", e.target.value)}
                                      placeholder="Kosong = default 12345"
                                      className={`w-full px-3 py-2 rounded-md border bg-white text-[13px] ${addErrBorder("dashboardPassword")}`}
                                    />
                                    {renderAddFieldError("dashboardPassword")}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="sm:col-span-2">
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">
                              Struktur Gaji (Tunjangan &amp; BPJS Otomatis)
                            </label>
                            <Select
                              value={addForm.salaryStructureId}
                              onChange={(e) => updateAddField("salaryStructureId", e.target.value)}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              <option value="">Ikuti Struktur Default Perusahaan</option>
                              {locStructures.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.nama} ({fmtRp(st.dailyRate)}/hr)
                                </option>
                              ))}
                            </Select>
                          </div>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Skema Kerja &amp; Upah</label>
                            <Select
                              value={addForm.workRuleId}
                              onChange={(e) => updateAddField("workRuleId", e.target.value)}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              <option value="">
                                Ikuti Default ({defRule.nama} &middot; {fmtRp(defRule.dailyRate)})
                              </option>
                              {data.workRules.map((wr) => {
                                const eff = resolveWorkRuleForLocation(wr, chosenLoc);
                                return (
                                  <option key={wr.id} value={wr.id}>
                                    Pengecualian: {wr.nama} ({fmtRp(eff.dailyRate)})
                                  </option>
                                );
                              })}
                            </Select>
                          </div>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Shift Default</label>
                            <Select
                              value={addForm.defaultShiftId}
                              onChange={(e) => updateAddField("defaultShiftId", e.target.value)}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              <option value="">-- Pilih Shift (Opsional) --</option>
                              {locShifts.map((sh) => (
                                <option key={sh.id} value={sh.id}>
                                  {sh.nama} ({sh.jamMasuk}–{sh.jamPulang})
                                </option>
                              ))}
                            </Select>
                          </div>
                        </>
                      )}
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">No. Kontrak (Opsional)</label>
                        <input
                          name="emp_add_contract_no"
                          autoComplete="off"
                          value={addForm.contractNumber}
                          onChange={(e) => updateAddField("contractNumber", e.target.value)}
                          placeholder="Contoh: PKWT/2026/001"
                          className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                        />
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Kuota Cuti / Tahun (Hari)</label>
                        <input
                          type="number"
                          name="emp_add_leave_quota"
                          autoComplete="off"
                          min={0}
                          max={60}
                          value={addForm.annualLeaveQuota}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === "") {
                              updateAddField("annualLeaveQuota", "");
                            } else {
                              const n = Math.max(0, Math.min(60, Number(raw) || 0));
                              updateAddField("annualLeaveQuota", String(n));
                            }
                          }}
                          placeholder={`Default: ${data.settings.defaultAnnualLeaveQuota ?? 12} hari`}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Mulai Kontrak</label>
                        <SingleDatePicker
                          value={addForm.contractStartDate}
                          onChange={(iso) => updateAddField("contractStartDate", iso)}
                          title="Pilih Tanggal Mulai Kontrak"
                          ariaLabel="Mulai Kontrak"
                          placeholder="Pilih Mulai Kontrak"
                          className="w-full"
                          heightClass="h-[38px]"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">
                          Berakhir Kontrak {addForm.contractType === "PKWTT" ? "(Tetap)" : ""}
                        </label>
                        <SingleDatePicker
                          value={addForm.contractType === "PKWTT" ? "" : addForm.contractEndDate}
                          onChange={(iso) => updateAddField("contractEndDate", iso)}
                          disabled={addForm.contractType === "PKWTT"}
                          allowClear
                          clearLabel="Kosongkan"
                          title="Pilih Tanggal Berakhir Kontrak"
                          ariaLabel="Berakhir Kontrak"
                          placeholder={addForm.contractType === "PKWTT" ? "Karyawan Tetap" : "Pilih Berakhir Kontrak"}
                          className="w-full"
                          heightClass="h-[38px]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer navigation */}
                <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setAddError(null);
                      setAddErrorField(null);
                      if (addStep === 1) setShowAdd(false);
                      else setAddStep((s) => Math.max(1, s - 1));
                    }}
                    className="btn-field px-3.5 rounded-md border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {addStep === 1 ? "Batal" : "Sebelumnya"}
                  </button>
                  <div className="flex items-center gap-2">
                    {addStep < 5 ? (
                      <button
                        type="button"
                        onClick={goNextAddStep}
                        className="btn-field px-4 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                      >
                        Lanjut &rarr;
                      </button>
                    ) : (
                      <button
                        type="submit"
                        className="btn-field px-4 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                      >
                        Simpan Karyawan
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Import Modal (Excel .xlsx — Pilihan Cepat & Lengkap) */}
      {showImport && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setShowImport(false)}
        >
          <div
            className={`bg-white border border-slate-200 rounded-lg w-full ${
              validatedImportRows.length > 0 ? "max-w-4xl" : "max-w-2xl"
            } max-h-[90dvh] flex flex-col overflow-hidden text-sm transition-all`}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-semibold text-base text-slate-900">
                  Import Massal Karyawan (Excel)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {importMode === null
                    ? "Pilih jenis template import sesuai kelengkapan data yang ingin dimasukkan."
                    : importMode === "cepat"
                      ? "Mode Cepat • 8 kolom data inti karyawan."
                      : "Mode Lengkap • 39 kolom sesuai urutan master data & PTKP setelah Ibu Kandung."}
                </p>
              </div>
              <button
                onClick={() => setShowImport(false)}
                aria-label="Tutup"
                className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Pilihan Mode: Cepat vs Lengkap */}
              {importMode === null ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setImportMode("cepat");
                        setImportInputKey((k) => k + 1);
                        setImportFileName("");
                        setImportRows([]);
                        setImportParseErr(null);
                        setImportResultErrors([]);
                      }}
                      className="text-left p-4 rounded-lg border border-slate-200 hover:border-brand hover:bg-slate-50/70 transition cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="w-9 h-9 rounded-md bg-brand/10 text-brand flex items-center justify-center shrink-0">
                            <Zap className="w-4 h-4" />
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500 tabular">
                            8 Kolom Inti
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 text-[15px]">
                          Import Cepat
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Template ringkas untuk input cepat: <strong>NIK, No KK, Nama, Lokasi, Bank, No Rekening, No HP, Tanggal Join</strong>. Data pribadi lainnya otomatis diisi nilai bawaan dan bisa dilengkapi belakangan.
                        </p>
                      </div>
                      <div className="text-xs font-semibold text-brand">
                        Pilih Import Cepat &rarr;
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setImportMode("lengkap");
                        setImportInputKey((k) => k + 1);
                        setImportFileName("");
                        setImportRows([]);
                        setImportParseErr(null);
                        setImportResultErrors([]);
                      }}
                      className="text-left p-4 rounded-lg border border-slate-200 hover:border-brand hover:bg-slate-50/70 transition cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <ClipboardList className="w-4 h-4" />
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-700 tabular">
                            39 Kolom Lengkap
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 text-[15px]">
                          Import Lengkap
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Seluruh master data karyawan sesuai urutan Excel Anda (kecuali kolom otomatis <em>NO, Check, Usia, Lama Bekerja</em> &amp; upload KTP/CV): <strong>No. ID, Data Kerja, Data OFF, Data Pribadi, PTKP setelah Nama Ibu, Bank Opsional, Atribut, BPJS TK &amp; Kes, Payroll &amp; Kontrak</strong>.
                        </p>
                      </div>
                      <div className="text-xs font-semibold text-brand">
                        Pilih Import Lengkap &rarr;
                      </div>
                    </button>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs text-slate-600 leading-relaxed">
                    Masing-masing mode menyediakan <strong>template Excel (.xlsx)</strong> lengkap dengan <strong>baris catatan pengisian di setiap kolom</strong> (otomatis dilewati saat unggah), <strong>dropdown pilihan langsung di sel Excel</strong>, sheet <strong>Panduan Pengisian &amp; Daftar Pilihan</strong>, serta format teks otomatis agar NIK/No KK/No HP/No Rekening tidak berubah menjadi E+15.
                  </div>
                </div>
              ) : (
                <>
                  {/* Switcher cepat antar mode di bagian atas */}
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-md bg-slate-100 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        if (importMode === "cepat") return;
                        setImportMode("cepat");
                        setImportInputKey((k) => k + 1);
                        setImportFileName("");
                        setImportRows([]);
                        setImportParseErr(null);
                        setImportResultErrors([]);
                      }}
                      className={`px-3 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        importMode === "cepat"
                          ? "bg-white text-brand border border-slate-200"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Import Cepat (8 Kolom)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (importMode === "lengkap") return;
                        setImportMode("lengkap");
                        setImportInputKey((k) => k + 1);
                        setImportFileName("");
                        setImportRows([]);
                        setImportParseErr(null);
                        setImportResultErrors([]);
                      }}
                      className={`px-3 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        importMode === "lengkap"
                          ? "bg-white text-brand border border-slate-200"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      Import Lengkap (39 Kolom)
                    </button>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                    {importMode === "cepat" ? (
                      <>
                        <div className="font-semibold text-slate-800">Kolom Template Cepat:</div>
                        <div>
                          <code>nik</code>, <code>no_kk</code>, <code>nama</code>, <code>lokasi</code>,{" "}
                          <code>bank</code>, <code>no_rek</code>, <code>no_hp</code>, <code>tgl_join</code>.
                        </div>
                        <div className="text-[11px] text-slate-500">
                          File template sudah memuat <strong>catatan pengisian di baris ke-2</strong> (tidak perlu dihapus saat unggah), <strong>dropdown pilihan lokasi &amp; bank</strong>, serta sheet <strong>Panduan Pengisian</strong>.
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold text-slate-800">Urutan 39 Kolom Template Lengkap:</div>
                        <div className="leading-relaxed">
                          <code>no_id</code>, <code>nama</code>, <code>nik</code>, <code>status</code>,{" "}
                          <code>unit</code>, <code>status_pekerja</code>, <code>bagian</code>, <code>jabatan</code>,{" "}
                          <code>tgl_join</code>, <code>tgl_keluar</code>, <code>alasan_keluar</code>,{" "}
                          <code>tempat_lahir</code>, <code>tgl_lahir</code>, <code>pendidikan</code>,{" "}
                          <code>agama</code>, <code>jenis_kelamin</code>, <code>alamat</code>, <code>no_hp</code>,{" "}
                          <code>email</code>, <code>no_kk</code>, <code>ibu_kandung</code>,{" "}
                          <code className="font-bold text-brand">ptkp</code>, <code>bank</code> (opsional),{" "}
                          <code>no_rek</code> (opsional), <code>nama_rek</code>, <code>ukuran_baju</code>,{" "}
                          <code>seragam</code>, <code>name_tag</code>, <code>bpjs_tk_segmen</code>,{" "}
                          <code>no_bpjs_tk</code>, <code>bpjs_kes_status</code>, <code>no_bpjs_kes</code>,{" "}
                          <code>struktur_gaji</code>, <code>skema_kerja</code>, <code>shift_default</code>,{" "}
                          <code>no_kontrak</code>, <code>mulai_kontrak</code>, <code>berakhir_kontrak</code>,{" "}
                          <code>kuota_cuti</code>.
                        </div>
                        <div className="text-[11px] text-slate-500">
                          File template sudah memuat <strong>catatan pengisian pada semua 39 kolom</strong> (baris ke-2 kuning, otomatis dilewati saat unggah), <strong>dropdown pilihan Excel</strong> untuk seluruh kolom pilihan, serta sheet <strong>Panduan Pengisian &amp; Daftar Pilihan</strong>. Format tanggal: <code>YYYY-MM-DD</code> atau <code>DD/MM/YYYY</code>.
                        </div>
                      </>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-medium text-slate-700">
                      Unggah File Excel {importMode === "cepat" ? "Template Cepat" : "Template Lengkap"} (.xlsx)
                    </label>
                    <input
                      key={importInputKey}
                      type="file"
                      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        setImportParseErr(null);
                        setImportResultErrors([]);
                        if (!file) {
                          setImportFileName("");
                          setImportRows([]);
                          return;
                        }
                        setImportFileName(file.name);
                        setImportPreviewFilter("all");
                        try {
                          const parsed = await readExcelFile(file);
                          const mapped: EmployeeExcelImportRow[] = parsed.rows.map((r) => ({
                            noId: r.no_id || r.noid || r.id_karyawan || r.no_scan || "",
                            nama: r.nama || r.nama_lengkap || r.nama_karyawan || "",
                            nik: r.nik || r.nik_16_digit || r.no_ktp || "",
                            status: r.status || r.status_karyawan || "",
                            lokasi: r.unit || r.lokasi || r.lokasi_penempatan || "",
                            contractType: r.status_pekerja || r.status_kontrak || r.jenis_kontrak || r.contract_type || "",
                            bagian: r.bagian || r.divisi || r.departemen || "",
                            jabatan: r.jabatan || r.posisi || r.jabatan_posisi || "",
                            tglJoin: r.tgl_join || r.tanggal_join || r.tgl_masuk || r.tanggal_masuk || "",
                            tglKeluar: r.tgl_keluar || r.tanggal_keluar || r.tgl_off || r.data_off || "",
                            statusReason: r.alasan_keluar || r.alasan || r.alasan_off || "",
                            tempatLahir: r.tempat_lahir || r.tempatlahir || "",
                            tglLahir: r.tgl_lahir || r.tanggal_lahir || r.tgllahir || "",
                            pendidikan: r.pendidikan || r.pendidikan_terakhir || "",
                            agama: r.agama || "",
                            jenisKelamin: r.jenis_kelamin || r.l_p || r.lp || r.jk || r.gender || "",
                            alamat: r.alamat || r.alamat_lengkap || "",
                            noHp: r.no_hp || r.nohp || r.hp || r.telepon || r.no_hp_wa || "",
                            email: r.email || r.e_mail || "",
                            noKk: r.no_kk || r.nokk || r.kk || r.no_kk_16_digit || "",
                            ibuKandung: r.ibu_kandung || r.nama_ibu_kandung || r.nama_ibu || r.ibukandung || "",
                            ptkpStatus: r.ptkp || r.status_ptkp || "",
                            bank: r.bank || r.nama_bank || "",
                            noRek: r.no_rek || r.norek || r.no_rekening || r.rekening || "",
                            namaRek: r.nama_rek || r.nama_rekening || r.nama_di_rekening || r.atas_nama || "",
                            ukuranBaju: r.ukuran_baju || r.ukuranbaju || r.size_baju || "",
                            seragam: r.seragam || r.status_seragam || "",
                            nameTag: r.name_tag || r.nametag || r.status_name_tag || "",
                            bpjsTkSegment: r.bpjs_tk_segmen || r.bpjs_tk || r.segmen_bpjs_tk || "",
                            bpjsTkNumber: r.no_bpjs_tk || r.no_kpj || r.bpjs_tk_no || "",
                            bpjsKesStatus: r.bpjs_kes_status || r.bpjs_kesehatan || r.status_bpjs_kes || "",
                            bpjsKesNumber: r.no_bpjs_kes || r.no_bpjs_kesehatan || r.bpjs_kes_no || "",
                            salaryStructure: r.struktur_gaji || r.strukturgaji || r.salary_structure || "",
                            workRule: r.skema_kerja || r.skemakerja || r.skema_kerja_upah || r.work_rule || "",
                            defaultShift: r.shift_default || r.shiftdefault || r.shift || "",
                            contractNumber: r.no_kontrak || r.nomor_kontrak || "",
                            contractStartDate: r.mulai_kontrak || r.tgl_mulai_kontrak || "",
                            contractEndDate: r.berakhir_kontrak || r.tgl_berakhir_kontrak || r.akhir_kontrak || "",
                            annualLeaveQuota: r.kuota_cuti || r.cuti_tahunan || "",
                          }));
                          if (mapped.length === 0) {
                            setImportParseErr("File tidak berisi baris data karyawan di bawah header.");
                            setImportRows([]);
                            return;
                          }
                          setImportRows(mapped);
                        } catch (err) {
                          setImportRows([]);
                          setImportParseErr(
                            err instanceof Error
                              ? err.message
                              : "Gagal membaca file Excel (.xlsx). Pastikan file sesuai template."
                          );
                        }
                      }}
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                    />
                  </div>

                  {importParseErr && (
                    <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs">
                      {importParseErr}
                    </div>
                  )}

                  {validatedImportRows.length > 0 && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3 text-[13px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            Pratinjau Validasi — {importFileName}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 tabular">
                            Total {validatedImportRows.length} baris &bull;{" "}
                            <span className="text-emerald-700 font-semibold">{importValidCount} sesuai</span>
                            {importInvalidCount > 0 && (
                              <>
                                {" "}&bull;{" "}
                                <span className="text-red-700 font-semibold">
                                  {importInvalidCount} ada kesalahan isian
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {importInvalidCount > 0 && (
                          <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-white border border-slate-200 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setImportPreviewFilter("all")}
                              className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                                importPreviewFilter === "all"
                                  ? "bg-brand text-white"
                                  : "text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              Semua ({validatedImportRows.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setImportPreviewFilter("invalid")}
                              className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                                importPreviewFilter === "invalid"
                                  ? "bg-red-600 text-white"
                                  : "text-red-700 hover:bg-red-50"
                              }`}
                            >
                              Salah ({importInvalidCount})
                            </button>
                            <button
                              type="button"
                              onClick={() => setImportPreviewFilter("valid")}
                              className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                                importPreviewFilter === "valid"
                                  ? "bg-emerald-600 text-white"
                                  : "text-emerald-700 hover:bg-emerald-50"
                              }`}
                            >
                              Sesuai ({importValidCount})
                            </button>
                          </div>
                        )}
                      </div>

                      {importInvalidCount > 0 ? (
                        <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2 leading-relaxed">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            Ditemukan <strong>{importInvalidCount} baris</strong> dengan data yang tidak sesuai. Anda dapat memilih{" "}
                            <strong>Masukan yang Berhasil Saja</strong> atau{" "}
                            <strong>Tetap Masukan Semua</strong> (isian yang salah akan otomatis <strong>dikosongkan</strong> di aplikasi agar dapat Anda lengkapi secara manual).
                          </div>
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>Seluruh {importValidCount} baris sudah sesuai format dan siap dimasukkan ke data karyawan.</span>
                        </div>
                      )}

                      <div className="overflow-x-auto max-h-64 overflow-y-auto border border-slate-200 rounded-md bg-white">
                        <table className="w-full text-xs border-collapse">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0 z-10">
                            <tr>
                              <th className="text-left px-2.5 py-2 font-semibold whitespace-nowrap">#</th>
                              <th className="text-left px-2.5 py-2 font-semibold whitespace-nowrap">Status</th>
                              <th className="text-left px-2.5 py-2 font-semibold whitespace-nowrap">Nama</th>
                              <th className="text-left px-2.5 py-2 font-semibold whitespace-nowrap">NIK</th>
                              <th className="text-left px-2.5 py-2 font-semibold whitespace-nowrap">Lokasi</th>
                              <th className="text-left px-2.5 py-2 font-semibold whitespace-nowrap">Keterangan Validasi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredValidatedImportRows.map((row) => {
                              const hasErr = (f: string) => row.invalidFields.includes(f);
                              return (
                                <tr
                                  key={`${row.index}-${row.raw.nik}`}
                                  className={row.valid ? "hover:bg-slate-50/70" : "bg-red-50/35 hover:bg-red-50/60"}
                                >
                                  <td className="px-2.5 py-2 text-slate-400 tabular align-top whitespace-nowrap">
                                    #{row.rowNumber}
                                  </td>
                                  <td className="px-2.5 py-2 align-top whitespace-nowrap">
                                    {row.valid ? (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[11px]">
                                        <CheckCircle2 className="w-3 h-3" /> Sesuai
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 font-semibold text-[11px]">
                                        <AlertTriangle className="w-3 h-3" /> {row.issues.length} Salah
                                      </span>
                                    )}
                                  </td>
                                  <td
                                    className={`px-2.5 py-2 align-top whitespace-nowrap font-medium ${
                                      hasErr("nama") ? "text-red-700 bg-red-50/70" : "text-slate-800"
                                    }`}
                                  >
                                    {row.raw.nama?.trim() || "(Kosong)"}
                                  </td>
                                  <td
                                    className={`px-2.5 py-2 align-top whitespace-nowrap tabular ${
                                      hasErr("nik") ? "text-red-700 bg-red-50/70 font-semibold" : "text-slate-600"
                                    }`}
                                  >
                                    <div>{row.raw.nik?.trim() || "(Kosong)"}</div>
                                    {hasErr("nik") && (
                                      <div className="text-[10px] font-medium text-amber-700">
                                        &rarr; dikosongkan bila tetap masuk
                                      </div>
                                    )}
                                  </td>
                                  <td
                                    className={`px-2.5 py-2 align-top whitespace-nowrap ${
                                      hasErr("lokasi") ? "text-red-700 bg-red-50/70 font-semibold" : "text-slate-600"
                                    }`}
                                  >
                                    <div>{row.raw.lokasi?.trim() || row.sanitized.lokasiLabel || "Default"}</div>
                                    {hasErr("lokasi") && (
                                      <div className="text-[10px] font-medium text-amber-700">
                                        &rarr; dikosongkan bila tetap masuk
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-2.5 py-2 align-top min-w-[230px]">
                                    {row.valid ? (
                                      <span className="text-emerald-700">Semua isian valid</span>
                                    ) : (
                                      <ul className="space-y-1 text-[11px] text-red-700">
                                        {row.issues.map((iss, j) => (
                                          <li key={`${iss.field}-${j}`} className="leading-snug">
                                            <span className="font-semibold text-red-800">{iss.label}:</span>{" "}
                                            {iss.reason}
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {importResultErrors.length > 0 && (
                    <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1 max-h-36 overflow-y-auto">
                      <div className="font-semibold">Ringkasan Baris Dilewati:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {importResultErrors.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    </div>
                  )}


                  <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-100 text-[13px]">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const defaultLoc = scopedLocs[0] || data.locations[0];
                          const defaultBank = data.banks[0] || "BCA";
                          const locationOptions = (scopedLocs.length > 0 ? scopedLocs : data.locations)
                            .filter((l) => l.active)
                            .map((l) => l.nama);
                          const bankOptions = data.banks.length > 0 ? data.banks : ["BCA", "BRI", "BNI", "Mandiri"];
                          if (importMode === "cepat") {
                            await downloadExcel({
                              filename: "template_import_karyawan_cepat.xlsx",
                              sheetName: "Template Cepat",
                              includeGuide: true,
                              columns: [
                                {
                                  header: "nik",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Tepat 16 digit angka KTP tanpa spasi/tanda baca (harus unik).",
                                  example: "3204120102990021",
                                },
                                {
                                  header: "no_kk",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "16 digit angka No. KK (kosongkan = otomatis mengikuti NIK).",
                                  example: "3204120102990099",
                                },
                                {
                                  header: "nama",
                                  kind: "text",
                                  minWidth: 24,
                                  required: true,
                                  note: "Nama lengkap karyawan sesuai KTP.",
                                  example: "Ilham Maulana",
                                },
                                {
                                  header: "lokasi",
                                  kind: "text",
                                  minWidth: 26,
                                  required: false,
                                  note: "Pilih nama/kode lokasi penempatan di sistem (kosongkan = lokasi default pertama).",
                                  options: locationOptions,
                                  example: defaultLoc?.nama || "DC JNT KATAPANG",
                                },
                                {
                                  header: "bank",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Pilih nama bank transfer gaji (kosongkan jika belum ada rekening).",
                                  options: bankOptions,
                                  example: defaultBank,
                                },
                                {
                                  header: "no_rek",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Nomor rekening bank 6–20 digit angka tanpa spasi (kosongkan jika belum ada).",
                                  example: "2820410099",
                                },
                                {
                                  header: "no_hp",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Nomor HP/WhatsApp aktif 10–15 digit angka (awalan 08...).",
                                  example: "081220110021",
                                },
                                {
                                  header: "tgl_join",
                                  kind: "date",
                                  minWidth: 20,
                                  required: false,
                                  note: "Tanggal mulai kerja format YYYY-MM-DD atau DD/MM/YYYY (kosongkan = hari ini).",
                                  example: TODAY_DATE,
                                },
                              ],
                              rows: [
                                [
                                  "3204120102990021",
                                  "3204120102990099",
                                  "Ilham Maulana",
                                  defaultLoc?.nama || "DC JNT KATAPANG",
                                  defaultBank,
                                  "2820410099",
                                  "081220110021",
                                  TODAY_DATE,
                                ],
                              ],
                              preformatBlankRows: 200,
                              autoFilter: false,
                            });
                            showToast("Template Import Cepat (.xlsx) beserta catatan & panduan berhasil diunduh.");
                          } else {
                            const locShifts = getShiftsForLocation(data.shifts, defaultLoc);
                            const activeStructs = (data.salaryStructures || []).filter((s) => s.active);
                            const locStruct = activeStructs.find(
                              (s) => !s.lokasiId || s.lokasiId === defaultLoc?.id
                            );
                            const defRule = resolveLocationDefaultWorkRule(data.workRules, defaultLoc);
                            const structOptions = ["Default", ...activeStructs.map((s) => s.nama)];
                            const workRuleOptions = ["Default", ...data.workRules.map((w) => w.nama)];
                            const shiftOptions = ["Default", ...data.shifts.map((sh) => sh.nama)];
                            await downloadExcel({
                              filename: "template_import_karyawan_lengkap_39_kolom.xlsx",
                              sheetName: "Template Lengkap",
                              includeGuide: true,
                              columns: [
                                {
                                  header: "no_id",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Nomor ID / No. Scan / NIP internal karyawan (bebas, boleh dikosongkan).",
                                  example: "10042",
                                },
                                {
                                  header: "nama",
                                  kind: "text",
                                  minWidth: 24,
                                  required: true,
                                  note: "Nama lengkap karyawan sesuai KTP.",
                                  example: "Ilham Maulana",
                                },
                                {
                                  header: "nik",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Tepat 16 digit angka NIK KTP tanpa spasi (harus unik, belum terdaftar).",
                                  example: "3204120102990021",
                                },
                                {
                                  header: "status",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Status kerja karyawan (default: Aktif).",
                                  options: [...EMPLOYEE_STATUS_OPTIONS],
                                  example: "Aktif",
                                },
                                {
                                  header: "unit",
                                  kind: "text",
                                  minWidth: 26,
                                  required: false,
                                  note: "Pilih nama/kode unit atau lokasi penempatan di sistem (kosongkan = lokasi default).",
                                  options: locationOptions,
                                  example: defaultLoc?.nama || "DC JNT KATAPANG",
                                },
                                {
                                  header: "status_pekerja",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Jenis hubungan kerja: PKWT (Kontrak), PKWTT (Tetap), atau Harian (Lepas).",
                                  options: CONTRACT_TYPE_OPTIONS.map((o) => o.value),
                                  example: "PKWT",
                                },
                                {
                                  header: "bagian",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Nama divisi / departemen / bagian kerja.",
                                  example: "Operasional",
                                },
                                {
                                  header: "jabatan",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Nama posisi / jabatan karyawan.",
                                  example: "Operator Gudang",
                                },
                                {
                                  header: "tgl_join",
                                  kind: "date",
                                  minWidth: 20,
                                  required: false,
                                  note: "Tanggal masuk kerja format YYYY-MM-DD atau DD/MM/YYYY (kosongkan = hari ini).",
                                  example: TODAY_DATE,
                                },
                                {
                                  header: "tgl_keluar",
                                  kind: "date",
                                  minWidth: 20,
                                  required: false,
                                  note: "Tanggal keluar/OFF format YYYY-MM-DD atau DD/MM/YYYY (khusus status Resign/Nonaktif; kosongkan jika Aktif).",
                                  example: "",
                                },
                                {
                                  header: "alasan_keluar",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Alasan keluar / cuti / nonaktif (kosongkan jika status Aktif).",
                                  example: "",
                                },
                                {
                                  header: "tempat_lahir",
                                  kind: "text",
                                  minWidth: 20,
                                  required: true,
                                  note: "Kota/kabupaten tempat lahir sesuai KTP.",
                                  example: "Bandung",
                                },
                                {
                                  header: "tgl_lahir",
                                  kind: "date",
                                  minWidth: 20,
                                  required: true,
                                  note: "Tanggal lahir format YYYY-MM-DD atau DD/MM/YYYY (usia dihitung otomatis oleh sistem).",
                                  example: "1998-05-10",
                                },
                                {
                                  header: "pendidikan",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Pendidikan terakhir (default: SMA/SMK).",
                                  options: [...EDUCATION_OPTIONS],
                                  example: "SMA/SMK",
                                },
                                {
                                  header: "agama",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Agama sesuai KTP (dipakai juga untuk referensi THR keagamaan).",
                                  options: [...RELIGION_OPTIONS],
                                  example: "Islam",
                                },
                                {
                                  header: "jenis_kelamin",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Isi L (Laki-laki) atau P (Perempuan).",
                                  options: GENDER_OPTIONS.map((g) => g.value),
                                  example: "L",
                                },
                                {
                                  header: "alamat",
                                  kind: "text",
                                  minWidth: 34,
                                  required: true,
                                  note: "Alamat lengkap domisili / sesuai KTP.",
                                  example: "Jl. Raya Katapang No. 12, Kab. Bandung",
                                },
                                {
                                  header: "no_hp",
                                  kind: "text",
                                  minWidth: 20,
                                  required: true,
                                  note: "Nomor HP/WhatsApp aktif 10–15 digit angka (awalan 08...).",
                                  example: "081220110021",
                                },
                                {
                                  header: "email",
                                  kind: "text",
                                  minWidth: 24,
                                  required: false,
                                  note: "Alamat email karyawan (boleh dikosongkan).",
                                  example: "ilham@contoh.id",
                                },
                                {
                                  header: "no_kk",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Tepat 16 digit angka Nomor Kartu Keluarga tanpa spasi.",
                                  example: "3204120102990099",
                                },
                                {
                                  header: "ibu_kandung",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Nama lengkap ibu kandung (untuk keperluan administrasi HR & BPJS).",
                                  example: "Siti Aminah",
                                },
                                {
                                  header: "ptkp",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Status pajak PPh 21 (default: TK/0). TK=Tidak Kawin, K=Kawin, angka=jumlah tanggungan.",
                                  options: [...PTKP_OPTIONS],
                                  example: "TK/0",
                                },
                                {
                                  header: "bank",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Pilih nama bank transfer gaji (kosongkan jika belum ada rekening).",
                                  options: bankOptions,
                                  example: defaultBank,
                                },
                                {
                                  header: "no_rek",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Nomor rekening bank 6–20 digit angka tanpa spasi (kosongkan jika belum ada).",
                                  example: "2820410099",
                                },
                                {
                                  header: "nama_rek",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Nama pemilik rekening sesuai buku tabungan (kosongkan jika sama/belum ada).",
                                  example: "Ilham Maulana",
                                },
                                {
                                  header: "ukuran_baju",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Ukuran seragam/baju kerja.",
                                  options: [...SHIRT_SIZE_OPTIONS],
                                  example: "L",
                                },
                                {
                                  header: "seragam",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Status terima seragam kerja (Sudah / Belum).",
                                  options: ["Sudah", "Belum"],
                                  example: "Sudah",
                                },
                                {
                                  header: "name_tag",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Status terima ID Card / Name Tag (Sudah / Belum).",
                                  options: ["Sudah", "Belum"],
                                  example: "Sudah",
                                },
                                {
                                  header: "bpjs_tk_segmen",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Segmen BPJS TK: PU (Penerima Upah), BPU (Bukan Penerima Upah), atau Belum.",
                                  options: ["PU", "BPU", "Belum"],
                                  example: "PU",
                                },
                                {
                                  header: "no_bpjs_tk",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Nomor kartu BPJS Ketenagakerjaan / KPJ (isi jika sudah terdaftar).",
                                  example: "23045678901",
                                },
                                {
                                  header: "bpjs_kes_status",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Status BPJS Kesehatan: PPU (Perusahaan), Mandiri/PBI, atau Belum.",
                                  options: ["PPU", "Mandiri/PBI", "Belum"],
                                  example: "PPU",
                                },
                                {
                                  header: "no_bpjs_kes",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Nomor kartu BPJS Kesehatan (isi jika sudah terdaftar).",
                                  example: "0001234567890",
                                },
                                {
                                  header: "struktur_gaji",
                                  kind: "text",
                                  minWidth: 26,
                                  required: false,
                                  note: "Pilih nama Struktur Gaji di sistem (kosongkan atau pilih Default untuk ikuti lokasi).",
                                  options: structOptions,
                                  example: locStruct?.nama || "Default",
                                },
                                {
                                  header: "skema_kerja",
                                  kind: "text",
                                  minWidth: 24,
                                  required: false,
                                  note: "Pilih nama Skema Kerja/Upah di sistem (kosongkan atau pilih Default untuk ikuti lokasi).",
                                  options: workRuleOptions,
                                  example: defRule?.nama || "Default",
                                },
                                {
                                  header: "shift_default",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Pilih nama Shift bawaan karyawan (kosongkan = shift pertama lokasi).",
                                  options: shiftOptions,
                                  example: locShifts[0]?.nama || data.shifts[0]?.nama || "Default",
                                },
                                {
                                  header: "no_kontrak",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Nomor surat kontrak PKWT/PKWTT (boleh dikosongkan).",
                                  example: "PKWT/2026/001",
                                },
                                {
                                  header: "mulai_kontrak",
                                  kind: "date",
                                  minWidth: 20,
                                  required: false,
                                  note: "Tanggal mulai kontrak format YYYY-MM-DD atau DD/MM/YYYY (boleh kosong).",
                                  example: TODAY_DATE,
                                },
                                {
                                  header: "berakhir_kontrak",
                                  kind: "date",
                                  minWidth: 20,
                                  required: false,
                                  note: "Tanggal berakhir kontrak PKWT format YYYY-MM-DD atau DD/MM/YYYY (kosongkan jika PKWTT/tetap).",
                                  example: "",
                                },
                                {
                                  header: "kuota_cuti",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Jatah cuti tahunan berupa angka 0–60 hari (kosongkan = default perusahaan).",
                                  example: String(data.settings.defaultAnnualLeaveQuota ?? 12),
                                },
                              ],
                              rows: [
                                [
                                  "10042",
                                  "Ilham Maulana",
                                  "3204120102990021",
                                  "Aktif",
                                  defaultLoc?.nama || "DC JNT KATAPANG",
                                  "PKWT",
                                  "Operasional",
                                  "Operator Gudang",
                                  TODAY_DATE,
                                  "",
                                  "",
                                  "Bandung",
                                  "1998-05-10",
                                  "SMA/SMK",
                                  "Islam",
                                  "L",
                                  "Jl. Raya Katapang No. 12, Kab. Bandung",
                                  "081220110021",
                                  "ilham@contoh.id",
                                  "3204120102990099",
                                  "Siti Aminah",
                                  "TK/0",
                                  defaultBank,
                                  "2820410099",
                                  "Ilham Maulana",
                                  "L",
                                  "Sudah",
                                  "Sudah",
                                  "PU",
                                  "23045678901",
                                  "PPU",
                                  "0001234567890",
                                  locStruct?.nama || "",
                                  defRule?.nama || "",
                                  locShifts[0]?.nama || data.shifts[0]?.nama || "",
                                  "PKWT/2026/001",
                                  TODAY_DATE,
                                  "",
                                  String(data.settings.defaultAnnualLeaveQuota ?? 12),
                                ],
                              ],
                              preformatBlankRows: 200,
                              autoFilter: false,
                            });
                            showToast("Template Import Lengkap 39 Kolom (.xlsx) beserta catatan & panduan berhasil diunduh.");
                          }
                        } catch {
                          showToast("Gagal membuat template Excel.");
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      {importMode === "cepat" ? "Download Template Cepat" : "Download Template Lengkap"}
                    </button>

                    <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                      {importRows.length > 0 && importInvalidCount > 0 ? (
                        <>
                          <button
                            type="button"
                            disabled={importValidCount === 0}
                            onClick={() => {
                              const res = importEmployeesFromExcel(importRows, {
                                mode: importMode,
                                policy: "valid_only",
                              });
                              if (res.added > 0) {
                                setImportRows([]);
                                setImportFileName("");
                                setImportInputKey((k) => k + 1);
                                setShowImport(false);
                              } else if (res.errors.length > 0) {
                                setImportResultErrors(res.errors);
                              }
                            }}
                            className="px-3.5 py-2 rounded-md border border-brand bg-white text-brand font-semibold hover:bg-brand/5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                          >
                            Masukan yang Berhasil Saja ({importValidCount})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = importEmployeesFromExcel(importRows, {
                                mode: importMode,
                                policy: "include_invalid",
                              });
                              if (res.added > 0) {
                                setImportRows([]);
                                setImportFileName("");
                                setImportInputKey((k) => k + 1);
                                setShowImport(false);
                              }
                            }}
                            className="px-4 py-2 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-700 cursor-pointer whitespace-nowrap"
                          >
                            Tetap Masukan Semua ({validatedImportRows.length})
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={importRows.length === 0}
                          onClick={() => {
                            const res = importEmployeesFromExcel(importRows, {
                              mode: importMode,
                              policy: "valid_only",
                            });
                            if (res.errors.length > 0) {
                              setImportResultErrors(res.errors);
                              if (res.added > 0) setImportRows([]);
                            } else {
                              setShowImport(false);
                            }
                          }}
                          className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                        >
                          {importValidCount > 0 ? `Konfirmasi Import (${importValidCount})` : "Konfirmasi Import"}
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Data Karyawan */}
      {deleteConfirmIds && deleteConfirmIds.length > 0 && (() => {
        const targets = data.employees.filter((e) => deleteConfirmIds.includes(e.id));
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && setDeleteConfirmIds(null)}
          >
            <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md p-5 space-y-4 text-sm">
              <div className="space-y-1.5">
                <h3 className="font-semibold text-base text-slate-900">
                  Hapus {targets.length === 1 ? "Data Karyawan" : `${targets.length} Data Karyawan`}?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {targets.length === 1 && targets[0] ? (
                    <>
                      Data master <strong>{targets[0].nama}</strong> (NIK{" "}
                      <span className="tabular font-medium">{targets[0].nik}</span>) akan dihapus dari daftar karyawan.
                    </>
                  ) : (
                    <>
                      Sebanyak <strong className="tabular">{targets.length} karyawan</strong> terpilih akan dihapus dari daftar master karyawan:
                    </>
                  )}
                </p>
                {targets.length > 1 && (
                  <ul className="max-h-36 overflow-y-auto bg-slate-50 border border-slate-200 rounded-md p-2.5 space-y-1 text-xs text-slate-700">
                    {targets.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2">
                        <span className="font-medium truncate">{t.nama}</span>
                        <span className="text-slate-500 tabular shrink-0">{t.nik}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2.5 leading-relaxed">
                  Catatan: Jika karyawan hanya berhenti kerja (resign) dan masih ingin menyimpan profilnya di arsip, Anda dapat mengubah statusnya menjadi <strong>Resign / Nonaktif</strong> pada menu Detail.
                </p>
                {deleteErr && (
                  <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs">
                    {deleteErr}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmIds(null);
                    setDeleteErr(null);
                  }}
                  className="btn-field px-3.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = deleteEmployees(deleteConfirmIds);
                    if (!res.ok) {
                      setDeleteErr(res.error || "Gagal menghapus data karyawan.");
                      return;
                    }
                    setCheckedIds((prev) => prev.filter((id) => !deleteConfirmIds.includes(id)));
                    setDeleteConfirmIds(null);
                    setDeleteErr(null);
                  }}
                  className="btn-field px-4 rounded-md bg-red-600 text-white hover:bg-red-700 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Ya, Hapus
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

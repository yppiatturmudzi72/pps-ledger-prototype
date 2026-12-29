"use client";

import React, { useMemo, useState } from "react";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  KeyRound,
  UserCheck,
  UserX,
  ShieldCheck,
  MapPin,
  Wallet,
  X,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Navigation,
  Briefcase,
  ArrowRight,
  Upload,
  Download,
  Zap,
  ClipboardList,
} from "lucide-react";
import { useApp, type StaffExcelImportRow } from "@/lib/store";
import { TODAY_DATE, fmtRp } from "@/lib/seed";
import { downloadExcel, readExcelFile } from "@/lib/excel";
import type {
  AppModulePermission,
  AttendanceGpsMode,
  BusinessMode,
  StaffAccount,
  StaffRoleTemplate,
} from "@/lib/types";
import {
  ALL_MODULE_PERMISSIONS,
  ATTENDANCE_GPS_MODE_LABELS,
  JABATAN_SUGGESTIONS,
  ROLE_DEFAULT_PERMISSIONS,
  createDefaultStaffAccounts,
  formatStaffScopeLabel,
  getStaffRoleMeta,
} from "@/lib/staffConfig";
import { isStaffEnrolledBpjs } from "@/lib/payrollConfig";
import Select from "./Select";
import { NumericInput } from "./NumericInput";
import Pager, { usePaged } from "./Pager";

interface StaffFormState {
  id?: string;
  linkedEmployeeId?: string;
  nama: string;
  jabatan: string;
  noHp: string;
  username: string;
  password: string;
  role: StaffRoleTemplate;
  useCustomPermissions: boolean;
  customPermissions: AppModulePermission[];
  lokasiIds: string[];
  active: boolean;
  includeInAttendancePayroll: boolean;
  attendanceLokasiId: string;
  defaultShiftId: string;
  attendanceGpsMode: AttendanceGpsMode;
  allowedAttendanceLokasiIds: string[];
  nik: string;
  bank: string;
  noRek: string;
}

const ROLE_ORDER: StaffRoleTemplate[] = ["super_admin", "hr_admin", "korlap", "finance"];
const GPS_MODES: AttendanceGpsMode[] = ["locked", "multi", "mobile"];

export function StaffManagementPanel() {
  const {
    data,
    saveStaffAccount,
    importStaffAccountsFromExcel,
    toggleStaffAccount,
    deleteStaffAccount,
    resetStaffPassword,
    navigateTo,
    showToast,
  } = useApp();

  const businessMode: BusinessMode = data.settings.businessMode || "hybrid";
  const staffList: StaffAccount[] = useMemo(
    () =>
      data.staffAccounts && data.staffAccounts.length > 0
        ? data.staffAccounts
        : createDefaultStaffAccounts(),
    [data.staffAccounts]
  );

  const empMap = useMemo(
    () => new Map(data.employees.map((e) => [e.id, e])),
    [data.employees]
  );

  const defaultHqId = useMemo(
    () =>
      data.locations.find((l) => l.id === "loc-hq")?.id ||
      data.locations.find((l) => l.unitType === "internal")?.id ||
      data.locations[0]?.id ||
      "",
    [data.locations]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<StaffFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [showCustomPerms, setShowCustomPerms] = useState(false);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<StaffAccount | null>(null);
  const [resetNotice, setResetNotice] = useState<{ nama: string; username: string; pw: string } | null>(null);
  const [showStaffImport, setShowStaffImport] = useState(false);
  const [staffImportMode, setStaffImportMode] = useState<"cepat" | "lengkap" | null>(null);
  const [staffImportInputKey, setStaffImportInputKey] = useState(0);
  const [staffImportFileName, setStaffImportFileName] = useState("");
  const [staffImportRows, setStaffImportRows] = useState<StaffExcelImportRow[]>([]);
  const [staffImportParseErr, setStaffImportParseErr] = useState<string | null>(null);
  const [staffImportResultErrors, setStaffImportResultErrors] = useState<string[]>([]);
  const [staffStep, setStaffStep] = useState<1 | 2 | 3>(1);
  const pgStaff = usePaged(staffList, 8);

  const defaultShiftId = useMemo(
    () =>
      data.shifts.find((s) => s.id === "shf-pagi-8")?.id ||
      data.shifts[0]?.id ||
      "shf-pagi-8",
    [data.shifts]
  );

  // Daftar Staff Internal di Master Karyawan yang belum punya akses role dashboard
  const unlinkedInternalEmps = useMemo(() => {
    const linkedIds = new Set(staffList.map((s) => s.linkedEmployeeId).filter(Boolean));
    return data.employees
      .filter((e) => e.isInternalStaff && !linkedIds.has(e.id) && e.status !== "Ditolak")
      .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  }, [data.employees, staffList]);

  const activeCount = staffList.filter((s) => s.active).length;
  const payrollLinkedCount = staffList.filter((s) => Boolean(s.linkedEmployeeId)).length;

  const openAddModal = () => {
    setFormError(null);
    setShowCustomPerms(false);
    setStaffStep(1);
    setForm({
      linkedEmployeeId: undefined,
      nama: "",
      jabatan: "",
      noHp: "",
      username: "",
      password: "",
      role: "hr_admin",
      useCustomPermissions: false,
      customPermissions: [...ROLE_DEFAULT_PERMISSIONS.hr_admin],
      lokasiIds: [],
      active: true,
      includeInAttendancePayroll: true,
      attendanceLokasiId: defaultHqId,
      defaultShiftId,
      attendanceGpsMode: "locked",
      allowedAttendanceLokasiIds: [],
      nik: "",
      bank: data.banks[0] || "BCA",
      noRek: "",
    });
    setModalOpen(true);
  };

  const handleLinkExistingEmp = (empId: string) => {
    if (!empId) {
      setForm((prev) => (prev ? { ...prev, linkedEmployeeId: undefined } : prev));
      return;
    }
    const emp = data.employees.find((e) => e.id === empId);
    if (!emp) return;
    setForm((prev) =>
      prev
        ? {
            ...prev,
            linkedEmployeeId: emp.id,
            nama: emp.nama,
            jabatan: emp.jabatan || prev.jabatan || "Staff Internal",
            noHp: emp.noHp && emp.noHp !== "-" ? emp.noHp : prev.noHp,
            username: emp.nik,
            password: prev.password || emp.password || "12345",
            includeInAttendancePayroll: true,
            attendanceLokasiId: emp.lokasiId || defaultHqId,
            defaultShiftId: emp.defaultShiftId || defaultShiftId,
            attendanceGpsMode: emp.attendanceGpsMode || "locked",
            allowedAttendanceLokasiIds: emp.allowedAttendanceLokasiIds
              ? [...emp.allowedAttendanceLokasiIds]
              : [],
            nik: emp.nik,
            bank: emp.bank || data.banks[0] || "BCA",
            noRek: emp.noRek && emp.noRek !== "-" ? emp.noRek : "",
          }
        : prev
    );
  };

  const openEditModal = (acc: StaffAccount) => {
    const linkedEmp = acc.linkedEmployeeId ? empMap.get(acc.linkedEmployeeId) : undefined;
    const hasCustom = Boolean(acc.customPermissions && acc.customPermissions.length > 0);
    setFormError(null);
    setShowCustomPerms(hasCustom);
    setStaffStep(1);
    setForm({
      id: acc.id,
      linkedEmployeeId: acc.linkedEmployeeId,
      nama: acc.nama,
      jabatan: acc.jabatan,
      noHp: acc.noHp || linkedEmp?.noHp || "",
      username: acc.username,
      password: data.settings.accountPasswords?.[acc.id] ?? acc.password,
      role: acc.role,
      useCustomPermissions: hasCustom,
      customPermissions: hasCustom
        ? [...(acc.customPermissions || [])]
        : [...ROLE_DEFAULT_PERMISSIONS[acc.role]],
      lokasiIds: acc.lokasiIds ? [...acc.lokasiIds] : [],
      active: acc.active,
      includeInAttendancePayroll: Boolean(acc.linkedEmployeeId),
      attendanceLokasiId: linkedEmp?.lokasiId || acc.lokasiIds?.[0] || defaultHqId,
      defaultShiftId: linkedEmp?.defaultShiftId || defaultShiftId,
      attendanceGpsMode: linkedEmp?.attendanceGpsMode || "locked",
      allowedAttendanceLokasiIds: linkedEmp?.allowedAttendanceLokasiIds
        ? [...linkedEmp.allowedAttendanceLokasiIds]
        : [],
      nik: linkedEmp?.nik || "",
      bank: linkedEmp?.bank || data.banks[0] || "BCA",
      noRek: linkedEmp?.noRek || "",
    });
    setModalOpen(true);
  };

  const handleRoleChange = (nextRole: StaffRoleTemplate) => {
    setForm((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        role: nextRole,
        customPermissions: prev.useCustomPermissions
          ? prev.customPermissions
          : [...ROLE_DEFAULT_PERMISSIONS[nextRole]],
      };
    });
  };

  const togglePermission = (mod: AppModulePermission) => {
    setForm((prev) => {
      if (!prev) return prev;
      const exists = prev.customPermissions.includes(mod);
      const next = exists
        ? prev.customPermissions.filter((m) => m !== mod)
        : [...prev.customPermissions, mod];
      return {
        ...prev,
        useCustomPermissions: true,
        customPermissions: next.length > 0 ? next : ["overview"],
      };
    });
  };

  const toggleScopeLocation = (locId: string) => {
    setForm((prev) => {
      if (!prev) return prev;
      const exists = prev.lokasiIds.includes(locId);
      const next = exists
        ? prev.lokasiIds.filter((id) => id !== locId)
        : [...prev.lokasiIds, locId];
      return { ...prev, lokasiIds: next };
    });
  };

  const toggleMultiAttendanceLoc = (locId: string) => {
    setForm((prev) => {
      if (!prev) return prev;
      const exists = prev.allowedAttendanceLokasiIds.includes(locId);
      const next = exists
        ? prev.allowedAttendanceLokasiIds.filter((id) => id !== locId)
        : [...prev.allowedAttendanceLokasiIds, locId];
      return { ...prev, allowedAttendanceLokasiIds: next };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setFormError(null);

    const res = saveStaffAccount({
      id: form.id,
      linkedEmployeeId: form.linkedEmployeeId,
      username: form.username,
      password: form.password,
      nama: form.nama,
      jabatan: form.jabatan,
      noHp: form.noHp,
      role: form.role,
      customPermissions: form.useCustomPermissions ? form.customPermissions : undefined,
      lokasiIds: form.lokasiIds.length > 0 ? form.lokasiIds : undefined,
      active: form.active,
      includeInAttendancePayroll: form.includeInAttendancePayroll,
      attendanceLokasiId: form.attendanceLokasiId,
      defaultShiftId: form.defaultShiftId,
      attendanceGpsMode: form.attendanceGpsMode,
      allowedAttendanceLokasiIds: form.allowedAttendanceLokasiIds,
      nik: form.nik,
      bank: form.bank,
      noRek: form.noRek,
    });
    if (!res.ok) {
      setFormError(res.error || "Gagal menyimpan akun staff.");
      return;
    }
    setModalOpen(false);
    setForm(null);
  };

  const handleResetPw = (acc: StaffAccount) => {
    const newPw = resetStaffPassword(acc.id);
    if (newPw) {
      setResetNotice({ nama: acc.nama, username: acc.username, pw: newPw });
    }
  };

  const handleToggle = (acc: StaffAccount) => {
    const res = toggleStaffAccount(acc.id);
    if (!res.ok && res.error) {
      setFormError(res.error);
    }
  };

  const handleConfirmDelete = () => {
    if (!confirmDeleteTarget) return;
    const res = deleteStaffAccount(confirmDeleteTarget.id);
    if (!res.ok && res.error) {
      setFormError(res.error);
    }
    setConfirmDeleteTarget(null);
  };

  const visibleModules = ALL_MODULE_PERMISSIONS.filter(
    (m) => !(businessMode === "direct" && m.id === "ucc")
  );

  return (
    <div className="space-y-4 text-sm">
      {/* Header & Ringkasan */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
              Hak Akses &amp; Role Dashboard Pengelola
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Kelola role login pengelola (Super Admin, HR Admin, Korlap, Keuangan), cakupan lokasi, serta izin modul sistem.
            </p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setStaffImportMode(null);
                setStaffImportInputKey((k) => k + 1);
                setStaffImportFileName("");
                setStaffImportRows([]);
                setStaffImportParseErr(null);
                setStaffImportResultErrors([]);
                setShowStaffImport(true);
              }}
              className="px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Import Excel
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="px-3.5 py-2 rounded-md bg-brand text-white hover:bg-brand-hover font-medium text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Akses Role
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4">
          <div className="border border-slate-200 rounded-md px-3.5 py-2.5 bg-slate-50/70">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Total Akun Pengelola
            </div>
            <div className="text-xl font-bold tabular text-slate-900 mt-0.5">
              {staffList.length} <span className="text-xs font-normal text-slate-500">({activeCount} aktif)</span>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md px-3.5 py-2.5 bg-slate-50/70">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Tertaut Absen &amp; Payroll
            </div>
            <div className="text-xl font-bold tabular text-brand mt-0.5">
              {payrollLinkedCount} <span className="text-xs font-normal text-slate-500">staff</span>
            </div>
          </div>
          <div className="border border-slate-200 rounded-md px-3.5 py-2.5 bg-slate-50/70">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Pemisahan Tagihan Mitra
            </div>
            <div className="text-xs font-medium text-emerald-700 mt-1 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Staff internal otomatis dikecualikan dari UCC &amp; Invoice Mitra
            </div>
          </div>
        </div>
      </div>

      {/* Pintasan Arsitektur HRIS: Data Karyawan di menu Karyawan, Paket Gaji & Kebijakan di menu Payroll */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => navigateTo({ page: "employees" })}
          className="text-left bg-white border border-slate-200 hover:border-brand/50 rounded-lg p-3.5 flex items-center justify-between gap-3 cursor-pointer transition group"
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-brand shrink-0" />
              Master Data &amp; Tambah Staff Internal
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              Tambah karyawan internal baru, atur shift default, dan kelola profil HR satu pintu di menu Karyawan.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-brand shrink-0 transition" />
        </button>
        <button
          type="button"
          onClick={() => navigateTo({ page: "payroll", subTab: "staff_gaji" })}
          className="text-left bg-white border border-slate-200 hover:border-brand/50 rounded-lg p-3.5 flex items-center justify-between gap-3 cursor-pointer transition group"
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-brand shrink-0" />
              Paket Gaji Bulanan &amp; Kebijakan Potongan Staff
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              Atur gaji pokok bulanan, tunjangan, lembur, BPJS kantor, dan aturan Alpa di Payroll → Struktur &amp; Paket Gaji (Paket Staff Internal).
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-brand shrink-0 transition" />
        </button>
      </div>

      {formError && !modalOpen && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-md px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {formError}
          </span>
          <button
            type="button"
            onClick={() => setFormError(null)}
            className="text-red-500 hover:text-red-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {resetNotice && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-md px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            Password sementara untuk <strong>{resetNotice.nama}</strong> (NIK{" "}
            <span className="tabular font-medium">{resetNotice.username}</span>):{" "}
            <code className="px-1.5 py-0.5 rounded bg-white border border-amber-300 font-bold text-slate-900">
              {resetNotice.pw}
            </code>
          </div>
          <button
            type="button"
            onClick={() => setResetNotice(null)}
            className="text-amber-700 hover:text-amber-950 font-medium cursor-pointer self-start sm:self-auto"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Daftar Akun Staff */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {/* Mobile Cards */}
        <div className="divide-y divide-slate-100 md:hidden">
          {pgStaff.rows.map((acc) => {
            const meta = getStaffRoleMeta(acc.role, businessMode);
            const linkedEmp = acc.linkedEmployeeId ? empMap.get(acc.linkedEmployeeId) : undefined;
            const pkg = linkedEmp?.staffSalaryPackage;
            const pkgAllowanceTotal = (pkg?.allowances || []).reduce((s, a) => s + (a.nominal || 0), 0);
            const gpsMode: AttendanceGpsMode = linkedEmp?.attendanceGpsMode || "locked";
            const isSelf = data.session?.id === acc.id;

            return (
              <div key={acc.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                      <span>{acc.nama}</span>
                      {isSelf && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand">
                          Anda
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600">
                      {acc.jabatan} &middot; <span className="font-mono tabular text-slate-500">NIK {acc.username}</span>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                      acc.active
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-100 text-slate-500 border-slate-200"
                    }`}
                  >
                    {acc.active ? "Aktif" : "Nonaktif"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-1 text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded p-2.5">
                  <div>
                    <span className="text-slate-400">Role:</span>{" "}
                    <span className="font-medium text-slate-800">{meta.label}</span>
                    {acc.customPermissions && acc.customPermissions.length > 0 && (
                      <span className="ml-1.5 text-[10px] font-medium text-brand">(Akses Kustom)</span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400">Cakupan:</span>{" "}
                    <span>{formatStaffScopeLabel(acc.lokasiIds, data.locations, acc.role)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Absen &amp; Gaji:</span>{" "}
                    {linkedEmp ? (
                      <span className="text-slate-800">
                        {ATTENDANCE_GPS_MODE_LABELS[gpsMode].shortLabel} &middot;{" "}
                        {pkg && pkg.monthlyBaseSalary > 0 ? (
                          <>
                            Pokok {fmtRp(pkg.monthlyBaseSalary)}
                            {pkgAllowanceTotal > 0 ? ` + Tunj. ${fmtRp(pkgAllowanceTotal)}` : ""}
                            {pkg.allowOvertime ? ` · Lembur ${fmtRp(pkg.overtimeHourlyRate)}/j` : " · All-in"}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigateTo({ page: "payroll", subTab: "staff_gaji" })}
                            className="text-amber-700 font-semibold hover:underline cursor-pointer"
                          >
                            Atur Gaji di Payroll →
                          </button>
                        )}
                      </span>
                    ) : (
                      <span className="text-slate-500">Pengelola Saja (Tidak ikut absen/gaji)</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(acc)}
                    className="px-2.5 py-1.5 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetPw(acc)}
                    className="px-2.5 py-1.5 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Reset PW
                  </button>
                  {!isSelf && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleToggle(acc)}
                        className="px-2.5 py-1.5 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {acc.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                        {acc.active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTarget(acc)}
                        className="px-2.5 py-1.5 rounded border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hapus
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">Staff &amp; Jabatan</th>
                <th className="py-3 px-4 font-semibold">Role &amp; Cakupan</th>
                <th className="py-3 px-4 font-semibold">Absensi GPS &amp; Skema Gaji</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pgStaff.rows.map((acc) => {
                const meta = getStaffRoleMeta(acc.role, businessMode);
                const linkedEmp = acc.linkedEmployeeId ? empMap.get(acc.linkedEmployeeId) : undefined;
                const pkg = linkedEmp?.staffSalaryPackage;
                const pkgAllowanceTotal = (pkg?.allowances || []).reduce((s, a) => s + (a.nominal || 0), 0);
                const gpsMode: AttendanceGpsMode = linkedEmp?.attendanceGpsMode || "locked";
                const isSelf = data.session?.id === acc.id;

                return (
                  <tr key={acc.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <span>{acc.nama}</span>
                        {isSelf && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand">
                            Anda
                          </span>
                        )}
                      </div>
                      <div className="text-slate-600 mt-0.5">{acc.jabatan}</div>
                      <div className="font-mono tabular text-[11px] text-slate-500 mt-0.5">
                        NIK {acc.username}
                        {acc.noHp ? ` • ${acc.noHp}` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-medium text-slate-800">{meta.label}</div>
                      {acc.customPermissions && acc.customPermissions.length > 0 && (
                        <div className="text-[11px] text-brand font-medium mt-0.5">
                          Akses Kustom ({acc.customPermissions.length} modul)
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {formatStaffScopeLabel(acc.lokasiIds, data.locations, acc.role)}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      {linkedEmp ? (
                        <div className="space-y-1">
                          <div className="text-slate-800 font-medium flex items-center gap-1">
                            <Navigation className="w-3.5 h-3.5 text-brand shrink-0" />
                            <span>{ATTENDANCE_GPS_MODE_LABELS[gpsMode].shortLabel}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 flex items-start gap-1">
                            <Wallet className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                            {pkg && pkg.monthlyBaseSalary > 0 ? (
                              <div>
                                <div className="font-semibold text-slate-800 tabular">
                                  Pokok {fmtRp(pkg.monthlyBaseSalary)}/bln
                                  {pkgAllowanceTotal > 0 && (
                                    <span className="font-normal text-emerald-700">
                                      {" "}+ Tunj. {fmtRp(pkgAllowanceTotal)}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10.5px] text-slate-500">
                                  {pkg.allowOvertime
                                    ? `Lembur ${fmtRp(pkg.overtimeHourlyRate)}/jam`
                                    : "All-in"}
                                  {" · "}
                                  {isStaffEnrolledBpjs(pkg) ? "BPJS Kantor" : "Non-BPJS"}
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => navigateTo({ page: "payroll", subTab: "staff_gaji" })}
                                className="text-amber-700 font-semibold hover:underline cursor-pointer text-left"
                              >
                                Paket Gaji Belum Diatur — Atur di Payroll →
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Pengelola Saja (tidak ikut absen/payroll)</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          acc.active
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                        }`}
                      >
                        {acc.active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="py-3 px-4 align-top text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(acc)}
                          className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-brand hover:border-brand/40 cursor-pointer"
                          title="Edit Staff"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetPw(acc)}
                          className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-amber-700 hover:border-amber-300 cursor-pointer"
                          title="Reset Password"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggle(acc)}
                              className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
                              title={acc.active ? "Nonaktifkan Akun" : "Aktifkan Akun"}
                            >
                              {acc.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTarget(acc)}
                              className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Hapus Akun Staff"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
      </div>
      <Pager p={pgStaff.pager} />

      {/* Modal Tambah / Edit Staff */}
      {modalOpen && form && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-semibold text-base text-slate-900">
                  {form.id ? "Edit Hak Akses & Role Staff" : "Tambah Akses Role Dashboard"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur role login pengelola, izin modul, dan tautan absensi GPS. Paket gaji bulanan diatur di Payroll → Struktur &amp; Paket Gaji (Paket Staff Internal).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setForm(null);
                }}
                className="p-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Progress Bar Wizard */}
            <div className="px-5 py-3 border-b border-slate-200 bg-white space-y-2 shrink-0">
              <div className="grid grid-cols-3 gap-2">
                {([
                  { step: 1 as const, label: "Identitas & Login" },
                  { step: 2 as const, label: "Role & Akses" },
                  { step: 3 as const, label: "Absensi & Penempatan" },
                ]).map((item) => {
                  const active = staffStep === item.step;
                  const done = staffStep > item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setStaffStep(item.step);
                      }}
                      className={`flex items-center gap-1.5 text-left text-xs font-semibold cursor-pointer transition ${
                        active ? "text-brand" : done ? "text-emerald-700" : "text-slate-400 hover:text-slate-600"
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                          active
                            ? "bg-brand text-white"
                            : done
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {item.step}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-brand transition-all duration-300"
                  style={{ width: `${(staffStep / 3) * 100}%` }}
                />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5 text-sm">
              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-md px-3 py-2 text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Bagian 1: Identitas & Login */}
              <div className={`space-y-3 ${staffStep === 1 ? "block" : "hidden"}`}>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-brand" />
                  1. Identitas &amp; Akun Login
                </div>

                {!form.id && unlinkedInternalEmps.length > 0 && (
                  <div className="rounded-md border border-brand/25 bg-brand/[0.03] p-3 space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-800">
                      Tautkan dari Staff Internal di Menu Karyawan (Opsional)
                    </label>
                    <Select
                      value={form.linkedEmployeeId || ""}
                      onChange={(e) => handleLinkExistingEmp(e.target.value)}
                      className="w-full text-xs border border-slate-300 bg-white"
                    >
                      <option value="">— Buat baru atau pilih staff internal yang sudah terdaftar —</option>
                      {unlinkedInternalEmps.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.nama} ({emp.jabatan || "Staff Internal"} · NIK {emp.nik})
                        </option>
                      ))}
                    </Select>
                    <p className="text-[11px] text-slate-500">
                      Memilih staff yang sudah didaftarkan di menu Karyawan akan mengisi otomatis NIK, jabatan, shift, dan rekening.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Lengkap <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.nama}
                      onChange={(e) => setForm({ ...form, nama: e.target.value })}
                      placeholder="Contoh: Rina Kartika"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      No. HP / WhatsApp
                    </label>
                    <input
                      type="text"
                      value={form.noHp}
                      onChange={(e) => setForm({ ...form, noHp: e.target.value })}
                      placeholder="0812xxxx"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Jabatan / Posisi <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.jabatan}
                    onChange={(e) => setForm({ ...form, jabatan: e.target.value })}
                    placeholder="Ketik jabatan bebas, misal: Staff HRD & Rekrutmen"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {JABATAN_SUGGESTIONS.slice(0, 7).map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => setForm({ ...form, jabatan: sug })}
                        className="text-[11px] px-2 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand/40 hover:text-brand cursor-pointer transition"
                      >
                        + {sug}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      NIK (16 Digit — ID Login) <span className="text-red-500">*</span>
                    </label>
                    <NumericInput
                      value={form.username}
                      onValueChange={(v) => setForm({ ...form, username: v, nik: v })}
                      exactLength={16}
                      showCounter
                      required
                      placeholder="3204990105940001"
                      className="w-full px-3 rounded-md border border-slate-300 text-sm font-mono tabular focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Login otomatis menggunakan NIK 16 digit (tanpa membuat username).
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password Login <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder="Minimal 4 karakter"
                      className="w-full px-3 rounded-md border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                    />
                  </div>
                </div>
              </div>

              {/* Bagian 2: Template Role & Hak Akses */}
              <div className={`space-y-3 ${staffStep === 2 ? "block" : "hidden"}`}>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand" />
                  2. Template Role &amp; Cakupan Lokasi
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ROLE_ORDER.map((rKey) => {
                    const meta = getStaffRoleMeta(rKey, businessMode);
                    const selected = form.role === rKey;
                    return (
                      <button
                        key={rKey}
                        type="button"
                        onClick={() => handleRoleChange(rKey)}
                        className={`text-left p-3 rounded-md border transition cursor-pointer ${
                          selected
                            ? "border-brand bg-brand/5 ring-1 ring-brand/30"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-slate-900">{meta.label}</span>
                          {selected && <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{meta.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Expandable Custom Permissions */}
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowCustomPerms((v) => !v)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/70 flex items-center justify-between text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <span>
                      Sesuaikan Hak Akses Kustom (Opsional)
                      {form.useCustomPermissions && (
                        <span className="ml-1.5 text-brand font-semibold">
                          • Aktif ({form.customPermissions.length} modul)
                        </span>
                      )}
                    </span>
                    {showCustomPerms ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {showCustomPerms && (
                    <div className="p-3.5 space-y-2.5 border-t border-slate-200 bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-500">
                          Centang modul yang boleh dibuka oleh akun ini.
                        </p>
                        {form.useCustomPermissions && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                useCustomPermissions: false,
                                customPermissions: [...ROLE_DEFAULT_PERMISSIONS[form.role]],
                              })
                            }
                            className="text-[11px] text-brand hover:underline font-medium cursor-pointer"
                          >
                            Reset ke Bawaan Role
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {visibleModules.map((mod) => {
                          const checked = form.customPermissions.includes(mod.id);
                          return (
                            <label
                              key={mod.id}
                              className={`flex items-start gap-2 p-2 rounded border text-xs cursor-pointer ${
                                checked ? "border-brand/40 bg-brand/5" : "border-slate-200"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePermission(mod.id)}
                                className="mt-0.5 accent-brand"
                              />
                              <div>
                                <div className="font-medium text-slate-800">{mod.label}</div>
                                <div className="text-[11px] text-slate-500">{mod.desc}</div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Cakupan Lokasi */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Cakupan Lokasi yang Dikelola{" "}
                    <span className="font-normal text-slate-400">(biarkan kosong untuk akses Semua Lokasi)</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto border border-slate-200 rounded-md p-2.5 bg-slate-50/50">
                    {data.locations.map((loc) => {
                      const checked = form.lokasiIds.includes(loc.id);
                      return (
                        <label
                          key={loc.id}
                          className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleScopeLocation(loc.id)}
                            className="accent-brand"
                          />
                          <span className="truncate">{loc.nama}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bagian 3: Absensi & Penempatan */}
              <div className={`space-y-3 ${staffStep === 3 ? "block" : "hidden"}`}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-brand" />
                      3. Absensi GPS &amp; Penempatan
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Aktifkan bila pengelola ini ikut absen foto+GPS dan masuk daftar penggajian internal (muncul menu &quot;Absen &amp; Slip Saya&quot;).
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={form.includeInAttendancePayroll}
                      onChange={(e) =>
                        setForm({ ...form, includeInAttendancePayroll: e.target.checked })
                      }
                      className="w-4 h-4 accent-brand"
                    />
                    <span className="text-xs font-semibold text-slate-800">Ikutkan</span>
                  </label>
                </div>

                {form.includeInAttendancePayroll && (
                  <div className="space-y-4 p-3.5 rounded-md bg-slate-50 border border-slate-200">
                    {/* Lokasi Utama & Shift Default */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Unit / Lokasi Utama Absen
                        </label>
                        <Select
                          value={form.attendanceLokasiId}
                          onChange={(e) => setForm({ ...form, attendanceLokasiId: e.target.value })}
                          className="w-full text-xs border border-slate-300"
                        >
                          {data.locations.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.nama}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Shift Default Absensi
                        </label>
                        <Select
                          value={form.defaultShiftId}
                          onChange={(e) => setForm({ ...form, defaultShiftId: e.target.value })}
                          className="w-full text-xs border border-slate-300"
                        >
                          {data.shifts.map((sh) => (
                            <option key={sh.id} value={sh.id}>
                              {sh.nama} ({sh.jamMasuk}–{sh.jamPulang})
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Aturan Radius GPS Absensi Staff
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {GPS_MODES.map((modeKey) => {
                          const info = ATTENDANCE_GPS_MODE_LABELS[modeKey];
                          const selected = form.attendanceGpsMode === modeKey;
                          return (
                            <button
                              key={modeKey}
                              type="button"
                              onClick={() => setForm({ ...form, attendanceGpsMode: modeKey })}
                              className={`text-left p-2.5 rounded-md border transition cursor-pointer ${
                                selected
                                  ? "border-brand bg-white ring-1 ring-brand/30"
                                  : "border-slate-200 bg-white/70 hover:border-slate-300"
                              }`}
                            >
                              <div className="font-semibold text-xs text-slate-900">{info.shortLabel}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                {info.desc}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {form.attendanceGpsMode === "multi" && (
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700">
                          Lokasi Tambahan yang Diizinkan untuk Absen
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto border border-slate-200 rounded p-2 bg-white">
                          {data.locations
                            .filter((l) => l.id !== form.attendanceLokasiId)
                            .map((loc) => {
                              const checked = form.allowedAttendanceLokasiIds.includes(loc.id);
                              return (
                                <label
                                  key={loc.id}
                                  className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleMultiAttendanceLoc(loc.id)}
                                    className="accent-brand"
                                  />
                                  <span className="truncate">{loc.nama}</span>
                                </label>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {/* Info paket gaji terpusat di Payroll */}
                    <div className="rounded-md bg-brand/[0.04] border border-brand/20 p-3 text-xs text-slate-700 flex items-start gap-2">
                      <Wallet className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-slate-900">
                          Paket Gaji Bulanan Tetap Dikelola di Menu Payroll
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                          Nominal gaji pokok, tunjangan tetap, lembur, dan potongan BPJS/Alpa Staff Internal diatur terpusat di{" "}
                          <strong>Payroll → Struktur &amp; Paket Gaji (Paket Staff Internal)</strong> agar terpisah dari pengaturan hak akses.
                        </p>
                      </div>
                    </div>

                    {/* Rekening Transfer Gaji */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-200">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Bank Transfer Gaji
                        </label>
                        <Select
                          value={form.bank}
                          onChange={(e) => setForm({ ...form, bank: e.target.value })}
                          className="w-full text-xs border border-slate-300"
                        >
                          {data.banks.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          No. Rekening
                        </label>
                        <input
                          type="text"
                          value={form.noRek}
                          onChange={(e) => setForm({ ...form, noRek: e.target.value })}
                          placeholder="Nomor rekening"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <div className="text-[11px] font-medium text-slate-500 tabular">
                  Langkah {staffStep} dari 3
                </div>
                <div className="flex items-center gap-2">
                  {staffStep > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setStaffStep((prev) => (prev === 3 ? 2 : 1));
                      }}
                      className="px-4 py-2 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                    >
                      Sebelumnya
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        setForm(null);
                      }}
                      className="px-4 py-2 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium cursor-pointer"
                    >
                      Batal
                    </button>
                  )}

                  {staffStep < 3 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        if (staffStep === 1) {
                          if (!form.nama.trim()) {
                            setFormError("Nama Lengkap wajib diisi sebelum melanjutkan.");
                            return;
                          }
                          if (!form.jabatan.trim()) {
                            setFormError("Jabatan / Posisi wajib diisi sebelum melanjutkan.");
                            return;
                          }
                          if (form.username.replace(/\D/g, "").length !== 16) {
                            setFormError("NIK (ID Login) harus 16 digit sebelum melanjutkan.");
                            return;
                          }
                          if (form.password.trim().length < 4) {
                            setFormError("Password login minimal 4 karakter.");
                            return;
                          }
                        }
                        setStaffStep((prev) => (prev === 1 ? 2 : 3));
                      }}
                      className="px-4 py-2 rounded-md bg-brand text-white hover:bg-brand-hover text-xs font-semibold cursor-pointer"
                    >
                      Lanjut
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-md bg-brand text-white hover:bg-brand-hover text-xs font-semibold cursor-pointer"
                    >
                      {form.id ? "Simpan Perubahan" : "Buat Akun Staff"}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Import Massal Staff Internal / Karyawan Tetap (Excel .xlsx) */}
      {showStaffImport && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setShowStaffImport(false)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden text-sm">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-semibold text-base text-slate-900">
                  Import Massal Karyawan Tetap / Staff Internal (Excel)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {staffImportMode === null
                    ? "Pilih jenis template import sesuai kelengkapan akun & paket gaji yang ingin dimasukkan."
                    : staffImportMode === "cepat"
                      ? "Mode Cepat • 10 kolom inti akun login (NIK 16 digit) & paket gaji bulanan."
                      : "Mode Lengkap • 19 kolom (seluruh isian form Tambah Staff Internal termasuk NIK login, GPS, cakupan lokasi, lembur, & BPJS)."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStaffImport(false)}
                aria-label="Tutup"
                className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {staffImportMode === null ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setStaffImportMode("cepat");
                        setStaffImportInputKey((k) => k + 1);
                        setStaffImportFileName("");
                        setStaffImportRows([]);
                        setStaffImportParseErr(null);
                        setStaffImportResultErrors([]);
                      }}
                      className="text-left p-4 rounded-lg border border-slate-200 hover:border-brand hover:bg-slate-50/70 transition cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="w-9 h-9 rounded-md bg-brand/10 text-brand flex items-center justify-center shrink-0">
                            <Zap className="w-4 h-4" />
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500 tabular">
                            10 Kolom Inti
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 text-[15px]">
                          Import Cepat
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Template ringkas untuk input cepat karyawan tetap: <strong>Nama, Jabatan, NIK (16 Digit — ID Login), Password, Role, No HP, Gaji Pokok Bulanan, Tunjangan, Bank, No Rekening</strong>. Otomatis ditautkan ke absensi HQ &amp; BPJS kantor.
                        </p>
                      </div>
                      <div className="text-xs font-semibold text-brand">
                        Pilih Import Cepat &rarr;
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStaffImportMode("lengkap");
                        setStaffImportInputKey((k) => k + 1);
                        setStaffImportFileName("");
                        setStaffImportRows([]);
                        setStaffImportParseErr(null);
                        setStaffImportResultErrors([]);
                      }}
                      className="text-left p-4 rounded-lg border border-slate-200 hover:border-brand hover:bg-slate-50/70 transition cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <ClipboardList className="w-4 h-4" />
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-700 tabular">
                            19 Kolom Form
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 text-[15px]">
                          Import Lengkap
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Seluruh isian form <strong>Tambah Staff Internal</strong>: NIK Login 16 digit, Cakupan Lokasi, Ikut Absen/Payroll, Lokasi Absen, Mode GPS (locked/multi/mobile), Lokasi Tambahan, Gaji Pokok, Tunjangan, Lembur &amp; Tarif/Jam, BPJS, Bank, Rekening, dan Tanggal Join.
                        </p>
                      </div>
                      <div className="text-xs font-semibold text-brand">
                        Pilih Import Lengkap &rarr;
                      </div>
                    </button>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs text-slate-600 leading-relaxed">
                    Setiap karyawan tetap yang diimpor dengan status ikut absensi &amp; payroll otomatis dibuatkan akun login sekaligus masuk ke daftar penggajian bulanan internal (terpisah dari tagihan UCC/Invoice mitra).
                  </div>
                </div>
              ) : (
                <>
                  {/* Switcher antar mode */}
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-md bg-slate-100 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        if (staffImportMode === "cepat") return;
                        setStaffImportMode("cepat");
                        setStaffImportInputKey((k) => k + 1);
                        setStaffImportFileName("");
                        setStaffImportRows([]);
                        setStaffImportParseErr(null);
                        setStaffImportResultErrors([]);
                      }}
                      className={`px-3 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        staffImportMode === "cepat"
                          ? "bg-white text-brand border border-slate-200"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Import Cepat (10 Kolom)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (staffImportMode === "lengkap") return;
                        setStaffImportMode("lengkap");
                        setStaffImportInputKey((k) => k + 1);
                        setStaffImportFileName("");
                        setStaffImportRows([]);
                        setStaffImportParseErr(null);
                        setStaffImportResultErrors([]);
                      }}
                      className={`px-3 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        staffImportMode === "lengkap"
                          ? "bg-white text-brand border border-slate-200"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      Import Lengkap (19 Kolom)
                    </button>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                    {staffImportMode === "cepat" ? (
                      <>
                        <div className="font-semibold text-slate-800">Kolom Template Cepat Karyawan Tetap:</div>
                        <div>
                          <code>nama</code>, <code>jabatan</code>, <code>nik</code> (16 digit — ID Login), <code>password</code>,{" "}
                          <code>role</code> (super_admin/hr_admin/korlap/finance), <code>no_hp</code>,{" "}
                          <code>gaji_pokok_bulanan</code>, <code>tunjangan</code> (opsional), <code>bank</code>,{" "}
                          <code>no_rek</code>.
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold text-slate-800">Kolom Template Lengkap Karyawan Tetap:</div>
                        <div>
                          <code>nama</code>, <code>jabatan</code>, <code>no_hp</code>, <code>nik</code> (16 digit — ID Login),{" "}
                          <code>password</code>, <code>role</code>, <code>cakupan_lokasi</code>,{" "}
                          <code>ikut_absensi_payroll</code> (Ya/Tidak), <code>lokasi_absen</code>,{" "}
                          <code>mode_gps</code> (locked/multi/mobile), <code>lokasi_absen_tambahan</code>,{" "}
                          <code>gaji_pokok_bulanan</code>, <code>tunjangan</code>, <code>lembur_dibayar</code> (Ya/Tidak),{" "}
                          <code>tarif_lembur_per_jam</code>, <code>ikut_bpjs</code> (Ya/Tidak),{" "}
                          <code>bank</code>, <code>no_rek</code>, <code>tgl_join</code>.
                        </div>
                      </>
                    )}
                    <div className="text-[11px] text-slate-500">
                      File template sudah memuat <strong>catatan pengisian pada setiap kolom</strong> (baris ke-2 kuning, otomatis dilewati saat unggah), <strong>dropdown pilihan Excel</strong> (role, lokasi, mode GPS, bank, Ya/Tidak), serta sheet <strong>Panduan Pengisian &amp; Daftar Pilihan</strong>. Format <strong>tunjangan</strong>: <code>Tunjangan Jabatan:500000; Tunjangan Makan:300000</code>.
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-medium text-slate-700">
                      Unggah File Excel {staffImportMode === "cepat" ? "Template Cepat" : "Template Lengkap"} (.xlsx)
                    </label>
                    <input
                      key={staffImportInputKey}
                      type="file"
                      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        setStaffImportParseErr(null);
                        setStaffImportResultErrors([]);
                        if (!file) {
                          setStaffImportFileName("");
                          setStaffImportRows([]);
                          return;
                        }
                        setStaffImportFileName(file.name);
                        try {
                          const parsed = await readExcelFile(file);
                          const mapped: StaffExcelImportRow[] = parsed.rows.map((r) => {
                            const extraAllowances: string[] = [];
                            const baseTunj = r.tunjangan || r.tunjangan_tetap || "";
                            if (baseTunj) extraAllowances.push(baseTunj);
                            if (r.tunjangan_jabatan) extraAllowances.push(`Tunjangan Jabatan:${r.tunjangan_jabatan}`);
                            if (r.tunjangan_transport) extraAllowances.push(`Tunjangan Transport:${r.tunjangan_transport}`);
                            if (r.tunjangan_makan) extraAllowances.push(`Tunjangan Makan:${r.tunjangan_makan}`);
                            return {
                              nama: r.nama || r.nama_lengkap || "",
                              jabatan: r.jabatan || r.posisi || r.jabatan_posisi || "",
                              username: r.nik || r.nik_login || r.nik_16_digit || "",
                              password: r.password || r.password_login || r.sandi || "",
                              role: r.role || r.template_role || r.hak_akses || "",
                              noHp: r.no_hp || r.nohp || r.hp || r.telepon || r.no_hp_wa || "",
                              cakupanLokasi: r.cakupan_lokasi || r.lokasi_kelola || r.scope_lokasi || "",
                              ikutAbsensiPayroll:
                                r.ikut_absensi_payroll || r.ikut_absensi || r.ikut_payroll || "",
                              lokasiAbsen: r.lokasi_absen || r.lokasi_utama_absen || r.lokasi || "",
                              modeGps: r.mode_gps || r.aturan_gps || r.gps_mode || "",
                              lokasiAbsenTambahan:
                                r.lokasi_absen_tambahan || r.lokasi_tambahan || "",
                              gajiPokokBulanan:
                                r.gaji_pokok_bulanan || r.gaji_pokok || r.gaji || "",
                              tunjangan: extraAllowances.join("; "),
                              lemburDibayar: r.lembur_dibayar || r.aturan_lembur || r.lembur || "",
                              tarifLemburPerJam:
                                r.tarif_lembur_per_jam || r.tarif_lembur || r.lembur_per_jam || "",
                              ikutBpjs: r.ikut_bpjs || r.bpjs || r.bpjs_kantor || "",
                              nik: r.nik || r.nik_login || r.nik_16_digit || "",
                              noKk: r.no_kk || r.nokk || "",
                              bank: r.bank || r.nama_bank || r.bank_transfer || "",
                              noRek: r.no_rek || r.norek || r.no_rekening || r.rekening || "",
                              tglJoin: r.tgl_join || r.tanggal_join || r.tgl_masuk || "",
                              aktif: r.aktif || r.status || "",
                            };
                          });
                          if (mapped.length === 0) {
                            setStaffImportParseErr("File tidak berisi baris data staff di bawah header.");
                            setStaffImportRows([]);
                            return;
                          }
                          setStaffImportRows(mapped);
                        } catch (err) {
                          setStaffImportRows([]);
                          setStaffImportParseErr(
                            err instanceof Error
                              ? err.message
                              : "Gagal membaca file Excel (.xlsx). Pastikan file sesuai template."
                          );
                        }
                      }}
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                    />
                  </div>

                  {staffImportParseErr && (
                    <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs">
                      {staffImportParseErr}
                    </div>
                  )}

                  {staffImportRows.length > 0 && (
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-2 text-[13px]">
                      <div className="font-semibold text-slate-900">
                        Pratinjau {staffImportRows.length} Baris dari {staffImportFileName}
                      </div>
                      <div className="overflow-x-auto max-h-48 overflow-y-auto border border-slate-200 rounded bg-white">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                            <tr>
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Nama</th>
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Jabatan</th>
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">NIK Login</th>
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Role</th>
                              <th className="text-right px-2.5 py-1.5 font-semibold whitespace-nowrap">Gaji Pokok</th>
                              {staffImportMode === "lengkap" && (
                                <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">GPS / BPJS</th>
                              )}
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Rekening</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {staffImportRows.slice(0, 8).map((r, i) => {
                              const gajiNum = Number((r.gajiPokokBulanan || "").replace(/[^\d]/g, "")) || 0;
                              return (
                                <tr key={`${r.username}-${i}`}>
                                  <td className="px-2.5 py-1.5 font-medium text-slate-800 whitespace-nowrap">
                                    {r.nama || "(Tanpa Nama)"}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">
                                    {r.jabatan || "-"}
                                  </td>
                                  <td className="px-2.5 py-1.5 font-mono tabular text-slate-600 whitespace-nowrap">
                                    {r.username || "-"}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">
                                    {r.role || "hr_admin"}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right tabular font-medium text-slate-800 whitespace-nowrap">
                                    {gajiNum > 0 ? fmtRp(gajiNum) : "-"}
                                  </td>
                                  {staffImportMode === "lengkap" && (
                                    <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">
                                      {(r.modeGps || "locked")} &bull; BPJS {r.ikutBpjs || "Ya"}
                                    </td>
                                  )}
                                  <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap tabular">
                                    {[r.bank, r.noRek].filter(Boolean).join(" • ") || "-"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {staffImportRows.length > 8 && (
                        <div className="text-xs text-slate-500">
                          +{staffImportRows.length - 8} baris lainnya siap divalidasi saat import.
                        </div>
                      )}
                    </div>
                  )}

                  {staffImportResultErrors.length > 0 && (
                    <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1 max-h-36 overflow-y-auto">
                      <div className="font-semibold">Catatan Validasi:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {staffImportResultErrors.map((msg, i) => (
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
                          const hqLoc =
                            data.locations.find((l) => l.id === defaultHqId) || data.locations[0];
                          const defaultBank = data.banks[0] || "BCA";
                          const allLocNames = data.locations.filter((l) => l.active).map((l) => l.nama);
                          const bankOptions = data.banks.length > 0 ? data.banks : ["BCA", "BRI", "BNI", "Mandiri"];
                          const roleOptions = ["super_admin", "hr_admin", "korlap", "finance"];
                          if (staffImportMode === "cepat") {
                            await downloadExcel({
                              filename: "template_import_staff_tetap_cepat.xlsx",
                              sheetName: "Staff Tetap Cepat",
                              includeGuide: true,
                              columns: [
                                {
                                  header: "nama",
                                  kind: "text",
                                  minWidth: 24,
                                  required: true,
                                  note: "Nama lengkap staff internal / karyawan tetap.",
                                  example: "Rina Kartika",
                                },
                                {
                                  header: "jabatan",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Jabatan / posisi kerja staff.",
                                  example: "Staff HRD & Rekrutmen",
                                },
                                {
                                  header: "nik",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Tepat 16 digit angka NIK KTP (dipakai sebagai ID Login & data karyawan, harus unik).",
                                  example: "3273010101960011",
                                },
                                {
                                  header: "password",
                                  kind: "text",
                                  minWidth: 18,
                                  required: true,
                                  note: "Kata sandi login awal minimal 4 karakter.",
                                  example: "staff123",
                                },
                                {
                                  header: "role",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Hak akses: super_admin (Admin Perusahaan), hr_admin (Admin HR), korlap (Korlap), finance (Admin Keuangan).",
                                  options: roleOptions,
                                  example: "hr_admin",
                                },
                                {
                                  header: "no_hp",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Nomor HP/WhatsApp aktif 10–15 digit angka (awalan 08...).",
                                  example: "081220110088",
                                },
                                {
                                  header: "gaji_pokok_bulanan",
                                  kind: "currency",
                                  minWidth: 22,
                                  required: true,
                                  note: "Gaji pokok bulanan berupa angka bulat tanpa titik/Rp (wajib > 0).",
                                  example: "4500000",
                                },
                                {
                                  header: "tunjangan",
                                  kind: "text",
                                  minWidth: 34,
                                  required: false,
                                  note: "Format Nama:Nominal dipisah titik koma (;) — kosongkan bila Rp 0.",
                                  example: "Tunjangan Jabatan:500000; Tunjangan Makan:300000",
                                },
                                {
                                  header: "bank",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Pilih nama bank penerima gaji.",
                                  options: bankOptions,
                                  example: defaultBank,
                                },
                                {
                                  header: "no_rek",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Nomor rekening bank 6–20 digit angka tanpa spasi.",
                                  example: "2820410088",
                                },
                              ],
                              rows: [
                                [
                                  "Rina Kartika",
                                  "Staff HRD & Rekrutmen",
                                  "3273010101960011",
                                  "staff123",
                                  "hr_admin",
                                  "081220110088",
                                  4500000,
                                  "Tunjangan Jabatan:500000; Tunjangan Makan:300000",
                                  defaultBank,
                                  "2820410088",
                                ],
                              ],
                              preformatBlankRows: 100,
                              autoFilter: false,
                            });
                            showToast("Template Import Cepat Karyawan Tetap (.xlsx) beserta catatan & panduan berhasil diunduh.");
                          } else {
                            await downloadExcel({
                              filename: "template_import_staff_tetap_lengkap.xlsx",
                              sheetName: "Staff Tetap Lengkap",
                              includeGuide: true,
                              columns: [
                                {
                                  header: "nama",
                                  kind: "text",
                                  minWidth: 24,
                                  required: true,
                                  note: "Nama lengkap staff internal / karyawan tetap.",
                                  example: "Rina Kartika",
                                },
                                {
                                  header: "jabatan",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Jabatan / posisi kerja staff.",
                                  example: "Staff HRD & Rekrutmen",
                                },
                                {
                                  header: "no_hp",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Nomor HP/WhatsApp aktif 10–15 digit angka (awalan 08...).",
                                  example: "081220110088",
                                },
                                {
                                  header: "nik",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Tepat 16 digit angka NIK KTP (ID Login & data karyawan, harus unik).",
                                  example: "3273010101960011",
                                },
                                {
                                  header: "password",
                                  kind: "text",
                                  minWidth: 18,
                                  required: true,
                                  note: "Kata sandi login awal minimal 4 karakter.",
                                  example: "staff123",
                                },
                                {
                                  header: "role",
                                  kind: "text",
                                  minWidth: 22,
                                  required: true,
                                  note: "Hak akses: super_admin (Admin Perusahaan), hr_admin (Admin HR), korlap (Korlap), finance (Admin Keuangan).",
                                  options: roleOptions,
                                  example: "hr_admin",
                                },
                                {
                                  header: "cakupan_lokasi",
                                  kind: "text",
                                  minWidth: 26,
                                  required: false,
                                  note: "Lokasi yang dikelola staff (kosongkan/pilih Semua untuk semua lokasi; multi-lokasi pisah dengan ;).",
                                  options: ["Semua", ...allLocNames],
                                  example: "Semua",
                                },
                                {
                                  header: "ikut_absensi_payroll",
                                  kind: "text",
                                  minWidth: 20,
                                  required: false,
                                  note: "Ikut absensi & payroll internal? Pilih Ya atau Tidak (default: Ya).",
                                  options: ["Ya", "Tidak"],
                                  example: "Ya",
                                },
                                {
                                  header: "lokasi_absen",
                                  kind: "text",
                                  minWidth: 26,
                                  required: false,
                                  note: "Lokasi utama absensi GPS (kosongkan = Kantor Pusat / HQ).",
                                  options: allLocNames,
                                  example: hqLoc?.nama || "Kantor Pusat",
                                },
                                {
                                  header: "mode_gps",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Aturan GPS: locked (1 lokasi), multi (beberapa lokasi), mobile (bebas/lapangan).",
                                  options: ["locked", "multi", "mobile"],
                                  example: "locked",
                                },
                                {
                                  header: "lokasi_absen_tambahan",
                                  kind: "text",
                                  minWidth: 26,
                                  required: false,
                                  note: "Khusus mode_gps = multi: daftar lokasi tambahan dipisah titik koma (;) — kosongkan jika bukan multi.",
                                  options: allLocNames,
                                  example: "",
                                },
                                {
                                  header: "gaji_pokok_bulanan",
                                  kind: "currency",
                                  minWidth: 22,
                                  required: true,
                                  note: "Gaji pokok bulanan angka bulat tanpa Rp (wajib > 0 jika ikut_absensi_payroll = Ya).",
                                  example: "4500000",
                                },
                                {
                                  header: "tunjangan",
                                  kind: "text",
                                  minWidth: 36,
                                  required: false,
                                  note: "Format Nama:Nominal dipisah titik koma (;) — kosongkan bila Rp 0.",
                                  example: "Tunjangan Jabatan:500000; Tunjangan Makan:300000",
                                },
                                {
                                  header: "lembur_dibayar",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Apakah lembur dibayar per jam? Pilih Ya atau Tidak (default: Tidak / All-In).",
                                  options: ["Ya", "Tidak"],
                                  example: "Tidak",
                                },
                                {
                                  header: "tarif_lembur_per_jam",
                                  kind: "currency",
                                  minWidth: 22,
                                  required: false,
                                  note: "Tarif lembur per jam angka bulat tanpa Rp (isi 0 jika lembur_dibayar = Tidak).",
                                  example: "0",
                                },
                                {
                                  header: "ikut_bpjs",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Ikut potongan & iuran BPJS kantor? Pilih Ya atau Tidak (default: Ya).",
                                  options: ["Ya", "Tidak"],
                                  example: "Ya",
                                },
                                {
                                  header: "bank",
                                  kind: "text",
                                  minWidth: 18,
                                  required: false,
                                  note: "Pilih nama bank penerima gaji.",
                                  options: bankOptions,
                                  example: defaultBank,
                                },
                                {
                                  header: "no_rek",
                                  kind: "text",
                                  minWidth: 22,
                                  required: false,
                                  note: "Nomor rekening bank 6–20 digit angka tanpa spasi.",
                                  example: "2820410088",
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
                                  "Rina Kartika",
                                  "Staff HRD & Rekrutmen",
                                  "081220110088",
                                  "3273010101960011",
                                  "staff123",
                                  "hr_admin",
                                  "",
                                  "Ya",
                                  hqLoc?.nama || "Kantor Pusat",
                                  "locked",
                                  "",
                                  4500000,
                                  "Tunjangan Jabatan:500000; Tunjangan Makan:300000",
                                  "Tidak",
                                  0,
                                  "Ya",
                                  defaultBank,
                                  "2820410088",
                                  TODAY_DATE,
                                ],
                              ],
                              preformatBlankRows: 100,
                              autoFilter: false,
                            });
                            showToast("Template Import Lengkap Karyawan Tetap (.xlsx) beserta catatan & panduan berhasil diunduh.");
                          }
                        } catch {
                          showToast("Gagal membuat template Excel.");
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      {staffImportMode === "cepat"
                        ? "Download Template Cepat"
                        : "Download Template Lengkap"}
                    </button>
                    <button
                      type="button"
                      disabled={staffImportRows.length === 0}
                      onClick={() => {
                        const res = importStaffAccountsFromExcel(staffImportRows, {
                          mode: staffImportMode,
                        });
                        if (res.errors.length > 0) {
                          setStaffImportResultErrors(res.errors);
                          if (res.added > 0) setStaffImportRows([]);
                        } else {
                          setShowStaffImport(false);
                        }
                      }}
                      className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    >
                      Konfirmasi Import
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Akun Staff */}
      {confirmDeleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="font-semibold text-base text-slate-900">Hapus Akun Staff?</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Akun login <strong>{confirmDeleteTarget.nama}</strong> (NIK{" "}
                <span className="tabular font-medium">{confirmDeleteTarget.username}</span>) akan dihapus.
                {confirmDeleteTarget.linkedEmployeeId &&
                  " Riwayat absensi dan slip gaji historis tetap disimpan aman dengan status Nonaktif."}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-2 rounded-md bg-red-600 text-white hover:bg-red-700 text-xs font-semibold cursor-pointer"
              >
                Ya, Hapus Akun
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

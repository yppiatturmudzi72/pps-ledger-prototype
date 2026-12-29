"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type {
  AppDataState,
  AppModulePermission,
  AppSettings,
  AttendanceGpsMode,
  AttendanceRecord,
  BpjsKesStatus,
  BpjsTkSegment,
  ContractType,
  Employee,
  EmployeeStatus,
  GenderCode,
  ReligionType,
  ShirtSize,
  FinanceAccount,
  FinanceCategory,
  FinanceLiability,
  FinanceSettings,
  FinanceTransaction,
  FixedAsset,
  InvoicePayment,
  LatePenaltyMode,
  LeaveRequest,
  LeaveType,
  LocationItem,
  MitraAccount,
  PayrollPeriod,
  PayrollPeriodStatus,
  PtkpStatus,
  RecurringExpense,
  SalaryBaseType,
  SalaryComponent,
  SalaryStructure,
  SalaryStructureComponentItem,
  SessionUser,
  ShiftAssignment,
  ShiftDefinition,
  StaffAccount,
  StaffCustomAllowance,
  StaffDeductionPolicy,
  StaffRoleTemplate,
  StaffSalaryPackage,
  ThrPolicyMode,
  ThrRecord,
  UccConfig,
  UccDocumentRecord,
  WorkRule,
} from "./types";
import {
  CURRENT_PERIOD,
  STAFF_ACCOUNTS,
  TODAY_DATE,
  addDaysIso,
  calcAutoShiftDuration,
  countDaysInclusive,
  createSeedData,
  fmtRp,
  getPayrollSummary,
  getWeekMondayIso,
  haversineMeters,
} from "./seed";
import {
  DEFAULT_SHIFTS,
  DEFAULT_WORK_RULES,
  calcDailyWageByRule,
  calcEarlyOutMinutes,
  calcLateMinutes,
  calcLatePenalty,
  calcManualStatusWage,
  formatLatePenaltySummary,
  getShiftsForLocation,
  resolveEmployeeShiftForDate,
  resolveEmployeeWorkRule,
} from "./workRules";
import {
  calculateLocationUcc,
  createPresetUccConfig,
  makeDefaultInvoiceNumber,
  makeDefaultUccNumber,
  resolveLocationUccConfig,
} from "./ucc";
import {
  createDefaultPayrollPeriods,
  createDefaultSalaryStructures,
  createDefaultStructureForLocation,
  DEFAULT_SALARY_COMPONENTS,
  DEFAULT_STAFF_DEDUCTION_POLICY,
  getPreviousMonthStr,
  getStructureBpjsInfo,
  isBpjsDeductionName,
  isRoutineDeductionName,
  resolveDeductionPresets,
} from "./payrollConfig";
import {
  createDefaultStaffAccounts,
  formatStaffScopeLabel,
  getSessionScopedLocationIds,
  getStaffRoleMeta,
} from "./staffConfig";
import {
  DEFAULT_FINANCE_CATEGORIES,
  DEFAULT_FINANCE_SETTINGS,
  computeAccountBalances,
  createDefaultFinanceAccounts,
  createDefaultFinanceLiabilities,
  createDefaultFixedAssets,
  createDefaultRecurringExpenses,
  createSeedFinanceTransactions,
  isFinanceMonthLocked,
  resolveFinanceAccounts,
  resolveFinanceCategories,
  resolveFinanceSettings,
} from "./finance";
import {
  buildLoanInstallmentSchedule,
  calcEmployeeThrPreview,
  getAnnualLeaveBalance,
} from "./hrPayrollExtras";
import {
  normalizeBoolSudah,
  normalizeBpjsKesStatus,
  normalizeBpjsTkSegment,
  normalizeContractType,
  normalizeEmployeeStatus,
  normalizeGender,
  normalizePtkp,
  normalizeReligion,
  normalizeShirtSize,
} from "./employeeMeta";

const STORAGE_KEY = "pps_ledger_app_v2";

export interface EmployeeExcelImportRow {
  noId?: string;
  nama: string;
  nik: string;
  status?: string;
  lokasi?: string;
  contractType?: string;
  bagian?: string;
  jabatan?: string;
  tglJoin?: string;
  tglKeluar?: string;
  statusReason?: string;
  tempatLahir?: string;
  tglLahir?: string;
  pendidikan?: string;
  agama?: string;
  jenisKelamin?: string;
  alamat?: string;
  noHp?: string;
  email?: string;
  noKk?: string;
  ibuKandung?: string;
  ptkpStatus?: string;
  bank?: string;
  noRek?: string;
  namaRek?: string;
  ukuranBaju?: string;
  seragam?: string;
  nameTag?: string;
  bpjsTkSegment?: string;
  bpjsTkNumber?: string;
  bpjsKesStatus?: string;
  bpjsKesNumber?: string;
  salaryStructure?: string;
  workRule?: string;
  defaultShift?: string;
  contractNumber?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  annualLeaveQuota?: string;
}

export interface StaffExcelImportRow {
  nama: string;
  jabatan: string;
  username: string;
  password: string;
  role?: string;
  noHp?: string;
  cakupanLokasi?: string;
  ikutAbsensiPayroll?: string;
  lokasiAbsen?: string;
  modeGps?: string;
  lokasiAbsenTambahan?: string;
  gajiPokokBulanan?: string;
  tunjangan?: string;
  lemburDibayar?: string;
  tarifLemburPerJam?: string;
  ikutBpjs?: string;
  nik?: string;
  noKk?: string;
  bank?: string;
  noRek?: string;
  tglJoin?: string;
  aktif?: string;
}

interface NavIntent {
  page: string;
  subTab?: string;
  date?: string;
  lokasiId?: string;
  loanStatus?: string;
}

interface AppContextValue {
  data: AppDataState;
  hydrated: boolean;
  toast: string | null;
  showToast: (msg: string) => void;
  navIntent: NavIntent | null;
  navigateTo: (intent: NavIntent) => void;
  clearNavIntent: () => void;
  slipEmpId: string | null;
  setSlipEmpId: (id: string | null) => void;
  login: (identifier: string, password: string, mode?: "nik" | "mitra") => { ok: boolean; error?: string };
  logout: () => void;
  resetDemoData: () => void;
  addEmployee: (
    emp: Omit<Employee, "id" | "status" | "password"> & {
      status?: EmployeeStatus;
      dashboardAccess?: {
        role: StaffRoleTemplate;
        lokasiIds?: string[];
        password?: string;
      };
    }
  ) => { ok: boolean; error?: string };
  deleteEmployees: (ids: string[]) => { ok: boolean; deleted: number; error?: string };
  registerEmployee: (
    emp: Omit<Employee, "id" | "status" | "registeredAt">
  ) => { ok: boolean; error?: string };
  approveEmployee: (empId: string) => void;
  rejectEmployee: (empId: string, reason: string) => void;
  updateEmployeeStatus: (empId: string, status: EmployeeStatus, reason?: string) => void;
  updateEmployeeCv: (empId: string, cv?: { fileName: string; dataUrl: string; size: number }) => void;
  updateEmployeeKtp: (
    empId: string,
    ktp?: { fileName: string; dataUrl: string; size: number; mimeType?: string }
  ) => void;
  updateEmployeeWorkConfig: (
    empId: string,
    patch: {
      workRuleId?: string;
      defaultShiftId?: string;
      salaryStructureId?: string;
      jabatan?: string;
      bagian?: string;
      noId?: string;
      attendanceGpsMode?: AttendanceGpsMode;
      allowedAttendanceLokasiIds?: string[];
    }
  ) => void;
  updateEmployeeHrProfile: (
    empId: string,
    patch: {
      noId?: string;
      bagian?: string;
      jabatan?: string;
      nama?: string;
      noKk?: string;
      noHp?: string;
      email?: string;
      tempatLahir?: string;
      tglLahir?: string;
      alamat?: string;
      pendidikan?: string;
      agama?: ReligionType | "";
      jenisKelamin?: GenderCode | "";
      ibuKandung?: string;
      tglJoin?: string;
      tglKeluar?: string;
      statusReason?: string;
      bank?: string;
      noRek?: string;
      namaRek?: string;
      ukuranBaju?: ShirtSize | "";
      seragamSudah?: boolean;
      nameTagSudah?: boolean;
      bpjsTkSegment?: BpjsTkSegment;
      bpjsTkNumber?: string;
      bpjsKesStatus?: BpjsKesStatus;
      bpjsKesNumber?: string;
      contractType?: ContractType;
      contractNumber?: string;
      contractStartDate?: string;
      contractEndDate?: string;
      ptkpStatus?: PtkpStatus;
      annualLeaveQuota?: number;
    }
  ) => void;
  updateEmployeePhoto: (empId: string, photoDataUrl?: string) => void;
  updateAccountPhoto: (photoDataUrl?: string) => void;
  bulkUpdateEmployeeWorkRule: (empIds: string[], workRuleId: string) => { ok: boolean; error?: string; count?: number };
  importSampleEmployees: () => number;
  importEmployeesFromExcel: (
    rows: EmployeeExcelImportRow[],
    options?: { mode?: "cepat" | "lengkap" }
  ) => { added: number; skipped: number; errors: string[] };
  resetEmployeePassword: (empId: string) => string | null;
  changeEmployeePassword: (empId: string, oldPw: string, newPw: string) => { ok: boolean; error?: string };
  changeAccountPassword: (oldPw: string, newPw: string) => { ok: boolean; error?: string };
  saveBatchAttendance: (
    dStr: string,
    lokasiId: string,
    entries: { karyawanId: string; status: string; catatan: string; shiftId?: string; lateMinutes?: number }[]
  ) => void;
  unlockAttendanceOverride: (karyawanId: string, tanggal: string) => void;
  submitCorrection: (karyawanId: string, lokasiId: string, tanggal: string, statusLama: string, statusDiajukan: string, alasan: string) => void;
  approveCorrection: (corId: string) => void;
  rejectCorrection: (corId: string, alasanTolak: string) => void;
  createLoan: (
    karyawanId: string,
    nominal: number,
    catatan: string,
    isManualAdmin?: boolean,
    tenorMonths?: number
  ) => { ok: boolean; error?: string; kode?: string };
  processLoan: (loanId: string) => void;
  disburseLoan: (loanId: string, proofName: string) => void;
  rejectLoan: (loanId: string, alasan: string) => void;
  cancelLoan: (loanId: string) => void;
  setGroupThrPolicy: (
    group: "internal" | "mitra",
    mode: ThrPolicyMode,
    periodeBulan?: string
  ) => void;
  generateThrBatch: (payload: {
    tahun: number;
    periodeBulan: string;
    refDate: string;
    employeeIds: string[];
    includeInPayroll: boolean;
    catatan?: string;
    mode?: ThrPolicyMode | "by_group";
    flatNominal?: number;
    flatNominalInternal?: number;
    flatNominalMitra?: number;
    preserveExistingCustom?: boolean;
  }) => { ok: boolean; count: number; error?: string };
  saveCustomThrRecord: (payload: {
    karyawanId: string;
    tahun: number;
    periodeBulan: string;
    refDate: string;
    nominalThr: number;
    includeInPayroll: boolean;
    scheme?: ThrPolicyMode;
    catatan?: string;
  }) => { ok: boolean; error?: string };
  saveBulkThrCustomEntries: (payload: {
    tahun: number;
    periodeBulan: string;
    refDate: string;
    includeInPayroll: boolean;
    entries: {
      karyawanId: string;
      scheme: ThrPolicyMode;
      nominalThr?: number;
      catatan?: string;
    }[];
  }) => { ok: boolean; count: number; skippedDisbursed?: number; error?: string };
  disburseThrRecord: (id: string) => void;
  disburseSelectedThrRecords: (ids: string[]) => number;
  disburseAllThrForPeriod: (periodeBulan: string, employeeIds?: string[]) => number;
  deleteThrRecord: (id: string) => void;
  deleteBulkThrRecords: (ids: string[]) => number;
  applyBulkDeduction: (lokasiId: string, jenis: string, nominal: number, keterangan: string) => { ok: boolean; error?: string; count?: number };
  saveSingleDeduction: (karyawanId: string, jenis: string, nominal: number, keterangan: string) => void;
  applySelectedDeductions: (
    karyawanIds: string[],
    periode: string,
    jenis: string,
    nominal: number,
    keterangan: string,
    valueMode?: "nominal" | "percent"
  ) => { ok: boolean; error?: string; count?: number; skippedBpjsCount?: number };
  copyRoutineDeductionsFromPrevMonth: (
    targetPeriod: string,
    lokasiId?: string
  ) => { ok: boolean; error?: string; copiedCount?: number; skippedBpjsCount?: number; sourcePeriod?: string };
  cleanupDuplicateBpjsDeductions: (periode: string) => number;
  deleteDeduction: (deductionId: string) => { ok: boolean; error?: string };
  saveDeductionPreset: (preset: {
    id?: string;
    nama: string;
    defaultNominal?: number;
  }) => { ok: boolean; error?: string };
  deleteDeductionPreset: (presetId: string) => { ok: boolean; error?: string };
  togglePayrollLock: (lock: boolean) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  recordBackupDownloaded: (filename: string, detail?: string) => void;
  restoreAppData: (
    restoredState: AppDataState,
    metaInfo?: { filename?: string; exportedAt?: string; companyName?: string }
  ) => { ok: boolean; error?: string };
  addBank: (name: string) => { ok: boolean; error?: string };
  updateLocationRate: (locId: string, rate12h: number) => void;
  updateLocation: (
    locId: string,
    patch: Partial<Omit<LocationItem, "id">>,
    options?: { resetEmployeeOverrides?: boolean }
  ) => { ok: boolean; error?: string };
  addLocation: (loc: Omit<LocationItem, "id">) => { ok: boolean; error?: string };
  saveShift: (shift: Omit<ShiftDefinition, "id"> & { id?: string }) => { ok: boolean; error?: string; shiftId?: string };
  deleteShift: (shiftId: string) => { ok: boolean; error?: string };
  saveWorkRule: (rule: Omit<WorkRule, "id"> & { id?: string }) => { ok: boolean; error?: string };
  deleteWorkRule: (ruleId: string) => { ok: boolean; error?: string };
  setShiftAssignment: (karyawanId: string, tanggal: string, shiftId: string) => void;
  copyWeekShiftSchedule: (empIds: string[], fromMondayIso: string, toMondayIso: string) => number;
  submitPhotoAttendance: (payload: {
    karyawanId: string;
    type: "in" | "out";
    photoDataUrl: string;
    lat: number;
    lng: number;
    distanceMeters: number;
    isSimulatedGps?: boolean;
    durasiJamOut?: number;
    catatan?: string;
  }) => { ok: boolean; error?: string };
  submitLeaveRequest: (payload: {
    karyawanId: string;
    jenis: LeaveType;
    tanggalMulai: string;
    tanggalSelesai: string;
    jamDatang?: string;
    lemburJam?: number;
    lemburMulai?: string;
    lemburSelesai?: string;
    shiftDimintaId?: string;
    alasan: string;
    lampiran?: string;
  }) => { ok: boolean; error?: string; kode?: string };
  processLeaveRequest: (id: string) => void;
  approveLeaveRequest: (id: string) => void;
  rejectLeaveRequest: (id: string, alasanTolak: string) => void;
  cancelLeaveRequest: (id: string) => void;
  saveLocationUccConfig: (locId: string, cfg: UccConfig) => { ok: boolean; error?: string };
  addMitraAccount: (acc: Omit<MitraAccount, "id">) => { ok: boolean; error?: string };
  toggleMitraAccount: (id: string) => void;
  deleteMitraAccount: (id: string) => void;
  submitUccToMitra: (lokasiId: string, periode: string) => { ok: boolean; error?: string };
  addUccDispute: (
    lokasiId: string,
    periode: string,
    payload: { karyawanId?: string; karyawanNama: string; tanggal: string; catatanMitra: string }
  ) => { ok: boolean; error?: string };
  resolveUccDispute: (lokasiId: string, periode: string, disputeId: string, tanggapanVendor: string) => void;
  approveUccByMitra: (lokasiId: string, periode: string) => { ok: boolean; error?: string };
  reopenUccToDraft: (lokasiId: string, periode: string) => void;
  issueInvoiceFromUcc: (lokasiId: string, periode: string, customInvoiceNumber?: string) => { ok: boolean; error?: string };
  updateLocationShifts: (locId: string, shiftIds: string[]) => { ok: boolean; error?: string };
  saveSalaryComponent: (input: Omit<SalaryComponent, "id"> & { id?: string }) => { ok: boolean; error?: string };
  deleteSalaryComponent: (id: string) => { ok: boolean; error?: string };
  saveSalaryStructure: (
    input: Omit<SalaryStructure, "id"> & { id?: string },
    options?: { resetEmployeeOverrides?: boolean }
  ) => { ok: boolean; error?: string };
  bulkUpdateSalaryStructures: (
    structureIds: string[],
    patch: {
      workRuleId?: string;
      salaryType?: SalaryBaseType;
      dailyRate?: number;
      monthlyBaseSalary?: number;
      monthlyWorkingDays?: number;
      deductAlpaProrata?: boolean;
      allowOvertime?: boolean;
      overtimeHourlyRate?: number;
      latePenalty?: {
        graceMinutes: number;
        latePenaltyMode: LatePenaltyMode;
        latePenaltyPerMinute: number;
        latePenaltyBlockMinutes: number;
        latePenaltyPerBlock: number;
        earlyOutPenaltyEnabled: boolean;
      };
      componentMode?: "keep" | "merge" | "replace";
      components?: SalaryStructureComponentItem[];
    }
  ) => { ok: boolean; error?: string; count?: number };
  deleteSalaryStructure: (id: string) => { ok: boolean; error?: string };
  assignEmployeesToStructure: (
    structureId: string,
    employeeIds: string[]
  ) => { ok: boolean; error?: string; count?: number };
  savePayrollPeriod: (input: Omit<PayrollPeriod, "id"> & { id?: string }) => { ok: boolean; error?: string };
  deletePayrollPeriod: (id: string) => { ok: boolean; error?: string };
  setActivePayrollPeriod: (id: string) => void;
  updatePayrollPeriodStatus: (id: string, status: PayrollPeriodStatus) => { ok: boolean; error?: string };
  saveStaffAccount: (input: {
    id?: string;
    username: string;
    password: string;
    nama: string;
    jabatan: string;
    noHp?: string;
    role: StaffRoleTemplate;
    customPermissions?: AppModulePermission[];
    lokasiIds?: string[];
    active: boolean;
    includeInAttendancePayroll: boolean;
    linkedEmployeeId?: string;
    attendanceLokasiId?: string;
    defaultShiftId?: string;
    attendanceGpsMode?: AttendanceGpsMode;
    allowedAttendanceLokasiIds?: string[];
    staffSalaryPackage?: StaffSalaryPackage;
    nik?: string;
    bank?: string;
    noRek?: string;
  }) => { ok: boolean; error?: string };
  updateStaffSalaryPackage: (empId: string, pkg: StaffSalaryPackage) => { ok: boolean; error?: string };
  bulkUpdateStaffSalaryPackages: (
    empIds: string[],
    patch: {
      monthlyBaseSalary?: number;
      allowanceMode?: "keep" | "add" | "replace";
      allowances?: StaffCustomAllowance[];
      overtime?: { allowOvertime: boolean; overtimeHourlyRate: number };
      enrollBpjs?: boolean;
    }
  ) => { ok: boolean; error?: string; count?: number };
  importStaffAccountsFromExcel: (
    rows: StaffExcelImportRow[],
    options?: { mode?: "cepat" | "lengkap" }
  ) => { added: number; skipped: number; errors: string[] };
  toggleStaffAccount: (id: string) => { ok: boolean; error?: string };
  deleteStaffAccount: (id: string) => { ok: boolean; error?: string };
  resetStaffPassword: (id: string) => string | null;
  updateStaffDeductionPolicy: (policy: StaffDeductionPolicy) => { ok: boolean; error?: string };
  saveFinanceAccount: (input: Omit<FinanceAccount, "id"> & { id?: string }) => { ok: boolean; error?: string };
  deleteFinanceAccount: (id: string) => { ok: boolean; error?: string };
  saveFinanceCategory: (input: Omit<FinanceCategory, "id"> & { id?: string }) => { ok: boolean; error?: string };
  deleteFinanceCategory: (id: string) => { ok: boolean; error?: string };
  saveFinanceTransaction: (
    input: Omit<FinanceTransaction, "id" | "kode" | "createdBy" | "createdAt" | "status"> & {
      id?: string;
      status?: FinanceTransaction["status"];
    }
  ) => { ok: boolean; error?: string; status?: FinanceTransaction["status"] };
  approveFinanceTransaction: (id: string) => { ok: boolean; error?: string };
  rejectFinanceTransaction: (id: string, reason: string) => { ok: boolean; error?: string };
  markFinanceTransactionPaid: (id: string, accountId?: string, paidDate?: string) => { ok: boolean; error?: string };
  deleteFinanceTransaction: (id: string) => { ok: boolean; error?: string };
  recordInvoicePayment: (
    input: Omit<InvoicePayment, "id" | "createdBy" | "createdAt" | "periodeBayar">
  ) => { ok: boolean; error?: string };
  deleteInvoicePayment: (id: string) => { ok: boolean; error?: string };
  saveFixedAsset: (input: Omit<FixedAsset, "id"> & { id?: string }) => { ok: boolean; error?: string };
  deleteFixedAsset: (id: string) => { ok: boolean; error?: string };
  saveFinanceLiability: (
    input: Omit<FinanceLiability, "id" | "payments"> & { id?: string }
  ) => { ok: boolean; error?: string };
  recordLiabilityPayment: (
    liabilityId: string,
    payload: { tanggal: string; accountId: string; principalNominal: number; interestNominal: number; notes?: string }
  ) => { ok: boolean; error?: string };
  deleteFinanceLiability: (id: string) => { ok: boolean; error?: string };
  saveRecurringExpense: (input: Omit<RecurringExpense, "id"> & { id?: string }) => { ok: boolean; error?: string };
  deleteRecurringExpense: (id: string) => { ok: boolean; error?: string };
  generateRecurringExpenseTx: (recurringId: string, periode: string) => { ok: boolean; error?: string };
  reconcileFinanceAccount: (accountId: string, actualBalance: number, tanggal: string, notes?: string) => { ok: boolean; error?: string; diff?: number };
  settlePayrollObligation: (periode: string, accountId: string, tanggal: string, totalNominal: number, periodIds: string[]) => { ok: boolean; error?: string };
  settleBpjsObligation: (periode: string, accountId: string, tanggal: string, nominal: number, notes?: string) => { ok: boolean; error?: string };
  settlePpnObligation: (periode: string, accountId: string, tanggal: string, nominal: number, notes?: string) => { ok: boolean; error?: string };
  toggleFinancePeriodLock: (periode: string, lock: boolean, notes?: string) => { ok: boolean; error?: string };
  updateFinanceSettings: (patch: Partial<FinanceSettings>) => { ok: boolean; error?: string };
}

const AppContext = createContext<AppContextValue | null>(null);

function makeTimestamp(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${TODAY_DATE} ${hh}:${mm} WIB`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppDataState>(() => createSeedData());
  const [hydrated, setHydrated] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [navIntent, setNavIntent] = useState<NavIntent | null>(null);
  const [slipEmpId, setSlipEmpId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppDataState;
        if (parsed && Array.isArray(parsed.employees)) {
          if (parsed.session && parsed.session.role === "super_admin" && parsed.session.roleLabel === "Super Admin") {
            parsed.session.roleLabel = "Admin Perusahaan";
          }
          if (parsed.settings && parsed.settings.companyName === "PT. PUTRA PERDANA SELARAS") {
            parsed.settings.companyName = "PT ADHI GUNA LESTARI PERKASA";
          }
          if (parsed.settings && !parsed.settings.businessMode) {
            parsed.settings.businessMode = "hybrid";
          }
          // Migrasi otomatis koordinat, radius geofence, multi-shift, tipe unit & UCC kustom untuk data lama di localStorage
          const seedFresh = createSeedData();
          if (Array.isArray(parsed.locations)) {
            const seedLocs = seedFresh.locations;
            const seedMap = new Map(seedLocs.map((l) => [l.id, l]));
            parsed.locations = parsed.locations.map((loc, idx) => {
              const fallback = seedMap.get(loc.id) || seedLocs[idx % seedLocs.length];
              return {
                ...loc,
                alamat: typeof loc.alamat === "string" && loc.alamat ? loc.alamat : fallback.alamat,
                lat: typeof loc.lat === "number" && Number.isFinite(loc.lat) ? loc.lat : fallback.lat,
                lng: typeof loc.lng === "number" && Number.isFinite(loc.lng) ? loc.lng : fallback.lng,
                radiusMeters: typeof loc.radiusMeters === "number" && loc.radiusMeters > 0 ? loc.radiusMeters : fallback.radiusMeters,
                shiftIds:
                  Array.isArray(loc.shiftIds) && loc.shiftIds.length > 0
                    ? loc.shiftIds
                    : fallback.shiftIds || DEFAULT_SHIFTS.map((s) => s.id),
                defaultWorkRuleId:
                  loc.defaultWorkRuleId || fallback.defaultWorkRuleId || DEFAULT_WORK_RULES[0].id,
                graceMinutes:
                  typeof loc.graceMinutes === "number" ? loc.graceMinutes : fallback.graceMinutes ?? 10,
                latePenaltyMode: loc.latePenaltyMode ?? fallback.latePenaltyMode ?? "per_minute",
                latePenaltyPerMinute:
                  typeof loc.latePenaltyPerMinute === "number"
                    ? loc.latePenaltyPerMinute
                    : fallback.latePenaltyPerMinute ?? 500,
                latePenaltyBlockMinutes:
                  typeof loc.latePenaltyBlockMinutes === "number" && loc.latePenaltyBlockMinutes > 0
                    ? loc.latePenaltyBlockMinutes
                    : fallback.latePenaltyBlockMinutes ?? 30,
                latePenaltyPerBlock:
                  typeof loc.latePenaltyPerBlock === "number"
                    ? loc.latePenaltyPerBlock
                    : fallback.latePenaltyPerBlock ?? 15000,
                earlyOutPenaltyEnabled:
                  typeof loc.earlyOutPenaltyEnabled === "boolean"
                    ? loc.earlyOutPenaltyEnabled
                    : fallback.earlyOutPenaltyEnabled ?? false,
                unitType: loc.unitType || fallback.unitType || "mitra",
                uccConfig: loc.uccConfig
                  ? resolveLocationUccConfig(loc)
                  : fallback.uccConfig || createPresetUccConfig(loc, "simple_mandays"),
              };
            });
            // Pastikan Kantor Pusat (Staff Internal) tersedia bila belum ada
            if (!parsed.locations.some((l) => l.id === "loc-hq")) {
              const hqSeed = seedLocs.find((l) => l.id === "loc-hq");
              if (hqSeed) {
                parsed.locations = [hqSeed, ...parsed.locations];
              }
            }
          }
          // Migrasi otomatis pengajuan izin/sakit/cuti bila belum ada di localStorage lama
          if (!Array.isArray(parsed.leaveRequests)) {
            parsed.leaveRequests = seedFresh.leaveRequests;
          }
          if (!Array.isArray(parsed.mitraAccounts)) {
            parsed.mitraAccounts = seedFresh.mitraAccounts;
          }
          if (!Array.isArray(parsed.uccRecords)) {
            parsed.uccRecords = seedFresh.uccRecords;
          }
          if (!Array.isArray(parsed.salaryComponents) || parsed.salaryComponents.length === 0) {
            parsed.salaryComponents = DEFAULT_SALARY_COMPONENTS.map((c) => ({ ...c }));
          } else {
            // Pastikan komponen BPJS BPU Flat & Jaminan Pensiun tersedia & bersihkan seragam manual lama
            const comps = [...parsed.salaryComponents];
            const existingIds = new Set(comps.map((c) => c.id));
            ["cmp-bpjs-jp", "cmp-bpjs-bpu"].forEach((cid) => {
              if (!existingIds.has(cid)) {
                const def = DEFAULT_SALARY_COMPONENTS.find((c) => c.id === cid);
                if (def) comps.push({ ...def });
              }
            });
            parsed.salaryComponents = comps.filter(
              (c) => !(c.id === "cmp-seragam" && c.calcType === "manual")
            );
          }
          if (!Array.isArray(parsed.salaryStructures) || parsed.salaryStructures.length === 0) {
            parsed.salaryStructures = createDefaultSalaryStructures(
              parsed.locations || seedFresh.locations,
              parsed.workRules || seedFresh.workRules
            );
          } else {
            // Hapus template generik lama str-staff-bulanan yang tidak dipakai unit lapangan agar Struktur Gaji bersih khusus lapangan/mitra
            parsed.salaryStructures = parsed.salaryStructures.filter((s) => s.id !== "str-staff-bulanan");
          }
          // Migrasi otomatis akun Staff Internal + profil karyawan internal yang terhubung
          if (!Array.isArray(parsed.staffAccounts) || parsed.staffAccounts.length === 0) {
            const defaultStaff = createDefaultStaffAccounts().map((acc) => ({
              ...acc,
              password: parsed.settings?.accountPasswords?.[acc.id] ?? acc.password,
              photo: parsed.settings?.accountPhotos?.[acc.id] ?? acc.photo,
            }));
            parsed.staffAccounts = defaultStaff;
            const existingEmpIds = new Set(parsed.employees.map((e) => e.id));
            const internalSeedEmps = seedFresh.employees.filter(
              (e) => e.isInternalStaff && !existingEmpIds.has(e.id)
            );
            if (internalSeedEmps.length > 0) {
              parsed.employees = [...internalSeedEmps, ...parsed.employees];
            }
          } else {
            // Migrasi username staff internal lama (non-16-digit seperti admin/hrd/korlap/keuangan) ke NIK 16 digit
            const legacyNikMap: Record<string, string> = {
              admin: "3204990101850000",
              hrd: "3204990105940001",
              korlap: "3204990208910002",
              keuangan: "3204990311930003",
            };
            const empById = new Map(parsed.employees.map((e) => [e.id, e]));
            const usedNiks = new Set<string>([
              ...parsed.employees.map((e) => e.nik).filter((n) => /^\d{16}$/.test(n)),
              ...parsed.staffAccounts.map((a) => a.username).filter((u) => /^\d{16}$/.test(u)),
            ]);
            let fallbackSeq = 1;
            parsed.staffAccounts = parsed.staffAccounts.map((acc) => {
              if (/^\d{16}$/.test(acc.username)) return acc;
              const linkedNik = acc.linkedEmployeeId ? empById.get(acc.linkedEmployeeId)?.nik : undefined;
              if (linkedNik && /^\d{16}$/.test(linkedNik)) {
                usedNiks.add(linkedNik);
                return { ...acc, username: linkedNik };
              }
              const mapped = legacyNikMap[acc.username.toLowerCase()];
              if (mapped && !usedNiks.has(mapped)) {
                usedNiks.add(mapped);
                return { ...acc, username: mapped };
              }
              let generated = `320499990000${String(fallbackSeq).padStart(4, "0")}`;
              while (usedNiks.has(generated)) {
                fallbackSeq += 1;
                generated = `320499990000${String(fallbackSeq).padStart(4, "0")}`;
              }
              usedNiks.add(generated);
              return { ...acc, username: generated };
            });
          }
          // Migrasi otomatis Staff Internal lama agar memiliki staffSalaryPackage eksplisit (tanpa ketergantungan template)
          const seedInternalById = new Map(
            seedFresh.employees.filter((e) => e.isInternalStaff).map((e) => [e.id, e])
          );
          parsed.employees = parsed.employees.map((e) => {
            if (!e.isInternalStaff) return e;
            if (e.staffSalaryPackage && e.staffSalaryPackage.monthlyBaseSalary > 0) {
              return { ...e, salaryStructureId: undefined };
            }
            const seedMatch = seedInternalById.get(e.id);
            if (seedMatch?.staffSalaryPackage) {
              return {
                ...e,
                staffSalaryPackage: {
                  ...seedMatch.staffSalaryPackage,
                  allowances: seedMatch.staffSalaryPackage.allowances.map((a) => ({ ...a })),
                },
                salaryStructureId: undefined,
              };
            }
            return { ...e, salaryStructureId: undefined };
          });
          // Sinkronkan session lama dengan staffAccount terbaru bila ada
          if (parsed.session && parsed.session.role !== "employee" && parsed.session.role !== "mitra") {
            const matchedStaff = (parsed.staffAccounts || []).find((a) => a.id === parsed.session?.id);
            if (matchedStaff) {
              const mode = parsed.settings?.businessMode || "hybrid";
              parsed.session = {
                ...parsed.session,
                username: matchedStaff.username,
                jabatan: matchedStaff.jabatan,
                role: matchedStaff.role,
                roleLabel: getStaffRoleMeta(matchedStaff.role, mode).label,
                scopeLabel: formatStaffScopeLabel(matchedStaff.lokasiIds, parsed.locations || [], matchedStaff.role),
                lokasiIds: matchedStaff.lokasiIds,
                lokasiId: matchedStaff.lokasiIds?.[0],
                karyawanId: matchedStaff.linkedEmployeeId,
                permissions: matchedStaff.customPermissions,
              };
            }
          }
          if (!Array.isArray(parsed.payrollPeriods) || parsed.payrollPeriods.length === 0) {
            parsed.payrollPeriods = createDefaultPayrollPeriods(CURRENT_PERIOD);
          } else if (!parsed.payrollPeriods.some((p) => p.kode === CURRENT_PERIOD)) {
            const currentMonthSeeds = (seedFresh.payrollPeriods || []).filter((p) => p.kode === CURRENT_PERIOD);
            const existingIds = new Set(parsed.payrollPeriods.map((p) => p.id));
            const toPrepend = currentMonthSeeds.filter((p) => !existingIds.has(p.id));
            if (toPrepend.length > 0) {
              parsed.payrollPeriods = [...toPrepend, ...parsed.payrollPeriods];
            }
          }
          if (
            !parsed.activePayrollPeriodId ||
            !parsed.payrollPeriods.some((p) => p.id === parsed.activePayrollPeriodId)
          ) {
            parsed.activePayrollPeriodId =
              parsed.payrollPeriods[0]?.id || `per-${CURRENT_PERIOD}-all`;
          }
          // Migrasi anti-dobel BPJS & seed potongan rutin bulan lalu
          if (Array.isArray(parsed.deductions)) {
            const prevPeriod = getPreviousMonthStr(CURRENT_PERIOD);
            const empMap = new Map(parsed.employees.map((e) => [e.id, e]));
            parsed.deductions = parsed.deductions.filter((d) => {
              if (d.id === `pot-${d.karyawanId}-bpu`) {
                const emp = empMap.get(d.karyawanId);
                if (emp && getStructureBpjsInfo(parsed, emp).hasBpjs) {
                  return false;
                }
              }
              return true;
            });
            if (!parsed.deductions.some((d) => d.periode === prevPeriod)) {
              const prevSeed = seedFresh.deductions.filter((d) => d.periode === prevPeriod);
              parsed.deductions = [...prevSeed, ...parsed.deductions];
            }
          }
          // Migrasi otomatis multi-shift, skema kerja/upah (workRules), dan roster mingguan
          if (!Array.isArray(parsed.shifts) || parsed.shifts.length === 0) {
            parsed.shifts = seedFresh.shifts;
          }
          if (!Array.isArray(parsed.workRules) || parsed.workRules.length === 0) {
            parsed.workRules = seedFresh.workRules;
          } else {
            if (!parsed.workRules.some((r) => r.id === "wr-12h-block")) {
              const preset12Block = DEFAULT_WORK_RULES.find((r) => r.id === "wr-12h-block");
              if (preset12Block) {
                parsed.workRules = [parsed.workRules[0], { ...preset12Block }, ...parsed.workRules.slice(1)];
              }
            }
            parsed.workRules = parsed.workRules.map((r) => {
              if (r.id === "wr-8h-block" && r.nama === "8 Jam — Gaji Blok (Denda Per 30 Mnt)") {
                return { ...r, nama: "8 Jam — Gaji Blok (4j = Setengah)" };
              }
              if (r.id === "wr-8h-hourly" && r.nama === "8 Jam — Proporsional (Denda Per Menit)") {
                return { ...r, nama: "8 Jam — Proporsional Per Jam" };
              }
              return r;
            });
          }
          if (!Array.isArray(parsed.shiftSchedules)) {
            parsed.shiftSchedules = seedFresh.shiftSchedules;
          } else {
            const curMon = getWeekMondayIso(TODAY_DATE);
            const curSun = addDaysIso(curMon, 6);
            const hasCurrentWeek = parsed.shiftSchedules.some(
              (s) => s.tanggal >= curMon && s.tanggal <= curSun
            );
            if (!hasCurrentWeek) {
              const curSeed = seedFresh.shiftSchedules.filter(
                (s) => s.tanggal >= curMon && s.tanggal <= curSun
              );
              parsed.shiftSchedules = [...parsed.shiftSchedules, ...curSeed];
            }
          }
          const seedEmpMap = new Map(seedFresh.employees.map((e) => [e.id, e]));
          const locDefaultRuleMap = new Map((parsed.locations || []).map((l) => [l.id, l.defaultWorkRuleId]));
          parsed.employees = parsed.employees.map((e) => {
            const se = seedEmpMap.get(e.id);
            const locDefRuleId = locDefaultRuleMap.get(e.lokasiId);
            // Jika workRuleId karyawan sama dengan default perusahaan, kosongkan agar otomatis mengikuti default perusahaan
            const normalizedWorkRuleId =
              e.workRuleId && e.workRuleId !== locDefRuleId ? e.workRuleId : undefined;
            return {
              ...e,
              workRuleId: normalizedWorkRuleId,
              defaultShiftId: e.defaultShiftId || se?.defaultShiftId || parsed.shifts[0]?.id || DEFAULT_SHIFTS[0].id,
            };
          });
          // Migrasi opsional Kop Surat, NPWP & Rekening Invoice hanya bila field belum pernah ada (undefined)
          if (parsed.settings) {
            const s = parsed.settings;
            const fs = seedFresh.settings;
            parsed.settings = {
              ...s,
              companyAddress: s.companyAddress !== undefined ? s.companyAddress : fs.companyAddress,
              companyCity: s.companyCity !== undefined ? s.companyCity : fs.companyCity,
              companyPhone: s.companyPhone !== undefined ? s.companyPhone : fs.companyPhone,
              companyEmail: s.companyEmail !== undefined ? s.companyEmail : fs.companyEmail,
              companyNpwp: s.companyNpwp !== undefined ? s.companyNpwp : fs.companyNpwp,
              isPkp: s.isPkp !== undefined ? s.isPkp : fs.isPkp,
              invoiceBankName: s.invoiceBankName !== undefined ? s.invoiceBankName : fs.invoiceBankName,
              invoiceBankAccount: s.invoiceBankAccount !== undefined ? s.invoiceBankAccount : fs.invoiceBankAccount,
              invoiceBankHolder: s.invoiceBankHolder !== undefined ? s.invoiceBankHolder : fs.invoiceBankHolder,
              staffDeductionPolicy:
                s.staffDeductionPolicy !== undefined
                  ? s.staffDeductionPolicy
                  : { ...DEFAULT_STAFF_DEDUCTION_POLICY, routineDeductions: [] },
              limitBasis: s.limitBasis !== undefined ? s.limitBasis : "gross",
              maxLoanNominal: s.maxLoanNominal !== undefined ? s.maxLoanNominal : 0,
              loanInterestPercent: s.loanInterestPercent !== undefined ? s.loanInterestPercent : 0,
            };
          }
          // Migrasi otomatis modul Keuangan untuk data lama di localStorage
          if (!Array.isArray(parsed.financeAccounts) || parsed.financeAccounts.length === 0) {
            parsed.financeAccounts = createDefaultFinanceAccounts(
              parsed.settings?.invoiceBankName,
              parsed.settings?.invoiceBankAccount,
              parsed.settings?.invoiceBankHolder
            );
          }
          if (!Array.isArray(parsed.financeCategories) || parsed.financeCategories.length === 0) {
            parsed.financeCategories = DEFAULT_FINANCE_CATEGORIES.map((c) => ({ ...c }));
          } else if (!parsed.financeCategories.some((c: FinanceCategory) => c.id === "cat-inc-bunga-koperasi")) {
            const bungaCat = DEFAULT_FINANCE_CATEGORIES.find((c) => c.id === "cat-inc-bunga-koperasi");
            if (bungaCat) parsed.financeCategories = [...parsed.financeCategories, { ...bungaCat }];
          }
          if (!Array.isArray(parsed.financeTransactions)) {
            parsed.financeTransactions = createSeedFinanceTransactions();
          }
          if (!Array.isArray(parsed.invoicePayments)) {
            parsed.invoicePayments = [];
          }
          if (!Array.isArray(parsed.fixedAssets)) {
            parsed.fixedAssets = createDefaultFixedAssets();
          }
          if (!Array.isArray(parsed.financeLiabilities)) {
            parsed.financeLiabilities = createDefaultFinanceLiabilities();
          }
          if (!Array.isArray(parsed.recurringExpenses)) {
            parsed.recurringExpenses = createDefaultRecurringExpenses();
          }
          if (!Array.isArray(parsed.financePeriodLocks)) {
            parsed.financePeriodLocks = [];
          }
          if (!parsed.financeSettings) {
            parsed.financeSettings = { ...DEFAULT_FINANCE_SETTINGS };
          }
          setData(parsed);
        }
      }
    } catch {
      // keep default seed
    }
    setHydrated(true);
  }, []);

  const persist = useCallback((updater: (prev: AppDataState) => AppDataState) => {
    setData((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const withAudit = (prev: AppDataState, modul: string, aksi: string, target: string, detail: string) => {
    const actor = prev.session ? prev.session.name : "Sistem";
    const role = prev.session ? prev.session.roleLabel : "Sistem";
    return [
      {
        id: "log-" + Date.now() + Math.random().toString(36).slice(2, 5),
        time: makeTimestamp(),
        actor,
        role,
        modul,
        aksi,
        target,
        detail,
      },
      ...prev.auditLogs,
    ];
  };

  const login = useCallback(
    (identifier: string, password: string, loginMode?: "nik" | "mitra"): { ok: boolean; error?: string } => {
      const idTrim = identifier.trim();
      const pwTrim = password.trim();
      const isSixteenDigitNik = /^\d{16}$/.test(idTrim);

      if (loginMode === "nik" && !isSixteenDigitNik) {
        return { ok: false, error: "NIK Karyawan / Staff wajib tepat 16 digit angka." };
      }

      // 1. Check Staff Internal accounts (STRICTLY by 16-digit NIK — no admin-created username)
      if (loginMode !== "mitra" && isSixteenDigitNik) {
        const staffList =
          data.staffAccounts && data.staffAccounts.length > 0
            ? data.staffAccounts
            : createDefaultStaffAccounts();
        const empById = new Map(data.employees.map((e) => [e.id, e]));
        const matchedStaff = staffList.find((a) => {
          const linkedNik = a.linkedEmployeeId ? empById.get(a.linkedEmployeeId)?.nik : undefined;
          const staffNik = /^\d{16}$/.test(a.username)
            ? a.username
            : linkedNik && /^\d{16}$/.test(linkedNik)
              ? linkedNik
              : "";
          return staffNik === idTrim;
        });
        if (matchedStaff) {
          const currentPw = data.settings.accountPasswords?.[matchedStaff.id] ?? matchedStaff.password;
          if (currentPw === pwTrim) {
            if (!matchedStaff.active) {
              return { ok: false, error: "Akun staff ini sedang dinonaktifkan oleh Admin." };
            }
            const mode = data.settings.businessMode || "hybrid";
            const linkedNik = matchedStaff.linkedEmployeeId
              ? empById.get(matchedStaff.linkedEmployeeId)?.nik
              : undefined;
            const resolvedNik = /^\d{16}$/.test(matchedStaff.username)
              ? matchedStaff.username
              : linkedNik || idTrim;
            const sessionUser: SessionUser = {
              id: matchedStaff.id,
              username: resolvedNik,
              name: matchedStaff.nama,
              jabatan: matchedStaff.jabatan,
              role: matchedStaff.role,
              roleLabel: getStaffRoleMeta(matchedStaff.role, mode).label,
              scopeLabel: formatStaffScopeLabel(matchedStaff.lokasiIds, data.locations, matchedStaff.role),
              lokasiIds: matchedStaff.lokasiIds,
              lokasiId: matchedStaff.lokasiIds?.[0],
              karyawanId: matchedStaff.linkedEmployeeId,
              permissions: matchedStaff.customPermissions,
            };
            persist((prev) => ({ ...prev, session: sessionUser }));
            showToast(`Selamat datang, ${matchedStaff.nama}`);
            return { ok: true };
          }
        }
      }

      // 2. Check PIC Mitra / Klien accounts (eksternal, tetap menggunakan username PIC Mitra)
      if (loginMode !== "nik") {
        const mitra = (data.mitraAccounts || []).find(
          (m) => m.username.toLowerCase() === idTrim.toLowerCase() && m.password === pwTrim
        );
        if (mitra) {
          if ((data.settings.businessMode || "hybrid") === "direct") {
            return { ok: false, error: "Portal PIC Mitra sedang nonaktif (mode Perusahaan Langsung)." };
          }
          if (!mitra.active) {
            return { ok: false, error: "Akun PIC Mitra ini sedang dinonaktifkan oleh Admin." };
          }
          const loc = data.locations.find((l) => l.id === mitra.lokasiId);
          if (!loc) {
            return { ok: false, error: "Lokasi Mitra untuk akun ini tidak ditemukan." };
          }
          const user: SessionUser = {
            id: mitra.id,
            username: mitra.username,
            name: mitra.namaPic,
            role: "mitra",
            roleLabel: "PIC Mitra / Klien",
            scopeLabel: loc.nama,
            lokasiId: loc.id,
          };
          persist((prev) => ({ ...prev, session: user }));
          showToast(`Selamat datang, ${mitra.namaPic} (${loc.nama})`);
          return { ok: true };
        }
        if (loginMode === "mitra") {
          return { ok: false, error: "Username PIC Mitra atau password tidak sesuai." };
        }
      }

      // 3. Check employee NIK (16 digit)
      if (isSixteenDigitNik) {
        const emp = data.employees.find((e) => e.nik === idTrim && e.password === pwTrim);
        if (emp) {
          if (emp.status === "Menunggu ACC") {
            return {
              ok: false,
              error: "Akun Anda sedang menunggu persetujuan (ACC) dari Admin sebelum dapat digunakan untuk masuk.",
            };
          }
          if (emp.status === "Ditolak") {
            return {
              ok: false,
              error: emp.statusReason
                ? `Pendaftaran akun Anda ditolak Admin (${emp.statusReason}).`
                : "Pendaftaran akun Anda ditolak oleh Admin. Silakan hubungi Admin.",
            };
          }
          if (emp.status === "Resign" || emp.status === "Nonaktif") {
            return {
              ok: false,
              error: emp.statusReason
                ? `Akun karyawan sedang berstatus ${emp.status} (${emp.statusReason}).`
                : "Akun karyawan sudah berstatus Nonaktif / Resign.",
            };
          }
          const loc = data.locations.find((l) => l.id === emp.lokasiId);
          const user: SessionUser = {
            id: emp.id,
            username: emp.nik,
            name: emp.nama,
            role: "employee",
            roleLabel: "Karyawan",
            scopeLabel: loc ? loc.nama : "-",
            lokasiId: emp.lokasiId,
            karyawanId: emp.id,
          };
          persist((prev) => ({ ...prev, session: user }));
          showToast(`Masuk sebagai ${emp.nama}`);
          return { ok: true };
        }
      }

      return {
        ok: false,
        error:
          loginMode === "nik"
            ? "NIK (16 Digit) atau password tidak sesuai."
            : "NIK atau password tidak sesuai.",
      };
    },
    [
      data.employees,
      data.locations,
      data.mitraAccounts,
      data.settings.accountPasswords,
      data.settings.businessMode,
      data.staffAccounts,
      persist,
      showToast,
    ]
  );

  const logout = useCallback(() => {
    persist((prev) => ({ ...prev, session: null }));
    setSlipEmpId(null);
    showToast("Anda telah keluar dari sistem.");
  }, [persist, showToast]);

  const resetDemoData = useCallback(() => {
    const fresh = createSeedData();
    setData((prev) => {
      const next = { ...fresh, session: prev.session };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    showToast("Data dummy dikembalikan ke kondisi awal.");
  }, [showToast]);

  const addEmployee = useCallback(
    (
      empInput: Omit<Employee, "id" | "status" | "password"> & {
        status?: EmployeeStatus;
        dashboardAccess?: {
          role: StaffRoleTemplate;
          lokasiIds?: string[];
          password?: string;
        };
      }
    ): { ok: boolean; error?: string } => {
      const { dashboardAccess, ...empFields } = empInput;
      const cleanNik = empFields.nik.trim();
      if (data.employees.some((e) => e.nik.trim() === cleanNik)) {
        return { ok: false, error: "NIK sudah terdaftar di sistem." };
      }

      const currentStaff =
        data.staffAccounts && data.staffAccounts.length > 0
          ? data.staffAccounts
          : createDefaultStaffAccounts();
      const wantsDashboard = Boolean(empFields.isInternalStaff && dashboardAccess);
      let staffPw = "12345";
      if (wantsDashboard && dashboardAccess) {
        if (
          currentStaff.some((s) => s.username.toLowerCase() === cleanNik.toLowerCase()) ||
          (data.mitraAccounts || []).some((m) => m.username.toLowerCase() === cleanNik.toLowerCase())
        ) {
          return { ok: false, error: "NIK sudah dipakai akun pengelola/mitra lain." };
        }
        staffPw = (dashboardAccess.password || "12345").trim();
        if (staffPw.length < 4) {
          return { ok: false, error: "Password akses dashboard minimal 4 karakter." };
        }
      }

      const nowTs = Date.now();
      const newEmpId = (empFields.isInternalStaff ? "emp-staff-" : "emp-") + nowTs;
      const newStaffId = wantsDashboard ? `u-staff-${nowTs}` : undefined;
      const nextStatus: EmployeeStatus = empFields.status || "Aktif";
      const newEmp: Employee = {
        ...empFields,
        id: newEmpId,
        nik: cleanNik,
        noId: empFields.noId?.trim() || undefined,
        bagian: empFields.bagian?.trim() || undefined,
        jabatan: empFields.jabatan?.trim() || undefined,
        email: empFields.email?.trim() || undefined,
        bank: (empFields.bank || "").trim(),
        noRek: (empFields.noRek || "").trim(),
        namaRek: empFields.namaRek?.trim() || undefined,
        tglKeluar: nextStatus === "Resign" || nextStatus === "Nonaktif" ? empFields.tglKeluar || undefined : undefined,
        statusReason: nextStatus === "Aktif" ? undefined : empFields.statusReason?.trim() || undefined,
        bpjsTkSegment: empFields.bpjsTkSegment || "none",
        bpjsTkNumber: empFields.bpjsTkNumber?.trim() || undefined,
        bpjsKesStatus: empFields.bpjsKesStatus || "none",
        bpjsKesNumber: empFields.bpjsKesNumber?.trim() || undefined,
        ptkpStatus: empFields.ptkpStatus || "TK/0",
        // Kosong / undefined berarti otomatis mengikuti Skema Kerja Default Perusahaan
        workRuleId: empFields.isInternalStaff
          ? empFields.workRuleId || "wr-8h-block"
          : empFields.workRuleId
          ? empFields.workRuleId
          : undefined,
        defaultShiftId: empFields.defaultShiftId || data.shifts[0]?.id || DEFAULT_SHIFTS[0].id,
        salaryStructureId: empFields.isInternalStaff ? undefined : empFields.salaryStructureId || undefined,
        staffAccountId: newStaffId || empFields.staffAccountId,
        status: nextStatus,
        password: staffPw,
      };
      persist((prev) => {
        const loc = prev.locations.find((l) => l.id === newEmp.lokasiId);
        let nextStaffAccounts = prev.staffAccounts;
        let nextSettings = prev.settings;

        if (wantsDashboard && dashboardAccess && newStaffId) {
          const baseStaff =
            prev.staffAccounts && prev.staffAccounts.length > 0
              ? prev.staffAccounts
              : createDefaultStaffAccounts();
          const cleanedLocIds =
            dashboardAccess.lokasiIds && dashboardAccess.lokasiIds.length > 0
              ? Array.from(new Set(dashboardAccess.lokasiIds))
              : undefined;
          const newStaffObj: StaffAccount = {
            id: newStaffId,
            username: cleanNik,
            password: staffPw,
            nama: newEmp.nama,
            jabatan: newEmp.jabatan || "Staff Internal",
            noHp: newEmp.noHp?.trim() || undefined,
            role: dashboardAccess.role,
            lokasiIds: cleanedLocIds,
            active: nextStatus === "Aktif",
            linkedEmployeeId: newEmpId,
          };
          nextStaffAccounts = [...baseStaff, newStaffObj];
          nextSettings = {
            ...prev.settings,
            accountPasswords: {
              ...(prev.settings.accountPasswords || {}),
              [newStaffId]: staffPw,
            },
          };
        }

        const roleLabel =
          wantsDashboard && dashboardAccess
            ? ` • Akses Dashboard: ${getStaffRoleMeta(dashboardAccess.role, prev.settings.businessMode || "hybrid").label}`
            : "";

        return {
          ...prev,
          employees: [newEmp, ...prev.employees],
          staffAccounts: nextStaffAccounts,
          settings: nextSettings,
          auditLogs: withAudit(
            prev,
            newEmp.isInternalStaff ? "Staff Internal" : "Karyawan",
            newEmp.isInternalStaff ? "Tambah Staff Internal" : "Tambah Karyawan",
            `${newEmp.nama} (${newEmp.nik})`,
            `Penempatan: ${loc ? loc.nama : "-"}${roleLabel}`
          ),
        };
      });
      showToast(
        newEmp.isInternalStaff
          ? `Staff Internal ${newEmp.nama} berhasil ditambahkan${wantsDashboard ? " beserta akses dashboard" : ""}.`
          : `Karyawan ${newEmp.nama} ditambahkan.`
      );
      return { ok: true };
    },
    [data.employees, data.mitraAccounts, data.shifts, data.staffAccounts, persist, showToast]
  );

  const deleteEmployees = useCallback(
    (ids: string[]): { ok: boolean; deleted: number; error?: string } => {
      const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
      if (uniqueIds.length === 0) {
        return { ok: false, deleted: 0, error: "Pilih minimal 1 karyawan untuk dihapus." };
      }
      const targets = data.employees.filter((e) => uniqueIds.includes(e.id));
      if (targets.length === 0) {
        return { ok: false, deleted: 0, error: "Data karyawan tidak ditemukan." };
      }
      const blockedSelf = targets.find(
        (e) =>
          (data.session?.karyawanId && e.id === data.session.karyawanId) ||
          (data.session?.id && e.id === data.session.id)
      );
      if (blockedSelf) {
        return {
          ok: false,
          deleted: 0,
          error: `Tidak dapat menghapus data "${blockedSelf.nama}" karena tertaut dengan akun yang sedang login.`,
        };
      }

      const idSet = new Set(targets.map((t) => t.id));
      const namesPreview =
        targets.length <= 3
          ? targets.map((t) => t.nama).join(", ")
          : `${targets
              .slice(0, 2)
              .map((t) => t.nama)
              .join(", ")} +${targets.length - 2} lainnya`;

      persist((prev) => ({
        ...prev,
        employees: prev.employees.filter((e) => !idSet.has(e.id)),
        staffAccounts: prev.staffAccounts
          ? prev.staffAccounts.map((s) =>
              s.linkedEmployeeId && idSet.has(s.linkedEmployeeId)
                ? { ...s, linkedEmployeeId: undefined }
                : s
            )
          : prev.staffAccounts,
        auditLogs: withAudit(
          prev,
          "Karyawan",
          targets.length === 1 ? "Hapus Karyawan" : "Hapus Massal Karyawan",
          namesPreview,
          `${targets.length} data karyawan dihapus dari daftar master.`
        ),
      }));

      showToast(
        targets.length === 1
          ? `Data karyawan ${targets[0].nama} berhasil dihapus.`
          : `${targets.length} data karyawan berhasil dihapus.`
      );
      return { ok: true, deleted: targets.length };
    },
    [data.employees, data.session?.id, data.session?.karyawanId, persist, showToast]
  );

  const registerEmployee = useCallback(
    (empInput: Omit<Employee, "id" | "status" | "registeredAt">): { ok: boolean; error?: string } => {
      const nikClean = empInput.nik.trim();
      const existing = data.employees.find((e) => e.nik === nikClean);
      if (existing) {
        if (existing.status === "Menunggu ACC") {
          return { ok: false, error: "NIK ini sudah didaftarkan dan sedang menunggu ACC Admin." };
        }
        return { ok: false, error: "NIK sudah terdaftar di sistem." };
      }
      if (!empInput.password || empInput.password.trim().length < 5) {
        return { ok: false, error: "Password akun minimal 5 karakter." };
      }
      const newEmp: Employee = {
        ...empInput,
        id: "emp-reg-" + Date.now(),
        nik: nikClean,
        noKk: empInput.noKk.trim(),
        nama: empInput.nama.trim(),
        workRuleId: empInput.workRuleId ? empInput.workRuleId : undefined,
        defaultShiftId: empInput.defaultShiftId || data.shifts[0]?.id || DEFAULT_SHIFTS[0].id,
        status: "Menunggu ACC",
        password: empInput.password.trim(),
        registeredAt: makeTimestamp(),
      };
      persist((prev) => {
        const loc = prev.locations.find((l) => l.id === newEmp.lokasiId);
        return {
          ...prev,
          employees: [newEmp, ...prev.employees],
          auditLogs: withAudit(
            prev,
            "Karyawan",
            "Registrasi Mandiri Karyawan",
            `${newEmp.nama} (${newEmp.nik})`,
            `Menunggu ACC Admin • Unit: ${loc ? loc.nama : "-"}${newEmp.cvFileName ? ` • CV: ${newEmp.cvFileName}` : ""}${newEmp.ktpFileName ? ` • KTP: ${newEmp.ktpFileName}` : ""}`
          ),
        };
      });
      showToast("Pendaftaran dikirim. Menunggu ACC Admin.");
      return { ok: true };
    },
    [data.employees, data.shifts, persist, showToast]
  );

  const approveEmployee = useCallback(
    (empId: string) => {
      const target = data.employees.find((e) => e.id === empId);
      if (!target) return;
      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === empId ? { ...e, status: "Aktif", statusReason: undefined } : e
        ),
        auditLogs: withAudit(
          prev,
          "Karyawan",
          "ACC Akun Karyawan Baru",
          `${target.nama} (${target.nik})`,
          "Pendaftaran disetujui Admin. Akun kini Aktif dan dapat login."
        ),
      }));
      showToast(`Akun ${target.nama} disetujui (Aktif).`);
    },
    [data.employees, persist, showToast]
  );

  const rejectEmployee = useCallback(
    (empId: string, reason: string) => {
      const target = data.employees.find((e) => e.id === empId);
      if (!target) return;
      const cleanReason = reason.trim();
      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === empId ? { ...e, status: "Ditolak", statusReason: cleanReason || "Tidak memenuhi persyaratan." } : e
        ),
        auditLogs: withAudit(
          prev,
          "Karyawan",
          "Tolak Pendaftaran Karyawan",
          `${target.nama} (${target.nik})`,
          `Alasan: ${cleanReason || "Tidak memenuhi persyaratan."}`
        ),
      }));
      showToast(`Pendaftaran ${target.nama} ditolak.`);
    },
    [data.employees, persist, showToast]
  );

  const updateEmployeeStatus = useCallback(
    (empId: string, status: EmployeeStatus, reason?: string) => {
      const target = data.employees.find((e) => e.id === empId);
      if (!target) return;
      const cleanReason = status === "Aktif" ? undefined : reason?.trim() || undefined;
      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === empId ? { ...e, status, statusReason: cleanReason } : e
        ),
        auditLogs: withAudit(
          prev,
          "Karyawan",
          `Ubah Status -> ${status}`,
          `${target.nama} (${target.nik})`,
          cleanReason ? `Alasan: ${cleanReason}` : "Status diaktifkan kembali."
        ),
      }));
      showToast(`Status ${target.nama} diubah menjadi ${status}.`);
    },
    [data.employees, persist, showToast]
  );

  const updateEmployeeCv = useCallback(
    (empId: string, cv?: { fileName: string; dataUrl: string; size: number }) => {
      const target = data.employees.find((e) => e.id === empId);
      if (!target) return;
      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === empId
            ? {
                ...e,
                cvFileName: cv?.fileName,
                cvDataUrl: cv?.dataUrl,
                cvSize: cv?.size,
              }
            : e
        ),
        auditLogs: withAudit(
          prev,
          "Karyawan",
          cv ? "Upload Dokumen CV" : "Hapus Dokumen CV",
          `${target.nama} (${target.nik})`,
          cv ? `File: ${cv.fileName}` : "Dokumen CV PDF dihapus."
        ),
      }));
      showToast(cv ? "Dokumen CV PDF berhasil disimpan." : "Dokumen CV dihapus.");
    },
    [data.employees, persist, showToast]
  );

  const updateEmployeeKtp = useCallback(
    (
      empId: string,
      ktp?: { fileName: string; dataUrl: string; size: number; mimeType?: string }
    ) => {
      const target = data.employees.find((e) => e.id === empId);
      if (!target) return;
      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === empId
            ? {
                ...e,
                ktpFileName: ktp?.fileName,
                ktpDataUrl: ktp?.dataUrl,
                ktpSize: ktp?.size,
                ktpMimeType: ktp?.mimeType,
              }
            : e
        ),
        auditLogs: withAudit(
          prev,
          "Karyawan",
          ktp ? "Upload Dokumen KTP" : "Hapus Dokumen KTP",
          `${target.nama} (${target.nik})`,
          ktp ? `File: ${ktp.fileName}` : "Dokumen KTP dihapus."
        ),
      }));
      showToast(ktp ? "Dokumen KTP berhasil disimpan." : "Dokumen KTP dihapus.");
    },
    [data.employees, persist, showToast]
  );

  const updateEmployeeWorkConfig = useCallback(
    (
      empId: string,
      patch: {
        workRuleId?: string;
        defaultShiftId?: string;
        salaryStructureId?: string;
        jabatan?: string;
        attendanceGpsMode?: AttendanceGpsMode;
        allowedAttendanceLokasiIds?: string[];
      }
    ) => {
      persist((prev) => {
        const emp = prev.employees.find((e) => e.id === empId);
        if (!emp) return prev;
        const hasRulePatch = "workRuleId" in patch;
        const nextRuleId = hasRulePatch ? (patch.workRuleId || undefined) : emp.workRuleId;
        const hasStructPatch = "salaryStructureId" in patch;
        const nextStructId = hasStructPatch ? (patch.salaryStructureId || undefined) : emp.salaryStructureId;
        const nextJabatan = "jabatan" in patch ? (patch.jabatan?.trim() || undefined) : emp.jabatan;
        const nextGpsMode = "attendanceGpsMode" in patch ? patch.attendanceGpsMode : emp.attendanceGpsMode;
        const nextAllowedLocs =
          "allowedAttendanceLokasiIds" in patch
            ? patch.allowedAttendanceLokasiIds
            : emp.allowedAttendanceLokasiIds;
        const nextRuleLabel = nextRuleId
          ? prev.workRules.find((r) => r.id === nextRuleId)?.nama || nextRuleId
          : "Ikuti Default Perusahaan";
        const nextStructLabel = nextStructId
          ? (prev.salaryStructures || []).find((s) => s.id === nextStructId)?.nama || nextStructId
          : "Default Perusahaan";
        const nextShift = prev.shifts.find((s) => s.id === (patch.defaultShiftId ?? emp.defaultShiftId));
        return {
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === empId
              ? {
                  ...e,
                  workRuleId: nextRuleId,
                  salaryStructureId: nextStructId,
                  defaultShiftId: patch.defaultShiftId ?? e.defaultShiftId,
                  jabatan: nextJabatan,
                  attendanceGpsMode: nextGpsMode,
                  allowedAttendanceLokasiIds: nextAllowedLocs,
                }
              : e
          ),
          auditLogs: withAudit(
            prev,
            "Karyawan",
            "Ubah Skema, Struktur & Shift",
            emp.nama,
            `Struktur: ${nextStructLabel} • Skema: ${nextRuleLabel} • Shift: ${nextShift?.nama || "-"}${nextJabatan ? ` • Jabatan: ${nextJabatan}` : ""}`
          ),
        };
      });
      showToast("Konfigurasi struktur gaji, skema kerja & shift karyawan diperbarui.");
    },
    [persist, showToast]
  );

  const updateEmployeeHrProfile = useCallback(
    (
      empId: string,
      patch: {
        noId?: string;
        bagian?: string;
        jabatan?: string;
        nama?: string;
        noKk?: string;
        noHp?: string;
        email?: string;
        tempatLahir?: string;
        tglLahir?: string;
        alamat?: string;
        pendidikan?: string;
        agama?: ReligionType | "";
        jenisKelamin?: GenderCode | "";
        ibuKandung?: string;
        tglJoin?: string;
        tglKeluar?: string;
        statusReason?: string;
        bank?: string;
        noRek?: string;
        namaRek?: string;
        ukuranBaju?: ShirtSize | "";
        seragamSudah?: boolean;
        nameTagSudah?: boolean;
        bpjsTkSegment?: BpjsTkSegment;
        bpjsTkNumber?: string;
        bpjsKesStatus?: BpjsKesStatus;
        bpjsKesNumber?: string;
        contractType?: ContractType;
        contractNumber?: string;
        contractStartDate?: string;
        contractEndDate?: string;
        ptkpStatus?: PtkpStatus;
        annualLeaveQuota?: number;
      }
    ) => {
      persist((prev) => {
        const emp = prev.employees.find((e) => e.id === empId);
        if (!emp) return prev;
        const nextType = patch.contractType ?? emp.contractType ?? (emp.isInternalStaff ? "PKWTT" : "PKWT");
        const nextEndDate =
          nextType === "PKWTT"
            ? undefined
            : "contractEndDate" in patch
              ? patch.contractEndDate || undefined
              : emp.contractEndDate;
        const nextStartDate =
          "contractStartDate" in patch
            ? patch.contractStartDate || emp.tglJoin
            : emp.contractStartDate || emp.tglJoin;
        const nextNumber =
          "contractNumber" in patch
            ? patch.contractNumber?.trim() || undefined
            : emp.contractNumber;
        const nextPtkp = patch.ptkpStatus ?? emp.ptkpStatus ?? "TK/0";
        const nextQuota =
          "annualLeaveQuota" in patch && typeof patch.annualLeaveQuota === "number" && Number.isFinite(patch.annualLeaveQuota)
            ? Math.max(0, Math.min(60, Math.round(patch.annualLeaveQuota)))
            : emp.annualLeaveQuota;
        return {
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === empId
              ? {
                  ...e,
                  noId: "noId" in patch ? patch.noId?.trim() || undefined : e.noId,
                  bagian: "bagian" in patch ? patch.bagian?.trim() || undefined : e.bagian,
                  jabatan: "jabatan" in patch ? patch.jabatan?.trim() || undefined : e.jabatan,
                  nama: "nama" in patch && patch.nama?.trim() ? patch.nama.trim() : e.nama,
                  noKk: "noKk" in patch && patch.noKk !== undefined ? patch.noKk.trim() : e.noKk,
                  noHp: "noHp" in patch && patch.noHp !== undefined ? patch.noHp.trim() : e.noHp,
                  email: "email" in patch ? patch.email?.trim() || undefined : e.email,
                  tempatLahir: "tempatLahir" in patch && patch.tempatLahir !== undefined ? patch.tempatLahir.trim() : e.tempatLahir,
                  tglLahir: "tglLahir" in patch && patch.tglLahir ? patch.tglLahir : e.tglLahir,
                  alamat: "alamat" in patch && patch.alamat !== undefined ? patch.alamat.trim() : e.alamat,
                  pendidikan: "pendidikan" in patch && patch.pendidikan ? patch.pendidikan : e.pendidikan,
                  agama: "agama" in patch ? (patch.agama || undefined) : e.agama,
                  jenisKelamin: "jenisKelamin" in patch ? (patch.jenisKelamin || undefined) : e.jenisKelamin,
                  ibuKandung: "ibuKandung" in patch && patch.ibuKandung !== undefined ? patch.ibuKandung.trim() : e.ibuKandung,
                  tglJoin: "tglJoin" in patch && patch.tglJoin ? patch.tglJoin : e.tglJoin,
                  tglKeluar: "tglKeluar" in patch ? patch.tglKeluar || undefined : e.tglKeluar,
                  statusReason: "statusReason" in patch ? patch.statusReason?.trim() || undefined : e.statusReason,
                  bank: "bank" in patch ? (patch.bank || "").trim() : e.bank,
                  noRek: "noRek" in patch ? (patch.noRek || "").trim() : e.noRek,
                  namaRek: "namaRek" in patch ? patch.namaRek?.trim() || undefined : e.namaRek,
                  ukuranBaju: "ukuranBaju" in patch ? (patch.ukuranBaju || undefined) : e.ukuranBaju,
                  seragamSudah: "seragamSudah" in patch ? patch.seragamSudah : e.seragamSudah,
                  nameTagSudah: "nameTagSudah" in patch ? patch.nameTagSudah : e.nameTagSudah,
                  bpjsTkSegment: "bpjsTkSegment" in patch ? patch.bpjsTkSegment : e.bpjsTkSegment,
                  bpjsTkNumber: "bpjsTkNumber" in patch ? patch.bpjsTkNumber?.trim() || undefined : e.bpjsTkNumber,
                  bpjsKesStatus: "bpjsKesStatus" in patch ? patch.bpjsKesStatus : e.bpjsKesStatus,
                  bpjsKesNumber: "bpjsKesNumber" in patch ? patch.bpjsKesNumber?.trim() || undefined : e.bpjsKesNumber,
                  contractType: nextType,
                  contractNumber: nextNumber,
                  contractStartDate: nextStartDate,
                  contractEndDate: nextEndDate,
                  ptkpStatus: nextPtkp,
                  annualLeaveQuota: nextQuota,
                }
              : e
          ),
          auditLogs: withAudit(
            prev,
            "Karyawan",
            "Perbarui Profil, Kontrak, BPJS & PTKP",
            emp.nama,
            `Kontrak: ${nextType}${nextEndDate ? ` s/d ${nextEndDate}` : ""} • PTKP: ${nextPtkp}${nextQuota !== undefined ? ` • Cuti: ${nextQuota} hr/thn` : ""}`
          ),
        };
      });
      showToast("Data karyawan diperbarui.");
    },
    [persist, showToast]
  );

  const updateEmployeePhoto = useCallback(
    (empId: string, photoDataUrl?: string) => {
      persist((prev) => {
        const emp = prev.employees.find((e) => e.id === empId);
        if (!emp) return prev;
        return {
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === empId ? { ...e, photo: photoDataUrl || undefined } : e
          ),
          auditLogs: withAudit(
            prev,
            "Karyawan",
            photoDataUrl ? "Upload Foto Profil" : "Hapus Foto Profil",
            emp.nama,
            photoDataUrl ? "Foto profil karyawan diperbarui." : "Foto profil dikembalikan ke inisial."
          ),
        };
      });
      showToast(photoDataUrl ? "Foto profil berhasil diperbarui." : "Foto profil dihapus.");
    },
    [persist, showToast]
  );

  const updateAccountPhoto = useCallback(
    (photoDataUrl?: string) => {
      const ses = data.session;
      if (!ses) return;
      if (ses.role === "employee" && ses.karyawanId) {
        updateEmployeePhoto(ses.karyawanId, photoDataUrl);
        return;
      }
      persist((prev) => {
        const activeSession = prev.session;
        if (!activeSession) return prev;
        if (activeSession.role === "mitra") {
          return {
            ...prev,
            mitraAccounts: (prev.mitraAccounts || []).map((m) =>
              m.id === activeSession.id ? { ...m, photo: photoDataUrl || undefined } : m
            ),
            auditLogs: withAudit(
              prev,
              "Profil Akun",
              photoDataUrl ? "Upload Foto Profil" : "Hapus Foto Profil",
              activeSession.name,
              photoDataUrl ? "Foto profil PIC Mitra diperbarui." : "Foto profil dikembalikan ke inisial."
            ),
          };
        }
        const nextPhotos = { ...(prev.settings.accountPhotos || {}) };
        if (photoDataUrl) {
          nextPhotos[activeSession.id] = photoDataUrl;
        } else {
          delete nextPhotos[activeSession.id];
        }
        const nextStaffAccounts = (prev.staffAccounts || []).map((st) =>
          st.id === activeSession.id ? { ...st, photo: photoDataUrl || undefined } : st
        );
        const nextEmployees = activeSession.karyawanId
          ? prev.employees.map((e) =>
              e.id === activeSession.karyawanId ? { ...e, photo: photoDataUrl || undefined } : e
            )
          : prev.employees;
        return {
          ...prev,
          staffAccounts: nextStaffAccounts,
          employees: nextEmployees,
          settings: {
            ...prev.settings,
            accountPhotos: nextPhotos,
          },
          auditLogs: withAudit(
            prev,
            "Profil Akun",
            photoDataUrl ? "Upload Foto Profil" : "Hapus Foto Profil",
            activeSession.name,
            photoDataUrl ? `Foto profil ${activeSession.roleLabel} diperbarui.` : "Foto profil dikembalikan ke inisial."
          ),
        };
      });
      showToast(photoDataUrl ? "Foto profil berhasil diperbarui." : "Foto profil dihapus.");
    },
    [data.session, persist, showToast, updateEmployeePhoto]
  );

  const bulkUpdateEmployeeWorkRule = useCallback(
    (empIds: string[], workRuleId: string): { ok: boolean; error?: string; count?: number } => {
      const uniqueIds = Array.from(new Set(empIds));
      if (uniqueIds.length === 0) {
        return { ok: false, error: "Pilih minimal 1 karyawan terlebih dahulu." };
      }
      const nextRuleId = workRuleId ? workRuleId : undefined;
      const ruleObj = nextRuleId ? data.workRules.find((r) => r.id === nextRuleId) : null;
      const ruleLabel = ruleObj ? ruleObj.nama : "Ikuti Default Perusahaan";

      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          uniqueIds.includes(e.id) ? { ...e, workRuleId: nextRuleId } : e
        ),
        auditLogs: withAudit(
          prev,
          "Karyawan",
          "Ubah Skema Kerja Massal",
          `${uniqueIds.length} karyawan`,
          `Ditetapkan ke: ${ruleLabel}`
        ),
      }));
      showToast(`Skema kerja ${uniqueIds.length} karyawan diperbarui ke ${ruleLabel}.`);
      return { ok: true, count: uniqueIds.length };
    },
    [data.workRules, persist, showToast]
  );

  const importSampleEmployees = useCallback((): number => {
    const samples: Employee[] = [
      { id: "emp-imp-1", nik: "3204120102990021", noKk: "3204120102990099", nama: "Ilham Maulana", tempatLahir: "Bandung", tglLahir: "1999-02-01", alamat: "Jl. Kopo Permai No. 10, Margahayu", noHp: "081220110021", pendidikan: "SMA/SMK", ibuKandung: "Sumiati", tglJoin: TODAY_DATE, lokasiId: "loc-1", bank: "BCA", noRek: "2820410099", status: "Aktif", password: "12345" },
      { id: "emp-imp-2", nik: "3204120809980022", noKk: "3204120809980098", nama: "Siska Dewi", tempatLahir: "Cimahi", tglLahir: "1998-09-08", alamat: "Jl. Amir Machmud No. 55, Cimahi", noHp: "081220110022", pendidikan: "D3", ibuKandung: "Neneng Hasanah", tglJoin: TODAY_DATE, lokasiId: "loc-5", bank: "Mandiri", noRek: "1300018829922", status: "Aktif", password: "12345" },
    ];
    let addedCount = 0;
    persist((prev) => {
      const toAdd = samples.filter((s) => !prev.employees.some((e) => e.nik === s.nik));
      addedCount = toAdd.length;
      if (toAdd.length === 0) return prev;
      return {
        ...prev,
        employees: [...toAdd, ...prev.employees],
        auditLogs: withAudit(prev, "Karyawan", "Import Massal Excel", `${toAdd.length} karyawan baru`, "Validasi NIK & penempatan berhasil"),
      };
    });
    showToast(addedCount > 0 ? `${addedCount} karyawan berhasil diimpor.` : "Data contoh sudah pernah diimpor.");
    return addedCount;
  }, [persist, showToast]);

  const normalizeExcelDate = (raw?: string): string | null => {
    const s = (raw || "").trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const ymdSlash = s.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
    if (ymdSlash) {
      return `${ymdSlash[1]}-${ymdSlash[2].padStart(2, "0")}-${ymdSlash[3].padStart(2, "0")}`;
    }
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    }
    return null;
  };

  const normalizePendidikan = (raw?: string): string => {
    const s = (raw || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!s) return "SMA/SMK";
    if (s === "SD") return "SD";
    if (s === "SMP" || s === "SLTP") return "SMP";
    if (s === "SMA" || s === "SMK" || s === "SMA/SMK" || s === "SLTA" || s === "MA") return "SMA/SMK";
    if (s === "D3" || s === "D1" || s === "D2" || s.includes("DIPLOMA")) return "D3";
    if (s === "S1" || s === "D4" || s.includes("SARJANA")) return "S1";
    if (s === "S2" || s === "S3" || s.includes("MAGISTER")) return "S2";
    return (raw || "").trim();
  };

  const parseExcelCurrency = (raw?: string): number => {
    const s = (raw || "").trim();
    if (!s) return 0;
    const withoutRp = s.replace(/rp/gi, "").trim();
    const cleaned = /[.,]\d{2}$/.test(withoutRp)
      ? withoutRp.slice(0, -3).replace(/\D/g, "")
      : withoutRp.replace(/\D/g, "");
    return Math.max(0, Math.round(Number(cleaned) || 0));
  };

  const parseExcelBoolean = (raw: string | undefined, defaultVal: boolean): boolean => {
    const s = (raw || "").trim().toLowerCase();
    if (!s) return defaultVal;
    if (["ya", "y", "yes", "true", "1", "ikut", "aktif", "dibayar", "on"].includes(s)) return true;
    if (["tidak", "tdk", "no", "n", "false", "0", "nonaktif", "off", "all-in", "allin", "tidak ikut"].includes(s)) {
      return false;
    }
    return defaultVal;
  };

  const importEmployeesFromExcel = useCallback(
    (
      rows: EmployeeExcelImportRow[],
      options?: { mode?: "cepat" | "lengkap" }
    ): { added: number; skipped: number; errors: string[] } => {
      const mode = options?.mode || "cepat";
      const isFull = mode === "lengkap";
      const errors: string[] = [];
      const toAdd: Employee[] = [];
      const seenNiks = new Set(data.employees.map((e) => e.nik.trim()));
      const scopedLocIds = data.session ? getSessionScopedLocationIds(data.session) : null;
      const availableLocations = scopedLocIds
        ? data.locations.filter((l) => scopedLocIds.includes(l.id))
        : data.locations;
      const defaultLocId =
        availableLocations[0]?.id || data.session?.lokasiId || data.locations[0]?.id || "loc-1";
      let skipped = 0;

      rows.forEach((raw, idx) => {
        const lineNo = idx + 2; // Baris Excel (header di baris 1)
        const noId = (raw.noId || "").trim() || undefined;
        const nik = (raw.nik || "").replace(/\D/g, "");
        const rawNoKk = (raw.noKk || "").replace(/\D/g, "");
        const noKk = rawNoKk || (isFull ? "" : nik);
        const nama = (raw.nama || "").trim();
        const bagian = (raw.bagian || "").trim() || undefined;
        const jabatan = (raw.jabatan || "").trim() || undefined;
        const noRek = (raw.noRek || "").replace(/\D/g, "");
        const namaRek = (raw.namaRek || "").trim() || undefined;
        const noHp = (raw.noHp || "").replace(/\D/g, "");
        const email = (raw.email || "").trim() || undefined;
        const rawBank = (raw.bank || "").trim();
        const matchedBank = rawBank
          ? data.banks.find((b) => b.toLowerCase() === rawBank.toLowerCase()) || rawBank
          : "";
        const parsedJoin = normalizeExcelDate(raw.tglJoin);
        const tglJoin = parsedJoin || TODAY_DATE;
        const tglKeluar = normalizeExcelDate(raw.tglKeluar) || undefined;
        const statusReason = (raw.statusReason || "").trim() || undefined;
        const statusVal: EmployeeStatus = normalizeEmployeeStatus(raw.status) || "Aktif";
        const contractType = normalizeContractType(raw.contractType);
        const tempatLahir = (raw.tempatLahir || "").trim();
        const parsedLahir = normalizeExcelDate(raw.tglLahir);
        const alamat = (raw.alamat || "").trim();
        const ibuKandung = (raw.ibuKandung || "").trim();
        const pendidikan = normalizePendidikan(raw.pendidikan);
        const agama = normalizeReligion(raw.agama);
        const jenisKelamin = normalizeGender(raw.jenisKelamin);
        const ptkpStatus = normalizePtkp(raw.ptkpStatus) || "TK/0";
        const ukuranBaju = normalizeShirtSize(raw.ukuranBaju);
        const seragamSudah = normalizeBoolSudah(raw.seragam);
        const nameTagSudah = normalizeBoolSudah(raw.nameTag);
        const bpjsTkSegment = normalizeBpjsTkSegment(raw.bpjsTkSegment) || "none";
        const bpjsTkNumber = (raw.bpjsTkNumber || "").trim() || undefined;
        const bpjsKesStatus = normalizeBpjsKesStatus(raw.bpjsKesStatus) || "none";
        const bpjsKesNumber = (raw.bpjsKesNumber || "").trim() || undefined;
        const contractNumber = (raw.contractNumber || "").trim() || undefined;
        const contractStartDate = normalizeExcelDate(raw.contractStartDate) || undefined;
        const contractEndDate = normalizeExcelDate(raw.contractEndDate) || undefined;
        const rawQuota = Number(String(raw.annualLeaveQuota || "").replace(/[^\d.]/g, ""));
        const annualLeaveQuota =
          raw.annualLeaveQuota && Number.isFinite(rawQuota) && rawQuota >= 0
            ? Math.min(60, Math.round(rawQuota))
            : undefined;

        if (!nama) {
          errors.push(`Baris ${lineNo}: Nama wajib diisi.`);
          skipped += 1;
          return;
        }
        if (nik.length !== 16) {
          errors.push(`Baris ${lineNo} (${nama}): NIK harus 16 digit.`);
          skipped += 1;
          return;
        }
        if (seenNiks.has(nik)) {
          errors.push(`Baris ${lineNo} (${nama}): NIK ${nik} sudah terdaftar / duplikat.`);
          skipped += 1;
          return;
        }
        if (rawNoKk && rawNoKk.length !== 16) {
          errors.push(`Baris ${lineNo} (${nama}): No KK harus tepat 16 digit.`);
          skipped += 1;
          return;
        }
        if (noRek && (noRek.length < 6 || noRek.length > 20)) {
          errors.push(`Baris ${lineNo} (${nama}): No rekening jika diisi harus 6–20 digit angka.`);
          skipped += 1;
          return;
        }

        if (isFull) {
          if (noKk.length !== 16) {
            errors.push(`Baris ${lineNo} (${nama}): No KK (16 digit) wajib diisi pada import lengkap.`);
            skipped += 1;
            return;
          }
          if (noHp.length < 10 || noHp.length > 15) {
            errors.push(`Baris ${lineNo} (${nama}): No HP harus 10–15 digit angka.`);
            skipped += 1;
            return;
          }
          if (!tempatLahir) {
            errors.push(`Baris ${lineNo} (${nama}): Tempat lahir wajib diisi.`);
            skipped += 1;
            return;
          }
          if (!parsedLahir) {
            errors.push(`Baris ${lineNo} (${nama}): Tanggal lahir wajib format YYYY-MM-DD atau DD/MM/YYYY.`);
            skipped += 1;
            return;
          }
          if (!alamat) {
            errors.push(`Baris ${lineNo} (${nama}): Alamat wajib diisi.`);
            skipped += 1;
            return;
          }
          if (!ibuKandung) {
            errors.push(`Baris ${lineNo} (${nama}): Nama ibu kandung wajib diisi.`);
            skipped += 1;
            return;
          }
          if (raw.tglJoin && !parsedJoin) {
            errors.push(`Baris ${lineNo} (${nama}): Format Tanggal Masuk tidak valid (gunakan YYYY-MM-DD).`);
            skipped += 1;
            return;
          }
        }

        let lokasiId = defaultLocId;
        if (raw.lokasi && raw.lokasi.trim()) {
          const needle = raw.lokasi.trim().toLowerCase();
          const matched = availableLocations.find(
            (l) =>
              l.id.toLowerCase() === needle ||
              l.kode.toLowerCase() === needle ||
              l.nama.toLowerCase() === needle ||
              l.nama.toLowerCase().includes(needle)
          );
          if (!matched) {
            errors.push(`Baris ${lineNo} (${nama}): Lokasi "${raw.lokasi}" tidak ditemukan atau di luar cakupan Anda.`);
            skipped += 1;
            return;
          }
          lokasiId = matched.id;
        }
        const chosenLoc = data.locations.find((l) => l.id === lokasiId);

        let salaryStructureId: string | undefined;
        if (raw.salaryStructure && raw.salaryStructure.trim()) {
          const needle = raw.salaryStructure.trim().toLowerCase();
          if (!["default", "-", "ikutilokasi", "ikuti default"].includes(needle.replace(/\s+/g, ""))) {
            const locStructures = (data.salaryStructures || []).filter(
              (s) => s.active && (!s.lokasiId || s.lokasiId === lokasiId)
            );
            const matchedStruct =
              locStructures.find(
                (s) =>
                  s.id.toLowerCase() === needle ||
                  s.nama.toLowerCase() === needle ||
                  s.nama.toLowerCase().includes(needle)
              ) ||
              (data.salaryStructures || []).find(
                (s) =>
                  s.active &&
                  (s.id.toLowerCase() === needle ||
                    s.nama.toLowerCase() === needle ||
                    s.nama.toLowerCase().includes(needle))
              );
            if (!matchedStruct) {
              errors.push(`Baris ${lineNo} (${nama}): Struktur Gaji "${raw.salaryStructure}" tidak ditemukan.`);
              skipped += 1;
              return;
            }
            salaryStructureId = matchedStruct.id;
          }
        }

        let workRuleId: string | undefined;
        if (raw.workRule && raw.workRule.trim()) {
          const needle = raw.workRule.trim().toLowerCase();
          if (!["default", "-", "ikuti default"].includes(needle)) {
            const matchedRule = data.workRules.find(
              (wr) =>
                wr.id.toLowerCase() === needle ||
                wr.nama.toLowerCase() === needle ||
                wr.nama.toLowerCase().includes(needle)
            );
            if (!matchedRule) {
              errors.push(`Baris ${lineNo} (${nama}): Skema Kerja "${raw.workRule}" tidak ditemukan.`);
              skipped += 1;
              return;
            }
            workRuleId = matchedRule.id;
          }
        }

        const locShifts = getShiftsForLocation(data.shifts, chosenLoc);
        let defaultShiftId: string | undefined = isFull ? locShifts[0]?.id || data.shifts[0]?.id : undefined;
        if (raw.defaultShift && raw.defaultShift.trim()) {
          const needle = raw.defaultShift.trim().toLowerCase();
          if (!["default", "-"].includes(needle)) {
            const matchedShift =
              locShifts.find(
                (sh) =>
                  sh.id.toLowerCase() === needle ||
                  sh.nama.toLowerCase() === needle ||
                  sh.nama.toLowerCase().includes(needle)
              ) ||
              data.shifts.find(
                (sh) =>
                  sh.id.toLowerCase() === needle ||
                  sh.nama.toLowerCase() === needle ||
                  sh.nama.toLowerCase().includes(needle)
              );
            if (!matchedShift) {
              errors.push(`Baris ${lineNo} (${nama}): Shift Default "${raw.defaultShift}" tidak ditemukan.`);
              skipped += 1;
              return;
            }
            defaultShiftId = matchedShift.id;
          }
        }

        seenNiks.add(nik);
        toAdd.push({
          id: `emp-xlsx-${Date.now()}-${idx}`,
          noId,
          nik,
          noKk,
          nama,
          bagian,
          jabatan,
          tempatLahir: tempatLahir || "-",
          tglLahir: parsedLahir || "1995-01-01",
          alamat: alamat || "-",
          noHp: noHp || "080000000000",
          email,
          pendidikan,
          agama,
          jenisKelamin,
          ibuKandung: ibuKandung || "-",
          ptkpStatus,
          tglJoin,
          tglKeluar: statusVal === "Resign" || statusVal === "Nonaktif" ? tglKeluar : undefined,
          statusReason: statusVal === "Aktif" ? undefined : statusReason,
          lokasiId,
          salaryStructureId,
          workRuleId,
          defaultShiftId,
          bank: matchedBank,
          noRek,
          namaRek,
          ukuranBaju,
          seragamSudah,
          nameTagSudah,
          bpjsTkSegment,
          bpjsTkNumber,
          bpjsKesStatus,
          bpjsKesNumber,
          contractType,
          contractNumber,
          contractStartDate,
          contractEndDate,
          annualLeaveQuota,
          status: statusVal,
          password: "12345",
        });
      });

      if (toAdd.length > 0) {
        persist((prev) => ({
          ...prev,
          employees: [...toAdd, ...prev.employees],
          auditLogs: withAudit(
            prev,
            "Karyawan",
            isFull ? "Import Massal Excel (Lengkap)" : "Import Massal Excel (Cepat)",
            `${toAdd.length} karyawan baru`,
            skipped > 0 ? `${skipped} baris dilewati` : "Seluruh baris valid"
          ),
        }));
      }

      if (toAdd.length > 0 && skipped === 0) {
        showToast(`${toAdd.length} karyawan berhasil diimpor dari Excel (${isFull ? "Lengkap" : "Cepat"}).`);
      } else if (toAdd.length > 0) {
        showToast(`${toAdd.length} karyawan diimpor, ${skipped} baris dilewati.`);
      } else {
        showToast("Tidak ada baris valid yang dapat diimpor.");
      }

      return { added: toAdd.length, skipped, errors };
    },
    [
      data.banks,
      data.employees,
      data.locations,
      data.salaryStructures,
      data.session,
      data.shifts,
      data.workRules,
      persist,
      showToast,
    ]
  );

  const resetEmployeePassword = useCallback(
    (empId: string): string | null => {
      const emp = data.employees.find((e) => e.id === empId);
      if (!emp) return null;
      const tempPw = `PPS-${emp.nik.slice(-4)}`;
      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) => (e.id === empId ? { ...e, password: tempPw } : e)),
        auditLogs: withAudit(prev, "Karyawan", "Reset Password", `${emp.nama} (${emp.nik})`, "Password sementara dibuat"),
      }));
      showToast(`Password baru ${emp.nama}: ${tempPw}`);
      return tempPw;
    },
    [data.employees, persist, showToast]
  );

  const changeEmployeePassword = useCallback(
    (empId: string, oldPw: string, newPw: string): { ok: boolean; error?: string } => {
      const emp = data.employees.find((e) => e.id === empId);
      if (!emp) return { ok: false, error: "Akun tidak ditemukan." };
      if (emp.password !== oldPw) return { ok: false, error: "Password saat ini salah." };
      if (newPw.length < 5) return { ok: false, error: "Password baru minimal 5 karakter." };
      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) => (e.id === empId ? { ...e, password: newPw } : e)),
      }));
      showToast("Password berhasil diperbarui.");
      return { ok: true };
    },
    [data.employees, persist, showToast]
  );

  const changeAccountPassword = useCallback(
    (oldPw: string, newPw: string): { ok: boolean; error?: string } => {
      const ses = data.session;
      if (!ses) return { ok: false, error: "Sesi tidak ditemukan." };
      if (ses.role === "employee" && ses.karyawanId) {
        return changeEmployeePassword(ses.karyawanId, oldPw, newPw);
      }
      if (newPw.length < 5) {
        return { ok: false, error: "Password baru minimal 5 karakter." };
      }
      if (ses.role === "mitra") {
        const mitra = (data.mitraAccounts || []).find((m) => m.id === ses.id);
        if (!mitra) return { ok: false, error: "Akun PIC Mitra tidak ditemukan." };
        if (mitra.password !== oldPw) return { ok: false, error: "Password saat ini salah." };
        persist((prev) => ({
          ...prev,
          mitraAccounts: (prev.mitraAccounts || []).map((m) =>
            m.id === ses.id ? { ...m, password: newPw } : m
          ),
          auditLogs: withAudit(prev, "Profil Akun", "Ubah Password", ses.name, "Password akun PIC Mitra diperbarui."),
        }));
        showToast("Password berhasil diperbarui.");
        return { ok: true };
      }
      const staffList =
        data.staffAccounts && data.staffAccounts.length > 0
          ? data.staffAccounts
          : createDefaultStaffAccounts();
      const staffAcc = staffList.find((a) => a.id === ses.id);
      const legacyStaff = STAFF_ACCOUNTS.find((a) => a.user.id === ses.id);
      if (!staffAcc && !legacyStaff) return { ok: false, error: "Akun tidak ditemukan." };
      const currentPw =
        data.settings.accountPasswords?.[ses.id] ?? staffAcc?.password ?? legacyStaff?.password;
      if (currentPw !== oldPw) return { ok: false, error: "Password saat ini salah." };
      persist((prev) => ({
        ...prev,
        staffAccounts: (prev.staffAccounts || createDefaultStaffAccounts()).map((st) =>
          st.id === ses.id ? { ...st, password: newPw } : st
        ),
        settings: {
          ...prev.settings,
          accountPasswords: {
            ...(prev.settings.accountPasswords || {}),
            [ses.id]: newPw,
          },
        },
        auditLogs: withAudit(prev, "Profil Akun", "Ubah Password", ses.name, `Password akun ${ses.roleLabel} diperbarui.`),
      }));
      showToast("Password berhasil diperbarui.");
      return { ok: true };
    },
    [changeEmployeePassword, data.mitraAccounts, data.session, data.settings.accountPasswords, data.staffAccounts, persist, showToast]
  );

  const saveBatchAttendance = useCallback(
    (
      dStr: string,
      lokasiId: string,
      entries: { karyawanId: string; status: string; catatan: string; shiftId?: string; lateMinutes?: number }[]
    ) => {
      let savedCount = 0;
      let overrideCount = 0;
      persist((prev) => {
        const loc = prev.locations.find((l) => l.id === lokasiId);
        const actorName = prev.session?.name || "Admin";
        const nowStamp = makeTimestamp();
        const updated = [...prev.attendance];
        entries.forEach((entry) => {
          const emp = prev.employees.find((e) => e.id === entry.karyawanId);
          const idx = updated.findIndex((a) => a.karyawanId === entry.karyawanId && a.tanggal === dStr);
          const existing = idx >= 0 ? updated[idx] : undefined;

          const trimmedNote = entry.catatan.trim();
          const existingLate = Math.max(0, Math.round(existing?.lateMinutes ?? 0));
          const nextLate = Math.max(0, Math.round(entry.lateMinutes ?? existingLate));
          const sameShift = !entry.shiftId || entry.shiftId === existing?.shiftId;
          const isUnchanged =
            Boolean(existing) &&
            existing?.status === entry.status &&
            (existing?.catatan || "").trim() === trimmedNote &&
            sameShift &&
            existingLate === nextLate;

          if (isUnchanged) {
            return;
          }

          const rule = emp
            ? resolveEmployeeWorkRule(prev.workRules, prev.locations, emp)
            : prev.workRules[0] || DEFAULT_WORK_RULES[0];
          const resolved = emp
            ? resolveEmployeeShiftForDate(prev, emp, dStr)
            : { shift: prev.shifts[0] || DEFAULT_SHIFTS[0], isOff: false, source: "default" as const };
          const activeShift =
            (entry.shiftId && prev.shifts.find((s) => s.id === entry.shiftId)) || resolved.shift;

          const approvedOt = existing?.overtimeApproved ? existing.overtimeHours || 0 : 0;
          const wage = calcManualStatusWage(rule, entry.status, approvedOt);
          const penalty = wage.durasiJam > 0 ? calcLatePenalty(rule, nextLate, 0).penalty : 0;
          const netUpah = Math.max(0, wage.nominalPokok + wage.nominalLembur - penalty);

          const isNonWorkingOverrideStatus = ["Alpa", "Izin", "Sakit", "Cuti"].includes(entry.status);
          const statusChanged = Boolean(existing) && existing?.status !== entry.status;
          const shouldMarkOverride = statusChanged || (!existing && isNonWorkingOverrideStatus);
          const shouldArchivePhoto =
            wage.durasiJam === 0 &&
            Boolean(
              existing?.photoIn ||
                existing?.photoOut ||
                existing?.latIn !== undefined ||
                existing?.latOut !== undefined
            );

          const archivedEvidence = shouldArchivePhoto
            ? existing?.archivedEvidence || {
                status: existing?.status,
                jamMasuk: existing?.jamMasuk,
                jamPulang: existing?.jamPulang,
                photoIn: existing?.photoIn,
                photoOut: existing?.photoOut,
                latIn: existing?.latIn,
                lngIn: existing?.lngIn,
                distanceIn: existing?.distanceIn,
                latOut: existing?.latOut,
                lngOut: existing?.lngOut,
                distanceOut: existing?.distanceOut,
                catatan: existing?.catatan,
              }
            : existing?.archivedEvidence;

          if (shouldMarkOverride) overrideCount += 1;
          savedCount += 1;

          const keepActivePhoto = wage.durasiJam > 0 && !shouldArchivePhoto;
          const nextRec: AttendanceRecord = {
            ...existing,
            id: existing ? existing.id : `att-${entry.karyawanId}-${dStr}`,
            karyawanId: entry.karyawanId,
            lokasiId,
            tanggal: dStr,
            status: entry.status,
            durasiJam: wage.durasiJam,
            nominalPokok: wage.nominalPokok,
            nominalLembur: wage.durasiJam > 0 ? wage.nominalLembur : 0,
            nominalDendaTelat: penalty,
            nominalUpah: netUpah,
            overtimeHours: wage.durasiJam > 0 ? approvedOt : 0,
            overtimeApproved: wage.durasiJam > 0 && approvedOt > 0,
            lateMinutes: wage.durasiJam > 0 ? nextLate : 0,
            shiftId: activeShift.id,
            shiftName: activeShift.nama,
            workRuleId: rule.id,
            wageMode: rule.wageMode,
            blockFactor: wage.blockFactor,
            jamMasuk: keepActivePhoto && existing?.photoIn ? existing.jamMasuk : wage.durasiJam > 0 ? activeShift.jamMasuk : "-",
            jamPulang: keepActivePhoto && existing?.photoOut ? existing.jamPulang : wage.durasiJam > 0 ? activeShift.jamPulang : "-",
            catatan: trimmedNote,
            checkInMethod: keepActivePhoto ? existing?.checkInMethod || "batch" : "batch",
            photoIn: keepActivePhoto ? existing?.photoIn : undefined,
            photoOut: keepActivePhoto ? existing?.photoOut : undefined,
            latIn: keepActivePhoto ? existing?.latIn : undefined,
            lngIn: keepActivePhoto ? existing?.lngIn : undefined,
            distanceIn: keepActivePhoto ? existing?.distanceIn : undefined,
            latOut: keepActivePhoto ? existing?.latOut : undefined,
            lngOut: keepActivePhoto ? existing?.lngOut : undefined,
            distanceOut: keepActivePhoto ? existing?.distanceOut : undefined,
            manualOverride: shouldMarkOverride ? true : existing?.manualOverride,
            manualOverrideBy: shouldMarkOverride ? actorName : existing?.manualOverrideBy,
            manualOverrideAt: shouldMarkOverride ? nowStamp : existing?.manualOverrideAt,
            manualOverrideReason: shouldMarkOverride
              ? trimmedNote || `Status diubah manual menjadi ${entry.status}`
              : existing?.manualOverrideReason,
            manualOverrideLocked: shouldMarkOverride ? true : existing?.manualOverrideLocked,
            archivedEvidence,
          };
          if (idx >= 0) updated[idx] = nextRec;
          else updated.push(nextRec);
        });
        if (savedCount === 0) return prev;
        return {
          ...prev,
          attendance: updated,
          auditLogs: withAudit(
            prev,
            "Absensi",
            "Simpan Batch Harian",
            `${loc ? loc.nama : lokasiId} (${dStr})`,
            `${savedCount} data kehadiran diperbarui${overrideCount > 0 ? ` • ${overrideCount} override manual & dikunci` : ""}`
          ),
        };
      });
      if (savedCount === 0) {
        showToast("Tidak ada perubahan absensi yang perlu disimpan.");
      } else {
        showToast(
          overrideCount > 0
            ? `Absensi ${savedCount} karyawan disimpan (${overrideCount} override manual aktif & terkunci).`
            : `Absensi ${savedCount} karyawan berhasil disimpan.`
        );
      }
    },
    [persist, showToast]
  );

  const unlockAttendanceOverride = useCallback(
    (karyawanId: string, tanggal: string) => {
      persist((prev) => {
        const emp = prev.employees.find((e) => e.id === karyawanId);
        const attendance = prev.attendance.map((a) =>
          a.karyawanId === karyawanId && a.tanggal === tanggal
            ? { ...a, manualOverrideLocked: false }
            : a
        );
        return {
          ...prev,
          attendance,
          auditLogs: withAudit(
            prev,
            "Absensi",
            "Buka Kunci Override Absensi",
            `${emp ? emp.nama : karyawanId} (${tanggal})`,
            "Kunci absensi foto dibuka agar karyawan dapat melakukan absen foto kembali"
          ),
        };
      });
      showToast("Kunci absensi dibuka. Karyawan dapat melakukan absen foto kembali.");
    },
    [persist, showToast]
  );

  const submitCorrection = useCallback(
    (karyawanId: string, lokasiId: string, tanggal: string, statusLama: string, statusDiajukan: string, alasan: string) => {
      persist((prev) => ({
        ...prev,
        corrections: [
          {
            id: "kor-" + Date.now(),
            karyawanId,
            lokasiId,
            tanggal,
            statusLama,
            statusDiajukan,
            alasan: alasan.trim(),
            status: "Menunggu",
            alasanTolak: "",
            createdAt: makeTimestamp(),
          },
          ...prev.corrections,
        ],
      }));
      showToast("Pengajuan koreksi absensi terkirim ke Korlap.");
    },
    [persist, showToast]
  );

  const approveCorrection = useCallback(
    (corId: string) => {
      persist((prev) => {
        const c = prev.corrections.find((x) => x.id === corId);
        if (!c) return prev;
        const emp = prev.employees.find((e) => e.id === c.karyawanId);
        const rule = emp
          ? resolveEmployeeWorkRule(prev.workRules, prev.locations, emp)
          : prev.workRules[0] || DEFAULT_WORK_RULES[0];
        const shiftInfo = emp
          ? resolveEmployeeShiftForDate(prev, emp, c.tanggal)
          : { shift: prev.shifts[0] || DEFAULT_SHIFTS[0] };
        const wage = calcManualStatusWage(rule, c.statusDiajukan, 0);
        const attendance = prev.attendance.map((a) =>
          a.karyawanId === c.karyawanId && a.tanggal === c.tanggal
            ? {
                ...a,
                status: c.statusDiajukan,
                durasiJam: wage.durasiJam,
                nominalPokok: wage.nominalPokok,
                nominalUpah: Math.max(0, wage.nominalPokok + (a.nominalLembur || 0) - (a.nominalDendaTelat || 0)),
                blockFactor: wage.blockFactor,
                jamMasuk: wage.durasiJam > 0 ? shiftInfo.shift.jamMasuk : "-",
                jamPulang: wage.durasiJam > 0 ? shiftInfo.shift.jamPulang : "-",
                catatan: "Diperbarui via koreksi absensi disetujui",
                manualOverride: false,
                manualOverrideLocked: false,
              }
            : a
        );
        return {
          ...prev,
          corrections: prev.corrections.map((x) => (x.id === corId ? { ...x, status: "Disetujui" } : x)),
          attendance,
          auditLogs: withAudit(prev, "Absensi", "Setujui Koreksi Absen", `${emp ? emp.nama : c.karyawanId} (${c.tanggal})`, `${c.statusLama} -> ${c.statusDiajukan} (${fmtRp(wage.nominalPokok)})`),
        };
      });
      showToast("Koreksi disetujui. Absensi & estimasi gaji otomatis diperbarui.");
    },
    [persist, showToast]
  );

  const rejectCorrection = useCallback(
    (corId: string, alasanTolak: string) => {
      persist((prev) => {
        const c = prev.corrections.find((x) => x.id === corId);
        if (!c) return prev;
        const emp = prev.employees.find((e) => e.id === c.karyawanId);
        return {
          ...prev,
          corrections: prev.corrections.map((x) => (x.id === corId ? { ...x, status: "Ditolak", alasanTolak } : x)),
          auditLogs: withAudit(prev, "Absensi", "Tolak Koreksi Absen", `${emp ? emp.nama : c.karyawanId} (${c.tanggal})`, `Alasan: ${alasanTolak}`),
        };
      });
      showToast("Pengajuan koreksi ditolak.");
    },
    [persist, showToast]
  );

  const createLoan = useCallback(
    (
      karyawanId: string,
      nominal: number,
      catatan: string,
      isManualAdmin = false,
      tenorMonths = 1
    ): { ok: boolean; error?: string; kode?: string } => {
      const emp = data.employees.find((e) => e.id === karyawanId);
      if (!emp) return { ok: false, error: "Karyawan tidak ditemukan." };
      const sum = getPayrollSummary(data, karyawanId);
      if (nominal < data.settings.minLoan || nominal > sum.sisaLimit) {
        return { ok: false, error: `Nominal harus antara ${fmtRp(data.settings.minLoan)} dan sisa limit ${fmtRp(sum.sisaLimit)}.` };
      }
      const maxTenor = Math.max(1, Math.min(6, Math.round(data.settings.maxLoanTenorMonths ?? 3)));
      const safeTenor = Math.max(1, Math.min(maxTenor, Math.round(tenorMonths || 1)));
      const kode = `KSB-2612-${String(data.loans.length + 1).padStart(3, "0")}`;
      const fee = Math.max(0, Math.round(Number(data.settings.flatAdminFee) || 0));
      const bungaPercent = Math.max(0, Number(data.settings.loanInterestPercent) || 0);
      const bungaNominal = Math.round((nominal * bungaPercent) / 100);
      const totalPotong = nominal + bungaNominal;
      const { tenor, installmentPerMonth, schedule } = buildLoanInstallmentSchedule(
        CURRENT_PERIOD,
        totalPotong,
        safeTenor
      );
      persist((prev) => ({
        ...prev,
        loans: [
          {
            id: "ksb-" + Date.now(),
            kode,
            karyawanId,
            periode: CURRENT_PERIOD,
            nominal,
            biayaAdmin: fee,
            bungaPercent,
            bungaNominal,
            totalPotong,
            tenorMonths: tenor,
            installmentPerMonth,
            installmentSchedule: schedule,
            diterima: Math.max(0, nominal - fee),
            limitSaatAjuan: sum.sisaLimit,
            bank: emp.bank,
            noRek: emp.noRek,
            tanggal: TODAY_DATE,
            status: "Menunggu",
            buktiTransfer: "",
            alasanTolak: "",
            catatan: catatan.trim(),
            dicairkanAt: "",
          },
          ...prev.loans,
        ],
        auditLogs: withAudit(
          prev,
          "Koperasi",
          isManualAdmin ? "Input Kasbon Manual" : "Pengajuan Mandiri Karyawan",
          `${kode} (${emp.nama})`,
          `Pokok ${fmtRp(nominal)}${bungaNominal > 0 ? ` + Bunga ${bungaPercent}% (${fmtRp(bungaNominal)})` : ""}${tenor > 1 ? ` • Tenor ${tenor} bln (${fmtRp(installmentPerMonth)}/bln)` : ""}${catatan ? " — " + catatan : ""}`
        ),
      }));
      showToast(`Pengajuan ${kode} berhasil dikirim${tenor > 1 ? ` (cicilan ${tenor} bulan)` : ""}.`);
      return { ok: true, kode };
    },
    [data, persist, showToast]
  );

  const processLoan = useCallback(
    (loanId: string) => {
      persist((prev) => {
        const l = prev.loans.find((x) => x.id === loanId);
        if (!l) return prev;
        const emp = prev.employees.find((e) => e.id === l.karyawanId);
        return {
          ...prev,
          loans: prev.loans.map((x) => (x.id === loanId ? { ...x, status: "Diproses" } : x)),
          auditLogs: withAudit(prev, "Koperasi", "Proses Kasbon", `${l.kode} (${emp ? emp.nama : ""})`, `Menunggu -> Diproses (${fmtRp(l.nominal)})`),
        };
      });
      showToast("Kasbon dipindahkan ke status Diproses.");
    },
    [persist, showToast]
  );

  const disburseLoan = useCallback(
    (loanId: string, proofName: string) => {
      persist((prev) => {
        const l = prev.loans.find((x) => x.id === loanId);
        if (!l) return prev;
        const emp = prev.employees.find((e) => e.id === l.karyawanId);
        const fname = proofName || `bukti_tf_${l.kode.toLowerCase()}_${l.bank.toLowerCase()}.jpg`;
        const hasPot = prev.deductions.some((d) => d.pinjamanId === l.id);
        const bunga = l.bungaNominal || 0;
        const totalPotongPayroll = l.totalPotong ?? (l.nominal + bunga);
        const tenor = Math.max(1, l.tenorMonths || 1);
        const schedule =
          l.installmentSchedule && l.installmentSchedule.length > 0
            ? l.installmentSchedule
            : buildLoanInstallmentSchedule(l.periode, totalPotongPayroll, tenor).schedule;

        const generatedDeds = schedule.map((inst) => ({
          id: tenor > 1 ? `pot-ksb-${l.id}-c${inst.ke}` : `pot-ksb-${l.id}`,
          karyawanId: l.karyawanId,
          periode: inst.periode,
          jenis: "Kasbon Koperasi",
          nominal: inst.nominal,
          isSystemKasbon: true,
          pinjamanId: l.id,
          keterangan:
            tenor > 1
              ? `Cicilan ${inst.ke}/${tenor} Kasbon ${l.kode} (${l.tanggal})${bunga > 0 ? ` • total potong ${fmtRp(totalPotongPayroll)}` : ""}`
              : `Auto-sync pencairan ${l.kode} (${l.tanggal})${bunga > 0 ? ` — pokok ${fmtRp(l.nominal)} + bunga ${fmtRp(bunga)}` : ""}`,
        }));

        const nextDeductions = hasPot ? prev.deductions : [...prev.deductions, ...generatedDeds];
        const nextSchedule = schedule.map((inst, idx) => ({
          ...inst,
          status: idx === 0 ? ("Dipotong" as const) : ("Terjadwal" as const),
        }));

        return {
          ...prev,
          loans: prev.loans.map((x) =>
            x.id === loanId
              ? {
                  ...x,
                  status: "Dicairkan",
                  buktiTransfer: fname,
                  dicairkanAt: makeTimestamp(),
                  installmentSchedule: nextSchedule,
                }
              : x
          ),
          deductions: nextDeductions,
          auditLogs: withAudit(
            prev,
            "Koperasi",
            "Cairkan Kasbon",
            `${l.kode} (${emp ? emp.nama : ""})`,
            `Transfer ${fmtRp(l.diterima)} • Total potong ${fmtRp(totalPotongPayroll)}${tenor > 1 ? ` (${tenor}x cicilan)` : ""} + bukti ${fname}`
          ),
        };
      });
      showToast("Kasbon dicairkan & jadwal potongan payroll otomatis tercatat.");
    },
    [persist, showToast]
  );

  const rejectLoan = useCallback(
    (loanId: string, alasan: string) => {
      persist((prev) => {
        const l = prev.loans.find((x) => x.id === loanId);
        if (!l) return prev;
        const emp = prev.employees.find((e) => e.id === l.karyawanId);
        return {
          ...prev,
          loans: prev.loans.map((x) => (x.id === loanId ? { ...x, status: "Ditolak", alasanTolak: alasan } : x)),
          auditLogs: withAudit(prev, "Koperasi", "Tolak Kasbon", `${l.kode} (${emp ? emp.nama : ""})`, `Alasan: ${alasan}`),
        };
      });
      showToast("Pengajuan kasbon ditolak.");
    },
    [persist, showToast]
  );

  const cancelLoan = useCallback(
    (loanId: string) => {
      persist((prev) => ({
        ...prev,
        loans: prev.loans.map((x) => (x.id === loanId && x.status === "Menunggu" ? { ...x, status: "Dibatalkan" } : x)),
      }));
      showToast("Pengajuan kasbon dibatalkan.");
    },
    [persist, showToast]
  );

  // --- THR KEAGAMAAN (INDEPENDEN INTERNAL / MITRA, CAMPURAN PER KARYAWAN & AKSI MASSAL) ---
  const setGroupThrPolicy = useCallback(
    (group: "internal" | "mitra", mode: ThrPolicyMode, periodeBulan?: string) => {
      const groupLabel = group === "internal" ? "Staff Internal" : "Karyawan Mitra";
      const modeLabel =
        mode === "disabled"
          ? "Nonaktif (Tidak Ada THR)"
          : mode === "custom"
          ? "Custom / Nominal Pribadi"
          : "Otomatis (Permenaker)";
      let clearedDrafts = 0;

      persist((prev) => {
        const empGroupMap = new Map(prev.employees.map((e) => [e.id, Boolean(e.isInternalStaff)]));
        const nextSettings: AppSettings =
          group === "internal"
            ? { ...prev.settings, thrPolicyInternal: mode }
            : { ...prev.settings, thrPolicyMitra: mode };

        let nextThr = prev.thrRecords || [];
        if (mode === "disabled" && periodeBulan) {
          nextThr = nextThr.filter((t) => {
            const isInternal = empGroupMap.get(t.karyawanId) || false;
            const matchGroup = group === "internal" ? isInternal : !isInternal;
            if (matchGroup && t.periodeBulan === periodeBulan && t.status === "Draft") {
              clearedDrafts += 1;
              return false;
            }
            return true;
          });
        }

        return {
          ...prev,
          settings: nextSettings,
          thrRecords: nextThr,
          auditLogs: withAudit(
            prev,
            "Payroll",
            "Ubah Kebijakan THR",
            `${groupLabel} → ${modeLabel}`,
            clearedDrafts > 0
              ? `Draft THR ${groupLabel} (${clearedDrafts} data) pada ${periodeBulan} dikosongkan. Kelompok lain tidak terpengaruh.`
              : `Kebijakan default THR khusus ${groupLabel} diperbarui tanpa mempengaruhi kelompok lain.`
          ),
        };
      });

      showToast(
        mode === "disabled"
          ? `Kebijakan THR ${groupLabel} diatur Nonaktif (kelompok lain tidak ikut berubah).`
          : `Kebijakan THR ${groupLabel} diatur ke ${modeLabel}.`
      );
    },
    [persist, showToast]
  );

  const generateThrBatch = useCallback(
    (payload: {
      tahun: number;
      periodeBulan: string;
      refDate: string;
      employeeIds: string[];
      includeInPayroll: boolean;
      catatan?: string;
      mode?: ThrPolicyMode | "by_group";
      flatNominal?: number;
      flatNominalInternal?: number;
      flatNominalMitra?: number;
      preserveExistingCustom?: boolean;
    }): { ok: boolean; count: number; error?: string } => {
      if (payload.employeeIds.length === 0) {
        return { ok: false, count: 0, error: "Pilih minimal 1 karyawan untuk generate THR." };
      }

      const requestedMode = payload.mode || "by_group";
      if (requestedMode === "disabled") {
        return { ok: false, count: 0, error: "Gunakan tombol Nonaktifkan THR untuk menonaktifkan THR karyawan." };
      }

      const preserveCustom = payload.preserveExistingCustom !== false;
      const internalDefaultPolicy: ThrPolicyMode =
        data.settings.thrPolicyInternal || data.settings.thrPolicyMode || "permenaker";
      const mitraDefaultPolicy: ThrPolicyMode =
        data.settings.thrPolicyMitra || data.settings.thrPolicyMode || "permenaker";
      const internalFlat = Math.max(
        0,
        Math.round(
          Number(
            payload.flatNominalInternal ??
              payload.flatNominal ??
              data.settings.thrDefaultFlatInternal ??
              data.settings.thrDefaultFlatNominal ??
              0
          ) || 0
        )
      );
      const mitraFlat = Math.max(
        0,
        Math.round(
          Number(
            payload.flatNominalMitra ??
              payload.flatNominal ??
              data.settings.thrDefaultFlatMitra ??
              data.settings.thrDefaultFlatNominal ??
              0
          ) || 0
        )
      );

      const existing = data.thrRecords || [];
      const newItems: ThrRecord[] = [];
      const updatedEmpIds = new Set<string>();
      let skippedDisabledGroup = 0;
      let missingFlatCount = 0;

      payload.employeeIds.forEach((empId, idx) => {
        const emp = data.employees.find((e) => e.id === empId);
        if (!emp || emp.status === "Resign" || emp.status === "Nonaktif") return;
        const prevRec = existing.find(
          (t) => t.karyawanId === empId && t.periodeBulan === payload.periodeBulan
        );
        if (prevRec && prevRec.status === "Dicairkan") return;
        if (preserveCustom && prevRec && (prevRec.status === "Nonaktif" || prevRec.scheme === "disabled")) {
          return;
        }

        const empMode: ThrPolicyMode =
          requestedMode === "by_group"
            ? emp.isInternalStaff
              ? internalDefaultPolicy
              : mitraDefaultPolicy
            : requestedMode;

        if (empMode === "disabled") {
          skippedDisabledGroup += 1;
          return;
        }

        const calc = calcEmployeeThrPreview(data, emp, payload.refDate);
        const flatVal = emp.isInternalStaff ? internalFlat : mitraFlat;

        if (empMode === "custom") {
          const finalNominal =
            preserveCustom && prevRec?.isCustomNominal && prevRec.nominalThr > 0
              ? prevRec.nominalThr
              : flatVal;
          if (finalNominal <= 0) {
            missingFlatCount += 1;
            return;
          }
          updatedEmpIds.add(empId);
          newItems.push({
            id: prevRec?.id || `thr-${payload.tahun}-${Date.now()}-${idx}`,
            karyawanId: empId,
            tahun: payload.tahun,
            periodeBulan: payload.periodeBulan,
            basisUpah: calc.basisUpah,
            masaKerjaBulan: calc.masaKerjaBulan,
            nominalThr: finalNominal,
            includeInPayroll: payload.includeInPayroll,
            isCustomNominal: true,
            scheme: "custom",
            status: "Draft",
            catatan:
              preserveCustom && prevRec?.isCustomNominal && prevRec.nominalThr > 0
                ? prevRec.catatan || "Nominal Disesuaikan Manual"
                : payload.catatan?.trim() || "Nominal Kebijakan Perusahaan (Flat)",
            createdAt: makeTimestamp(),
          });
        } else {
          if (!calc.eligible || calc.nominalThr <= 0) return;
          updatedEmpIds.add(empId);
          newItems.push({
            id: prevRec?.id || `thr-${payload.tahun}-${Date.now()}-${idx}`,
            karyawanId: empId,
            tahun: payload.tahun,
            periodeBulan: payload.periodeBulan,
            basisUpah: calc.basisUpah,
            masaKerjaBulan: calc.masaKerjaBulan,
            nominalThr: calc.nominalThr,
            includeInPayroll: payload.includeInPayroll,
            isCustomNominal: false,
            scheme: "permenaker",
            status: "Draft",
            catatan: payload.catatan?.trim() || calc.formulaNote,
            createdAt: makeTimestamp(),
          });
        }
      });

      if (newItems.length === 0) {
        if (missingFlatCount > 0) {
          return {
            ok: false,
            count: 0,
            error:
              "Isi Nominal Flat Default (> Rp 0) pada kelompok Custom, atau gunakan tombol Input Beda-Beda / Edit per karyawan.",
          };
        }
        if (skippedDisabledGroup === payload.employeeIds.length) {
          return {
            ok: false,
            count: 0,
            error:
              "Kelompok karyawan yang ditampilkan sedang diatur Nonaktif THR. Ubah kebijakan kelompok atau centang karyawan tertentu untuk atur THR manual.",
          };
        }
        return {
          ok: false,
          count: 0,
          error:
            "Tidak ada karyawan yang dapat di-generate (mungkin sudah dicairkan, dinonaktifkan, atau masa kerja < 1 bulan).",
        };
      }

      persist((prev) => {
        const kept = (prev.thrRecords || []).filter(
          (t) =>
            !(
              updatedEmpIds.has(t.karyawanId) &&
              t.periodeBulan === payload.periodeBulan &&
              t.status !== "Dicairkan"
            )
        );
        return {
          ...prev,
          thrRecords: [...newItems, ...kept],
          auditLogs: withAudit(
            prev,
            "Payroll",
            "Generate THR Massal",
            `THR ${payload.tahun} (${payload.periodeBulan})`,
            `${newItems.length} karyawan • ${
              requestedMode === "by_group"
                ? "Sesuai Kebijakan Masing-Masing Kelompok"
                : requestedMode === "custom"
                ? "Mode Custom Flat"
                : "Rumus Permenaker"
            } • ${payload.includeInPayroll ? "Digabung di Slip Payroll" : "Pencairan Terpisah"}`
          ),
        };
      });

      showToast(`THR berhasil dihitung untuk ${newItems.length} karyawan.`);
      return { ok: true, count: newItems.length };
    },
    [data, persist, showToast]
  );

  const saveCustomThrRecord = useCallback(
    (payload: {
      karyawanId: string;
      tahun: number;
      periodeBulan: string;
      refDate: string;
      nominalThr: number;
      includeInPayroll: boolean;
      scheme?: ThrPolicyMode;
      catatan?: string;
    }): { ok: boolean; error?: string } => {
      const emp = data.employees.find((e) => e.id === payload.karyawanId);
      if (!emp) {
        return { ok: false, error: "Data karyawan tidak ditemukan." };
      }
      const existing = (data.thrRecords || []).find(
        (t) => t.karyawanId === payload.karyawanId && t.periodeBulan === payload.periodeBulan
      );
      if (existing?.status === "Dicairkan") {
        return { ok: false, error: "THR karyawan ini sudah berstatus Dicairkan dan tidak dapat diubah." };
      }

      const calc = calcEmployeeThrPreview(data, emp, payload.refDate);
      const cleanNominal = Math.max(0, Math.round(Number(payload.nominalThr) || 0));
      const resolvedScheme: ThrPolicyMode =
        payload.scheme || (cleanNominal <= 0 ? "disabled" : "custom");

      let nextRec: ThrRecord;
      if (resolvedScheme === "disabled" || (resolvedScheme === "custom" && cleanNominal <= 0)) {
        nextRec = {
          id: existing?.id || `thr-off-${payload.tahun}-${Date.now()}`,
          karyawanId: emp.id,
          tahun: payload.tahun,
          periodeBulan: payload.periodeBulan,
          basisUpah: calc.basisUpah,
          masaKerjaBulan: calc.masaKerjaBulan,
          nominalThr: 0,
          includeInPayroll: false,
          isCustomNominal: true,
          scheme: "disabled",
          status: "Nonaktif",
          catatan: payload.catatan?.trim() || "Dinonaktifkan (Tidak Dapat THR)",
          createdAt: existing?.createdAt || makeTimestamp(),
        };
      } else if (resolvedScheme === "permenaker") {
        nextRec = {
          id: existing?.id || `thr-pmk-${payload.tahun}-${Date.now()}`,
          karyawanId: emp.id,
          tahun: payload.tahun,
          periodeBulan: payload.periodeBulan,
          basisUpah: calc.basisUpah,
          masaKerjaBulan: calc.masaKerjaBulan,
          nominalThr: calc.nominalThr,
          includeInPayroll: calc.nominalThr > 0 ? payload.includeInPayroll : false,
          isCustomNominal: false,
          scheme: "permenaker",
          status: calc.nominalThr > 0 ? "Draft" : "Nonaktif",
          catatan: payload.catatan?.trim() || calc.formulaNote,
          createdAt: existing?.createdAt || makeTimestamp(),
        };
      } else {
        nextRec = {
          id: existing?.id || `thr-custom-${payload.tahun}-${Date.now()}`,
          karyawanId: emp.id,
          tahun: payload.tahun,
          periodeBulan: payload.periodeBulan,
          basisUpah: calc.basisUpah,
          masaKerjaBulan: calc.masaKerjaBulan,
          nominalThr: cleanNominal,
          includeInPayroll: payload.includeInPayroll,
          isCustomNominal: true,
          scheme: "custom",
          status: "Draft",
          catatan: payload.catatan?.trim() || "Nominal Disesuaikan Manual",
          createdAt: existing?.createdAt || makeTimestamp(),
        };
      }

      persist((prev) => {
        const others = (prev.thrRecords || []).filter(
          (t) => !(t.karyawanId === emp.id && t.periodeBulan === payload.periodeBulan && t.status !== "Dicairkan")
        );
        return {
          ...prev,
          thrRecords: [nextRec, ...others],
          auditLogs: withAudit(
            prev,
            "Payroll",
            "Atur THR Per Karyawan",
            `${emp.nama} (${payload.periodeBulan})`,
            nextRec.scheme === "disabled"
              ? "Dinonaktifkan (Rp 0 — tidak menerima THR periode ini)"
              : nextRec.scheme === "permenaker"
              ? `Skema Permenaker • ${fmtRp(nextRec.nominalThr)}`
              : `Skema Custom • ${fmtRp(nextRec.nominalThr)} • ${nextRec.includeInPayroll ? "Masuk Slip Gaji" : "Pencairan Terpisah"}`
          ),
        };
      });
      showToast(
        nextRec.scheme === "disabled"
          ? `THR ${emp.nama} dinonaktifkan (Rp 0).`
          : `THR ${emp.nama} disimpan: ${fmtRp(nextRec.nominalThr)}.`
      );
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const saveBulkThrCustomEntries = useCallback(
    (payload: {
      tahun: number;
      periodeBulan: string;
      refDate: string;
      includeInPayroll: boolean;
      entries: {
        karyawanId: string;
        scheme: ThrPolicyMode;
        nominalThr?: number;
        catatan?: string;
      }[];
    }): { ok: boolean; count: number; skippedDisbursed?: number; error?: string } => {
      if (payload.entries.length === 0) {
        return { ok: false, count: 0, error: "Pilih minimal 1 karyawan." };
      }

      const existing = data.thrRecords || [];
      const newRecs: ThrRecord[] = [];
      const updatedEmpIds = new Set<string>();
      let skippedDisbursed = 0;

      payload.entries.forEach((entry, idx) => {
        const emp = data.employees.find((e) => e.id === entry.karyawanId);
        if (!emp) return;
        const prevRec = existing.find(
          (t) => t.karyawanId === emp.id && t.periodeBulan === payload.periodeBulan
        );
        if (prevRec?.status === "Dicairkan") {
          skippedDisbursed += 1;
          return;
        }
        const calc = calcEmployeeThrPreview(data, emp, payload.refDate);
        const cleanNom = Math.max(0, Math.round(Number(entry.nominalThr) || 0));
        updatedEmpIds.add(emp.id);

        if (entry.scheme === "disabled" || (entry.scheme === "custom" && cleanNom <= 0)) {
          newRecs.push({
            id: prevRec?.id || `thr-off-${payload.tahun}-${Date.now()}-${idx}`,
            karyawanId: emp.id,
            tahun: payload.tahun,
            periodeBulan: payload.periodeBulan,
            basisUpah: calc.basisUpah,
            masaKerjaBulan: calc.masaKerjaBulan,
            nominalThr: 0,
            includeInPayroll: false,
            isCustomNominal: true,
            scheme: "disabled",
            status: "Nonaktif",
            catatan: entry.catatan?.trim() || "Dinonaktifkan (Tidak Dapat THR)",
            createdAt: prevRec?.createdAt || makeTimestamp(),
          });
        } else if (entry.scheme === "permenaker") {
          newRecs.push({
            id: prevRec?.id || `thr-pmk-${payload.tahun}-${Date.now()}-${idx}`,
            karyawanId: emp.id,
            tahun: payload.tahun,
            periodeBulan: payload.periodeBulan,
            basisUpah: calc.basisUpah,
            masaKerjaBulan: calc.masaKerjaBulan,
            nominalThr: calc.nominalThr,
            includeInPayroll: calc.nominalThr > 0 ? payload.includeInPayroll : false,
            isCustomNominal: false,
            scheme: "permenaker",
            status: calc.nominalThr > 0 ? "Draft" : "Nonaktif",
            catatan: entry.catatan?.trim() || calc.formulaNote,
            createdAt: prevRec?.createdAt || makeTimestamp(),
          });
        } else {
          newRecs.push({
            id: prevRec?.id || `thr-cst-${payload.tahun}-${Date.now()}-${idx}`,
            karyawanId: emp.id,
            tahun: payload.tahun,
            periodeBulan: payload.periodeBulan,
            basisUpah: calc.basisUpah,
            masaKerjaBulan: calc.masaKerjaBulan,
            nominalThr: cleanNom,
            includeInPayroll: payload.includeInPayroll,
            isCustomNominal: true,
            scheme: "custom",
            status: "Draft",
            catatan: entry.catatan?.trim() || "Nominal Disesuaikan Manual",
            createdAt: prevRec?.createdAt || makeTimestamp(),
          });
        }
      });

      if (newRecs.length === 0) {
        return {
          ok: false,
          count: 0,
          skippedDisbursed,
          error:
            skippedDisbursed > 0
              ? "Semua karyawan terpilih sudah berstatus Dicairkan dan tidak bisa diubah."
              : "Tidak ada data THR yang diperbarui.",
        };
      }

      const customCnt = newRecs.filter((r) => r.scheme === "custom").length;
      const pmkCnt = newRecs.filter((r) => r.scheme === "permenaker").length;
      const offCnt = newRecs.filter((r) => r.scheme === "disabled").length;

      persist((prev) => {
        const kept = (prev.thrRecords || []).filter(
          (t) =>
            !(
              updatedEmpIds.has(t.karyawanId) &&
              t.periodeBulan === payload.periodeBulan &&
              t.status !== "Dicairkan"
            )
        );
        return {
          ...prev,
          thrRecords: [...newRecs, ...kept],
          auditLogs: withAudit(
            prev,
            "Payroll",
            "Atur THR Terpilih / Beda-Beda",
            `THR ${payload.tahun} (${payload.periodeBulan})`,
            `${newRecs.length} karyawan diperbarui (${customCnt} Custom, ${pmkCnt} Permenaker, ${offCnt} Nonaktif)${
              skippedDisbursed > 0 ? ` • ${skippedDisbursed} dilewati karena sudah cair` : ""
            }`
          ),
        };
      });

      showToast(
        `${newRecs.length} data THR berhasil diperbarui${
          skippedDisbursed > 0 ? ` (${skippedDisbursed} sudah cair dilewati)` : ""
        }.`
      );
      return { ok: true, count: newRecs.length, skippedDisbursed };
    },
    [data, persist, showToast]
  );

  const disburseThrRecord = useCallback(
    (id: string) => {
      persist((prev) => {
        const target = (prev.thrRecords || []).find((t) => t.id === id);
        if (!target || target.status !== "Draft" || target.nominalThr <= 0) return prev;
        const emp = prev.employees.find((e) => e.id === target.karyawanId);
        return {
          ...prev,
          thrRecords: (prev.thrRecords || []).map((t) =>
            t.id === id ? { ...t, status: "Dicairkan", paidAt: makeTimestamp() } : t
          ),
          auditLogs: withAudit(
            prev,
            "Payroll",
            "Cairkan THR",
            `${emp?.nama || target.karyawanId} (${target.tahun})`,
            `Nominal THR ${fmtRp(target.nominalThr)} ditandai cair.`
          ),
        };
      });
      showToast("THR ditandai sudah dicairkan.");
    },
    [persist, showToast]
  );

  const disburseSelectedThrRecords = useCallback(
    (ids: string[]): number => {
      const idSet = new Set(ids);
      const drafts = (data.thrRecords || []).filter(
        (t) => idSet.has(t.id) && t.status === "Draft" && t.nominalThr > 0 && t.scheme !== "disabled"
      );
      if (drafts.length === 0) {
        showToast("Tidak ada THR berstatus Draft bernominal > Rp 0 pada karyawan terpilih.");
        return 0;
      }
      const total = drafts.reduce((s, t) => s + t.nominalThr, 0);
      const draftIds = new Set(drafts.map((d) => d.id));
      persist((prev) => ({
        ...prev,
        thrRecords: (prev.thrRecords || []).map((t) =>
          draftIds.has(t.id) ? { ...t, status: "Dicairkan", paidAt: makeTimestamp() } : t
        ),
        auditLogs: withAudit(
          prev,
          "Payroll",
          "Cairkan THR Terpilih",
          `${drafts.length} karyawan`,
          `Total dicairkan ${fmtRp(total)}`
        ),
      }));
      showToast(`${drafts.length} data THR terpilih ditandai dicairkan.`);
      return drafts.length;
    },
    [data.thrRecords, persist, showToast]
  );

  const disburseAllThrForPeriod = useCallback(
    (periodeBulan: string, employeeIds?: string[]): number => {
      const empSet = employeeIds ? new Set(employeeIds) : null;
      const drafts = (data.thrRecords || []).filter(
        (t) =>
          t.periodeBulan === periodeBulan &&
          t.status === "Draft" &&
          t.nominalThr > 0 &&
          t.scheme !== "disabled" &&
          (!empSet || empSet.has(t.karyawanId))
      );
      if (drafts.length === 0) return 0;
      const total = drafts.reduce((s, t) => s + t.nominalThr, 0);
      const draftIds = new Set(drafts.map((d) => d.id));
      persist((prev) => ({
        ...prev,
        thrRecords: (prev.thrRecords || []).map((t) =>
          draftIds.has(t.id)
            ? { ...t, status: "Dicairkan", paidAt: makeTimestamp() }
            : t
        ),
        auditLogs: withAudit(
          prev,
          "Payroll",
          "Cairkan THR Massal",
          `Periode ${periodeBulan}`,
          `${drafts.length} karyawan • Total ${fmtRp(total)}`
        ),
      }));
      showToast(`${drafts.length} data THR periode ${periodeBulan} ditandai dicairkan.`);
      return drafts.length;
    },
    [data.thrRecords, persist, showToast]
  );

  const deleteThrRecord = useCallback(
    (id: string) => {
      persist((prev) => ({
        ...prev,
        thrRecords: (prev.thrRecords || []).filter((t) => t.id !== id),
      }));
      showToast("Data THR dihapus.");
    },
    [persist, showToast]
  );

  const deleteBulkThrRecords = useCallback(
    (ids: string[]): number => {
      const idSet = new Set(ids);
      const existing = (data.thrRecords || []).filter((t) => idSet.has(t.id));
      if (existing.length === 0) {
        showToast("Tidak ada data THR tersimpan untuk dihapus pada karyawan terpilih.");
        return 0;
      }
      persist((prev) => ({
        ...prev,
        thrRecords: (prev.thrRecords || []).filter((t) => !idSet.has(t.id)),
        auditLogs: withAudit(
          prev,
          "Payroll",
          "Hapus THR Terpilih",
          `${existing.length} catatan THR`,
          "Catatan THR terpilih dihapus / dikembalikan ke kebijakan default kelompok."
        ),
      }));
      showToast(`${existing.length} data THR berhasil dihapus.`);
      return existing.length;
    },
    [data.thrRecords, persist, showToast]
  );

  const applyBulkDeduction = useCallback(
    (lokasiId: string, jenis: string, nominal: number, keterangan: string): { ok: boolean; error?: string; count?: number } => {
      if (jenis.toLowerCase().includes("kasbon")) {
        return { ok: false, error: "Kategori Kasbon Koperasi dikelola otomatis dari pencairan pinjaman." };
      }
      const targets = data.employees.filter((e) => e.status !== "Resign" && (!lokasiId || e.lokasiId === lokasiId));
      persist((prev) => {
        const nextDeds = [...prev.deductions];
        targets.forEach((emp) => {
          const idx = nextDeds.findIndex(
            (d) => d.karyawanId === emp.id && d.periode === CURRENT_PERIOD && d.jenis.toLowerCase() === jenis.toLowerCase() && !d.isSystemKasbon
          );
          if (nominal === 0) {
            if (idx >= 0) nextDeds.splice(idx, 1);
          } else if (idx >= 0) {
            nextDeds[idx] = { ...nextDeds[idx], nominal, keterangan };
          } else {
            nextDeds.push({
              id: `pot-${emp.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              karyawanId: emp.id,
              periode: CURRENT_PERIOD,
              jenis,
              nominal,
              isSystemKasbon: false,
              pinjamanId: null,
              keterangan,
            });
          }
        });
        return {
          ...prev,
          deductions: nextDeds,
          auditLogs: withAudit(prev, "Potongan", "Isi Potongan Massal", `${jenis} (${targets.length} org)`, `Nominal ${fmtRp(nominal)} • ${keterangan}`),
        };
      });
      showToast(`Potongan ${jenis} diterapkan ke ${targets.length} karyawan.`);
      return { ok: true, count: targets.length };
    },
    [data.employees, persist, showToast]
  );

  const saveSingleDeduction = useCallback(
    (karyawanId: string, jenis: string, nominal: number, keterangan: string) => {
      const emp = data.employees.find((e) => e.id === karyawanId);
      persist((prev) => {
        const nextDeds = [...prev.deductions];
        const idx = nextDeds.findIndex(
          (d) => d.karyawanId === karyawanId && d.periode === CURRENT_PERIOD && d.jenis === jenis && !d.isSystemKasbon
        );
        if (nominal === 0) {
          if (idx >= 0) nextDeds.splice(idx, 1);
        } else if (idx >= 0) {
          nextDeds[idx] = { ...nextDeds[idx], nominal, keterangan };
        } else {
          nextDeds.push({
            id: `pot-${karyawanId}-${Date.now()}`,
            karyawanId,
            periode: CURRENT_PERIOD,
            jenis,
            nominal,
            isSystemKasbon: false,
            pinjamanId: null,
            keterangan,
          });
        }
        return {
          ...prev,
          deductions: nextDeds,
          auditLogs: withAudit(prev, "Potongan", "Koreksi 1 Karyawan", `${emp ? emp.nama : karyawanId} — ${jenis}`, `Diubah ke ${fmtRp(nominal)} (${keterangan})`),
        };
      });
      showToast(`Potongan ${jenis} untuk ${emp?.nama || "karyawan"} diperbarui.`);
    },
    [data.employees, persist, showToast]
  );

  const applySelectedDeductions = useCallback(
    (
      karyawanIds: string[],
      periode: string,
      jenis: string,
      nominal: number,
      keterangan: string,
      valueMode: "nominal" | "percent" = "nominal"
    ): { ok: boolean; error?: string; count?: number; skippedBpjsCount?: number } => {
      const cleanJenis = jenis.trim();
      if (!cleanJenis) {
        return { ok: false, error: "Jenis potongan wajib diisi." };
      }
      if (cleanJenis.toLowerCase().includes("kasbon")) {
        return { ok: false, error: "Kategori Kasbon Koperasi dikelola otomatis dari pencairan pinjaman." };
      }
      if (valueMode === "percent" && (nominal < 0 || nominal > 100)) {
        return { ok: false, error: "Persentase potongan harus berada di antara 0% sampai 100%." };
      }
      const uniqueIds = Array.from(new Set(karyawanIds));
      const rawTargets = data.employees.filter((e) => e.status !== "Resign" && uniqueIds.includes(e.id));
      if (rawTargets.length === 0) {
        return { ok: false, error: "Pilih minimal 1 karyawan terlebih dahulu." };
      }

      // Proteksi Anti-Dobel BPJS: cegah pemotongan BPJS manual pada karyawan yang sudah ikut BPJS otomatis di Struktur Gaji
      const isBpjs = isBpjsDeductionName(cleanJenis);
      let skippedBpjsCount = 0;
      const targets =
        isBpjs && nominal > 0
          ? rawTargets.filter((emp) => {
              const info = getStructureBpjsInfo(data, emp);
              if (info.hasBpjs) {
                skippedBpjsCount += 1;
                return false;
              }
              return true;
            })
          : rawTargets;

      if (targets.length === 0) {
        return {
          ok: false,
          error:
            "Semua karyawan terpilih sudah memiliki potongan BPJS otomatis di Struktur Gaji. Dicegah otomatis agar tidak terpotong ganda.",
          skippedBpjsCount,
        };
      }

      const targetPeriode = periode || CURRENT_PERIOD;
      const baseKet = keterangan.trim() || `Potongan ${targetPeriode}`;

      persist((prev) => {
        const nextDeds = [...prev.deductions];
        targets.forEach((emp) => {
          const idx = nextDeds.findIndex(
            (d) =>
              d.karyawanId === emp.id &&
              d.periode === targetPeriode &&
              d.jenis.toLowerCase() === cleanJenis.toLowerCase() &&
              !d.isSystemKasbon
          );
          let computedNominal = Math.round(nominal);
          let finalKet = baseKet;
          if (valueMode === "percent" && nominal > 0) {
            const sum = getPayrollSummary(prev, emp.id, targetPeriode);
            computedNominal = Math.round((sum.upahPokok * nominal) / 100);
            finalKet = `${nominal}% × Upah Pokok (${baseKet})`;
          }

          if (nominal === 0 || computedNominal <= 0) {
            if (idx >= 0) nextDeds.splice(idx, 1);
          } else if (idx >= 0) {
            nextDeds[idx] = { ...nextDeds[idx], jenis: cleanJenis, nominal: computedNominal, keterangan: finalKet };
          } else {
            nextDeds.push({
              id: `pot-${emp.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              karyawanId: emp.id,
              periode: targetPeriode,
              jenis: cleanJenis,
              nominal: computedNominal,
              isSystemKasbon: false,
              pinjamanId: null,
              keterangan: finalKet,
            });
          }
        });
        const aksi = targets.length === 1 ? "Koreksi Potongan Karyawan" : "Input Potongan Terpilih";
        const targetLabel =
          targets.length === 1 ? `${targets[0].nama} — ${cleanJenis}` : `${cleanJenis} (${targets.length} org)`;
        const detail =
          nominal === 0
            ? `Dihapus (${targetPeriode}) • ${baseKet}`
            : valueMode === "percent"
              ? `Tarif ${nominal}% Upah Pokok (${targetPeriode}) • ${baseKet}`
              : `Nominal ${fmtRp(nominal)} (${targetPeriode}) • ${baseKet}`;
        return {
          ...prev,
          deductions: nextDeds,
          auditLogs: withAudit(prev, "Potongan", aksi, targetLabel, detail),
        };
      });

      const skipNote =
        skippedBpjsCount > 0 ? ` (${skippedBpjsCount} org dilewati karena sudah ikut BPJS Struktur)` : "";
      showToast(
        nominal === 0
          ? `Potongan ${cleanJenis} dihapus untuk ${targets.length} karyawan.`
          : targets.length === 1
            ? `Potongan ${cleanJenis} untuk ${targets[0].nama} diperbarui.${skipNote}`
            : `Potongan ${cleanJenis} diterapkan ke ${targets.length} karyawan.${skipNote}`
      );
      return { ok: true, count: targets.length, skippedBpjsCount };
    },
    [data, persist, showToast]
  );

  const copyRoutineDeductionsFromPrevMonth = useCallback(
    (
      targetPeriod: string,
      lokasiId?: string
    ): { ok: boolean; error?: string; copiedCount?: number; skippedBpjsCount?: number; sourcePeriod?: string } => {
      const sourcePeriod = getPreviousMonthStr(targetPeriod);
      const activeEmps = data.employees.filter(
        (e) => e.status !== "Resign" && (!lokasiId || e.lokasiId === lokasiId)
      );
      const allowedEmpMap = new Map(activeEmps.map((e) => [e.id, e]));
      const prevRoutines = data.deductions.filter(
        (d) =>
          d.periode === sourcePeriod &&
          !d.isSystemKasbon &&
          isRoutineDeductionName(d.jenis) &&
          allowedEmpMap.has(d.karyawanId)
      );
      if (prevRoutines.length === 0) {
        return {
          ok: false,
          sourcePeriod,
          error: `Belum ada data potongan rutin (Admin Bank / BPJS) pada periode ${sourcePeriod} untuk disalin.`,
        };
      }

      let copiedCount = 0;
      let skippedBpjsCount = 0;
      const toCopy = prevRoutines.filter((d) => {
        const emp = allowedEmpMap.get(d.karyawanId)!;
        if (isBpjsDeductionName(d.jenis) && getStructureBpjsInfo(data, emp).hasBpjs) {
          skippedBpjsCount += 1;
          return false;
        }
        return true;
      });

      if (toCopy.length === 0) {
        return {
          ok: false,
          sourcePeriod,
          skippedBpjsCount,
          error: `Tidak ada potongan yang disalin (${skippedBpjsCount} entri BPJS dilewati karena karyawan sudah ikut BPJS otomatis di Struktur Gaji).`,
        };
      }

      copiedCount = toCopy.length;
      persist((prev) => {
        const nextDeds = [...prev.deductions];
        toCopy.forEach((src) => {
          const idx = nextDeds.findIndex(
            (d) =>
              d.karyawanId === src.karyawanId &&
              d.periode === targetPeriod &&
              d.jenis.toLowerCase() === src.jenis.toLowerCase() &&
              !d.isSystemKasbon
          );
          const ket = `Salinan rutin dari ${sourcePeriod}`;
          if (idx >= 0) {
            nextDeds[idx] = { ...nextDeds[idx], nominal: src.nominal, keterangan: ket };
          } else {
            nextDeds.push({
              id: `pot-${src.karyawanId}-cp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              karyawanId: src.karyawanId,
              periode: targetPeriod,
              jenis: src.jenis,
              nominal: src.nominal,
              isSystemKasbon: false,
              pinjamanId: null,
              keterangan: ket,
            });
          }
        });
        const locLabel = lokasiId
          ? prev.locations.find((l) => l.id === lokasiId)?.nama || lokasiId
          : "Semua Perusahaan";
        return {
          ...prev,
          deductions: nextDeds,
          auditLogs: withAudit(
            prev,
            "Potongan",
            "Salin Potongan Rutin",
            `${sourcePeriod} → ${targetPeriod} (${locLabel})`,
            `${copiedCount} entri Admin Bank/BPJS disalin${skippedBpjsCount > 0 ? ` • ${skippedBpjsCount} BPJS Struktur dilewati` : ""}`
          ),
        };
      });

      showToast(
        `${copiedCount} potongan rutin disalin dari ${sourcePeriod}${
          skippedBpjsCount > 0 ? ` (${skippedBpjsCount} BPJS Struktur dilewati)` : ""
        }.`
      );
      return { ok: true, copiedCount, skippedBpjsCount, sourcePeriod };
    },
    [data, persist, showToast]
  );

  const cleanupDuplicateBpjsDeductions = useCallback(
    (periode: string): number => {
      const empMap = new Map(data.employees.map((e) => [e.id, e]));
      const dupIds = new Set<string>();
      data.deductions.forEach((d) => {
        if (d.periode !== periode || d.isSystemKasbon || !isBpjsDeductionName(d.jenis)) return;
        const emp = empMap.get(d.karyawanId);
        if (emp && getStructureBpjsInfo(data, emp).hasBpjs) {
          dupIds.add(d.id);
        }
      });
      if (dupIds.size === 0) return 0;
      persist((prev) => ({
        ...prev,
        deductions: prev.deductions.filter((d) => !dupIds.has(d.id)),
        auditLogs: withAudit(
          prev,
          "Potongan",
          "Bersihkan BPJS Ganda",
          `Periode ${periode}`,
          `${dupIds.size} potongan BPJS manual dihapus karena sudah dicakup Struktur Gaji`
        ),
      }));
      showToast(`${dupIds.size} potongan BPJS ganda berhasil dibersihkan.`);
      return dupIds.size;
    },
    [data, persist, showToast]
  );

  const deleteDeduction = useCallback(
    (deductionId: string): { ok: boolean; error?: string } => {
      const target = data.deductions.find((d) => d.id === deductionId);
      if (!target) {
        return { ok: false, error: "Data potongan tidak ditemukan." };
      }
      if (target.isSystemKasbon) {
        return {
          ok: false,
          error: "Potongan Kasbon Koperasi dikelola otomatis oleh sistem dan tidak dapat dihapus manual.",
        };
      }
      const emp = data.employees.find((e) => e.id === target.karyawanId);
      persist((prev) => ({
        ...prev,
        deductions: prev.deductions.filter((d) => d.id !== deductionId),
        auditLogs: withAudit(
          prev,
          "Potongan",
          "Hapus Potongan Karyawan",
          `${emp ? emp.nama : target.karyawanId} — ${target.jenis}`,
          `Nominal ${fmtRp(target.nominal)} (${target.periode}) dihapus${target.keterangan ? ` • ${target.keterangan}` : ""}`
        ),
      }));
      showToast(`Potongan ${target.jenis} untuk ${emp ? emp.nama : "karyawan"} dihapus.`);
      return { ok: true };
    },
    [data.deductions, data.employees, persist, showToast]
  );

  const saveDeductionPreset = useCallback(
    (preset: { id?: string; nama: string; defaultNominal?: number }): { ok: boolean; error?: string } => {
      const cleanName = (preset.nama || "").trim();
      if (!cleanName) {
        return { ok: false, error: "Nama jenis potongan wajib diisi." };
      }
      const current = resolveDeductionPresets(data.settings.deductionPresets);
      const dup = current.find(
        (p) => p.nama.trim().toLowerCase() === cleanName.toLowerCase() && p.id !== preset.id
      );
      if (dup) {
        return { ok: false, error: `Jenis potongan "${cleanName}" sudah ada di daftar.` };
      }
      const defaultNominal =
        preset.defaultNominal && preset.defaultNominal > 0
          ? Math.round(preset.defaultNominal)
          : undefined;
      persist((prev) => {
        const list = [...resolveDeductionPresets(prev.settings.deductionPresets)];
        if (preset.id) {
          const idx = list.findIndex((p) => p.id === preset.id);
          if (idx >= 0) list[idx] = { ...list[idx], nama: cleanName, defaultNominal };
          else list.push({ id: preset.id, nama: cleanName, defaultNominal });
        } else {
          list.push({
            id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            nama: cleanName,
            defaultNominal,
          });
        }
        return {
          ...prev,
          settings: { ...prev.settings, deductionPresets: list },
          auditLogs: withAudit(
            prev,
            "Potongan",
            preset.id ? "Ubah Jenis Potongan Custom" : "Tambah Jenis Potongan Custom",
            cleanName,
            defaultNominal ? `Nominal default: ${fmtRp(defaultNominal)}` : "Tanpa nominal default"
          ),
        };
      });
      showToast(`Jenis potongan "${cleanName}" disimpan.`);
      return { ok: true };
    },
    [data.settings.deductionPresets, persist, showToast]
  );

  const deleteDeductionPreset = useCallback(
    (presetId: string): { ok: boolean; error?: string } => {
      const current = resolveDeductionPresets(data.settings.deductionPresets);
      const target = current.find((p) => p.id === presetId);
      if (!target) return { ok: false, error: "Jenis potongan tidak ditemukan." };
      persist((prev) => {
        const nextList = resolveDeductionPresets(prev.settings.deductionPresets).filter(
          (p) => p.id !== presetId
        );
        return {
          ...prev,
          settings: { ...prev.settings, deductionPresets: nextList },
          auditLogs: withAudit(
            prev,
            "Potongan",
            "Hapus Jenis Potongan Custom",
            target.nama,
            "Dihapus dari daftar preset cepat potongan"
          ),
        };
      });
      showToast(`Jenis potongan "${target.nama}" dihapus dari daftar cepat.`);
      return { ok: true };
    },
    [data.settings.deductionPresets, persist, showToast]
  );

  const togglePayrollLock = useCallback(
    (lock: boolean) => {
      const ts = makeTimestamp();
      persist((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          payrollLocked: lock,
          payrollLockedBy: lock ? (prev.session?.name || "Admin") : "",
          payrollLockedAt: lock ? ts : "",
        },
        payrollPeriods: (prev.payrollPeriods || []).map((p) =>
          p.id === (prev.activePayrollPeriodId || prev.payrollPeriods?.[0]?.id || `per-${CURRENT_PERIOD}-all`)
            ? {
                ...p,
                status: lock ? "Terkunci" : "Diproses",
                lockedBy: lock ? prev.session?.name || "Admin" : undefined,
                lockedAt: lock ? ts : undefined,
              }
            : p
        ),
        auditLogs: withAudit(
          prev,
          "Payroll",
          lock ? "Kunci Periode Payroll" : "Buka Kunci Periode",
          CURRENT_PERIOD,
          lock ? "Absensi, Potongan & Kasbon dikunci; Slip Resmi diterbitkan" : "Dibuka kembali oleh Admin Perusahaan"
        ),
      }));
      showToast(lock ? "Periode aktif dikunci. Slip Resmi terbit." : "Kunci periode dibuka kembali.");
    },
    [persist, showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const keys = Object.keys(patch);
      const isModeOnly = keys.length === 1 && "businessMode" in patch;
      const isLogoOnly = keys.length === 1 && "companyLogo" in patch;
      const isReminderOnly =
        keys.length > 0 &&
        keys.every((k) =>
          ["attendanceReminderMode", "attendanceReminderTime", "attendanceReminderBufferMinutes"].includes(k)
        );
      const isProfileUpdate = keys.some((k) =>
        [
          "companyName",
          "companyLogo",
          "companyAddress",
          "companyCity",
          "companyPhone",
          "companyEmail",
          "companyNpwp",
          "isPkp",
          "invoiceBankName",
          "invoiceBankAccount",
          "invoiceBankHolder",
        ].includes(k)
      );
      persist((prev) => {
        const next = { ...prev.settings, ...patch };
        return {
          ...prev,
          settings: next,
          auditLogs: withAudit(
            prev,
            "Pengaturan",
            isModeOnly
              ? "Ubah Mode Bisnis"
              : isLogoOnly
                ? patch.companyLogo
                  ? "Ubah Logo Perusahaan"
                  : "Reset Logo Perusahaan"
                : isReminderOnly
                  ? "Ubah Batas Pengingat Absen"
                  : isProfileUpdate
                    ? "Ubah Profil & Kop Surat"
                    : "Ubah Pengaturan Sistem",
            isModeOnly
              ? "Mode Operasional"
              : isReminderOnly
                ? "Pengingat Belum Absen"
                : isProfileUpdate
                  ? next.companyName
                  : "Jadwal & Limit",
            isModeOnly
              ? `Mode operasional diubah ke: ${next.businessMode === "direct" ? "Perusahaan Langsung" : next.businessMode === "outsourcing" ? "Khusus Outsourcing" : "Hybrid (Internal & Mitra)"}`
              : isLogoOnly
                ? patch.companyLogo
                  ? "Logo kustom perusahaan diunggah dan disinkronkan ke seluruh dokumen & tampilan."
                  : "Logo dikembalikan ke ikon bawaan sistem."
                : isReminderOnly
                  ? next.attendanceReminderMode === "custom"
                    ? `Batas pengingat kustom: pukul ${next.attendanceReminderTime || "08:30"} WIB`
                    : `Otomatis per jam masuk shift + toleransi${next.attendanceReminderBufferMinutes ? ` (+${next.attendanceReminderBufferMinutes} mnt)` : ""}`
                  : isProfileUpdate
                    ? `Kop Surat & Legalitas diperbarui (PKP: ${next.isPkp === false ? "Non-PKP" : "PKP"}${next.companyNpwp ? ` • NPWP: ${next.companyNpwp}` : ""}${next.invoiceBankAccount ? ` • Rek: ${next.invoiceBankName || "Bank"} ${next.invoiceBankAccount}` : ""})`
                    : `Tgl ${next.koperasiOpenDay}-${next.koperasiCloseDay}, Limit ${next.limitPercent}%, Admin ${fmtRp(next.flatAdminFee)}, Mode: ${next.overrideMode}`
          ),
        };
      });
      showToast(
        isModeOnly
          ? "Mode operasional bisnis diperbarui."
          : isLogoOnly
            ? patch.companyLogo
              ? "Logo perusahaan diperbarui di seluruh aplikasi & dokumen."
              : "Logo perusahaan dikembalikan ke bawaan."
            : isReminderOnly
              ? "Batas waktu pengingat absen diperbarui."
              : isProfileUpdate
                ? "Profil perusahaan & kop surat tersimpan."
                : "Pengaturan sistem tersimpan."
      );
    },
    [persist, showToast]
  );

  const addBank = useCallback(
    (name: string): { ok: boolean; error?: string } => {
      const clean = name.trim();
      if (!clean || data.banks.includes(clean)) return { ok: false, error: "Bank sudah ada." };
      persist((prev) => ({
        ...prev,
        banks: [...prev.banks, clean],
        auditLogs: withAudit(prev, "Pengaturan", "Tambah Master Bank", clean, "Tersedia di seluruh modul"),
      }));
      showToast(`Bank ${clean} ditambahkan.`);
      return { ok: true };
    },
    [data.banks, persist, showToast]
  );

  const updateLocationRate = useCallback(
    (locId: string, rate12h: number) => {
      const loc = data.locations.find((l) => l.id === locId);
      if (!loc) return;
      persist((prev) => ({
        ...prev,
        locations: prev.locations.map((l) => (l.id === locId ? { ...l, rate12h } : l)),
        auditLogs: withAudit(prev, "Pengaturan", "Ubah Tarif Lokasi", loc.nama, `${fmtRp(loc.rate12h)} -> ${fmtRp(rate12h)} per 12 jam`),
      }));
      showToast(`Tarif ${loc.nama} diperbarui ke ${fmtRp(rate12h)}.`);
    },
    [data.locations, persist, showToast]
  );

  const updateLocation = useCallback(
    (
      locId: string,
      patch: Partial<Omit<LocationItem, "id">>,
      options?: { resetEmployeeOverrides?: boolean }
    ): { ok: boolean; error?: string } => {
      const loc = data.locations.find((l) => l.id === locId);
      if (!loc) return { ok: false, error: "Lokasi pabrik tidak ditemukan." };
      if (patch.lat !== undefined && (Number.isNaN(patch.lat) || patch.lat < -90 || patch.lat > 90)) {
        return { ok: false, error: "Latitude harus di antara -90 dan 90." };
      }
      if (patch.lng !== undefined && (Number.isNaN(patch.lng) || patch.lng < -180 || patch.lng > 180)) {
        return { ok: false, error: "Longitude harus di antara -180 dan 180." };
      }
      if (patch.radiusMeters !== undefined && (Number.isNaN(patch.radiusMeters) || patch.radiusMeters < 20 || patch.radiusMeters > 5000)) {
        return { ok: false, error: "Radius geofence harus antara 20 m hingga 5.000 m." };
      }
      if (patch.shiftIds !== undefined && patch.shiftIds.length === 0) {
        return { ok: false, error: "Minimal pilih 1 shift aktif untuk perusahaan ini." };
      }
      if (patch.rate12h !== undefined && (Number.isNaN(patch.rate12h) || patch.rate12h <= 0)) {
        return { ok: false, error: "Tarif upah per hari harus lebih dari Rp 0." };
      }
      const nextShiftIds =
        patch.shiftIds && patch.shiftIds.length > 0
          ? Array.from(new Set(patch.shiftIds))
          : loc.shiftIds && loc.shiftIds.length > 0
            ? loc.shiftIds
            : data.shifts.map((s) => s.id);
      const primaryShift = data.shifts.find((s) => s.id === nextShiftIds[0]);
      const nextDefaultRuleId =
        patch.defaultWorkRuleId || loc.defaultWorkRuleId || data.workRules[0]?.id || DEFAULT_WORK_RULES[0].id;
      const defRuleObj = data.workRules.find((r) => r.id === nextDefaultRuleId);
      const merged: LocationItem = {
        ...loc,
        ...patch,
        nama: patch.nama !== undefined ? patch.nama.trim() : loc.nama,
        kode: patch.kode !== undefined ? patch.kode.trim().toUpperCase() : loc.kode,
        alamat: patch.alamat !== undefined ? patch.alamat.trim() : loc.alamat,
        shiftIds: nextShiftIds,
        defaultWorkRuleId: nextDefaultRuleId,
        jamMasuk: primaryShift ? primaryShift.jamMasuk : patch.jamMasuk ?? loc.jamMasuk,
        jamPulang: primaryShift ? primaryShift.jamPulang : patch.jamPulang ?? loc.jamPulang,
        attendanceRuleNote:
          patch.attendanceRuleNote !== undefined
            ? patch.attendanceRuleNote.trim() || undefined
            : loc.attendanceRuleNote,
      };
      persist((prev) => ({
        ...prev,
        locations: prev.locations.map((l) => (l.id === locId ? merged : l)),
        employees: options?.resetEmployeeOverrides
          ? prev.employees.map((e) => (e.lokasiId === locId ? { ...e, workRuleId: undefined } : e))
          : prev.employees,
        auditLogs: withAudit(
          prev,
          "Pengaturan",
          "Perbarui Lokasi Pabrik",
          merged.nama,
          `Tarif ${fmtRp(merged.rate12h)}/hr • Default Skema: ${defRuleObj?.nama || "-"} • ${nextShiftIds.length} Shift • Denda: ${formatLatePenaltySummary(merged)}${options?.resetEmployeeOverrides ? " • Semua karyawan direset ke default perusahaan" : ""}`
        ),
      }));
      showToast(
        options?.resetEmployeeOverrides
          ? `Perusahaan ${merged.nama} diperbarui & seluruh karyawannya mengikuti skema default.`
          : `Pengaturan perusahaan ${merged.nama} berhasil diperbarui.`
      );
      return { ok: true };
    },
    [data.locations, data.shifts, data.workRules, persist, showToast]
  );

  const addLocation = useCallback(
    (locInput: Omit<LocationItem, "id">): { ok: boolean; error?: string } => {
      const cleanName = locInput.nama.trim();
      const cleanKode = locInput.kode.trim().toUpperCase();
      if (!cleanName || !cleanKode) {
        return { ok: false, error: "Nama pabrik dan kode lokasi wajib diisi." };
      }
      if (data.locations.some((l) => l.kode.toUpperCase() === cleanKode)) {
        return { ok: false, error: `Kode lokasi ${cleanKode} sudah terdaftar.` };
      }
      if (Number.isNaN(locInput.lat) || locInput.lat < -90 || locInput.lat > 90 || Number.isNaN(locInput.lng) || locInput.lng < -180 || locInput.lng > 180) {
        return { ok: false, error: "Koordinat GPS pabrik tidak valid." };
      }
      const nextShiftIds =
        locInput.shiftIds && locInput.shiftIds.length > 0
          ? Array.from(new Set(locInput.shiftIds))
          : data.shifts.map((s) => s.id);
      const primaryShift = data.shifts.find((s) => s.id === nextShiftIds[0]);
      const nextDefaultRuleId =
        locInput.defaultWorkRuleId || data.workRules[0]?.id || DEFAULT_WORK_RULES[0].id;
      const defRuleObj = data.workRules.find((r) => r.id === nextDefaultRuleId);
      const defaultUnitType =
        locInput.unitType ||
        ((data.settings.businessMode || "hybrid") === "direct" ? "internal" : "mitra");
      const newLoc: LocationItem = {
        ...locInput,
        id: "loc-" + Date.now(),
        nama: cleanName,
        kode: cleanKode,
        alamat: locInput.alamat.trim(),
        radiusMeters: Math.max(20, Math.min(5000, Math.round(locInput.radiusMeters) || 150)),
        shiftIds: nextShiftIds,
        defaultWorkRuleId: nextDefaultRuleId,
        jamMasuk: primaryShift ? primaryShift.jamMasuk : locInput.jamMasuk || "08:00",
        jamPulang: primaryShift ? primaryShift.jamPulang : locInput.jamPulang || "16:00",
        graceMinutes: Math.max(0, Math.round(locInput.graceMinutes ?? 10)),
        latePenaltyMode: locInput.latePenaltyMode ?? "per_minute",
        latePenaltyPerMinute: Math.max(0, Math.round(locInput.latePenaltyPerMinute ?? 500)),
        latePenaltyBlockMinutes: Math.max(1, Math.round(locInput.latePenaltyBlockMinutes ?? 30)),
        latePenaltyPerBlock: Math.max(0, Math.round(locInput.latePenaltyPerBlock ?? 15000)),
        earlyOutPenaltyEnabled: Boolean(locInput.earlyOutPenaltyEnabled),
        unitType: defaultUnitType,
        uccConfig:
          locInput.uccConfig ||
          createPresetUccConfig(
            { nama: cleanName, kode: cleanKode, rate12h: locInput.rate12h || 100000 },
            "simple_mandays"
          ),
        attendanceRuleNote: locInput.attendanceRuleNote?.trim() || undefined,
      };
      persist((prev) => ({
        ...prev,
        locations: [...prev.locations, newLoc],
        salaryStructures: [
          ...(prev.salaryStructures || []),
          createDefaultStructureForLocation(newLoc, prev.workRules),
        ],
        auditLogs: withAudit(
          prev,
          "Pengaturan",
          "Tambah Lokasi Pabrik",
          `${newLoc.nama} (${newLoc.kode})`,
          `Tipe: ${defaultUnitType === "mitra" ? "Mitra Outsourcing" : "Internal"} • Struktur Gaji default otomatis dibuat`
        ),
      }));
      showToast(`Perusahaan ${newLoc.nama} & Struktur Gaji standarnya ditambahkan.`);
      return { ok: true };
    },
    [data.locations, data.settings.businessMode, data.shifts, data.workRules, persist, showToast]
  );

  const saveShift = useCallback(
    (input: Omit<ShiftDefinition, "id"> & { id?: string }): { ok: boolean; error?: string; shiftId?: string } => {
      const cleanName = input.nama.trim();
      const cleanKode = input.kode.trim().toUpperCase();
      if (!cleanName || !cleanKode) {
        return { ok: false, error: "Nama shift dan kode shift wajib diisi." };
      }
      const stdHours = Math.max(1, Math.min(24, Math.round(input.standardHours) || 8));
      const nextShift: ShiftDefinition = {
        ...input,
        id: input.id || "shf-" + Date.now(),
        nama: cleanName,
        kode: cleanKode,
        standardHours: stdHours,
      };
      persist((prev) => {
        const exists = prev.shifts.some((s) => s.id === nextShift.id);
        return {
          ...prev,
          shifts: exists
            ? prev.shifts.map((s) => (s.id === nextShift.id ? nextShift : s))
            : [...prev.shifts, nextShift],
          auditLogs: withAudit(
            prev,
            "Pengaturan",
            exists ? "Ubah Master Shift" : "Tambah Master Shift",
            `${nextShift.nama} (${nextShift.kode})`,
            `${nextShift.jamMasuk}–${nextShift.jamPulang} (${nextShift.standardHours} jam${nextShift.crossDay ? ", lintas hari" : ""})`
          ),
        };
      });
      showToast(`Shift ${cleanName} tersimpan.`);
      return { ok: true, shiftId: nextShift.id };
    },
    [persist, showToast]
  );

  const deleteShift = useCallback(
    (shiftId: string): { ok: boolean; error?: string } => {
      if (data.shifts.length <= 1) {
        return { ok: false, error: "Minimal harus ada 1 shift aktif di sistem." };
      }
      const target = data.shifts.find((s) => s.id === shiftId);
      if (!target) return { ok: false, error: "Shift tidak ditemukan." };
      persist((prev) => {
        const remaining = prev.shifts.filter((s) => s.id !== shiftId);
        const fallbackId = remaining[0]?.id || "";
        return {
          ...prev,
          shifts: remaining,
          locations: prev.locations.map((l) => {
            if (!Array.isArray(l.shiftIds)) return l;
            const filtered = l.shiftIds.filter((id) => id !== shiftId);
            return { ...l, shiftIds: filtered.length > 0 ? filtered : fallbackId ? [fallbackId] : [] };
          }),
          employees: prev.employees.map((e) =>
            e.defaultShiftId === shiftId ? { ...e, defaultShiftId: fallbackId } : e
          ),
          auditLogs: withAudit(prev, "Pengaturan", "Hapus Master Shift", target.nama, `Kode ${target.kode} dihapus`),
        };
      });
      showToast(`Shift ${target.nama} dihapus.`);
      return { ok: true };
    },
    [data.shifts, persist, showToast]
  );

  const saveWorkRule = useCallback(
    (input: Omit<WorkRule, "id"> & { id?: string }): { ok: boolean; error?: string } => {
      const cleanName = input.nama.trim();
      if (!cleanName) {
        return { ok: false, error: "Nama skema kerja wajib diisi." };
      }
      const useCustom = Boolean(input.useCustomDailyRate);
      if (useCustom && input.dailyRate <= 0) {
        return { ok: false, error: "Tarif upah harian khusus harus lebih dari Rp 0." };
      }
      const stdHours = Math.max(1, Math.min(24, Math.round(input.standardHours) || 8));
      const fullMin = Math.max(1, Math.min(stdHours, Math.round(input.fullDayMinHours) || stdHours));
      const halfMin = Math.max(1, Math.min(fullMin - 1 || 1, Math.round(input.halfDayMinHours) || Math.floor(stdHours / 2)));

      const nextRule: WorkRule = {
        ...input,
        id: input.id || "wr-" + Date.now(),
        nama: cleanName,
        standardHours: stdHours,
        useCustomDailyRate: useCustom,
        dailyRate: useCustom ? Math.round(input.dailyRate) : Math.max(0, Math.round(input.dailyRate || 100000)),
        halfDayMinHours: halfMin,
        fullDayMinHours: fullMin,
        overtimeHourlyRate: Math.max(0, Math.round(input.overtimeHourlyRate || 0)),
        graceMinutes: Math.max(0, Math.round(input.graceMinutes || 0)),
        latePenaltyPerMinute: Math.max(0, Math.round(input.latePenaltyPerMinute || 0)),
        latePenaltyBlockMinutes: Math.max(1, Math.round(input.latePenaltyBlockMinutes || 30)),
        latePenaltyPerBlock: Math.max(0, Math.round(input.latePenaltyPerBlock || 0)),
      };

      persist((prev) => {
        const exists = prev.workRules.some((r) => r.id === nextRule.id);
        return {
          ...prev,
          workRules: exists
            ? prev.workRules.map((r) => (r.id === nextRule.id ? nextRule : r))
            : [...prev.workRules, nextRule],
          auditLogs: withAudit(
            prev,
            "Pengaturan",
            exists ? "Ubah Skema Kerja & Upah" : "Tambah Skema Kerja & Upah",
            nextRule.nama,
            `${nextRule.standardHours} jam • ${nextRule.wageMode === "block" ? "Gaji Blok" : "Proporsional"} • ${nextRule.useCustomDailyRate ? `Tarif Khusus ${fmtRp(nextRule.dailyRate)}/hari` : "Ikuti Tarif Perusahaan"}`
          ),
        };
      });
      showToast(`Skema kerja "${cleanName}" tersimpan.`);
      return { ok: true };
    },
    [persist, showToast]
  );

  const deleteWorkRule = useCallback(
    (ruleId: string): { ok: boolean; error?: string } => {
      if (data.workRules.length <= 1) {
        return { ok: false, error: "Minimal harus ada 1 skema kerja di sistem." };
      }
      const target = data.workRules.find((r) => r.id === ruleId);
      if (!target) return { ok: false, error: "Skema kerja tidak ditemukan." };
      persist((prev) => {
        const remaining = prev.workRules.filter((r) => r.id !== ruleId);
        const fallbackId = remaining[0]?.id || "";
        return {
          ...prev,
          workRules: remaining,
          locations: prev.locations.map((l) =>
            l.defaultWorkRuleId === ruleId ? { ...l, defaultWorkRuleId: fallbackId } : l
          ),
          employees: prev.employees.map((e) =>
            e.workRuleId === ruleId ? { ...e, workRuleId: undefined } : e
          ),
          auditLogs: withAudit(prev, "Pengaturan", "Hapus Skema Kerja", target.nama, "Perusahaan & karyawan terkait dipindah ke skema default"),
        };
      });
      showToast(`Skema kerja "${target.nama}" dihapus.`);
      return { ok: true };
    },
    [data.workRules, persist, showToast]
  );

  const setShiftAssignment = useCallback(
    (karyawanId: string, tanggal: string, shiftId: string) => {
      persist((prev) => {
        const list: ShiftAssignment[] = [...(prev.shiftSchedules || [])];
        const idx = list.findIndex((s) => s.karyawanId === karyawanId && s.tanggal === tanggal);
        if (!shiftId) {
          if (idx >= 0) list.splice(idx, 1);
        } else {
          const item: ShiftAssignment = {
            id: idx >= 0 ? list[idx].id : `sch-${karyawanId}-${tanggal}`,
            karyawanId,
            tanggal,
            shiftId,
            updatedBy: prev.session?.name || "Admin",
          };
          if (idx >= 0) list[idx] = item;
          else list.push(item);
        }
        return {
          ...prev,
          shiftSchedules: list,
        };
      });
    },
    [persist]
  );

  const copyWeekShiftSchedule = useCallback(
    (empIds: string[], fromMondayIso: string, toMondayIso: string): number => {
      let copied = 0;
      persist((prev) => {
        const list: ShiftAssignment[] = [...(prev.shiftSchedules || [])];
        empIds.forEach((empId) => {
          for (let i = 0; i < 7; i++) {
            const srcDate = addDaysIso(fromMondayIso, i);
            const dstDate = addDaysIso(toMondayIso, i);
            const src = (prev.shiftSchedules || []).find((s) => s.karyawanId === empId && s.tanggal === srcDate);
            if (!src) continue;
            const idx = list.findIndex((s) => s.karyawanId === empId && s.tanggal === dstDate);
            const item: ShiftAssignment = {
              id: idx >= 0 ? list[idx].id : `sch-${empId}-${dstDate}`,
              karyawanId: empId,
              tanggal: dstDate,
              shiftId: src.shiftId,
              updatedBy: prev.session?.name || "Admin",
            };
            if (idx >= 0) list[idx] = item;
            else list.push(item);
            copied++;
          }
        });
        return {
          ...prev,
          shiftSchedules: list,
          auditLogs: withAudit(
            prev,
            "Absensi",
            "Salin Jadwal Shift Mingguan",
            `Minggu ${toMondayIso}`,
            `${copied} jadwal shift disalin dari minggu ${fromMondayIso}`
          ),
        };
      });
      showToast(copied > 0 ? `${copied} jadwal shift berhasil disalin.` : "Belum ada jadwal pada minggu sebelumnya untuk disalin.");
      return copied;
    },
    [persist, showToast]
  );

  const submitPhotoAttendance = useCallback(
    (payload: {
      karyawanId: string;
      type: "in" | "out";
      photoDataUrl: string;
      lat: number;
      lng: number;
      distanceMeters: number;
      isSimulatedGps?: boolean;
      durasiJamOut?: number;
      catatan?: string;
    }): { ok: boolean; error?: string } => {
      if (data.settings.payrollLocked) {
        return { ok: false, error: "Periode payroll sudah dikunci. Absensi tidak dapat dicatat." };
      }
      const existingToday = data.attendance.find(
        (a) => a.karyawanId === payload.karyawanId && a.tanggal === TODAY_DATE
      );
      if (existingToday?.manualOverrideLocked) {
        return {
          ok: false,
          error: `Absensi hari ini sudah ditetapkan manual oleh ${existingToday.manualOverrideBy || "Admin"} (${existingToday.status}) dan dikunci. Jika ada kendala di lapangan, ajukan Koreksi Absensi atau hubungi Admin/Korlap.`,
        };
      }
      const emp = data.employees.find((e) => e.id === payload.karyawanId);
      if (!emp) return { ok: false, error: "Data karyawan tidak ditemukan." };
      const loc = data.locations.find((l) => l.id === emp.lokasiId);
      if (!loc) return { ok: false, error: "Lokasi pabrik karyawan belum diatur." };
      if (!payload.photoDataUrl) return { ok: false, error: "Foto kehadiran wajib diambil terlebih dahulu." };

      const gpsMode: AttendanceGpsMode = emp.attendanceGpsMode || "locked";
      let effectiveDistance = payload.distanceMeters;
      let matchedLocName = loc.nama;
      let gpsTag = `Foto GPS (${payload.distanceMeters}m)`;

      if (gpsMode === "mobile") {
        gpsTag = `Mode Mobile / Dinas Luar (${payload.distanceMeters}m dari ${loc.nama})`;
      } else if (gpsMode === "multi") {
        const allowedIds = Array.from(
          new Set([emp.lokasiId, ...(emp.allowedAttendanceLokasiIds || [])])
        );
        const candidates = data.locations.filter((l) => allowedIds.includes(l.id));
        const evaluated = candidates.map((c) => {
          const dist =
            c.id === loc.id && payload.isSimulatedGps
              ? payload.distanceMeters
              : haversineMeters(payload.lat, payload.lng, c.lat, c.lng);
          return { loc: c, dist, inside: dist <= c.radiusMeters };
        });
        const insideHit = evaluated.filter((x) => x.inside).sort((a, b) => a.dist - b.dist)[0];
        if (!insideHit) {
          const nearest = evaluated.sort((a, b) => a.dist - b.dist)[0];
          return {
            ok: false,
            error: nearest
              ? `Di luar radius lokasi tugas. Terdekat: ${nearest.loc.nama} (${nearest.dist} m, maks ${nearest.loc.radiusMeters} m).`
              : `Anda berada ${payload.distanceMeters} m dari ${loc.nama} (maksimal radius ${loc.radiusMeters} m).`,
          };
        }
        effectiveDistance = insideHit.dist;
        matchedLocName = insideHit.loc.nama;
        gpsTag = `Multi-Lokasi: ${insideHit.loc.nama} (${insideHit.dist}m)`;
      } else {
        if (payload.distanceMeters > loc.radiusMeters) {
          return {
            ok: false,
            error: `Anda berada ${payload.distanceMeters} m dari ${loc.nama} (maksimal radius ${loc.radiusMeters} m).`,
          };
        }
      }

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      persist((prev) => {
        const updated = [...prev.attendance];
        const idx = updated.findIndex((a) => a.karyawanId === emp.id && a.tanggal === TODAY_DATE);
        const existing = idx >= 0 ? updated[idx] : null;
        const rule = resolveEmployeeWorkRule(prev.workRules, prev.locations, emp);
        const { shift } = resolveEmployeeShiftForDate(prev, emp, TODAY_DATE);

        // Cek apakah ada Izin Terlambat yang sudah disetujui hari ini
        const approvedLateExcuse = (prev.leaveRequests || []).some(
          (r) =>
            r.karyawanId === emp.id &&
            r.jenis === "Izin Terlambat" &&
            r.status === "Disetujui" &&
            r.tanggalMulai <= TODAY_DATE &&
            r.tanggalSelesai >= TODAY_DATE
        );

        if (payload.type === "in") {
          const lateMinutes = approvedLateExcuse ? 0 : calcLateMinutes(shift.jamMasuk, timeStr);
          const lateNote =
            lateMinutes > rule.graceMinutes
              ? ` • Telat ${lateMinutes} mnt`
              : lateMinutes > 0
                ? ` • Dalam toleransi (${lateMinutes} mnt)`
                : "";
          const nextRec = {
            id: existing ? existing.id : `att-${emp.id}-${TODAY_DATE}`,
            karyawanId: emp.id,
            lokasiId: loc.id,
            tanggal: TODAY_DATE,
            status: "Masuk",
            durasiJam: 0,
            nominalPokok: 0,
            nominalLembur: existing?.nominalLembur || 0,
            nominalDendaTelat: 0,
            nominalUpah: 0,
            overtimeHours: existing?.overtimeHours || 0,
            overtimeApproved: existing?.overtimeApproved || false,
            lateMinutes,
            earlyOutMinutes: 0,
            shiftId: shift.id,
            shiftName: shift.nama,
            workRuleId: rule.id,
            wageMode: rule.wageMode,
            blockFactor: 0,
            jamMasuk: timeStr,
            jamPulang: "-",
            catatan:
              payload.catatan?.trim() ||
              `${shift.nama} • ${gpsTag}${lateNote}`,
            checkInMethod: "photo_gps" as const,
            photoIn: payload.photoDataUrl,
            latIn: payload.lat,
            lngIn: payload.lng,
            distanceIn: effectiveDistance,
            isSimulatedGps: payload.isSimulatedGps,
          };
          if (idx >= 0) updated[idx] = nextRec;
          else updated.push(nextRec);

          return {
            ...prev,
            attendance: updated,
            auditLogs: withAudit(
              prev,
              "Absensi",
              "Absen Masuk (Foto & GPS)",
              `${emp.nama} — ${matchedLocName}`,
              `${shift.nama} • Masuk ${timeStr} WIB${lateNote} • ${gpsTag}`
            ),
          };
        }

        // Check-out: hitung otomatis durasi shift dari jam pertama masuk sampai sekarang berdasarkan WorkRule
        const firstInTime = existing?.jamMasuk && existing.jamMasuk !== "-" ? existing.jamMasuk : shift.jamMasuk;
        const autoDur = calcAutoShiftDuration(firstInTime, now);
        const lateMinutes = existing?.lateMinutes ?? (approvedLateExcuse ? 0 : calcLateMinutes(shift.jamMasuk, firstInTime));
        const earlyOutMinutes = calcEarlyOutMinutes(shift.jamMasuk, shift.jamPulang, timeStr, shift.crossDay);
        const approvedOt = existing?.overtimeApproved ? existing.overtimeHours || 0 : 0;

        const wageCalc = calcDailyWageByRule({
          rule,
          workedMinutes: autoDur.elapsedMinutes,
          lateMinutes,
          earlyOutMinutes,
          approvedOvertimeHours: approvedOt,
        });

        const dendaTxt = wageCalc.nominalDendaTelat > 0 ? ` • Pot. telat ${fmtRp(wageCalc.nominalDendaTelat)}` : "";
        const otHint =
          wageCalc.potentialOvertimeHours > 0 && approvedOt === 0
            ? ` • Kelebihan ${wageCalc.potentialOvertimeHours}j (ajukan lembur untuk disetujui)`
            : "";

        const nextRec = {
          id: existing ? existing.id : `att-${emp.id}-${TODAY_DATE}`,
          karyawanId: emp.id,
          lokasiId: loc.id,
          tanggal: TODAY_DATE,
          status: wageCalc.status,
          durasiJam: wageCalc.payableHours,
          nominalPokok: wageCalc.nominalPokok,
          nominalLembur: wageCalc.nominalLembur,
          nominalDendaTelat: wageCalc.nominalDendaTelat,
          nominalUpah: wageCalc.nominalUpah,
          overtimeHours: approvedOt,
          overtimeApproved: approvedOt > 0,
          lateMinutes,
          earlyOutMinutes,
          shiftId: shift.id,
          shiftName: shift.nama,
          workRuleId: rule.id,
          wageMode: rule.wageMode,
          blockFactor: wageCalc.blockFactor,
          jamMasuk: firstInTime,
          jamPulang: timeStr,
          catatan:
            payload.catatan?.trim() ||
            `${shift.nama} • ${autoDur.elapsedLabel} (${wageCalc.status})${dendaTxt}${otHint}`,
          checkInMethod: "photo_gps" as const,
          photoIn: existing?.photoIn,
          latIn: existing?.latIn,
          lngIn: existing?.lngIn,
          distanceIn: existing?.distanceIn,
          photoOut: payload.photoDataUrl,
          latOut: payload.lat,
          lngOut: payload.lng,
          distanceOut: effectiveDistance,
          isSimulatedGps: payload.isSimulatedGps || existing?.isSimulatedGps,
        };
        if (idx >= 0) updated[idx] = nextRec;
        else updated.push(nextRec);

        return {
          ...prev,
          attendance: updated,
          auditLogs: withAudit(
            prev,
            "Absensi",
            "Absen Pulang (Selfie & GPS)",
            `${emp.nama} — ${matchedLocName}`,
            `${shift.nama} • Pulang ${timeStr} WIB • ${autoDur.elapsedLabel} (${wageCalc.status} / ${fmtRp(wageCalc.nominalUpah)}) • ${gpsTag}`
          ),
        };
      });

      showToast(
        payload.type === "in"
          ? `Absen masuk tercatat (${timeStr} WIB) di ${loc.nama}.`
          : `Absen pulang tercatat (${timeStr} WIB). Estimasi gaji diperbarui.`
      );
      return { ok: true };
    },
    [data.employees, data.locations, data.settings.payrollLocked, persist, showToast]
  );

  const submitLeaveRequest = useCallback(
    (payload: {
      karyawanId: string;
      jenis: LeaveType;
      tanggalMulai: string;
      tanggalSelesai: string;
      jamDatang?: string;
      lemburJam?: number;
      lemburMulai?: string;
      lemburSelesai?: string;
      shiftDimintaId?: string;
      alasan: string;
      lampiran?: string;
    }): { ok: boolean; error?: string; kode?: string } => {
      const emp = data.employees.find((e) => e.id === payload.karyawanId);
      if (!emp) return { ok: false, error: "Data karyawan tidak ditemukan." };
      if (!payload.tanggalMulai || !payload.tanggalSelesai) {
        return { ok: false, error: "Tanggal mulai dan selesai wajib diisi." };
      }
      if (payload.tanggalSelesai < payload.tanggalMulai) {
        return { ok: false, error: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai." };
      }
      if (!payload.alasan.trim()) {
        return { ok: false, error: "Alasan pengajuan wajib diisi." };
      }
      if (payload.jenis === "Lembur" && (!payload.lemburJam || payload.lemburJam <= 0)) {
        return { ok: false, error: "Durasi lembur minimal 1 jam." };
      }
      if (payload.jenis === "Tukar Shift" && !payload.shiftDimintaId) {
        return { ok: false, error: "Pilih shift tujuan terlebih dahulu." };
      }

      const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
      const currentShift = resolveEmployeeShiftForDate(data, emp, payload.tanggalMulai);
      const jumlahHari = payload.jenis === "Lembur" ? 1 : countDaysInclusive(payload.tanggalMulai, payload.tanggalSelesai);

      // Validasi saldo kuota cuti tahunan
      if (payload.jenis === "Cuti") {
        const reqYear = Number(payload.tanggalMulai.slice(0, 4)) || Number(TODAY_DATE.slice(0, 4));
        const bal = getAnnualLeaveBalance(data, emp.id, reqYear);
        if (jumlahHari > bal.availableForNewRequest) {
          return {
            ok: false,
            error: `Saldo cuti tahun ${reqYear} tidak mencukupi. Tersedia ${bal.availableForNewRequest} hari (kuota ${bal.quota}, terpakai ${bal.usedApproved}${bal.pendingDays > 0 ? `, menunggu ${bal.pendingDays}` : ""}), sedangkan diajukan ${jumlahHari} hari.`,
          };
        }
      }
      const seq = String((data.leaveRequests?.length || 0) + 1).padStart(3, "0");
      const prefix = payload.jenis === "Lembur" ? "LMB" : payload.jenis === "Tukar Shift" ? "SHF" : "IZN";
      const kode = `${prefix}-2612-${seq}`;
      const lemburJam = payload.jenis === "Lembur" ? Math.max(1, Math.min(12, Math.round(payload.lemburJam || 1))) : undefined;
      const estimasiUpahLembur =
        payload.jenis === "Lembur" && lemburJam
          ? Math.round(lemburJam * (rule.overtimeHourlyRate || 15000))
          : undefined;

      const newReq: LeaveRequest = {
        id: "lv-" + Date.now(),
        kode,
        karyawanId: emp.id,
        lokasiId: emp.lokasiId,
        jenis: payload.jenis,
        tanggalMulai: payload.tanggalMulai,
        tanggalSelesai: payload.jenis === "Lembur" ? payload.tanggalMulai : payload.tanggalSelesai,
        jumlahHari,
        jamDatang: payload.jenis === "Izin Terlambat" ? payload.jamDatang || "09:30" : undefined,
        lemburJam,
        lemburMulai: payload.jenis === "Lembur" ? payload.lemburMulai || currentShift.shift.jamPulang : undefined,
        lemburSelesai: payload.jenis === "Lembur" ? payload.lemburSelesai : undefined,
        estimasiUpahLembur,
        shiftSebelumnyaId: payload.jenis === "Tukar Shift" ? currentShift.shift.id : undefined,
        shiftDimintaId: payload.jenis === "Tukar Shift" ? payload.shiftDimintaId : undefined,
        alasan: payload.alasan.trim(),
        lampiran: payload.lampiran?.trim() || undefined,
        status: "Menunggu",
        createdAt: makeTimestamp(),
      };
      persist((prev) => ({
        ...prev,
        leaveRequests: [newReq, ...(prev.leaveRequests || [])],
        auditLogs: withAudit(
          prev,
          "Pengajuan",
          `Ajukan ${payload.jenis}`,
          `${kode} — ${emp.nama}`,
          payload.jenis === "Lembur"
            ? `${payload.tanggalMulai} • ${lemburJam} jam (estimasi ${fmtRp(estimasiUpahLembur || 0)})`
            : payload.jenis === "Tukar Shift"
              ? `${payload.tanggalMulai} s/d ${payload.tanggalSelesai} • Ke shift ${prev.shifts.find((s) => s.id === payload.shiftDimintaId)?.nama || payload.shiftDimintaId}`
              : `${payload.tanggalMulai} s/d ${payload.tanggalSelesai} (${jumlahHari} hari)`
        ),
      }));
      showToast(`Pengajuan ${payload.jenis} (${kode}) berhasil dikirim.`);
      return { ok: true, kode };
    },
    [data, persist, showToast]
  );

  const processLeaveRequest = useCallback(
    (id: string) => {
      persist((prev) => {
        const target = (prev.leaveRequests || []).find((r) => r.id === id);
        if (!target || target.status !== "Menunggu") return prev;
        const emp = prev.employees.find((e) => e.id === target.karyawanId);
        return {
          ...prev,
          leaveRequests: (prev.leaveRequests || []).map((r) =>
            r.id === id ? { ...r, status: "Diproses", updatedAt: makeTimestamp() } : r
          ),
          auditLogs: withAudit(
            prev,
            "Pengajuan",
            "Tinjau Pengajuan",
            `${target.kode} (${emp?.nama || target.karyawanId})`,
            `Status Menunggu -> Diproses (${target.jenis})`
          ),
        };
      });
      showToast("Status pengajuan diperbarui menjadi Diproses.");
    },
    [persist, showToast]
  );

  const approveLeaveRequest = useCallback(
    (id: string) => {
      persist((prev) => {
        const target = (prev.leaveRequests || []).find((r) => r.id === id);
        if (!target || target.status === "Disetujui" || target.status === "Dibatalkan") return prev;
        const emp = prev.employees.find((e) => e.id === target.karyawanId);
        const updatedAtt = [...prev.attendance];
        let nextSchedules = [...(prev.shiftSchedules || [])];

        if (target.jenis === "Lembur") {
          const rule = emp
            ? resolveEmployeeWorkRule(prev.workRules, prev.locations, emp)
            : prev.workRules[0] || DEFAULT_WORK_RULES[0];
          const otHours = Math.max(1, target.lemburJam || 1);
          const otPay = Math.round(otHours * (rule.overtimeHourlyRate || 15000));
          const idx = updatedAtt.findIndex(
            (a) => a.karyawanId === target.karyawanId && a.tanggal === target.tanggalMulai
          );
          if (idx >= 0) {
            const cur = updatedAtt[idx];
            const pokok = cur.nominalPokok !== undefined ? cur.nominalPokok : cur.nominalUpah;
            const denda = cur.nominalDendaTelat || 0;
            const nextOtHours = (cur.overtimeApproved ? cur.overtimeHours || 0 : 0) + otHours;
            const nextOtPay = (cur.overtimeApproved ? cur.nominalLembur || 0 : 0) + otPay;
            updatedAtt[idx] = {
              ...cur,
              overtimeHours: nextOtHours,
              overtimeApproved: true,
              nominalPokok: pokok,
              nominalLembur: nextOtPay,
              nominalUpah: Math.max(0, pokok + nextOtPay - denda),
              catatan: cur.catatan
                ? `${cur.catatan} • Lembur ${otHours}j disetujui (${target.kode})`
                : `Lembur ${otHours}j disetujui (${target.kode})`,
            };
          } else {
            const shiftInfo = emp
              ? resolveEmployeeShiftForDate(prev, emp, target.tanggalMulai)
              : { shift: prev.shifts[0] || DEFAULT_SHIFTS[0] };
            updatedAtt.push({
              id: `att-${target.karyawanId}-${target.tanggalMulai}`,
              karyawanId: target.karyawanId,
              lokasiId: target.lokasiId,
              tanggal: target.tanggalMulai,
              status: rule.wageMode === "block" ? "Penuh" : String(rule.standardHours),
              durasiJam: rule.standardHours,
              nominalPokok: rule.dailyRate,
              nominalLembur: otPay,
              nominalDendaTelat: 0,
              nominalUpah: rule.dailyRate + otPay,
              overtimeHours: otHours,
              overtimeApproved: true,
              lateMinutes: 0,
              earlyOutMinutes: 0,
              shiftId: shiftInfo.shift.id,
              shiftName: shiftInfo.shift.nama,
              workRuleId: rule.id,
              wageMode: rule.wageMode,
              blockFactor: 1,
              jamMasuk: shiftInfo.shift.jamMasuk,
              jamPulang: target.lemburSelesai || shiftInfo.shift.jamPulang,
              catatan: `Lembur ${otHours}j disetujui (${target.kode}): ${target.alasan}`,
            });
          }
        } else if (target.jenis === "Tukar Shift" && target.shiftDimintaId) {
          for (let i = 0; i < target.jumlahHari; i++) {
            const dStr = addDaysIso(target.tanggalMulai, i);
            const idx = nextSchedules.findIndex((s) => s.karyawanId === target.karyawanId && s.tanggal === dStr);
            const item: ShiftAssignment = {
              id: idx >= 0 ? nextSchedules[idx].id : `sch-${target.karyawanId}-${dStr}`,
              karyawanId: target.karyawanId,
              tanggal: dStr,
              shiftId: target.shiftDimintaId,
              updatedBy: prev.session?.name || "Admin",
            };
            if (idx >= 0) nextSchedules[idx] = item;
            else nextSchedules.push(item);
          }
        } else {
          // Sinkronkan status kehadiran untuk Izin (Full), Sakit, Cuti
          const mappedStatus =
            target.jenis === "Sakit"
              ? "Sakit"
              : target.jenis === "Cuti"
                ? "Cuti"
                : target.jenis === "Izin (Full)"
                  ? "Izin"
                  : null;

          if (mappedStatus) {
            for (let i = 0; i < target.jumlahHari; i++) {
              const dStr = addDaysIso(target.tanggalMulai, i);
              const idx = updatedAtt.findIndex((a) => a.karyawanId === target.karyawanId && a.tanggal === dStr);
              const rec = {
                id: idx >= 0 ? updatedAtt[idx].id : `att-${target.karyawanId}-${dStr}`,
                karyawanId: target.karyawanId,
                lokasiId: target.lokasiId,
                tanggal: dStr,
                status: mappedStatus,
                durasiJam: 0,
                nominalPokok: 0,
                nominalLembur: 0,
                nominalDendaTelat: 0,
                nominalUpah: 0,
                jamMasuk: "-",
                jamPulang: "-",
                catatan: `${target.jenis} (${target.kode}): ${target.alasan}`,
              };
              if (idx >= 0) updatedAtt[idx] = { ...updatedAtt[idx], ...rec };
              else updatedAtt.push(rec);
            }
          }
        }

        return {
          ...prev,
          attendance: updatedAtt,
          shiftSchedules: nextSchedules,
          leaveRequests: (prev.leaveRequests || []).map((r) =>
            r.id === id ? { ...r, status: "Disetujui", updatedAt: makeTimestamp() } : r
          ),
          auditLogs: withAudit(
            prev,
            "Pengajuan",
            "Setujui Pengajuan",
            `${target.kode} (${emp?.nama || target.karyawanId})`,
            target.jenis === "Lembur"
              ? `Lembur ${target.lemburJam || 1} jam disetujui & masuk perhitungan upah`
              : target.jenis === "Tukar Shift"
                ? `Jadwal shift diperbarui (${target.tanggalMulai} s/d ${target.tanggalSelesai})`
                : `${target.jenis} • ${target.tanggalMulai} s/d ${target.tanggalSelesai} (${target.jumlahHari} hari)`
          ),
        };
      });
      showToast("Pengajuan disetujui & otomatis disinkronkan.");
    },
    [persist, showToast]
  );

  const rejectLeaveRequest = useCallback(
    (id: string, alasanTolak: string) => {
      persist((prev) => {
        const target = (prev.leaveRequests || []).find((r) => r.id === id);
        if (!target) return prev;
        const emp = prev.employees.find((e) => e.id === target.karyawanId);
        return {
          ...prev,
          leaveRequests: (prev.leaveRequests || []).map((r) =>
            r.id === id
              ? { ...r, status: "Ditolak", alasanTolak: alasanTolak.trim(), updatedAt: makeTimestamp() }
              : r
          ),
          auditLogs: withAudit(
            prev,
            "Pengajuan",
            "Tolak Pengajuan",
            `${target.kode} (${emp?.nama || target.karyawanId})`,
            `Alasan: ${alasanTolak.trim()}`
          ),
        };
      });
      showToast("Pengajuan ditolak.");
    },
    [persist, showToast]
  );

  const cancelLeaveRequest = useCallback(
    (id: string) => {
      persist((prev) => {
        const target = (prev.leaveRequests || []).find((r) => r.id === id);
        if (!target || target.status !== "Menunggu") return prev;
        return {
          ...prev,
          leaveRequests: (prev.leaveRequests || []).map((r) =>
            r.id === id ? { ...r, status: "Dibatalkan", updatedAt: makeTimestamp() } : r
          ),
          auditLogs: withAudit(prev, "Pengajuan", "Batalkan Pengajuan", target.kode, `${target.jenis} dibatalkan karyawan`),
        };
      });
      showToast("Pengajuan berhasil dibatalkan.");
    },
    [persist, showToast]
  );

  const saveLocationUccConfig = useCallback(
    (locId: string, cfg: UccConfig): { ok: boolean; error?: string } => {
      const loc = data.locations.find((l) => l.id === locId);
      if (!loc) return { ok: false, error: "Perusahaan Mitra tidak ditemukan." };
      if (!cfg.documentTitle.trim()) {
        return { ok: false, error: "Judul Berita Acara UCC wajib diisi." };
      }
      if (cfg.billingDailyRate <= 0) {
        return { ok: false, error: "Tarif Billing Harian Mitra harus lebih dari Rp 0." };
      }
      const cleaned: UccConfig = {
        ...cfg,
        documentTitle: cfg.documentTitle.trim(),
        invoiceTitle: cfg.invoiceTitle.trim() || "PROFORMA INVOICE JASA TENAGA KERJA",
        cutoffLabel: cfg.cutoffLabel.trim() || "Tanggal 1 – Akhir Bulan",
        billingDailyRate: Math.max(0, Math.round(cfg.billingDailyRate)),
        billingOvertimeRate: Math.max(0, Math.round(cfg.billingOvertimeRate)),
        managementFeeValue: Math.max(0, Number(cfg.managementFeeValue) || 0),
        ppnPercent: Math.max(0, Math.min(30, Number(cfg.ppnPercent) || 0)),
        pph23Percent: Math.max(0, Math.min(20, Number(cfg.pph23Percent) || 0)),
        components: cfg.components.map((c) => ({
          ...c,
          nama: c.nama.trim() || "Komponen Tambahan",
          value: Math.max(0, Number(c.value) || 0),
          catatan: c.catatan?.trim() || "",
        })),
        contractNumber: (cfg.contractNumber || "").trim(),
        mitraNpwp: (cfg.mitraNpwp || "").trim(),
        topDays: Math.max(0, Math.min(365, Math.round(Number(cfg.topDays) || 0))),
        slaTargetHeadcount: Math.max(0, Math.round(Number(cfg.slaTargetHeadcount) || 0)),
        slaMinAttendancePercent: Math.max(0, Math.min(100, Number(cfg.slaMinAttendancePercent) || 0)),
        customSlaClauses: (cfg.customSlaClauses || [])
          .filter((cl) => cl.label.trim() || cl.target.trim())
          .map((cl) => ({
            ...cl,
            label: cl.label.trim() || "Parameter SLA",
            target: cl.target.trim() || "-",
          })),
      };
      const activeSlaCount = (cleaned.customSlaClauses || []).filter((c) => c.active).length;
      persist((prev) => ({
        ...prev,
        locations: prev.locations.map((l) =>
          l.id === locId ? { ...l, uccConfig: cleaned } : l
        ),
        auditLogs: withAudit(
          prev,
          "UCC & Billing",
          "Simpan Konfigurasi UCC & SLA",
          loc.nama,
          `Tarif Billing ${fmtRp(cleaned.billingDailyRate)}/hr • ${cleaned.components.filter((c) => c.active).length} komponen aktif • ${activeSlaCount} klausul SLA${cleaned.contractNumber ? ` • Ref: ${cleaned.contractNumber}` : ""}`
        ),
      }));
      showToast(`Konfigurasi UCC & SLA ${loc.nama} tersimpan.`);
      return { ok: true };
    },
    [data.locations, persist, showToast]
  );

  const addMitraAccount = useCallback(
    (acc: Omit<MitraAccount, "id">): { ok: boolean; error?: string } => {
      const uname = acc.username.trim().toLowerCase();
      const nama = acc.namaPic.trim();
      const pw = acc.password.trim();
      if (!uname || !nama || !pw) {
        return { ok: false, error: "Nama PIC, username, dan password wajib diisi." };
      }
      if (pw.length < 5) {
        return { ok: false, error: "Password akun PIC Mitra minimal 5 karakter." };
      }
      if (
        STAFF_ACCOUNTS.some((s) => s.username.toLowerCase() === uname) ||
        (data.mitraAccounts || []).some((m) => m.username.toLowerCase() === uname)
      ) {
        return { ok: false, error: `Username "${uname}" sudah digunakan.` };
      }
      const loc = data.locations.find((l) => l.id === acc.lokasiId);
      if (!loc) return { ok: false, error: "Pilih perusahaan Mitra terlebih dahulu." };
      const newAcc: MitraAccount = {
        id: "mtr-" + Date.now(),
        username: uname,
        password: pw,
        namaPic: nama,
        jabatan: acc.jabatan.trim() || `PIC ${loc.nama}`,
        lokasiId: loc.id,
        active: acc.active,
      };
      persist((prev) => ({
        ...prev,
        mitraAccounts: [newAcc, ...(prev.mitraAccounts || [])],
        auditLogs: withAudit(
          prev,
          "Akses Mitra",
          "Tambah Akun PIC Mitra",
          `${newAcc.namaPic} (${newAcc.username})`,
          `Mitra: ${loc.nama}`
        ),
      }));
      showToast(`Akun PIC Mitra ${newAcc.username} untuk ${loc.nama} dibuat.`);
      return { ok: true };
    },
    [data.locations, data.mitraAccounts, persist, showToast]
  );

  const toggleMitraAccount = useCallback(
    (id: string) => {
      persist((prev) => {
        const target = (prev.mitraAccounts || []).find((m) => m.id === id);
        if (!target) return prev;
        const nextActive = !target.active;
        return {
          ...prev,
          mitraAccounts: (prev.mitraAccounts || []).map((m) =>
            m.id === id ? { ...m, active: nextActive } : m
          ),
          auditLogs: withAudit(
            prev,
            "Akses Mitra",
            nextActive ? "Aktifkan Akun PIC Mitra" : "Nonaktifkan Akun PIC Mitra",
            `${target.namaPic} (${target.username})`,
            `Status diubah menjadi ${nextActive ? "Aktif" : "Nonaktif"}`
          ),
        };
      });
      showToast("Status akun PIC Mitra diperbarui.");
    },
    [persist, showToast]
  );

  const deleteMitraAccount = useCallback(
    (id: string) => {
      persist((prev) => {
        const target = (prev.mitraAccounts || []).find((m) => m.id === id);
        if (!target) return prev;
        return {
          ...prev,
          mitraAccounts: (prev.mitraAccounts || []).filter((m) => m.id !== id),
          auditLogs: withAudit(
            prev,
            "Akses Mitra",
            "Hapus Akun PIC Mitra",
            `${target.namaPic} (${target.username})`,
            "Akses login Mitra dicabut"
          ),
        };
      });
      showToast("Akun PIC Mitra dihapus.");
    },
    [persist, showToast]
  );

  const submitUccToMitra = useCallback(
    (lokasiId: string, periode: string): { ok: boolean; error?: string } => {
      const loc = data.locations.find((l) => l.id === lokasiId);
      if (!loc) return { ok: false, error: "Mitra tidak ditemukan." };
      const nowStr = makeTimestamp();
      persist((prev) => {
        const records = [...(prev.uccRecords || [])];
        const idx = records.findIndex((r) => r.lokasiId === lokasiId && r.periode === periode);
        const actor = prev.session?.name || "Admin";
        if (idx >= 0) {
          records[idx] = {
            ...records[idx],
            status: "Menunggu Mitra",
            submittedBy: actor,
            submittedAt: nowStr,
            snapshot: undefined,
          };
        } else {
          records.unshift({
            id: `ucc-${lokasiId}-${periode}`,
            lokasiId,
            periode,
            nomorUcc: makeDefaultUccNumber(loc.kode, periode),
            status: "Menunggu Mitra",
            submittedBy: actor,
            submittedAt: nowStr,
            disputes: [],
          });
        }
        return {
          ...prev,
          uccRecords: records,
          auditLogs: withAudit(
            prev,
            "UCC & Billing",
            "Ajukan UCC ke Mitra",
            `${loc.nama} (${periode})`,
            `Dikirim ke PIC Mitra untuk verifikasi kehadiran & UCC`
          ),
        };
      });
      showToast(`UCC ${loc.nama} (${periode}) dikirim ke PIC Mitra untuk verifikasi.`);
      return { ok: true };
    },
    [data.locations, persist, showToast]
  );

  const addUccDispute = useCallback(
    (
      lokasiId: string,
      periode: string,
      payload: { karyawanId?: string; karyawanNama: string; tanggal: string; catatanMitra: string }
    ): { ok: boolean; error?: string } => {
      const loc = data.locations.find((l) => l.id === lokasiId);
      if (!loc) return { ok: false, error: "Mitra tidak ditemukan." };
      if (!payload.catatanMitra.trim()) {
        return { ok: false, error: "Catatan sanggahan wajib diisi." };
      }
      const nowStr = makeTimestamp();
      persist((prev) => {
        const records = [...(prev.uccRecords || [])];
        const idx = records.findIndex((r) => r.lokasiId === lokasiId && r.periode === periode);
        const actor = prev.session?.name || "PIC Mitra";
        const newNote = {
          id: "dsp-" + Date.now(),
          karyawanId: payload.karyawanId,
          karyawanNama: payload.karyawanNama.trim() || "Umum / Seluruh Tim",
          tanggal: payload.tanggal || TODAY_DATE,
          catatanMitra: payload.catatanMitra.trim(),
          createdBy: actor,
          createdAt: nowStr,
          resolved: false,
        };
        if (idx >= 0) {
          records[idx] = {
            ...records[idx],
            status: "Perlu Revisi",
            disputes: [newNote, ...records[idx].disputes],
          };
        } else {
          records.unshift({
            id: `ucc-${lokasiId}-${periode}`,
            lokasiId,
            periode,
            nomorUcc: makeDefaultUccNumber(loc.kode, periode),
            status: "Perlu Revisi",
            disputes: [newNote],
          });
        }
        return {
          ...prev,
          uccRecords: records,
          auditLogs: withAudit(
            prev,
            "UCC & Billing",
            "Catatan Sanggahan Mitra",
            `${loc.nama} (${newNote.karyawanNama} · ${newNote.tanggal})`,
            newNote.catatanMitra
          ),
        };
      });
      showToast("Catatan sanggahan dikirim ke tim Vendor. Status UCC menjadi Perlu Revisi.");
      return { ok: true };
    },
    [data.locations, persist, showToast]
  );

  const resolveUccDispute = useCallback(
    (lokasiId: string, periode: string, disputeId: string, tanggapanVendor: string) => {
      const nowStr = makeTimestamp();
      persist((prev) => {
        const loc = prev.locations.find((l) => l.id === lokasiId);
        const records = (prev.uccRecords || []).map((r) => {
          if (r.lokasiId !== lokasiId || r.periode !== periode) return r;
          return {
            ...r,
            disputes: r.disputes.map((d) =>
              d.id === disputeId
                ? {
                    ...d,
                    resolved: true,
                    tanggapanVendor: tanggapanVendor.trim() || "Sudah diperiksa dan diperbarui di absensi.",
                    resolvedAt: nowStr,
                  }
                : d
            ),
          };
        });
        return {
          ...prev,
          uccRecords: records,
          auditLogs: withAudit(
            prev,
            "UCC & Billing",
            "Tindak Lanjuti Sanggahan",
            `${loc?.nama || lokasiId} (${periode})`,
            tanggapanVendor.trim() || "Sanggahan ditandai selesai"
          ),
        };
      });
      showToast("Sanggahan ditandai selesai. Anda dapat mengajukan ulang UCC ke Mitra.");
    },
    [persist, showToast]
  );

  const approveUccByMitra = useCallback(
    (lokasiId: string, periode: string): { ok: boolean; error?: string } => {
      const loc = data.locations.find((l) => l.id === lokasiId);
      if (!loc) return { ok: false, error: "Mitra tidak ditemukan." };
      const existing = (data.uccRecords || []).find(
        (r) => r.lokasiId === lokasiId && r.periode === periode
      );
      const openDisputes = (existing?.disputes || []).filter((d) => !d.resolved).length;
      if (openDisputes > 0) {
        return {
          ok: false,
          error: `Masih ada ${openDisputes} catatan sanggahan yang belum selesai ditindaklanjuti.`,
        };
      }
      const nowStr = makeTimestamp();
      persist((prev) => {
        const targetLoc = prev.locations.find((l) => l.id === lokasiId) || loc;
        const snapshot = {
          ...calculateLocationUcc(prev, targetLoc, periode),
          capturedAt: nowStr,
        };
        const actor = prev.session?.name || "PIC Mitra";
        const records = [...(prev.uccRecords || [])];
        const idx = records.findIndex((r) => r.lokasiId === lokasiId && r.periode === periode);
        const nextRec: UccDocumentRecord =
          idx >= 0
            ? {
                ...records[idx],
                status: "Disetujui",
                approvedBy: actor,
                approvedAt: nowStr,
                snapshot,
              }
            : {
                id: `ucc-${lokasiId}-${periode}`,
                lokasiId,
                periode,
                nomorUcc: makeDefaultUccNumber(targetLoc.kode, periode),
                status: "Disetujui",
                approvedBy: actor,
                approvedAt: nowStr,
                disputes: [],
                snapshot,
              };
        if (idx >= 0) records[idx] = nextRec;
        else records.unshift(nextRec);
        return {
          ...prev,
          uccRecords: records,
          auditLogs: withAudit(
            prev,
            "UCC & Billing",
            "Setujui & Kunci UCC",
            `${targetLoc.nama} (${periode})`,
            `Disetujui oleh ${actor} • Total ${snapshot.totalHariEfektif} hari efektif • Nilai ${fmtRp(snapshot.netPayableAfterPph23 ?? snapshot.grandTotal)}`
          ),
        };
      });
      showToast(`UCC ${loc.nama} (${periode}) resmi disetujui & dikunci sebagai dasar Invoice.`);
      return { ok: true };
    },
    [data.locations, data.uccRecords, persist, showToast]
  );

  const reopenUccToDraft = useCallback(
    (lokasiId: string, periode: string) => {
      persist((prev) => {
        const loc = prev.locations.find((l) => l.id === lokasiId);
        return {
          ...prev,
          uccRecords: (prev.uccRecords || []).map((r) =>
            r.lokasiId === lokasiId && r.periode === periode
              ? {
                  ...r,
                  status: "Draft",
                  approvedBy: undefined,
                  approvedAt: undefined,
                  snapshot: undefined,
                }
              : r
          ),
          auditLogs: withAudit(
            prev,
            "UCC & Billing",
            "Buka Kunci UCC",
            `${loc?.nama || lokasiId} (${periode})`,
            "Dikembalikan ke Draft oleh Admin Perusahaan untuk revisi"
          ),
        };
      });
      showToast("Kunci UCC dibuka kembali ke status Draft.");
    },
    [persist, showToast]
  );

  const issueInvoiceFromUcc = useCallback(
    (lokasiId: string, periode: string, customInvoiceNumber?: string): { ok: boolean; error?: string } => {
      const loc = data.locations.find((l) => l.id === lokasiId);
      if (!loc) return { ok: false, error: "Mitra tidak ditemukan." };
      const existing = (data.uccRecords || []).find(
        (r) => r.lokasiId === lokasiId && r.periode === periode
      );
      if (!existing || existing.status !== "Disetujui") {
        return {
          ok: false,
          error: "Proforma Invoice hanya dapat diterbitkan setelah UCC berstatus Disetujui oleh PIC Mitra.",
        };
      }
      const invNum = (customInvoiceNumber || "").trim() || makeDefaultInvoiceNumber(loc.kode, periode);
      const nowStr = makeTimestamp();
      persist((prev) => {
        const actor = prev.session?.name || "Finance";
        return {
          ...prev,
          uccRecords: (prev.uccRecords || []).map((r) =>
            r.lokasiId === lokasiId && r.periode === periode
              ? {
                  ...r,
                  invoiceNumber: invNum,
                  invoiceIssuedBy: actor,
                  invoiceIssuedAt: nowStr,
                }
              : r
          ),
          auditLogs: withAudit(
            prev,
            "UCC & Billing",
            "Terbitkan Proforma Invoice",
            `${invNum} (${loc.nama})`,
            `Dasar UCC ${existing.nomorUcc} • Diterbitkan oleh ${actor}`
          ),
        };
      });
      showToast(`Proforma Invoice ${invNum} berhasil diterbitkan.`);
      return { ok: true };
    },
    [data.locations, data.uccRecords, persist, showToast]
  );

  // --- MANAJEMEN SHIFT: PEMETAAN SHIFT PER PERUSAHAAN ---
  const updateLocationShifts = useCallback(
    (locId: string, shiftIds: string[]): { ok: boolean; error?: string } => {
      const loc = data.locations.find((l) => l.id === locId);
      if (!loc) return { ok: false, error: "Perusahaan tidak ditemukan." };
      const uniqueIds = Array.from(new Set(shiftIds));
      if (uniqueIds.length === 0) {
        return { ok: false, error: "Minimal 1 shift harus aktif pada setiap perusahaan." };
      }
      const primary = data.shifts.find((s) => s.id === uniqueIds[0]);
      persist((prev) => ({
        ...prev,
        locations: prev.locations.map((l) =>
          l.id === locId
            ? {
                ...l,
                shiftIds: uniqueIds,
                jamMasuk: primary ? primary.jamMasuk : l.jamMasuk,
                jamPulang: primary ? primary.jamPulang : l.jamPulang,
              }
            : l
        ),
        auditLogs: withAudit(
          prev,
          "Manajemen Shift",
          "Atur Shift Perusahaan",
          loc.nama,
          `${uniqueIds.length} shift aktif diterapkan`
        ),
      }));
      showToast(`Daftar shift aktif ${loc.nama} diperbarui (${uniqueIds.length} shift).`);
      return { ok: true };
    },
    [data.locations, data.shifts, persist, showToast]
  );

  // --- KOMPONEN GAJI ---
  const saveSalaryComponent = useCallback(
    (input: Omit<SalaryComponent, "id"> & { id?: string }): { ok: boolean; error?: string } => {
      const cleanName = input.nama.trim();
      const cleanKode = input.kode.trim().toUpperCase();
      if (!cleanName || !cleanKode) {
        return { ok: false, error: "Kode dan nama komponen gaji wajib diisi." };
      }
      const existing = data.salaryComponents || [];
      if (existing.some((c) => c.kode.toUpperCase() === cleanKode && c.id !== input.id)) {
        return { ok: false, error: `Kode komponen ${cleanKode} sudah digunakan.` };
      }
      const item: SalaryComponent = {
        id: input.id || "cmp-" + Date.now(),
        kode: cleanKode,
        nama: cleanName,
        kategori: input.kategori,
        calcType: input.calcType,
        defaultValue: Math.max(0, Number(input.defaultValue) || 0),
        active: Boolean(input.active),
        keterangan: (input.keterangan || "").trim(),
      };
      const isEdit = Boolean(input.id && existing.some((c) => c.id === input.id));
      persist((prev) => {
        const list = prev.salaryComponents || [];
        return {
          ...prev,
          salaryComponents: isEdit
            ? list.map((c) => (c.id === item.id ? item : c))
            : [...list, item],
          auditLogs: withAudit(
            prev,
            "Struktur Gaji",
            isEdit ? "Ubah Komponen Gaji" : "Tambah Komponen Gaji",
            `${item.kode} — ${item.nama}`,
            `${item.kategori === "earning" ? "Penambah" : "Pengurang"} • Nilai default: ${item.defaultValue}`
          ),
        };
      });
      showToast(`Komponen gaji ${item.nama} disimpan.`);
      return { ok: true };
    },
    [data.salaryComponents, persist, showToast]
  );

  const deleteSalaryComponent = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const target = (data.salaryComponents || []).find((c) => c.id === id);
      if (!target) return { ok: false, error: "Komponen tidak ditemukan." };
      persist((prev) => ({
        ...prev,
        salaryComponents: (prev.salaryComponents || []).filter((c) => c.id !== id),
        salaryStructures: (prev.salaryStructures || []).map((st) => ({
          ...st,
          components: st.components.filter((ci) => ci.componentId !== id),
        })),
        auditLogs: withAudit(prev, "Struktur Gaji", "Hapus Komponen Gaji", target.nama, `Kode ${target.kode} dihapus`),
      }));
      showToast(`Komponen ${target.nama} dihapus.`);
      return { ok: true };
    },
    [data.salaryComponents, persist, showToast]
  );

  // --- STRUKTUR GAJI PER PERUSAHAAN / GOLONGAN ---
  const saveSalaryStructure = useCallback(
    (
      input: Omit<SalaryStructure, "id"> & { id?: string },
      options?: { resetEmployeeOverrides?: boolean }
    ): { ok: boolean; error?: string } => {
      const cleanName = input.nama.trim();
      const cleanKode = input.kode.trim().toUpperCase();
      if (!cleanName || !cleanKode) {
        return { ok: false, error: "Kode dan nama struktur gaji wajib diisi." };
      }
      const isMonthlyFixed = input.salaryType === "monthly_fixed";
      const monthlyBase = Math.max(0, Math.round(Number(input.monthlyBaseSalary) || 0));
      const monthlyDays = Math.max(1, Math.min(31, Math.round(Number(input.monthlyWorkingDays) || 25)));
      if (isMonthlyFixed) {
        if (monthlyBase <= 0) {
          return { ok: false, error: "Gaji pokok bulanan harus lebih dari Rp 0." };
        }
      } else if (!input.dailyRate || input.dailyRate <= 0) {
        return { ok: false, error: "Tarif upah harian harus lebih dari Rp 0." };
      }
      const existing = data.salaryStructures || [];
      const isEdit = Boolean(input.id && existing.some((s) => s.id === input.id));
      const effectiveDailyRate = isMonthlyFixed
        ? Math.max(1, Math.round(monthlyBase / monthlyDays))
        : Math.round(Number(input.dailyRate) || 100000);
      const item: SalaryStructure = {
        ...input,
        id: input.id || "str-" + Date.now(),
        kode: cleanKode,
        nama: cleanName,
        lokasiId: input.lokasiId || "",
        salaryType: isMonthlyFixed ? "monthly_fixed" : "daily",
        monthlyBaseSalary: isMonthlyFixed ? monthlyBase : undefined,
        monthlyWorkingDays: isMonthlyFixed ? monthlyDays : undefined,
        deductAlpaProrata: isMonthlyFixed ? input.deductAlpaProrata ?? true : undefined,
        allowOvertime: input.allowOvertime ?? (isMonthlyFixed ? false : true),
        dailyRate: effectiveDailyRate,
        overtimeHourlyRate: Math.max(0, Math.round(Number(input.overtimeHourlyRate) || 0)),
        graceMinutes: Math.max(0, Math.round(Number(input.graceMinutes) || 0)),
        latePenaltyPerMinute: Math.max(0, Math.round(Number(input.latePenaltyPerMinute) || 0)),
        latePenaltyBlockMinutes: Math.max(1, Math.round(Number(input.latePenaltyBlockMinutes) || 30)),
        latePenaltyPerBlock: Math.max(0, Math.round(Number(input.latePenaltyPerBlock) || 0)),
      };

      persist((prev) => {
        const list = prev.salaryStructures || [];
        let nextList = isEdit
          ? list.map((s) => (s.id === item.id ? item : s))
          : [...list, item];

        // Jika dijadikan default untuk perusahaan, nonaktifkan flag default pada struktur lain di perusahaan tsb
        if (item.lokasiId && item.isDefaultForLocation) {
          nextList = nextList.map((s) =>
            s.lokasiId === item.lokasiId && s.id !== item.id
              ? { ...s, isDefaultForLocation: false }
              : s
          );
        }

        // Sinkronisasi 2-arah ke lokasi & aturan absensi agar hitungan harian selalu konsisten
        const nextLocations =
          item.lokasiId && item.isDefaultForLocation
            ? prev.locations.map((l) =>
                l.id === item.lokasiId
                  ? {
                      ...l,
                      rate12h: item.dailyRate,
                      defaultWorkRuleId: item.workRuleId,
                      graceMinutes: item.graceMinutes,
                      latePenaltyMode: item.latePenaltyMode,
                      latePenaltyPerMinute: item.latePenaltyPerMinute,
                      latePenaltyBlockMinutes: item.latePenaltyBlockMinutes,
                      latePenaltyPerBlock: item.latePenaltyPerBlock,
                      earlyOutPenaltyEnabled: item.earlyOutPenaltyEnabled,
                    }
                  : l
              )
            : prev.locations;

        const nextEmployees =
          options?.resetEmployeeOverrides && item.lokasiId
            ? prev.employees.map((e) =>
                e.lokasiId === item.lokasiId
                  ? { ...e, workRuleId: undefined, salaryStructureId: undefined }
                  : e
              )
            : prev.employees;

        const locObj = prev.locations.find((l) => l.id === item.lokasiId);
        const rateSummary = isMonthlyFixed
          ? `Gaji Pokok ${fmtRp(monthlyBase)}/bln`
          : `Upah ${fmtRp(item.dailyRate)}/hr`;
        return {
          ...prev,
          salaryStructures: nextList,
          locations: nextLocations,
          employees: nextEmployees,
          auditLogs: withAudit(
            prev,
            "Struktur Gaji",
            isEdit ? "Perbarui Struktur Gaji" : "Tambah Struktur Gaji",
            item.nama,
            `${locObj ? locObj.nama : "Template Global"} • ${rateSummary} • ${item.components.filter((c) => c.active).length} komponen aktif`
          ),
        };
      });
      showToast(`Struktur gaji "${item.nama}" disimpan.`);
      return { ok: true };
    },
    [data.salaryStructures, persist, showToast]
  );

  const bulkUpdateSalaryStructures = useCallback(
    (
      structureIds: string[],
      patch: {
        workRuleId?: string;
        salaryType?: SalaryBaseType;
        dailyRate?: number;
        monthlyBaseSalary?: number;
        monthlyWorkingDays?: number;
        deductAlpaProrata?: boolean;
        allowOvertime?: boolean;
        overtimeHourlyRate?: number;
        latePenalty?: {
          graceMinutes: number;
          latePenaltyMode: LatePenaltyMode;
          latePenaltyPerMinute: number;
          latePenaltyBlockMinutes: number;
          latePenaltyPerBlock: number;
          earlyOutPenaltyEnabled: boolean;
        };
        componentMode?: "keep" | "merge" | "replace";
        components?: SalaryStructureComponentItem[];
      }
    ): { ok: boolean; error?: string; count?: number } => {
      const idSet = new Set(structureIds);
      const targets = (data.salaryStructures || []).filter((s) => idSet.has(s.id));
      if (targets.length === 0) {
        return { ok: false, error: "Pilih minimal 1 struktur gaji terlebih dahulu." };
      }

      if (patch.salaryType === "monthly_fixed") {
        const mb = Math.round(Number(patch.monthlyBaseSalary) || 0);
        if (mb <= 0) {
          return { ok: false, error: "Gaji pokok bulanan harus lebih dari Rp 0." };
        }
      } else if (patch.salaryType === "daily") {
        const dr = Math.round(Number(patch.dailyRate) || 0);
        if (dr <= 0) {
          return { ok: false, error: "Tarif upah harian harus lebih dari Rp 0." };
        }
      }

      const changes: string[] = [];
      if (patch.workRuleId) changes.push("Skema Kerja");
      if (patch.salaryType) changes.push(patch.salaryType === "monthly_fixed" ? "Gaji Bulanan" : "Upah Harian");
      if (patch.allowOvertime !== undefined) changes.push("Lembur");
      if (patch.latePenalty) changes.push("Denda Telat");
      if (patch.componentMode && patch.componentMode !== "keep") changes.push("Komponen Otomatis");

      if (changes.length === 0) {
        return { ok: false, error: "Centang minimal satu pengaturan yang ingin diubah secara massal." };
      }

      persist((prev) => {
        const list = prev.salaryStructures || [];
        const updatedMap = new Map<string, SalaryStructure>();

        const nextList = list.map((st) => {
          if (!idSet.has(st.id)) return st;
          const next: SalaryStructure = { ...st };

          if (patch.workRuleId) {
            next.workRuleId = patch.workRuleId;
          }

          if (patch.salaryType) {
            const isMonthly = patch.salaryType === "monthly_fixed";
            next.salaryType = isMonthly ? "monthly_fixed" : "daily";
            if (isMonthly) {
              const mb = Math.max(1, Math.round(Number(patch.monthlyBaseSalary) || 0));
              const md = Math.max(1, Math.min(31, Math.round(Number(patch.monthlyWorkingDays) || 25)));
              next.monthlyBaseSalary = mb;
              next.monthlyWorkingDays = md;
              next.deductAlpaProrata = patch.deductAlpaProrata ?? true;
              next.dailyRate = Math.max(1, Math.round(mb / md));
            } else {
              next.monthlyBaseSalary = undefined;
              next.monthlyWorkingDays = undefined;
              next.deductAlpaProrata = undefined;
              next.dailyRate = Math.max(1, Math.round(Number(patch.dailyRate) || st.dailyRate || 100000));
            }
          }

          if (patch.allowOvertime !== undefined) {
            next.allowOvertime = patch.allowOvertime;
            next.overtimeHourlyRate = patch.allowOvertime
              ? Math.max(0, Math.round(Number(patch.overtimeHourlyRate) || 0))
              : 0;
          }

          if (patch.latePenalty) {
            next.graceMinutes = Math.max(0, Math.round(Number(patch.latePenalty.graceMinutes) || 0));
            next.latePenaltyMode = patch.latePenalty.latePenaltyMode;
            next.latePenaltyPerMinute = Math.max(
              0,
              Math.round(Number(patch.latePenalty.latePenaltyPerMinute) || 0)
            );
            next.latePenaltyBlockMinutes = Math.max(
              1,
              Math.round(Number(patch.latePenalty.latePenaltyBlockMinutes) || 30)
            );
            next.latePenaltyPerBlock = Math.max(
              0,
              Math.round(Number(patch.latePenalty.latePenaltyPerBlock) || 0)
            );
            next.earlyOutPenaltyEnabled = Boolean(patch.latePenalty.earlyOutPenaltyEnabled);
          }

          if (patch.componentMode === "replace" && patch.components) {
            next.components = patch.components.map((c) => ({ ...c }));
          } else if (patch.componentMode === "merge" && patch.components) {
            const merged = st.components.map((c) => ({ ...c }));
            for (const incoming of patch.components) {
              const idx = merged.findIndex((x) => x.componentId === incoming.componentId);
              if (idx >= 0) {
                merged[idx] = { ...incoming };
              } else {
                merged.push({ ...incoming });
              }
            }
            next.components = merged;
          }

          updatedMap.set(next.id, next);
          return next;
        });

        // Sinkronisasi 2-arah ke lokasi untuk struktur yang menjadi default lokasi
        const defaultByLoc = new Map<string, SalaryStructure>();
        updatedMap.forEach((st) => {
          if (st.lokasiId && st.isDefaultForLocation) {
            defaultByLoc.set(st.lokasiId, st);
          }
        });

        const nextLocations =
          defaultByLoc.size > 0
            ? prev.locations.map((l) => {
                const st = defaultByLoc.get(l.id);
                if (!st) return l;
                return {
                  ...l,
                  rate12h: st.dailyRate,
                  defaultWorkRuleId: st.workRuleId,
                  graceMinutes: st.graceMinutes,
                  latePenaltyMode: st.latePenaltyMode,
                  latePenaltyPerMinute: st.latePenaltyPerMinute,
                  latePenaltyBlockMinutes: st.latePenaltyBlockMinutes,
                  latePenaltyPerBlock: st.latePenaltyPerBlock,
                  earlyOutPenaltyEnabled: st.earlyOutPenaltyEnabled,
                };
              })
            : prev.locations;

        return {
          ...prev,
          salaryStructures: nextList,
          locations: nextLocations,
          auditLogs: withAudit(
            prev,
            "Struktur Gaji",
            "Edit Massal Struktur Gaji",
            `${targets.length} struktur`,
            `Diperbarui: ${changes.join(", ")}`
          ),
        };
      });

      showToast(`${targets.length} struktur gaji berhasil diperbarui sekaligus.`);
      return { ok: true, count: targets.length };
    },
    [data.salaryStructures, persist, showToast]
  );

  const deleteSalaryStructure = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const list = data.salaryStructures || [];
      if (list.length <= 1) {
        return { ok: false, error: "Minimal harus tersisa 1 struktur gaji aktif." };
      }
      const target = list.find((s) => s.id === id);
      if (!target) return { ok: false, error: "Struktur gaji tidak ditemukan." };
      persist((prev) => ({
        ...prev,
        salaryStructures: (prev.salaryStructures || []).filter((s) => s.id !== id),
        employees: prev.employees.map((e) =>
          e.salaryStructureId === id ? { ...e, salaryStructureId: undefined } : e
        ),
        auditLogs: withAudit(prev, "Struktur Gaji", "Hapus Struktur Gaji", target.nama, `Kode ${target.kode} dihapus`),
      }));
      showToast(`Struktur gaji "${target.nama}" dihapus.`);
      return { ok: true };
    },
    [data.salaryStructures, persist, showToast]
  );

  const assignEmployeesToStructure = useCallback(
    (structureId: string, employeeIds: string[]): { ok: boolean; error?: string; count?: number } => {
      const target = (data.salaryStructures || []).find((s) => s.id === structureId);
      if (!target) return { ok: false, error: "Struktur gaji tidak ditemukan." };
      const selectedSet = new Set(employeeIds);

      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) => {
          if (selectedSet.has(e.id)) {
            // Jika struktur adalah default perusahaan karyawan tsb, cukup kosongkan override agar ikut default,
            // atau set eksplisit jika struktur non-default / perusahaan lain
            const nextId =
              target.isDefaultForLocation && e.lokasiId === target.lokasiId ? undefined : target.id;
            return { ...e, salaryStructureId: nextId };
          }
          // Jika sebelumnya karyawan ini dipasangkan ke struktur ini lalu dicabut ceklisnya, kembalikan ke default perusahaan
          if (e.salaryStructureId === target.id) {
            return { ...e, salaryStructureId: undefined };
          }
          return e;
        }),
        auditLogs: withAudit(
          prev,
          "Struktur Gaji",
          "Atur Karyawan Struktur",
          target.nama,
          `${selectedSet.size} karyawan ditetapkan pada struktur ini`
        ),
      }));
      showToast(`Penetapan karyawan untuk "${target.nama}" diperbarui (${selectedSet.size} orang).`);
      return { ok: true, count: selectedSet.size };
    },
    [data.salaryStructures, persist, showToast]
  );

  // --- PERIODE PENGGAJIAN ---
  const savePayrollPeriod = useCallback(
    (input: Omit<PayrollPeriod, "id"> & { id?: string }): { ok: boolean; error?: string } => {
      const cleanName = input.nama.trim();
      const cleanKode = input.kode.trim().toUpperCase();
      if (!cleanName || !cleanKode) {
        return { ok: false, error: "Kode dan nama periode penggajian wajib diisi." };
      }
      if (!input.startDate || !input.endDate || input.endDate < input.startDate) {
        return { ok: false, error: "Rentang tanggal cut-off tidak valid." };
      }
      const existing = data.payrollPeriods || [];
      const isEdit = Boolean(input.id && existing.some((p) => p.id === input.id));
      const item: PayrollPeriod = {
        ...input,
        id: input.id || "per-" + Date.now(),
        kode: cleanKode,
        nama: cleanName,
        lokasiId: input.lokasiId || "",
        catatan: (input.catatan || "").trim(),
      };
      persist((prev) => {
        const list = prev.payrollPeriods || [];
        return {
          ...prev,
          payrollPeriods: isEdit
            ? list.map((p) => (p.id === item.id ? item : p))
            : [item, ...list],
          auditLogs: withAudit(
            prev,
            "Payroll",
            isEdit ? "Ubah Periode Penggajian" : "Buat Periode Penggajian",
            item.nama,
            `Cut-off ${item.startDate} s/d ${item.endDate} • Bayar ${item.payDate}`
          ),
        };
      });
      showToast(`Periode penggajian "${item.nama}" disimpan.`);
      return { ok: true };
    },
    [data.payrollPeriods, persist, showToast]
  );

  const deletePayrollPeriod = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const list = data.payrollPeriods || [];
      if (list.length <= 1) {
        return { ok: false, error: "Minimal harus ada 1 periode penggajian." };
      }
      const target = list.find((p) => p.id === id);
      if (!target) return { ok: false, error: "Periode tidak ditemukan." };
      if (target.status === "Terkunci" || target.status === "Dibayar") {
        return { ok: false, error: "Periode yang sudah Terkunci atau Dibayar tidak dapat dihapus." };
      }
      persist((prev) => {
        const nextList = (prev.payrollPeriods || []).filter((p) => p.id !== id);
        return {
          ...prev,
          payrollPeriods: nextList,
          activePayrollPeriodId:
            prev.activePayrollPeriodId === id ? nextList[0]?.id : prev.activePayrollPeriodId,
          auditLogs: withAudit(prev, "Payroll", "Hapus Periode Penggajian", target.nama, `Kode ${target.kode}`),
        };
      });
      showToast(`Periode "${target.nama}" dihapus.`);
      return { ok: true };
    },
    [data.payrollPeriods, persist, showToast]
  );

  const setActivePayrollPeriod = useCallback(
    (id: string) => {
      const target = (data.payrollPeriods || []).find((p) => p.id === id);
      if (!target) return;
      const isLocked = target.status === "Terkunci" || target.status === "Dibayar";
      persist((prev) => ({
        ...prev,
        activePayrollPeriodId: id,
        settings: {
          ...prev.settings,
          payrollLocked: isLocked,
          payrollLockedBy: isLocked ? target.lockedBy || prev.session?.name || "Admin" : "",
          payrollLockedAt: isLocked ? target.lockedAt || "" : "",
        },
      }));
      showToast(`Periode aktif diubah ke "${target.nama}".`);
    },
    [data.payrollPeriods, persist, showToast]
  );

  const updatePayrollPeriodStatus = useCallback(
    (id: string, status: PayrollPeriodStatus): { ok: boolean; error?: string } => {
      const target = (data.payrollPeriods || []).find((p) => p.id === id);
      if (!target) return { ok: false, error: "Periode tidak ditemukan." };
      const ts = makeTimestamp();
      persist((prev) => {
        const actor = prev.session?.name || "Finance";
        const isLocked = status === "Terkunci" || status === "Dibayar";
        const isCurrentActive =
          (prev.activePayrollPeriodId || prev.payrollPeriods?.[0]?.id || `per-${CURRENT_PERIOD}-all`) === id;
        return {
          ...prev,
          payrollPeriods: (prev.payrollPeriods || []).map((p) =>
            p.id === id
              ? {
                  ...p,
                  status,
                  lockedBy: isLocked ? p.lockedBy || actor : undefined,
                  lockedAt: isLocked ? p.lockedAt || ts : undefined,
                  paidAt: status === "Dibayar" ? ts : p.paidAt,
                }
              : p
          ),
          settings: isCurrentActive
            ? {
                ...prev.settings,
                payrollLocked: isLocked,
                payrollLockedBy: isLocked ? actor : "",
                payrollLockedAt: isLocked ? ts : "",
              }
            : prev.settings,
          auditLogs: withAudit(
            prev,
            "Payroll",
            `Ubah Status Periode -> ${status}`,
            target.nama,
            `Cut-off ${target.startDate} s/d ${target.endDate}`
          ),
        };
      });
      showToast(`Status periode "${target.nama}" diubah ke ${status}.`);
      return { ok: true };
    },
    [data.payrollPeriods, persist, showToast]
  );

  const recordBackupDownloaded = useCallback(
    (filename: string, detail?: string) => {
      const ts = makeTimestamp();
      persist((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          lastBackupAt: ts,
          lastBackupFile: filename,
        },
        auditLogs: withAudit(
          prev,
          "Sistem",
          "Backup Data ZIP",
          filename,
          detail || "Unduh paket backup ZIP lengkap"
        ),
      }));
    },
    [persist]
  );

  const restoreAppData = useCallback(
    (
      restoredState: AppDataState,
      metaInfo?: { filename?: string; exportedAt?: string; companyName?: string }
    ): { ok: boolean; error?: string } => {
      if (data.session?.role !== "super_admin") {
        return { ok: false, error: "Hanya Admin Perusahaan yang berhak melakukan Restore data." };
      }
      if (!restoredState || !Array.isArray(restoredState.employees) || !Array.isArray(restoredState.locations)) {
        return { ok: false, error: "Struktur data di dalam file backup tidak valid." };
      }

      const seedFallback = createSeedData();
      const normalizedLocations = restoredState.locations.map((loc) => ({
        ...loc,
        uccConfig: loc.uccConfig
          ? resolveLocationUccConfig(loc)
          : createPresetUccConfig(loc, "simple_mandays"),
      }));
      const normalizedWorkRules =
        Array.isArray(restoredState.workRules) && restoredState.workRules.length > 0
          ? restoredState.workRules
          : seedFallback.workRules;
      const normalizedShifts =
        Array.isArray(restoredState.shifts) && restoredState.shifts.length > 0
          ? restoredState.shifts
          : seedFallback.shifts;
      const normalizedComponents =
        Array.isArray(restoredState.salaryComponents) && restoredState.salaryComponents.length > 0
          ? restoredState.salaryComponents
          : DEFAULT_SALARY_COMPONENTS.map((c) => ({ ...c }));
      const normalizedStructures =
        Array.isArray(restoredState.salaryStructures) && restoredState.salaryStructures.length > 0
          ? restoredState.salaryStructures
          : createDefaultSalaryStructures(normalizedLocations, normalizedWorkRules);
      const normalizedPeriods =
        Array.isArray(restoredState.payrollPeriods) && restoredState.payrollPeriods.length > 0
          ? restoredState.payrollPeriods
          : createDefaultPayrollPeriods(CURRENT_PERIOD);
      const activePeriodId =
        restoredState.activePayrollPeriodId &&
        normalizedPeriods.some((p) => p.id === restoredState.activePayrollPeriodId)
          ? restoredState.activePayrollPeriodId
          : normalizedPeriods[0]?.id || `per-${CURRENT_PERIOD}-all`;

      const rawRestoredStaff =
        Array.isArray(restoredState.staffAccounts) && restoredState.staffAccounts.length > 0
          ? restoredState.staffAccounts
          : createDefaultStaffAccounts();
      const restoredEmpById = new Map(restoredState.employees.map((e) => [e.id, e]));
      const legacyStaffNikMap: Record<string, string> = {
        admin: "3204990101850000",
        hrd: "3204990105940001",
        korlap: "3204990208910002",
        keuangan: "3204990311930003",
      };
      const restoredUsedNiks = new Set<string>([
        ...restoredState.employees.map((e) => e.nik).filter((n) => /^\d{16}$/.test(n)),
        ...rawRestoredStaff.map((a) => a.username).filter((u) => /^\d{16}$/.test(u)),
      ]);
      let restoredFallbackSeq = 1;
      const normalizedStaffAccounts = rawRestoredStaff.map((acc) => {
        if (/^\d{16}$/.test(acc.username)) return acc;
        const linkedNik = acc.linkedEmployeeId ? restoredEmpById.get(acc.linkedEmployeeId)?.nik : undefined;
        if (linkedNik && /^\d{16}$/.test(linkedNik)) {
          restoredUsedNiks.add(linkedNik);
          return { ...acc, username: linkedNik };
        }
        const mapped = legacyStaffNikMap[acc.username.toLowerCase()];
        if (mapped && !restoredUsedNiks.has(mapped)) {
          restoredUsedNiks.add(mapped);
          return { ...acc, username: mapped };
        }
        let generated = `320499990000${String(restoredFallbackSeq).padStart(4, "0")}`;
        while (restoredUsedNiks.has(generated)) {
          restoredFallbackSeq += 1;
          generated = `320499990000${String(restoredFallbackSeq).padStart(4, "0")}`;
        }
        restoredUsedNiks.add(generated);
        return { ...acc, username: generated };
      });

      persist((prev) => {
        const currentSession = prev.session;
        const mergedBase: AppDataState = {
          ...seedFallback,
          ...restoredState,
          session: currentSession,
          locations: normalizedLocations,
          shifts: normalizedShifts,
          workRules: normalizedWorkRules,
          shiftSchedules: Array.isArray(restoredState.shiftSchedules) ? restoredState.shiftSchedules : [],
          salaryComponents: normalizedComponents,
          salaryStructures: normalizedStructures,
          payrollPeriods: normalizedPeriods,
          activePayrollPeriodId: activePeriodId,
          banks: Array.isArray(restoredState.banks) && restoredState.banks.length > 0 ? restoredState.banks : seedFallback.banks,
          employees: restoredState.employees,
          staffAccounts: normalizedStaffAccounts,
          attendance: Array.isArray(restoredState.attendance) ? restoredState.attendance : [],
          corrections: Array.isArray(restoredState.corrections) ? restoredState.corrections : [],
          leaveRequests: Array.isArray(restoredState.leaveRequests) ? restoredState.leaveRequests : [],
          loans: Array.isArray(restoredState.loans) ? restoredState.loans : [],
          deductions: Array.isArray(restoredState.deductions) ? restoredState.deductions : [],
          mitraAccounts: Array.isArray(restoredState.mitraAccounts) ? restoredState.mitraAccounts : [],
          uccRecords: Array.isArray(restoredState.uccRecords) ? restoredState.uccRecords : [],
          settings: {
            ...seedFallback.settings,
            ...(restoredState.settings || {}),
          },
          auditLogs: Array.isArray(restoredState.auditLogs) ? restoredState.auditLogs : [],
        };

        return {
          ...mergedBase,
          auditLogs: withAudit(
            mergedBase,
            "Sistem",
            "Restore Data Backup",
            metaInfo?.filename || "File Backup ZIP",
            `Data dipulihkan dari arsip ${metaInfo?.exportedAt || "manual"} (${mergedBase.employees.length} karyawan, ${mergedBase.attendance.length} absensi)`
          ),
        };
      });

      setSlipEmpId(null);
      showToast("Data aplikasi berhasil dipulihkan dari file Backup ZIP.");
      return { ok: true };
    },
    [data.session?.role, persist, showToast]
  );

  // --- MANAJEMEN AKUN STAFF INTERNAL & ROLE ---
  const saveStaffAccount = useCallback(
    (input: {
      id?: string;
      username: string;
      password: string;
      nama: string;
      jabatan: string;
      noHp?: string;
      role: StaffRoleTemplate;
      customPermissions?: AppModulePermission[];
      lokasiIds?: string[];
      active: boolean;
      includeInAttendancePayroll: boolean;
      linkedEmployeeId?: string;
      attendanceLokasiId?: string;
      defaultShiftId?: string;
      attendanceGpsMode?: AttendanceGpsMode;
      allowedAttendanceLokasiIds?: string[];
      staffSalaryPackage?: StaffSalaryPackage;
      nik?: string;
      bank?: string;
      noRek?: string;
    }): { ok: boolean; error?: string } => {
      const cleanUser = input.username.replace(/\D/g, "");
      const cleanName = input.nama.trim();
      const cleanJabatan = input.jabatan.trim();
      const cleanPw = input.password.trim();

      if (!cleanName || !cleanUser || !cleanJabatan) {
        return { ok: false, error: "Nama lengkap, jabatan, dan NIK login wajib diisi." };
      }
      if (!/^\d{16}$/.test(cleanUser)) {
        return { ok: false, error: "NIK login Staff Internal wajib tepat 16 digit angka." };
      }
      if (cleanPw.length < 4) {
        return { ok: false, error: "Password login minimal 4 karakter." };
      }

      // Paket gaji opsional di menu Hak Akses & Role (kini terpusat di Payroll -> Gaji Staff Internal).
      // Jika tetap dikirim, validasi eksplisit tetap dijalankan.
      let sanitizedPackage: StaffSalaryPackage | undefined;
      if (input.includeInAttendancePayroll && input.staffSalaryPackage) {
        const pkg = input.staffSalaryPackage;
        const baseSal = Math.round(Number(pkg?.monthlyBaseSalary) || 0);
        if (baseSal <= 0) {
          return {
            ok: false,
            error: "Gaji Pokok Bulanan wajib diisi (> Rp 0) secara eksplisit agar tidak ambigu.",
          };
        }
        const allowOt = Boolean(pkg?.allowOvertime);
        const otRate = allowOt ? Math.round(Number(pkg?.overtimeHourlyRate) || 0) : 0;
        if (allowOt && otRate <= 0) {
          return {
            ok: false,
            error: "Tarif Lembur per Jam wajib diisi (> Rp 0) jika aturan lembur dipilih Dibayar.",
          };
        }
        const cleanAllowances = (pkg?.allowances || [])
          .map((a, idx) => ({
            id: a.id || `alw-${Date.now()}-${idx}`,
            nama: (a.nama || "").trim(),
            nominal: Math.max(0, Math.round(Number(a.nominal) || 0)),
          }))
          .filter((a) => a.nama.length > 0 && a.nominal > 0);

        sanitizedPackage = {
          monthlyBaseSalary: baseSal,
          allowances: cleanAllowances,
          allowOvertime: allowOt,
          overtimeHourlyRate: otRate,
          enrollBpjs: pkg?.enrollBpjs !== false,
        };
      }

      const currentStaff =
        data.staffAccounts && data.staffAccounts.length > 0
          ? data.staffAccounts
          : createDefaultStaffAccounts();
      const existing = input.id ? currentStaff.find((s) => s.id === input.id) : undefined;

      // Cari karyawan eksisting jika ditautkan langsung dari master Karyawan (atau NIK sama milik Staff Internal yang belum tertaut)
      const targetExistingEmpId =
        existing?.linkedEmployeeId ||
        input.linkedEmployeeId ||
        data.employees.find(
          (e) =>
            e.nik.trim() === cleanUser &&
            e.isInternalStaff &&
            (!e.staffAccountId || e.staffAccountId === existing?.id)
        )?.id;

      const dupStaff = currentStaff.some(
        (s) => s.username.toLowerCase() === cleanUser && s.id !== existing?.id
      );
      const dupMitra = (data.mitraAccounts || []).some(
        (m) => m.username.toLowerCase() === cleanUser
      );
      const dupEmp = data.employees.some(
        (e) => e.nik.trim() === cleanUser && e.id !== targetExistingEmpId
      );
      if (dupStaff || dupMitra || dupEmp) {
        return { ok: false, error: `NIK "${cleanUser}" sudah digunakan akun/karyawan lain.` };
      }

      if (existing && !input.active && existing.id === data.session?.id) {
        return { ok: false, error: "Tidak dapat menonaktifkan akun Anda sendiri yang sedang login." };
      }

      const staffId = existing?.id || `u-staff-${Date.now()}`;
      const cleanedLocIds =
        input.lokasiIds && input.lokasiIds.length > 0
          ? Array.from(new Set(input.lokasiIds))
          : undefined;
      const cleanedCustomPerms =
        input.customPermissions && input.customPermissions.length > 0
          ? Array.from(new Set(input.customPermissions))
          : undefined;

      persist((prev) => {
        const list =
          prev.staffAccounts && prev.staffAccounts.length > 0
            ? prev.staffAccounts
            : createDefaultStaffAccounts();
        const prevStaff = list.find((s) => s.id === staffId);
        let nextEmployees = [...prev.employees];
        let linkedEmployeeId = prevStaff?.linkedEmployeeId || targetExistingEmpId;

        if (input.includeInAttendancePayroll) {
          const hqLoc =
            prev.locations.find((l) => l.id === "loc-hq") ||
            prev.locations.find((l) => l.unitType === "internal") ||
            prev.locations[0];
          const targetLocId = input.attendanceLokasiId || cleanedLocIds?.[0] || hqLoc?.id || "loc-hq";
          const gpsMode: AttendanceGpsMode = input.attendanceGpsMode || "locked";
          const allowedLocs =
            gpsMode === "multi"
              ? Array.from(new Set([targetLocId, ...(input.allowedAttendanceLokasiIds || [])]))
              : undefined;
          const fallbackShiftId =
            prev.shifts.find((s) => s.id === "shf-pagi-8")?.id || prev.shifts[0]?.id || "shf-pagi-8";

          const existingEmpIdx = linkedEmployeeId
            ? nextEmployees.findIndex((e) => e.id === linkedEmployeeId)
            : -1;

          if (existingEmpIdx >= 0) {
            const curEmp = nextEmployees[existingEmpIdx];
            nextEmployees[existingEmpIdx] = {
              ...curEmp,
              nama: cleanName,
              jabatan: cleanJabatan,
              noHp: input.noHp?.trim() || curEmp.noHp,
              lokasiId: targetLocId,
              defaultShiftId: input.defaultShiftId || curEmp.defaultShiftId || fallbackShiftId,
              bank: input.bank?.trim() || curEmp.bank,
              noRek: input.noRek?.trim() || curEmp.noRek,
              nik: cleanUser,
              status: input.active ? "Aktif" : "Nonaktif",
              isInternalStaff: true,
              staffAccountId: staffId,
              attendanceGpsMode: gpsMode,
              allowedAttendanceLokasiIds: allowedLocs,
              salaryStructureId: undefined,
              staffSalaryPackage: sanitizedPackage ?? curEmp.staffSalaryPackage,
            };
          } else {
            const newEmpId = `emp-staff-${Date.now()}`;
            const generatedNik = cleanUser;
            const newEmp: Employee = {
              id: newEmpId,
              nik: generatedNik,
              noKk: generatedNik,
              nama: cleanName,
              jabatan: cleanJabatan,
              tempatLahir: "-",
              tglLahir: "1995-01-01",
              alamat: "-",
              pendidikan: "S1",
              ibuKandung: "-",
              lokasiId: targetLocId,
              bank: input.bank?.trim() || prev.banks[0] || "BCA",
              noRek: input.noRek?.trim() || "-",
              noHp: input.noHp?.trim() || "-",
              tglJoin: TODAY_DATE,
              status: input.active ? "Aktif" : "Nonaktif",
              password: cleanPw,
              workRuleId: "wr-8h-block",
              defaultShiftId: input.defaultShiftId || fallbackShiftId,
              salaryStructureId: undefined,
              staffSalaryPackage: sanitizedPackage,
              isInternalStaff: true,
              staffAccountId: staffId,
              attendanceGpsMode: gpsMode,
              allowedAttendanceLokasiIds: allowedLocs,
            };
            nextEmployees = [newEmp, ...nextEmployees];
            linkedEmployeeId = newEmpId;
          }
        } else if (prevStaff?.linkedEmployeeId) {
          // Putus tautan dari absensi & payroll aktif tanpa menghapus riwayat historis
          nextEmployees = nextEmployees.map((e) =>
            e.id === prevStaff.linkedEmployeeId ? { ...e, staffAccountId: undefined } : e
          );
          linkedEmployeeId = undefined;
        } else {
          linkedEmployeeId = undefined;
        }

        const nextStaffObj: StaffAccount = {
          id: staffId,
          username: cleanUser,
          password: cleanPw,
          nama: cleanName,
          jabatan: cleanJabatan,
          noHp: input.noHp?.trim() || undefined,
          role: input.role,
          customPermissions: cleanedCustomPerms,
          lokasiIds: cleanedLocIds,
          active: input.active,
          linkedEmployeeId,
          photo: prevStaff?.photo,
          isSystemDefault: prevStaff?.isSystemDefault,
        };

        const nextStaffList = prevStaff
          ? list.map((s) => (s.id === staffId ? nextStaffObj : s))
          : [...list, nextStaffObj];

        // Sinkronkan password override agar login selalu konsisten
        const nextPasswords = { ...(prev.settings.accountPasswords || {}) };
        nextPasswords[staffId] = cleanPw;

        // Sinkronkan sesi aktif jika admin sedang mengedit akunnya sendiri
        let nextSession = prev.session;
        if (prev.session && prev.session.id === staffId) {
          const mode = prev.settings.businessMode || "hybrid";
          nextSession = {
            ...prev.session,
            username: cleanUser,
            name: cleanName,
            jabatan: cleanJabatan,
            role: input.role,
            roleLabel: getStaffRoleMeta(input.role, mode).label,
            scopeLabel: formatStaffScopeLabel(cleanedLocIds, prev.locations, input.role),
            lokasiIds: cleanedLocIds,
            lokasiId: cleanedLocIds?.[0],
            karyawanId: linkedEmployeeId,
            permissions: cleanedCustomPerms,
          };
        }

        const mode = prev.settings.businessMode || "hybrid";
        return {
          ...prev,
          session: nextSession,
          staffAccounts: nextStaffList,
          employees: nextEmployees,
          settings: {
            ...prev.settings,
            accountPasswords: nextPasswords,
          },
          auditLogs: withAudit(
            prev,
            "Staff Internal",
            prevStaff ? "Perbarui Akses Role Staff" : "Tambah Akses Role Staff",
            `${cleanName} (NIK ${cleanUser})`,
            `Jabatan: ${cleanJabatan} • Role: ${getStaffRoleMeta(input.role, mode).label} • ${linkedEmployeeId ? "Tertaut Absensi & Payroll" : "Pengelola Saja"}`
          ),
        };
      });

      showToast(existing ? `Hak akses & role ${cleanName} diperbarui.` : `Akses role ${cleanName} berhasil dibuat.`);
      return { ok: true };
    },
    [data.employees, data.mitraAccounts, data.session?.id, data.staffAccounts, persist, showToast]
  );

  const updateStaffSalaryPackage = useCallback(
    (empId: string, pkg: StaffSalaryPackage): { ok: boolean; error?: string } => {
      const target = data.employees.find((e) => e.id === empId);
      if (!target) {
        return { ok: false, error: "Data Staff Internal tidak ditemukan." };
      }
      const baseSal = Math.round(Number(pkg.monthlyBaseSalary) || 0);
      if (baseSal <= 0) {
        return {
          ok: false,
          error: "Gaji Pokok Bulanan wajib diisi (> Rp 0) secara eksplisit agar tidak ambigu.",
        };
      }
      const allowOt = Boolean(pkg.allowOvertime);
      const otRate = allowOt ? Math.round(Number(pkg.overtimeHourlyRate) || 0) : 0;
      if (allowOt && otRate <= 0) {
        return {
          ok: false,
          error: "Tarif Lembur per Jam wajib diisi (> Rp 0) jika aturan lembur dipilih Dibayar.",
        };
      }
      const cleanAllowances = (pkg.allowances || [])
        .map((a, idx) => ({
          id: a.id || `alw-${Date.now()}-${idx}`,
          nama: (a.nama || "").trim(),
          nominal: Math.max(0, Math.round(Number(a.nominal) || 0)),
        }))
        .filter((a) => a.nama.length > 0 && a.nominal > 0);

      const sanitized: StaffSalaryPackage = {
        monthlyBaseSalary: baseSal,
        allowances: cleanAllowances,
        allowOvertime: allowOt,
        overtimeHourlyRate: otRate,
        enrollBpjs: pkg.enrollBpjs !== false,
      };

      const totalAllow = cleanAllowances.reduce((s, a) => s + a.nominal, 0);
      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) =>
          e.id === empId
            ? {
                ...e,
                isInternalStaff: true,
                salaryStructureId: undefined,
                staffSalaryPackage: sanitized,
              }
            : e
        ),
        auditLogs: withAudit(
          prev,
          "Payroll",
          "Perbarui Paket Gaji Staff",
          `${target.nama} (${target.nik})`,
          `Pokok ${fmtRp(baseSal)}${totalAllow > 0 ? ` + Tunj. ${fmtRp(totalAllow)}` : ""} • ${allowOt ? `Lembur ${fmtRp(otRate)}/j` : "All-in"} • ${sanitized.enrollBpjs ? "BPJS Kantor" : "Non-BPJS"}`
        ),
      }));
      showToast(`Paket gaji ${target.nama} berhasil diperbarui.`);
      return { ok: true };
    },
    [data.employees, persist, showToast]
  );

  const bulkUpdateStaffSalaryPackages = useCallback(
    (
      empIds: string[],
      patch: {
        monthlyBaseSalary?: number;
        allowanceMode?: "keep" | "add" | "replace";
        allowances?: StaffCustomAllowance[];
        overtime?: { allowOvertime: boolean; overtimeHourlyRate: number };
        enrollBpjs?: boolean;
      }
    ): { ok: boolean; error?: string; count?: number } => {
      const idSet = new Set(empIds);
      const targets = data.employees.filter((e) => idSet.has(e.id) && e.isInternalStaff);
      if (targets.length === 0) {
        return { ok: false, error: "Pilih minimal 1 Staff Internal terlebih dahulu." };
      }

      const hasBase = patch.monthlyBaseSalary !== undefined;
      const baseNum = hasBase ? Math.round(Number(patch.monthlyBaseSalary) || 0) : 0;
      if (hasBase && baseNum <= 0) {
        return { ok: false, error: "Gaji Pokok Bulanan wajib lebih dari Rp 0." };
      }

      if (patch.overtime?.allowOvertime) {
        const otRate = Math.round(Number(patch.overtime.overtimeHourlyRate) || 0);
        if (otRate <= 0) {
          return { ok: false, error: "Tarif Lembur per Jam wajib lebih dari Rp 0 jika dipilih Dibayar." };
        }
      }

      const allowanceMode = patch.allowanceMode || "keep";
      const cleanAllowances = (patch.allowances || [])
        .map((a, idx) => ({
          id: a.id || `alw-bulk-${Date.now()}-${idx}`,
          nama: (a.nama || "").trim(),
          nominal: Math.max(0, Math.round(Number(a.nominal) || 0)),
        }))
        .filter((a) => a.nama.length > 0 && a.nominal > 0);

      if (allowanceMode === "add" && cleanAllowances.length === 0) {
        return { ok: false, error: "Isi minimal 1 item tunjangan (> Rp 0) untuk ditambahkan." };
      }

      const changes: string[] = [];
      if (hasBase) changes.push(`Gaji Pokok ${fmtRp(baseNum)}`);
      if (allowanceMode === "add") changes.push(`+${cleanAllowances.length} Tunjangan`);
      if (allowanceMode === "replace") changes.push(`Tunjangan (${cleanAllowances.length} item)`);
      if (patch.overtime) {
        changes.push(
          patch.overtime.allowOvertime
            ? `Lembur ${fmtRp(Math.round(patch.overtime.overtimeHourlyRate))}/j`
            : "Lembur All-in"
        );
      }
      if (patch.enrollBpjs !== undefined) {
        changes.push(patch.enrollBpjs ? "Ikut BPJS" : "Non-BPJS");
      }

      if (changes.length === 0) {
        return { ok: false, error: "Centang minimal satu aturan paket yang ingin ditetapkan." };
      }

      persist((prev) => ({
        ...prev,
        employees: prev.employees.map((e) => {
          if (!idSet.has(e.id) || !e.isInternalStaff) return e;
          const prevPkg = e.staffSalaryPackage;
          const nextBase = hasBase ? baseNum : prevPkg?.monthlyBaseSalary || 0;
          let nextAllowances: StaffCustomAllowance[] = prevPkg?.allowances
            ? prevPkg.allowances.map((a) => ({ ...a }))
            : [];
          if (allowanceMode === "replace") {
            nextAllowances = cleanAllowances.map((a, idx) => ({
              ...a,
              id: `alw-${e.id}-${Date.now()}-${idx}`,
            }));
          } else if (allowanceMode === "add") {
            for (const incoming of cleanAllowances) {
              const idx = nextAllowances.findIndex(
                (x) => x.nama.trim().toLowerCase() === incoming.nama.toLowerCase()
              );
              if (idx >= 0) {
                nextAllowances[idx] = { ...nextAllowances[idx], nominal: incoming.nominal };
              } else {
                nextAllowances.push({
                  id: `alw-${e.id}-${Date.now()}-${nextAllowances.length}`,
                  nama: incoming.nama,
                  nominal: incoming.nominal,
                });
              }
            }
          }
          const nextAllowOt = patch.overtime
            ? patch.overtime.allowOvertime
            : prevPkg?.allowOvertime ?? false;
          const nextOtRate = patch.overtime
            ? patch.overtime.allowOvertime
              ? Math.round(Number(patch.overtime.overtimeHourlyRate) || 0)
              : 0
            : prevPkg?.overtimeHourlyRate || 0;
          const nextEnrollBpjs =
            patch.enrollBpjs !== undefined ? patch.enrollBpjs : prevPkg?.enrollBpjs ?? true;

          return {
            ...e,
            isInternalStaff: true,
            salaryStructureId: undefined,
            staffSalaryPackage: {
              monthlyBaseSalary: nextBase,
              allowances: nextAllowances,
              allowOvertime: nextAllowOt,
              overtimeHourlyRate: nextOtRate,
              enrollBpjs: nextEnrollBpjs,
            },
          };
        }),
        auditLogs: withAudit(
          prev,
          "Payroll",
          "Atur Massal Paket Gaji Staff",
          `${targets.length} staff internal`,
          changes.join(" • ")
        ),
      }));

      showToast(`Paket gaji ${targets.length} staff internal berhasil diperbarui sekaligus.`);
      return { ok: true, count: targets.length };
    },
    [data.employees, persist, showToast]
  );

  const importStaffAccountsFromExcel = useCallback(
    (
      rows: StaffExcelImportRow[],
      options?: { mode?: "cepat" | "lengkap" }
    ): { added: number; skipped: number; errors: string[] } => {
      const mode = options?.mode || "cepat";
      const isFull = mode === "lengkap";
      const errors: string[] = [];
      let skipped = 0;

      const currentStaff =
        data.staffAccounts && data.staffAccounts.length > 0
          ? data.staffAccounts
          : createDefaultStaffAccounts();
      const seenUsernames = new Set<string>([
        ...currentStaff.map((s) => s.username.toLowerCase()),
        ...(data.mitraAccounts || []).map((m) => m.username.toLowerCase()),
      ]);
      const seenNiks = new Set<string>(data.employees.map((e) => e.nik.trim()));

      const hqLoc =
        data.locations.find((l) => l.id === "loc-hq") ||
        data.locations.find((l) => l.unitType === "internal") ||
        data.locations[0];
      const defaultShiftId =
        data.shifts.find((s) => s.id === "shf-pagi-8")?.id || data.shifts[0]?.id || "shf-pagi-8";

      const matchLocationByToken = (token: string): LocationItem | undefined => {
        const needle = token.trim().toLowerCase();
        if (!needle) return undefined;
        return data.locations.find(
          (l) =>
            l.id.toLowerCase() === needle ||
            l.kode.toLowerCase() === needle ||
            l.nama.toLowerCase() === needle ||
            l.nama.toLowerCase().includes(needle)
        );
      };

      const resolveRoleToken = (raw?: string): StaffRoleTemplate | null => {
        const s = (raw || "").trim().toLowerCase();
        if (!s) return "hr_admin";
        if (["super_admin", "superadmin", "super admin", "admin", "admin perusahaan", "owner", "direktur"].includes(s)) {
          return "super_admin";
        }
        if (["hr_admin", "hradmin", "hr admin", "hr", "hrd", "staff hr", "admin hr", "hr & operasional"].includes(s)) {
          return "hr_admin";
        }
        if (["korlap", "koordinator", "koordinator lapangan", "supervisor", "spv", "supervisor / korlap"].includes(s)) {
          return "korlap";
        }
        if (["finance", "keuangan", "finance & billing", "akunting", "accounting", "kasir"].includes(s)) {
          return "finance";
        }
        return null;
      };

      const resolveGpsToken = (raw?: string): AttendanceGpsMode | null => {
        const s = (raw || "").trim().toLowerCase();
        if (!s) return "locked";
        if (["locked", "kunci", "tetap", "1 lokasi", "kantor", "terkunci"].includes(s)) return "locked";
        if (["multi", "multi lokasi", "beberapa lokasi", "multilokasi"].includes(s)) return "multi";
        if (["mobile", "bebas", "lapangan", "keliling", "fleksibel"].includes(s)) return "mobile";
        return null;
      };

      const newStaffList: StaffAccount[] = [];
      const newEmployees: Employee[] = [];
      const newPasswordMap: Record<string, string> = {};
      const baseTs = Date.now();

      rows.forEach((raw, idx) => {
        const lineNo = idx + 2;
        const nama = (raw.nama || "").trim();
        const jabatan = (raw.jabatan || "").trim();
        const rawLoginNik = (raw.username || raw.nik || "").replace(/\D/g, "");
        const username = rawLoginNik;
        const password = (raw.password || "").trim();
        const noHp = (raw.noHp || "").replace(/\D/g, "");

        if (!nama) {
          errors.push(`Baris ${lineNo}: Nama lengkap wajib diisi.`);
          skipped += 1;
          return;
        }
        if (!jabatan) {
          errors.push(`Baris ${lineNo} (${nama}): Jabatan wajib diisi.`);
          skipped += 1;
          return;
        }
        if (!/^\d{16}$/.test(username)) {
          errors.push(`Baris ${lineNo} (${nama}): NIK login wajib tepat 16 digit angka.`);
          skipped += 1;
          return;
        }
        if (seenUsernames.has(username) || seenNiks.has(username)) {
          errors.push(`Baris ${lineNo} (${nama}): NIK "${username}" sudah digunakan / duplikat.`);
          skipped += 1;
          return;
        }
        if (password.length < 4) {
          errors.push(`Baris ${lineNo} (${nama}): Password login minimal 4 karakter.`);
          skipped += 1;
          return;
        }

        const role = resolveRoleToken(raw.role);
        if (!role) {
          errors.push(
            `Baris ${lineNo} (${nama}): Role "${raw.role}" tidak dikenal (gunakan: super_admin, hr_admin, korlap, atau finance).`
          );
          skipped += 1;
          return;
        }

        // Cakupan lokasi (opsional, dipisah ; atau ,)
        let lokasiIds: string[] | undefined;
        if (raw.cakupanLokasi && raw.cakupanLokasi.trim()) {
          const cleanScope = raw.cakupanLokasi.trim().toLowerCase();
          if (!["semua", "all", "semua lokasi", "-"].includes(cleanScope)) {
            const tokens = raw.cakupanLokasi
              .split(/[;|,]/)
              .map((t) => t.trim())
              .filter(Boolean);
            const matchedIds: string[] = [];
            for (const tk of tokens) {
              const found = matchLocationByToken(tk);
              if (!found) {
                errors.push(`Baris ${lineNo} (${nama}): Cakupan lokasi "${tk}" tidak ditemukan.`);
                skipped += 1;
                return;
              }
              matchedIds.push(found.id);
            }
            if (matchedIds.length > 0) lokasiIds = Array.from(new Set(matchedIds));
          }
        }

        const active = parseExcelBoolean(raw.aktif, true);
        const gajiPokok = parseExcelCurrency(raw.gajiPokokBulanan);
        const includeInAttendancePayroll =
          raw.ikutAbsensiPayroll && raw.ikutAbsensiPayroll.trim()
            ? parseExcelBoolean(raw.ikutAbsensiPayroll, true)
            : true;

        const staffId = `u-staff-xlsx-${baseTs}-${idx}`;
        let linkedEmployeeId: string | undefined;

        if (includeInAttendancePayroll) {
          if (gajiPokok <= 0) {
            errors.push(
              `Baris ${lineNo} (${nama}): Gaji Pokok Bulanan wajib > Rp 0 jika ikut absensi & payroll.`
            );
            skipped += 1;
            return;
          }

          let attendanceLokasiId = lokasiIds?.[0] || hqLoc?.id || "loc-hq";
          if (raw.lokasiAbsen && raw.lokasiAbsen.trim()) {
            const matchedAbsLoc = matchLocationByToken(raw.lokasiAbsen);
            if (!matchedAbsLoc) {
              errors.push(`Baris ${lineNo} (${nama}): Lokasi Absen "${raw.lokasiAbsen}" tidak ditemukan.`);
              skipped += 1;
              return;
            }
            attendanceLokasiId = matchedAbsLoc.id;
          }

          const gpsMode = resolveGpsToken(raw.modeGps);
          if (!gpsMode) {
            errors.push(
              `Baris ${lineNo} (${nama}): Mode GPS "${raw.modeGps}" tidak dikenal (gunakan: locked, multi, atau mobile).`
            );
            skipped += 1;
            return;
          }

          let allowedAttendanceLokasiIds: string[] | undefined;
          if (gpsMode === "multi") {
            const extraIds: string[] = [attendanceLokasiId];
            if (raw.lokasiAbsenTambahan && raw.lokasiAbsenTambahan.trim()) {
              const tokens = raw.lokasiAbsenTambahan
                .split(/[;|,]/)
                .map((t) => t.trim())
                .filter(Boolean);
              for (const tk of tokens) {
                const found = matchLocationByToken(tk);
                if (!found) {
                  errors.push(
                    `Baris ${lineNo} (${nama}): Lokasi Absen Tambahan "${tk}" tidak ditemukan.`
                  );
                  skipped += 1;
                  return;
                }
                extraIds.push(found.id);
              }
            }
            allowedAttendanceLokasiIds = Array.from(new Set(extraIds));
          }

          // Parse tunjangan tetap format "Tunjangan Jabatan:500000; Tunjangan Makan:300000"
          const allowances: { id: string; nama: string; nominal: number }[] = [];
          if (raw.tunjangan && raw.tunjangan.trim()) {
            const parts = raw.tunjangan
              .split(/[;\n|]/)
              .map((p) => p.trim())
              .filter(Boolean);
            parts.forEach((part, aIdx) => {
              const sepIdx = part.includes(":") ? part.indexOf(":") : part.indexOf("=");
              if (sepIdx > 0) {
                const aNama = part.slice(0, sepIdx).trim();
                const aNom = parseExcelCurrency(part.slice(sepIdx + 1));
                if (aNama && aNom > 0) {
                  allowances.push({
                    id: `alw-xlsx-${baseTs}-${idx}-${aIdx}`,
                    nama: aNama,
                    nominal: aNom,
                  });
                }
              } else {
                const singleNom = parseExcelCurrency(part);
                if (singleNom > 0) {
                  allowances.push({
                    id: `alw-xlsx-${baseTs}-${idx}-${aIdx}`,
                    nama: "Tunjangan Tetap",
                    nominal: singleNom,
                  });
                }
              }
            });
          }

          const tarifLembur = parseExcelCurrency(raw.tarifLemburPerJam);
          const allowOvertime =
            raw.lemburDibayar && raw.lemburDibayar.trim()
              ? parseExcelBoolean(raw.lemburDibayar, tarifLembur > 0)
              : tarifLembur > 0;
          if (allowOvertime && tarifLembur <= 0) {
            errors.push(
              `Baris ${lineNo} (${nama}): Tarif Lembur/Jam wajib > Rp 0 jika Lembur Dibayar = Ya.`
            );
            skipped += 1;
            return;
          }

          const enrollBpjs = parseExcelBoolean(raw.ikutBpjs, true);
          const finalNik = username;

          const rawNoKk = (raw.noKk || "").replace(/\D/g, "");
          if (rawNoKk && rawNoKk.length !== 16) {
            errors.push(`Baris ${lineNo} (${nama}): No KK jika diisi harus tepat 16 digit.`);
            skipped += 1;
            return;
          }

          const rawBank = (raw.bank || "").trim();
          const matchedBank = rawBank
            ? data.banks.find((b) => b.toLowerCase() === rawBank.toLowerCase()) || rawBank
            : data.banks[0] || "BCA";
          const noRek = (raw.noRek || "").replace(/\D/g, "");
          const parsedJoin = normalizeExcelDate(raw.tglJoin);
          if (raw.tglJoin && !parsedJoin) {
            errors.push(`Baris ${lineNo} (${nama}): Format Tanggal Join tidak valid (gunakan YYYY-MM-DD).`);
            skipped += 1;
            return;
          }

          const salaryPkg: StaffSalaryPackage = {
            monthlyBaseSalary: gajiPokok,
            allowances,
            allowOvertime,
            overtimeHourlyRate: allowOvertime ? tarifLembur : 0,
            enrollBpjs,
          };

          const empId = `emp-staff-xlsx-${baseTs}-${idx}`;
          seenNiks.add(finalNik);
          linkedEmployeeId = empId;

          newEmployees.push({
            id: empId,
            nik: finalNik,
            noKk: rawNoKk || finalNik,
            nama,
            jabatan,
            tempatLahir: "-",
            tglLahir: "1995-01-01",
            alamat: "-",
            pendidikan: "S1",
            ibuKandung: "-",
            lokasiId: attendanceLokasiId,
            bank: matchedBank,
            noRek: noRek || "-",
            noHp: noHp || "-",
            tglJoin: parsedJoin || TODAY_DATE,
            status: active ? "Aktif" : "Nonaktif",
            password,
            workRuleId: "wr-8h-block",
            defaultShiftId,
            salaryStructureId: undefined,
            staffSalaryPackage: salaryPkg,
            isInternalStaff: true,
            staffAccountId: staffId,
            attendanceGpsMode: gpsMode,
            allowedAttendanceLokasiIds,
          });
        }

        seenUsernames.add(username);
        newPasswordMap[staffId] = password;
        newStaffList.push({
          id: staffId,
          username,
          password,
          nama,
          jabatan,
          noHp: noHp || undefined,
          role,
          lokasiIds,
          active,
          linkedEmployeeId,
        });
      });

      if (newStaffList.length > 0) {
        persist((prev) => {
          const prevStaff =
            prev.staffAccounts && prev.staffAccounts.length > 0
              ? prev.staffAccounts
              : createDefaultStaffAccounts();
          return {
            ...prev,
            staffAccounts: [...prevStaff, ...newStaffList],
            employees: newEmployees.length > 0 ? [...newEmployees, ...prev.employees] : prev.employees,
            settings: {
              ...prev.settings,
              accountPasswords: {
                ...(prev.settings.accountPasswords || {}),
                ...newPasswordMap,
              },
            },
            auditLogs: withAudit(
              prev,
              "Staff Internal",
              isFull ? "Import Massal Staff Internal (Lengkap)" : "Import Massal Staff Internal (Cepat)",
              `${newStaffList.length} akun staff baru (${newEmployees.length} ikut payroll)`,
              skipped > 0 ? `${skipped} baris dilewati` : "Seluruh baris valid"
            ),
          };
        });
      }

      if (newStaffList.length > 0 && skipped === 0) {
        showToast(`${newStaffList.length} staff internal berhasil diimpor dari Excel.`);
      } else if (newStaffList.length > 0) {
        showToast(`${newStaffList.length} staff internal diimpor, ${skipped} baris dilewati.`);
      } else {
        showToast("Tidak ada baris valid yang dapat diimpor.");
      }

      return { added: newStaffList.length, skipped, errors };
    },
    [
      data.banks,
      data.employees,
      data.locations,
      data.mitraAccounts,
      data.shifts,
      data.staffAccounts,
      persist,
      showToast,
    ]
  );

  const toggleStaffAccount = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const list =
        data.staffAccounts && data.staffAccounts.length > 0
          ? data.staffAccounts
          : createDefaultStaffAccounts();
      const target = list.find((s) => s.id === id);
      if (!target) return { ok: false, error: "Akun staff tidak ditemukan." };
      if (target.id === data.session?.id && target.active) {
        return { ok: false, error: "Tidak dapat menonaktifkan akun Anda sendiri yang sedang digunakan." };
      }
      if (target.active && target.role === "super_admin") {
        const activeAdmins = list.filter((s) => s.active && s.role === "super_admin");
        if (activeAdmins.length <= 1) {
          return { ok: false, error: "Minimal harus ada 1 Admin Perusahaan yang aktif." };
        }
      }
      const nextActive = !target.active;
      persist((prev) => ({
        ...prev,
        staffAccounts: (prev.staffAccounts || createDefaultStaffAccounts()).map((s) =>
          s.id === id ? { ...s, active: nextActive } : s
        ),
        employees: target.linkedEmployeeId
          ? prev.employees.map((e) =>
              e.id === target.linkedEmployeeId
                ? { ...e, status: nextActive ? "Aktif" : "Nonaktif" }
                : e
            )
          : prev.employees,
        auditLogs: withAudit(
          prev,
          "Staff Internal",
          nextActive ? "Aktifkan Akun Staff" : "Nonaktifkan Akun Staff",
          `${target.nama} (NIK ${target.username})`,
          nextActive ? "Akun staff diaktifkan kembali." : "Akun staff dinonaktifkan."
        ),
      }));
      showToast(`Akun ${target.nama} ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`);
      return { ok: true };
    },
    [data.session?.id, data.staffAccounts, persist, showToast]
  );

  const deleteStaffAccount = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const list =
        data.staffAccounts && data.staffAccounts.length > 0
          ? data.staffAccounts
          : createDefaultStaffAccounts();
      const target = list.find((s) => s.id === id);
      if (!target) return { ok: false, error: "Akun staff tidak ditemukan." };
      if (target.id === data.session?.id) {
        return { ok: false, error: "Tidak dapat menghapus akun yang sedang login." };
      }
      if (target.role === "super_admin") {
        const otherAdmins = list.filter((s) => s.id !== id && s.role === "super_admin" && s.active);
        if (otherAdmins.length === 0) {
          return { ok: false, error: "Minimal harus tersisa 1 Admin Perusahaan aktif." };
        }
      }
      persist((prev) => ({
        ...prev,
        staffAccounts: (prev.staffAccounts || createDefaultStaffAccounts()).filter((s) => s.id !== id),
        employees: target.linkedEmployeeId
          ? prev.employees.map((e) =>
              e.id === target.linkedEmployeeId
                ? { ...e, status: "Nonaktif", staffAccountId: undefined }
                : e
            )
          : prev.employees,
        auditLogs: withAudit(
          prev,
          "Staff Internal",
          "Hapus Akun Staff",
          `${target.nama} (NIK ${target.username})`,
          "Akun login staff dihapus. Riwayat absensi & payroll tetap tersimpan."
        ),
      }));
      showToast(`Akun staff ${target.nama} dihapus.`);
      return { ok: true };
    },
    [data.session?.id, data.staffAccounts, persist, showToast]
  );

  const resetStaffPassword = useCallback(
    (id: string): string | null => {
      const list =
        data.staffAccounts && data.staffAccounts.length > 0
          ? data.staffAccounts
          : createDefaultStaffAccounts();
      const target = list.find((s) => s.id === id);
      if (!target) return null;
      const newPw = `STF-${String(Math.floor(1000 + Math.random() * 9000))}`;
      persist((prev) => ({
        ...prev,
        staffAccounts: (prev.staffAccounts || createDefaultStaffAccounts()).map((s) =>
          s.id === id ? { ...s, password: newPw } : s
        ),
        settings: {
          ...prev.settings,
          accountPasswords: {
            ...(prev.settings.accountPasswords || {}),
            [id]: newPw,
          },
        },
        auditLogs: withAudit(
          prev,
          "Staff Internal",
          "Reset Password Staff",
          `${target.nama} (NIK ${target.username})`,
          "Password login staff direset oleh Admin."
        ),
      }));
      showToast(`Password baru ${target.nama}: ${newPw}`);
      return newPw;
    },
    [data.staffAccounts, persist, showToast]
  );

  const updateStaffDeductionPolicy = useCallback(
    (policy: StaffDeductionPolicy): { ok: boolean; error?: string } => {
      const workDays = Math.max(1, Math.min(31, Math.round(Number(policy.monthlyWorkingDays) || 25)));
      const jhtPct = Math.max(0, Math.min(20, Number(policy.bpjsJhtPercent) || 0));
      const kesPct = Math.max(0, Math.min(20, Number(policy.bpjsKesPercent) || 0));
      const jpPct = Math.max(0, Math.min(20, Number(policy.bpjsJpPercent) || 0));
      const cleanRoutines = (policy.routineDeductions || [])
        .map((r, idx) => ({
          id: r.id || `stf-rd-${Date.now()}-${idx}`,
          nama: (r.nama || "").trim(),
          nominal: Math.max(0, Math.round(Number(r.nominal) || 0)),
          active: r.active !== false,
        }))
        .filter((r) => r.nama.length > 0 && r.nominal > 0);

      const sanitized: StaffDeductionPolicy = {
        deductAlpaProrata: Boolean(policy.deductAlpaProrata),
        monthlyWorkingDays: workDays,
        bpjsJhtEnabled: Boolean(policy.bpjsJhtEnabled),
        bpjsJhtPercent: jhtPct,
        bpjsKesEnabled: Boolean(policy.bpjsKesEnabled),
        bpjsKesPercent: kesPct,
        bpjsJpEnabled: Boolean(policy.bpjsJpEnabled),
        bpjsJpPercent: jpPct,
        routineDeductions: cleanRoutines,
      };

      persist((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          staffDeductionPolicy: sanitized,
        },
        auditLogs: withAudit(
          prev,
          "Staff Internal",
          "Perbarui Kebijakan Potongan Staff",
          "Seluruh Staff Internal",
          `Alpa: ${sanitized.deductAlpaProrata ? `Prorata ÷${sanitized.monthlyWorkingDays} hr` : "Tidak dipotong"} • BPJS: ${
            [
              sanitized.bpjsJhtEnabled ? `JHT ${sanitized.bpjsJhtPercent}%` : null,
              sanitized.bpjsKesEnabled ? `Kes ${sanitized.bpjsKesPercent}%` : null,
              sanitized.bpjsJpEnabled ? `JP ${sanitized.bpjsJpPercent}%` : null,
            ]
              .filter(Boolean)
              .join(", ") || "Nonaktif"
          } • Potongan rutin: ${cleanRoutines.length} item`
        ),
      }));
      showToast("Kebijakan potongan Staff Internal berhasil disimpan & berlaku untuk semua staff.");
      return { ok: true };
    },
    [persist, showToast]
  );

  const saveFinanceAccount = useCallback(
    (input: Omit<FinanceAccount, "id"> & { id?: string }): { ok: boolean; error?: string } => {
      const nama = input.nama.trim();
      const kode = input.kode.trim().toUpperCase();
      if (!nama || !kode) return { ok: false, error: "Kode dan nama akun kas/bank wajib diisi." };
      const acc: FinanceAccount = {
        ...input,
        id: input.id || `acc-${Date.now()}`,
        kode,
        nama,
        openingBalance: Math.round(Number(input.openingBalance) || 0),
        openingDate: input.openingDate || `${CURRENT_PERIOD}-01`,
      };
      persist((prev) => {
        const list = resolveFinanceAccounts(prev);
        const exists = list.some((a) => a.id === acc.id);
        return {
          ...prev,
          financeAccounts: exists ? list.map((a) => (a.id === acc.id ? acc : a)) : [...list, acc],
          auditLogs: withAudit(prev, "Keuangan", exists ? "Edit Akun Kas/Bank" : "Tambah Akun Kas/Bank", `${acc.kode} — ${acc.nama}`, `Saldo awal: ${fmtRp(acc.openingBalance)}`),
        };
      });
      showToast(`Akun ${acc.nama} berhasil disimpan.`);
      return { ok: true };
    },
    [persist, showToast]
  );

  const deleteFinanceAccount = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const usedInTx = (data.financeTransactions || []).some((t) => t.accountId === id || t.toAccountId === id);
      const usedInPay = (data.invoicePayments || []).some((p) => p.accountId === id);
      if (usedInTx || usedInPay) {
        return { ok: false, error: "Akun ini sudah memiliki riwayat transaksi. Nonaktifkan saja agar pembukuan tetap konsisten." };
      }
      persist((prev) => {
        const list = resolveFinanceAccounts(prev);
        const target = list.find((a) => a.id === id);
        return {
          ...prev,
          financeAccounts: list.filter((a) => a.id !== id),
          auditLogs: withAudit(prev, "Keuangan", "Hapus Akun Kas/Bank", target?.nama || id, "Akun tanpa transaksi dihapus."),
        };
      });
      showToast("Akun kas/bank dihapus.");
      return { ok: true };
    },
    [data.financeTransactions, data.invoicePayments, persist, showToast]
  );

  const saveFinanceCategory = useCallback(
    (input: Omit<FinanceCategory, "id"> & { id?: string }): { ok: boolean; error?: string } => {
      const nama = input.nama.trim();
      const kode = input.kode.trim().toUpperCase();
      if (!nama || !kode) return { ok: false, error: "Kode dan nama kategori wajib diisi." };
      const cat: FinanceCategory = { ...input, id: input.id || `cat-${Date.now()}`, kode, nama };
      persist((prev) => {
        const list = prev.financeCategories || DEFAULT_FINANCE_CATEGORIES;
        const exists = list.some((c) => c.id === cat.id);
        return {
          ...prev,
          financeCategories: exists ? list.map((c) => (c.id === cat.id ? cat : c)) : [...list, cat],
          auditLogs: withAudit(prev, "Keuangan", exists ? "Edit Kategori" : "Tambah Kategori", `${cat.kode} ${cat.nama}`, `Kelompok: ${cat.group}`),
        };
      });
      showToast(`Kategori "${cat.nama}" disimpan.`);
      return { ok: true };
    },
    [persist, showToast]
  );

  const deleteFinanceCategory = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const list = resolveFinanceCategories(data);
      const target = list.find((c) => c.id === id);
      if (!target) return { ok: false, error: "Kategori tidak ditemukan." };
      if (target.isSystem) return { ok: false, error: "Kategori sistem bawaan tidak dapat dihapus." };
      const used = (data.financeTransactions || []).some((t) => t.categoryId === id);
      if (used) return { ok: false, error: "Kategori sudah dipakai pada transaksi; nonaktifkan saja." };
      persist((prev) => ({
        ...prev,
        financeCategories: (prev.financeCategories || DEFAULT_FINANCE_CATEGORIES).filter((c) => c.id !== id),
        auditLogs: withAudit(prev, "Keuangan", "Hapus Kategori", `${target.kode} ${target.nama}`, "Kategori kustom dihapus"),
      }));
      showToast(`Kategori "${target.nama}" dihapus.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const saveFinanceTransaction = useCallback(
    (
      input: Omit<FinanceTransaction, "id" | "kode" | "createdBy" | "createdAt" | "status"> & {
        id?: string;
        status?: FinanceTransaction["status"];
      }
    ): { ok: boolean; error?: string; status?: FinanceTransaction["status"] } => {
      const periode = input.periode || input.tanggal.slice(0, 7);
      if (isFinanceMonthLocked(data, periode)) {
        return { ok: false, error: `Buku keuangan periode ${periode} sudah ditutup/dikunci.` };
      }
      const nom = Math.round(Number(input.nominal) || 0);
      if (nom <= 0) return { ok: false, error: "Nominal transaksi harus lebih dari Rp 0." };
      if (!input.description.trim()) return { ok: false, error: "Deskripsi / keterangan wajib diisi." };
      if (input.kind === "transfer" && (!input.toAccountId || input.toAccountId === input.accountId)) {
        return { ok: false, error: "Pilih rekening tujuan yang berbeda dari rekening asal." };
      }

      const finSet = resolveFinanceSettings(data);
      const isSuperAdmin = data.session?.role === "super_admin";
      const isKorlap = data.session?.role === "korlap";
      const existingPrev = input.id ? (data.financeTransactions || []).find((t) => t.id === input.id) : undefined;
      let nextStatus: FinanceTransaction["status"] = input.status || existingPrev?.status || "Dibayar";
      if (!input.id && !input.status) {
        if (input.kind === "out" && (input.sourceType === "manual" || input.sourceType === "reimbursement")) {
          if (isKorlap) {
            nextStatus = "Menunggu Approval";
          } else if (!isSuperAdmin && nom > finSet.autoApproveLimit) {
            nextStatus = "Menunggu Approval";
          } else {
            nextStatus = "Dibayar";
          }
        }
      }

      const prefix =
        input.kind === "in"
          ? "INC"
          : input.kind === "transfer"
            ? "TRF"
            : input.kind === "equity_in" || input.kind === "equity_out"
              ? "EQT"
              : input.sourceType === "reimbursement"
                ? "RMB"
                : "OPX";
      const seq = String((data.financeTransactions || []).length + 1).padStart(3, "0");
      const txId = input.id || `ftx-${Date.now()}`;
      const actor = data.session?.name || "Sistem";
      const ts = makeTimestamp();

      const tx: FinanceTransaction = {
        ...input,
        id: txId,
        kode: `${prefix}-${periode.replace("-", "").slice(2)}-${seq}`,
        periode,
        nominal: nom,
        ppnNominal: Math.max(0, Math.round(Number(input.ppnNominal) || 0)),
        pphNominal: Math.max(0, Math.round(Number(input.pphNominal) || 0)),
        description: input.description.trim(),
        counterparty: input.counterparty?.trim() || undefined,
        status: nextStatus,
        createdBy: actor,
        createdAt: ts,
        ...(nextStatus === "Dibayar" ? { approvedBy: actor, approvedAt: ts, paidAt: ts } : {}),
      };

      persist((prev) => {
        const list = prev.financeTransactions || [];
        const existing = list.find((t) => t.id === txId);
        const finalTx = existing ? { ...existing, ...tx, kode: existing.kode, createdBy: existing.createdBy, createdAt: existing.createdAt } : tx;
        return {
          ...prev,
          financeTransactions: existing
            ? list.map((t) => (t.id === txId ? finalTx : t))
            : [finalTx, ...list],
          auditLogs: withAudit(
            prev,
            "Keuangan",
            existing ? "Edit Transaksi Keuangan" : `Catat Transaksi (${nextStatus})`,
            finalTx.kode,
            `${finalTx.description} • ${fmtRp(finalTx.nominal)}`
          ),
        };
      });
      showToast(
        nextStatus === "Menunggu Approval"
          ? `Pengajuan ${tx.kode} dikirim untuk persetujuan (${fmtRp(nom)}).`
          : `Transaksi ${tx.kode} (${fmtRp(nom)}) berhasil disimpan.`
      );
      return { ok: true, status: nextStatus };
    },
    [data, persist, showToast]
  );

  const approveFinanceTransaction = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const target = (data.financeTransactions || []).find((t) => t.id === id);
      if (!target) return { ok: false, error: "Transaksi tidak ditemukan." };
      if (isFinanceMonthLocked(data, target.periode)) {
        return { ok: false, error: `Buku keuangan periode ${target.periode} sudah ditutup.` };
      }
      const actor = data.session?.name || "Admin";
      const ts = makeTimestamp();
      persist((prev) => ({
        ...prev,
        financeTransactions: (prev.financeTransactions || []).map((t) =>
          t.id === id ? { ...t, status: "Disetujui", approvedBy: actor, approvedAt: ts, rejectReason: undefined } : t
        ),
        auditLogs: withAudit(prev, "Keuangan", "Setujui Pengeluaran", target.kode, `${target.description} • ${fmtRp(target.nominal)}`),
      }));
      showToast(`Pengajuan ${target.kode} disetujui.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const rejectFinanceTransaction = useCallback(
    (id: string, reason: string): { ok: boolean; error?: string } => {
      const target = (data.financeTransactions || []).find((t) => t.id === id);
      if (!target) return { ok: false, error: "Transaksi tidak ditemukan." };
      persist((prev) => ({
        ...prev,
        financeTransactions: (prev.financeTransactions || []).map((t) =>
          t.id === id ? { ...t, status: "Ditolak", rejectReason: reason.trim() || "Ditolak oleh Admin." } : t
        ),
        auditLogs: withAudit(prev, "Keuangan", "Tolak Pengeluaran", target.kode, `Alasan: ${reason.trim() || "-"}`),
      }));
      showToast(`Pengajuan ${target.kode} ditolak.`);
      return { ok: true };
    },
    [data.financeTransactions, persist, showToast]
  );

  const markFinanceTransactionPaid = useCallback(
    (id: string, accountId?: string, paidDate?: string): { ok: boolean; error?: string } => {
      const target = (data.financeTransactions || []).find((t) => t.id === id);
      if (!target) return { ok: false, error: "Transaksi tidak ditemukan." };
      const finalDate = paidDate || target.tanggal || TODAY_DATE;
      const finalPeriode = finalDate.slice(0, 7);
      if (isFinanceMonthLocked(data, finalPeriode)) {
        return { ok: false, error: `Buku keuangan periode ${finalPeriode} sudah ditutup.` };
      }
      const actor = data.session?.name || "Admin";
      const ts = makeTimestamp();
      persist((prev) => ({
        ...prev,
        financeTransactions: (prev.financeTransactions || []).map((t) =>
          t.id === id
            ? {
                ...t,
                status: "Dibayar",
                accountId: accountId || t.accountId,
                tanggal: finalDate,
                periode: finalPeriode,
                approvedBy: t.approvedBy || actor,
                approvedAt: t.approvedAt || ts,
                paidAt: ts,
              }
            : t
        ),
        auditLogs: withAudit(prev, "Keuangan", "Tandai Dibayar", target.kode, `${target.description} • ${fmtRp(target.nominal)}`),
      }));
      showToast(`Transaksi ${target.kode} ditandai Dibayar.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const deleteFinanceTransaction = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const target = (data.financeTransactions || []).find((t) => t.id === id);
      if (!target) return { ok: false, error: "Transaksi tidak ditemukan." };
      if (isFinanceMonthLocked(data, target.periode)) {
        return { ok: false, error: `Buku keuangan periode ${target.periode} sudah ditutup.` };
      }
      persist((prev) => ({
        ...prev,
        financeTransactions: (prev.financeTransactions || []).filter((t) => t.id !== id),
        auditLogs: withAudit(prev, "Keuangan", "Hapus Transaksi", target.kode, `${target.description} • ${fmtRp(target.nominal)}`),
      }));
      showToast(`Transaksi ${target.kode} dihapus.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const recordInvoicePayment = useCallback(
    (
      input: Omit<InvoicePayment, "id" | "createdBy" | "createdAt" | "periodeBayar">
    ): { ok: boolean; error?: string } => {
      const periodeBayar = input.tanggalBayar.slice(0, 7);
      if (isFinanceMonthLocked(data, periodeBayar)) {
        return { ok: false, error: `Buku keuangan periode ${periodeBayar} sudah ditutup.` };
      }
      const totalSettled =
        Math.round(input.nominalKas || 0) +
        Math.round(input.pph23Nominal || 0) +
        Math.round(input.bankFeeOrAdjustment || 0);
      if (totalSettled <= 0) {
        return { ok: false, error: "Total nilai pelunasan harus lebih dari Rp 0." };
      }
      const payment: InvoicePayment = {
        ...input,
        id: `invp-${Date.now()}`,
        periodeBayar,
        nominalKas: Math.max(0, Math.round(input.nominalKas || 0)),
        pph23Nominal: Math.max(0, Math.round(input.pph23Nominal || 0)),
        bankFeeOrAdjustment: Math.max(0, Math.round(input.bankFeeOrAdjustment || 0)),
        createdBy: data.session?.name || "Admin",
        createdAt: makeTimestamp(),
      };
      persist((prev) => ({
        ...prev,
        invoicePayments: [payment, ...(prev.invoicePayments || [])],
        auditLogs: withAudit(
          prev,
          "Keuangan",
          "Terima Pembayaran Invoice",
          payment.invoiceNumber,
          `Kas: ${fmtRp(payment.nominalKas)}${payment.pph23Nominal > 0 ? ` • PPh 23: ${fmtRp(payment.pph23Nominal)}` : ""}${payment.bankFeeOrAdjustment > 0 ? ` • Biaya/Penyesuaian: ${fmtRp(payment.bankFeeOrAdjustment)}` : ""}`
        ),
      }));
      showToast(`Pembayaran invoice ${payment.invoiceNumber} tercatat.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const deleteInvoicePayment = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const target = (data.invoicePayments || []).find((p) => p.id === id);
      if (!target) return { ok: false, error: "Data pembayaran tidak ditemukan." };
      if (isFinanceMonthLocked(data, target.periodeBayar)) {
        return { ok: false, error: `Buku keuangan periode ${target.periodeBayar} sudah ditutup.` };
      }
      persist((prev) => ({
        ...prev,
        invoicePayments: (prev.invoicePayments || []).filter((p) => p.id !== id),
        auditLogs: withAudit(prev, "Keuangan", "Batalkan Pembayaran Invoice", target.invoiceNumber, `Nominal dibatalkan: ${fmtRp(target.nominalKas)}`),
      }));
      showToast(`Pembayaran ${target.invoiceNumber} dibatalkan.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const saveFixedAsset = useCallback(
    (input: Omit<FixedAsset, "id"> & { id?: string }): { ok: boolean; error?: string } => {
      const nama = input.nama.trim();
      const cost = Math.round(Number(input.purchaseCost) || 0);
      const life = Math.max(1, Math.round(Number(input.usefulLifeMonths) || 12));
      if (!nama || cost <= 0) return { ok: false, error: "Nama aset dan harga perolehan wajib valid." };
      const asset: FixedAsset = {
        ...input,
        id: input.id || `ast-${Date.now()}`,
        kode: input.kode.trim().toUpperCase() || `AST-${String((data.fixedAssets || []).length + 1).padStart(3, "0")}`,
        nama,
        purchaseCost: cost,
        residualValue: Math.max(0, Math.min(cost, Math.round(Number(input.residualValue) || 0))),
        usefulLifeMonths: life,
      };
      persist((prev) => {
        const list = prev.fixedAssets || [];
        const exists = list.some((a) => a.id === asset.id);
        let nextTxs = prev.financeTransactions || [];
        if (!exists && asset.recordPurchaseCashOut && asset.accountId) {
          const per = asset.purchaseDate.slice(0, 7);
          const actor = prev.session?.name || "Admin";
          const ts = makeTimestamp();
          nextTxs = [
            {
              id: `ftx-ast-${asset.id}`,
              kode: `AST-${per.replace("-", "").slice(2)}-${String(nextTxs.length + 1).padStart(3, "0")}`,
              tanggal: asset.purchaseDate,
              periode: per,
              kind: "out",
              status: "Dibayar",
              accountId: asset.accountId,
              categoryId: "cat-ast-fixed",
              lokasiId: asset.lokasiId,
              nominal: asset.purchaseCost,
              description: `Pembelian aset tetap: ${asset.nama}`,
              sourceType: "asset_purchase",
              sourceId: asset.id,
              createdBy: actor,
              createdAt: ts,
              approvedBy: actor,
              approvedAt: ts,
              paidAt: ts,
            },
            ...nextTxs,
          ];
        }
        return {
          ...prev,
          fixedAssets: exists ? list.map((a) => (a.id === asset.id ? asset : a)) : [asset, ...list],
          financeTransactions: nextTxs,
          auditLogs: withAudit(prev, "Keuangan", exists ? "Edit Aset Tetap" : "Tambah Aset Tetap", `${asset.kode} — ${asset.nama}`, `${fmtRp(asset.purchaseCost)} • Umur ${asset.usefulLifeMonths} bln`),
        };
      });
      showToast(`Aset "${asset.nama}" disimpan.`);
      return { ok: true };
    },
    [data.fixedAssets, persist, showToast]
  );

  const deleteFixedAsset = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const target = (data.fixedAssets || []).find((a) => a.id === id);
      if (!target) return { ok: false, error: "Aset tidak ditemukan." };
      persist((prev) => ({
        ...prev,
        fixedAssets: (prev.fixedAssets || []).filter((a) => a.id !== id),
        financeTransactions: (prev.financeTransactions || []).filter((t) => !(t.sourceType === "asset_purchase" && t.sourceId === id)),
        auditLogs: withAudit(prev, "Keuangan", "Hapus Aset Tetap", target.nama, "Data aset dihapus."),
      }));
      showToast(`Aset "${target.nama}" dihapus.`);
      return { ok: true };
    },
    [data.fixedAssets, persist, showToast]
  );

  const saveFinanceLiability = useCallback(
    (input: Omit<FinanceLiability, "id" | "payments"> & { id?: string }): { ok: boolean; error?: string } => {
      const nama = input.nama.trim();
      const principal = Math.round(Number(input.principalTotal) || 0);
      if (!nama || principal <= 0) return { ok: false, error: "Nama kewajiban dan pokok hutang wajib valid." };
      persist((prev) => {
        const list = prev.financeLiabilities || [];
        const existing = input.id ? list.find((l) => l.id === input.id) : undefined;
        const item: FinanceLiability = {
          ...input,
          id: existing?.id || `lib-${Date.now()}`,
          kode: input.kode.trim().toUpperCase() || `HTG-${String(list.length + 1).padStart(3, "0")}`,
          nama,
          principalTotal: principal,
          payments: existing?.payments || [],
        };
        return {
          ...prev,
          financeLiabilities: existing ? list.map((l) => (l.id === item.id ? item : l)) : [item, ...list],
          auditLogs: withAudit(prev, "Keuangan", existing ? "Edit Hutang/Cicilan" : "Tambah Hutang/Cicilan", item.nama, `Pokok: ${fmtRp(item.principalTotal)} • Kreditur: ${item.creditor}`),
        };
      });
      showToast(`Data hutang/cicilan "${nama}" disimpan.`);
      return { ok: true };
    },
    [persist, showToast]
  );

  const recordLiabilityPayment = useCallback(
    (
      liabilityId: string,
      payload: { tanggal: string; accountId: string; principalNominal: number; interestNominal: number; notes?: string }
    ): { ok: boolean; error?: string } => {
      const periode = payload.tanggal.slice(0, 7);
      if (isFinanceMonthLocked(data, periode)) {
        return { ok: false, error: `Buku keuangan periode ${periode} sudah ditutup.` };
      }
      const prin = Math.max(0, Math.round(Number(payload.principalNominal) || 0));
      const intr = Math.max(0, Math.round(Number(payload.interestNominal) || 0));
      if (prin + intr <= 0) return { ok: false, error: "Nominal pokok atau bunga harus lebih dari Rp 0." };
      const target = (data.financeLiabilities || []).find((l) => l.id === liabilityId);
      if (!target) return { ok: false, error: "Data hutang tidak ditemukan." };
      persist((prev) => ({
        ...prev,
        financeLiabilities: (prev.financeLiabilities || []).map((l) =>
          l.id === liabilityId
            ? {
                ...l,
                payments: [
                  ...l.payments,
                  {
                    id: `lbp-${Date.now()}`,
                    tanggal: payload.tanggal,
                    periode,
                    accountId: payload.accountId,
                    principalNominal: prin,
                    interestNominal: intr,
                    notes: payload.notes?.trim() || undefined,
                    createdBy: prev.session?.name || "Admin",
                    createdAt: makeTimestamp(),
                  },
                ],
              }
            : l
        ),
        auditLogs: withAudit(prev, "Keuangan", "Bayar Cicilan Hutang", target.nama, `Pokok ${fmtRp(prin)} + Bunga ${fmtRp(intr)}`),
      }));
      showToast(`Pembayaran cicilan ${target.nama} berhasil dicatat.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const deleteFinanceLiability = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      const target = (data.financeLiabilities || []).find((l) => l.id === id);
      if (!target) return { ok: false, error: "Data hutang tidak ditemukan." };
      persist((prev) => ({
        ...prev,
        financeLiabilities: (prev.financeLiabilities || []).filter((l) => l.id !== id),
        auditLogs: withAudit(prev, "Keuangan", "Hapus Hutang/Cicilan", target.nama, "Data hutang dihapus."),
      }));
      showToast(`Data hutang "${target.nama}" dihapus.`);
      return { ok: true };
    },
    [data.financeLiabilities, persist, showToast]
  );

  const saveRecurringExpense = useCallback(
    (input: Omit<RecurringExpense, "id"> & { id?: string }): { ok: boolean; error?: string } => {
      const nama = input.nama.trim();
      const nominal = Math.round(Number(input.nominal) || 0);
      if (!nama || nominal <= 0) return { ok: false, error: "Nama biaya rutin dan nominal wajib valid." };
      const item: RecurringExpense = {
        ...input,
        id: input.id || `rec-${Date.now()}`,
        nama,
        nominal,
        dueDay: Math.max(1, Math.min(28, Math.round(Number(input.dueDay) || 1))),
      };
      persist((prev) => {
        const list = prev.recurringExpenses || [];
        const exists = list.some((r) => r.id === item.id);
        return {
          ...prev,
          recurringExpenses: exists ? list.map((r) => (r.id === item.id ? item : r)) : [...list, item],
          auditLogs: withAudit(prev, "Keuangan", exists ? "Edit Biaya Rutin" : "Tambah Biaya Rutin", item.nama, `${fmtRp(item.nominal)} / bln (tgl ${item.dueDay})`),
        };
      });
      showToast(`Template biaya rutin "${nama}" disimpan.`);
      return { ok: true };
    },
    [persist, showToast]
  );

  const deleteRecurringExpense = useCallback(
    (id: string): { ok: boolean; error?: string } => {
      persist((prev) => ({
        ...prev,
        recurringExpenses: (prev.recurringExpenses || []).filter((r) => r.id !== id),
      }));
      showToast("Template biaya rutin dihapus.");
      return { ok: true };
    },
    [persist, showToast]
  );

  const generateRecurringExpenseTx = useCallback(
    (recurringId: string, periode: string): { ok: boolean; error?: string } => {
      if (isFinanceMonthLocked(data, periode)) {
        return { ok: false, error: `Buku keuangan periode ${periode} sudah ditutup.` };
      }
      const rec = (data.recurringExpenses || []).find((r) => r.id === recurringId);
      if (!rec) return { ok: false, error: "Template biaya rutin tidak ditemukan." };
      const srcKey = `${rec.id}:${periode}`;
      if ((data.financeTransactions || []).some((t) => t.sourceType === "recurring" && t.sourceId === srcKey)) {
        return { ok: false, error: `Tagihan rutin "${rec.nama}" periode ${periode} sudah tercatat.` };
      }
      const tgl = `${periode}-${String(rec.dueDay).padStart(2, "0")}`;
      const actor = data.session?.name || "Admin";
      const ts = makeTimestamp();
      const kode = `OPX-${periode.replace("-", "").slice(2)}-${String((data.financeTransactions || []).length + 1).padStart(3, "0")}`;
      persist((prev) => ({
        ...prev,
        financeTransactions: [
          {
            id: `ftx-rec-${Date.now()}`,
            kode,
            tanggal: tgl,
            periode,
            kind: "out",
            status: "Dibayar",
            accountId: rec.accountId,
            categoryId: rec.categoryId,
            lokasiId: rec.lokasiId,
            nominal: rec.nominal,
            description: `${rec.nama} (biaya rutin ${periode})`,
            counterparty: rec.counterparty,
            sourceType: "recurring",
            sourceId: srcKey,
            createdBy: actor,
            createdAt: ts,
            approvedBy: actor,
            approvedAt: ts,
            paidAt: ts,
          },
          ...(prev.financeTransactions || []),
        ],
        auditLogs: withAudit(prev, "Keuangan", "Catat Biaya Rutin", rec.nama, `${periode} • ${fmtRp(rec.nominal)}`),
      }));
      showToast(`Biaya rutin "${rec.nama}" (${fmtRp(rec.nominal)}) dicatat & dibayar.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const reconcileFinanceAccount = useCallback(
    (accountId: string, actualBalance: number, tanggal: string, notes?: string): { ok: boolean; error?: string; diff?: number } => {
      const periode = tanggal.slice(0, 7);
      if (isFinanceMonthLocked(data, periode)) {
        return { ok: false, error: `Buku keuangan periode ${periode} sudah ditutup.` };
      }
      const bal = computeAccountBalances(data).find((b) => b.account.id === accountId);
      if (!bal) return { ok: false, error: "Akun tidak ditemukan." };
      const diff = Math.round(actualBalance - bal.currentBalance);
      if (diff === 0) {
        showToast(`Saldo ${bal.account.nama} sudah sesuai mutasi bank (selisih Rp 0).`);
        return { ok: true, diff: 0 };
      }
      const actor = data.session?.name || "Admin";
      const ts = makeTimestamp();
      persist((prev) => ({
        ...prev,
        financeTransactions: [
          {
            id: `ftx-rcn-${Date.now()}`,
            kode: `RCN-${periode.replace("-", "").slice(2)}-${String((prev.financeTransactions || []).length + 1).padStart(3, "0")}`,
            tanggal,
            periode,
            kind: diff > 0 ? "in" : "out",
            status: "Dibayar",
            accountId,
            categoryId: diff > 0 ? "cat-inc-other" : "cat-opex-bank",
            nominal: Math.abs(diff),
            description: notes?.trim() || `Penyesuaian rekonsiliasi saldo ${bal.account.nama}`,
            sourceType: "reconciliation",
            createdBy: actor,
            createdAt: ts,
            approvedBy: actor,
            approvedAt: ts,
            paidAt: ts,
          },
          ...(prev.financeTransactions || []),
        ],
        auditLogs: withAudit(prev, "Keuangan", "Rekonsiliasi Rekening", bal.account.nama, `Selisih ${diff > 0 ? "+" : ""}${fmtRp(diff)} disesuaikan otomatis.`),
      }));
      showToast(`Rekonsiliasi selesai. Penyesuaian ${diff > 0 ? "+" : ""}${fmtRp(diff)} tercatat.`);
      return { ok: true, diff };
    },
    [data, persist, showToast]
  );

  const settlePayrollObligation = useCallback(
    (periode: string, accountId: string, tanggal: string, totalNominal: number, periodIds: string[]): { ok: boolean; error?: string } => {
      if (isFinanceMonthLocked(data, tanggal.slice(0, 7))) {
        return { ok: false, error: `Buku keuangan periode ${tanggal.slice(0, 7)} sudah ditutup.` };
      }
      const nom = Math.round(totalNominal);
      if (nom <= 0) return { ok: false, error: "Nominal transfer payroll harus lebih dari Rp 0." };
      const actor = data.session?.name || "Admin";
      const ts = makeTimestamp();
      persist((prev) => ({
        ...prev,
        payrollPeriods: (prev.payrollPeriods || []).map((p) =>
          periodIds.includes(p.id) || (p.periodeBulan === periode && p.status === "Terkunci")
            ? { ...p, status: "Dibayar", paidAt: ts }
            : p
        ),
        financeTransactions: [
          {
            id: `ftx-pay-${periode}-${Date.now()}`,
            kode: `PAY-${periode.replace("-", "").slice(2)}-${String((prev.financeTransactions || []).length + 1).padStart(3, "0")}`,
            tanggal,
            periode,
            kind: "out",
            status: "Dibayar",
            accountId,
            categoryId: "cat-lib-gaji",
            nominal: nom,
            description: `Transfer Gaji Bersih Payroll periode ${periode}`,
            counterparty: "Seluruh Karyawan & Staff",
            sourceType: "payroll_settlement",
            sourceId: periodIds[0] || periode,
            createdBy: actor,
            createdAt: ts,
            approvedBy: actor,
            approvedAt: ts,
            paidAt: ts,
          },
          ...(prev.financeTransactions || []),
        ],
        auditLogs: withAudit(prev, "Keuangan", "Pembayaran Payroll", periode, `Transfer gaji bersih ${fmtRp(nom)} berhasil dibukukan.`),
      }));
      showToast(`Pembayaran Payroll ${periode} (${fmtRp(nom)}) dibukukan & saldo berkurang.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const settleBpjsObligation = useCallback(
    (periode: string, accountId: string, tanggal: string, nominal: number, notes?: string): { ok: boolean; error?: string } => {
      if (isFinanceMonthLocked(data, tanggal.slice(0, 7))) {
        return { ok: false, error: `Buku keuangan periode ${tanggal.slice(0, 7)} sudah ditutup.` };
      }
      const nom = Math.round(nominal);
      if (nom <= 0) return { ok: false, error: "Nominal setoran BPJS harus lebih dari Rp 0." };
      const actor = data.session?.name || "Admin";
      const ts = makeTimestamp();
      persist((prev) => ({
        ...prev,
        financeTransactions: [
          {
            id: `ftx-bpjs-${periode}-${Date.now()}`,
            kode: `BPJ-${periode.replace("-", "").slice(2)}-${String((prev.financeTransactions || []).length + 1).padStart(3, "0")}`,
            tanggal,
            periode,
            kind: "out",
            status: "Dibayar",
            accountId,
            categoryId: "cat-tax-bpjs",
            nominal: nom,
            description: notes?.trim() || `Setoran iuran BPJS karyawan periode ${periode}`,
            counterparty: "BPJS TK / Kesehatan",
            sourceType: "bpjs_settlement",
            sourceId: `bpjs:${periode}`,
            createdBy: actor,
            createdAt: ts,
            approvedBy: actor,
            approvedAt: ts,
            paidAt: ts,
          },
          ...(prev.financeTransactions || []),
        ],
        auditLogs: withAudit(prev, "Keuangan", "Setor Iuran BPJS", periode, `Disetor ${fmtRp(nom)}.`),
      }));
      showToast(`Setoran BPJS ${periode} (${fmtRp(nom)}) dicatat.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const settlePpnObligation = useCallback(
    (periode: string, accountId: string, tanggal: string, nominal: number, notes?: string): { ok: boolean; error?: string } => {
      if (isFinanceMonthLocked(data, tanggal.slice(0, 7))) {
        return { ok: false, error: `Buku keuangan periode ${tanggal.slice(0, 7)} sudah ditutup.` };
      }
      const nom = Math.round(nominal);
      if (nom <= 0) return { ok: false, error: "Nominal setoran PPN harus lebih dari Rp 0." };
      const actor = data.session?.name || "Admin";
      const ts = makeTimestamp();
      persist((prev) => ({
        ...prev,
        financeTransactions: [
          {
            id: `ftx-ppn-${periode}-${Date.now()}`,
            kode: `PPN-${periode.replace("-", "").slice(2)}-${String((prev.financeTransactions || []).length + 1).padStart(3, "0")}`,
            tanggal,
            periode,
            kind: "out",
            status: "Dibayar",
            accountId,
            categoryId: "cat-tax-ppn",
            nominal: nom,
            description: notes?.trim() || `Setoran PPN Kurang Bayar masa pajak ${periode}`,
            counterparty: "Kas Negara / DJP",
            sourceType: "tax_settlement",
            sourceId: `ppn:${periode}`,
            createdBy: actor,
            createdAt: ts,
            approvedBy: actor,
            approvedAt: ts,
            paidAt: ts,
          },
          ...(prev.financeTransactions || []),
        ],
        auditLogs: withAudit(prev, "Keuangan", "Setor PPN", periode, `Disetor ${fmtRp(nom)}.`),
      }));
      showToast(`Setoran PPN ${periode} (${fmtRp(nom)}) dicatat.`);
      return { ok: true };
    },
    [data, persist, showToast]
  );

  const toggleFinancePeriodLock = useCallback(
    (periode: string, lock: boolean, notes?: string): { ok: boolean; error?: string } => {
      if (data.session?.role !== "super_admin") {
        return { ok: false, error: "Hanya Admin Perusahaan yang dapat menutup atau membuka buku keuangan." };
      }
      const actor = data.session?.name || "Admin";
      const ts = makeTimestamp();
      persist((prev) => {
        const list = prev.financePeriodLocks || [];
        const exists = list.some((l) => l.periode === periode);
        const nextItem = { periode, locked: lock, lockedBy: actor, lockedAt: ts, notes };
        return {
          ...prev,
          financePeriodLocks: exists ? list.map((l) => (l.periode === periode ? nextItem : l)) : [nextItem, ...list],
          auditLogs: withAudit(prev, "Keuangan", lock ? "Tutup Buku Bulanan" : "Buka Tutup Buku", periode, notes || (lock ? "Periode dikunci dari perubahan transaksi." : "Periode dibuka kembali.")),
        };
      });
      showToast(lock ? `Buku keuangan ${periode} ditutup & dikunci.` : `Buku keuangan ${periode} dibuka kembali.`);
      return { ok: true };
    },
    [data.session, persist, showToast]
  );

  const updateFinanceSettings = useCallback(
    (patch: Partial<FinanceSettings>): { ok: boolean; error?: string } => {
      persist((prev) => ({
        ...prev,
        financeSettings: { ...resolveFinanceSettings(prev), ...patch },
        auditLogs: withAudit(prev, "Keuangan", "Update Pengaturan Keuangan", "Preferensi Akun & Approval", `Batas auto-approve: ${fmtRp(patch.autoApproveLimit ?? resolveFinanceSettings(prev).autoApproveLimit)}`),
      }));
      showToast("Pengaturan keuangan disimpan.");
      return { ok: true };
    },
    [persist, showToast]
  );

  return (
    <AppContext.Provider
      value={{
        data,
        hydrated,
        toast,
        showToast,
        navIntent,
        navigateTo: setNavIntent,
        clearNavIntent: () => setNavIntent(null),
        slipEmpId,
        setSlipEmpId,
        login,
        logout,
        resetDemoData,
        addEmployee,
        deleteEmployees,
        registerEmployee,
        approveEmployee,
        rejectEmployee,
        updateEmployeeStatus,
        updateEmployeeCv,
        updateEmployeeKtp,
        updateEmployeeWorkConfig,
        updateEmployeeHrProfile,
        updateEmployeePhoto,
        updateAccountPhoto,
        bulkUpdateEmployeeWorkRule,
        importSampleEmployees,
        importEmployeesFromExcel,
        resetEmployeePassword,
        changeEmployeePassword,
        changeAccountPassword,
        saveBatchAttendance,
        unlockAttendanceOverride,
        submitCorrection,
        approveCorrection,
        rejectCorrection,
        createLoan,
        processLoan,
        disburseLoan,
        rejectLoan,
        cancelLoan,
        setGroupThrPolicy,
        generateThrBatch,
        saveCustomThrRecord,
        saveBulkThrCustomEntries,
        disburseThrRecord,
        disburseSelectedThrRecords,
        disburseAllThrForPeriod,
        deleteThrRecord,
        deleteBulkThrRecords,
        applyBulkDeduction,
        saveSingleDeduction,
        applySelectedDeductions,
        copyRoutineDeductionsFromPrevMonth,
        cleanupDuplicateBpjsDeductions,
        deleteDeduction,
        saveDeductionPreset,
        deleteDeductionPreset,
        togglePayrollLock,
        updateSettings,
        recordBackupDownloaded,
        restoreAppData,
        addBank,
        updateLocationRate,
        updateLocation,
        addLocation,
        saveShift,
        deleteShift,
        saveWorkRule,
        deleteWorkRule,
        setShiftAssignment,
        copyWeekShiftSchedule,
        submitPhotoAttendance,
        submitLeaveRequest,
        processLeaveRequest,
        approveLeaveRequest,
        rejectLeaveRequest,
        cancelLeaveRequest,
        saveLocationUccConfig,
        addMitraAccount,
        toggleMitraAccount,
        deleteMitraAccount,
        submitUccToMitra,
        addUccDispute,
        resolveUccDispute,
        approveUccByMitra,
        reopenUccToDraft,
        issueInvoiceFromUcc,
        updateLocationShifts,
        saveSalaryComponent,
        deleteSalaryComponent,
        saveSalaryStructure,
        bulkUpdateSalaryStructures,
        deleteSalaryStructure,
        assignEmployeesToStructure,
        savePayrollPeriod,
        deletePayrollPeriod,
        setActivePayrollPeriod,
        updatePayrollPeriodStatus,
        saveStaffAccount,
        updateStaffSalaryPackage,
        bulkUpdateStaffSalaryPackages,
        importStaffAccountsFromExcel,
        toggleStaffAccount,
        deleteStaffAccount,
        resetStaffPassword,
        updateStaffDeductionPolicy,
        saveFinanceAccount,
        deleteFinanceAccount,
        saveFinanceCategory,
        deleteFinanceCategory,
        saveFinanceTransaction,
        approveFinanceTransaction,
        rejectFinanceTransaction,
        markFinanceTransactionPaid,
        deleteFinanceTransaction,
        recordInvoicePayment,
        deleteInvoicePayment,
        saveFixedAsset,
        deleteFixedAsset,
        saveFinanceLiability,
        recordLiabilityPayment,
        deleteFinanceLiability,
        saveRecurringExpense,
        deleteRecurringExpense,
        generateRecurringExpenseTx,
        reconcileFinanceAccount,
        settlePayrollObligation,
        settleBpjsObligation,
        settlePpnObligation,
        toggleFinancePeriodLock,
        updateFinanceSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

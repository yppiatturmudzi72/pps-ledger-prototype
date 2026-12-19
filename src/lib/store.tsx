"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type {
  AppDataState,
  AppSettings,
  Employee,
  LeaveRequest,
  LeaveType,
  LocationItem,
  SessionUser,
} from "./types";
import {
  CURRENT_PERIOD,
  STAFF_ACCOUNTS,
  TODAY_DATE,
  addDaysIso,
  calcAutoShiftDuration,
  calcUpah,
  countDaysInclusive,
  createSeedData,
  fmtRp,
  getPayrollSummary,
} from "./seed";

const STORAGE_KEY = "pps_ledger_app_v2";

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
  login: (identifier: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
  resetDemoData: () => void;
  addEmployee: (emp: Omit<Employee, "id" | "status" | "password">) => { ok: boolean; error?: string };
  importSampleEmployees: () => number;
  resetEmployeePassword: (empId: string) => string | null;
  changeEmployeePassword: (empId: string, oldPw: string, newPw: string) => { ok: boolean; error?: string };
  saveBatchAttendance: (
    dStr: string,
    lokasiId: string,
    entries: { karyawanId: string; status: string; catatan: string }[]
  ) => void;
  submitCorrection: (karyawanId: string, lokasiId: string, tanggal: string, statusLama: string, statusDiajukan: string, alasan: string) => void;
  approveCorrection: (corId: string) => void;
  rejectCorrection: (corId: string, alasanTolak: string) => void;
  createLoan: (karyawanId: string, nominal: number, catatan: string, isManualAdmin?: boolean) => { ok: boolean; error?: string; kode?: string };
  processLoan: (loanId: string) => void;
  disburseLoan: (loanId: string, proofName: string) => void;
  rejectLoan: (loanId: string, alasan: string) => void;
  cancelLoan: (loanId: string) => void;
  applyBulkDeduction: (lokasiId: string, jenis: string, nominal: number, keterangan: string) => { ok: boolean; error?: string; count?: number };
  saveSingleDeduction: (karyawanId: string, jenis: string, nominal: number, keterangan: string) => void;
  applySelectedDeductions: (
    karyawanIds: string[],
    periode: string,
    jenis: string,
    nominal: number,
    keterangan: string
  ) => { ok: boolean; error?: string; count?: number };
  togglePayrollLock: (lock: boolean) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  addBank: (name: string) => { ok: boolean; error?: string };
  updateLocationRate: (locId: string, rate12h: number) => void;
  updateLocation: (locId: string, patch: Partial<Omit<LocationItem, "id">>) => { ok: boolean; error?: string };
  addLocation: (loc: Omit<LocationItem, "id">) => { ok: boolean; error?: string };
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
    alasan: string;
    lampiran?: string;
  }) => { ok: boolean; error?: string; kode?: string };
  processLeaveRequest: (id: string) => void;
  approveLeaveRequest: (id: string) => void;
  rejectLeaveRequest: (id: string, alasanTolak: string) => void;
  cancelLeaveRequest: (id: string) => void;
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
          if (parsed.settings && parsed.settings.companyName === "PT. PUTRA PERDANA SELARAS") {
            parsed.settings.companyName = "PT ADHI GUNA LESTARI PERKASA";
          }
          // Migrasi otomatis koordinat & radius geofence pabrik untuk data lama di localStorage
          if (Array.isArray(parsed.locations)) {
            const seedLocs = createSeedData().locations;
            const seedMap = new Map(seedLocs.map((l) => [l.id, l]));
            parsed.locations = parsed.locations.map((loc, idx) => {
              const fallback = seedMap.get(loc.id) || seedLocs[idx % seedLocs.length];
              return {
                ...loc,
                alamat: typeof loc.alamat === "string" && loc.alamat ? loc.alamat : fallback.alamat,
                lat: typeof loc.lat === "number" && Number.isFinite(loc.lat) ? loc.lat : fallback.lat,
                lng: typeof loc.lng === "number" && Number.isFinite(loc.lng) ? loc.lng : fallback.lng,
                radiusMeters: typeof loc.radiusMeters === "number" && loc.radiusMeters > 0 ? loc.radiusMeters : fallback.radiusMeters,
              };
            });
          }
          // Migrasi otomatis pengajuan izin/sakit/cuti bila belum ada di localStorage lama
          if (!Array.isArray(parsed.leaveRequests)) {
            parsed.leaveRequests = createSeedData().leaveRequests;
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
    (identifier: string, password: string): { ok: boolean; error?: string } => {
      const idTrim = identifier.trim();
      const pwTrim = password.trim();

      // 1. Check staff accounts
      const staff = STAFF_ACCOUNTS.find(
        (a) => a.username.toLowerCase() === idTrim.toLowerCase() && a.password === pwTrim
      );
      if (staff) {
        persist((prev) => ({ ...prev, session: staff.user }));
        showToast(`Selamat datang, ${staff.user.name}`);
        return { ok: true };
      }

      // 2. Check employee NIK
      const emp = data.employees.find((e) => e.nik === idTrim && e.password === pwTrim);
      if (emp) {
        if (emp.status === "Resign" || emp.status === "Nonaktif") {
          return { ok: false, error: "Akun karyawan sudah berstatus Nonaktif / Resign." };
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

      return { ok: false, error: "Username / NIK atau password tidak sesuai." };
    },
    [data.employees, data.locations, persist, showToast]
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
    (empInput: Omit<Employee, "id" | "status" | "password">): { ok: boolean; error?: string } => {
      if (data.employees.some((e) => e.nik === empInput.nik.trim())) {
        return { ok: false, error: "NIK sudah terdaftar di sistem." };
      }
      const newEmp: Employee = {
        ...empInput,
        id: "emp-" + Date.now(),
        status: "Aktif",
        password: "12345",
      };
      persist((prev) => {
        const loc = prev.locations.find((l) => l.id === newEmp.lokasiId);
        return {
          ...prev,
          employees: [newEmp, ...prev.employees],
          auditLogs: withAudit(prev, "Karyawan", "Tambah Karyawan", `${newEmp.nama} (${newEmp.nik})`, `Penempatan: ${loc ? loc.nama : "-"}`),
        };
      });
      showToast(`Karyawan ${newEmp.nama} ditambahkan.`);
      return { ok: true };
    },
    [data.employees, persist, showToast]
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

  const saveBatchAttendance = useCallback(
    (dStr: string, lokasiId: string, entries: { karyawanId: string; status: string; catatan: string }[]) => {
      persist((prev) => {
        const loc = prev.locations.find((l) => l.id === lokasiId);
        const updated = [...prev.attendance];
        entries.forEach((entry) => {
          const hours = Number.isInteger(Number(entry.status)) ? Number(entry.status) : 0;
          const upah = calcUpah(prev.locations, lokasiId, entry.status);
          const idx = updated.findIndex((a) => a.karyawanId === entry.karyawanId && a.tanggal === dStr);
          const existing = idx >= 0 ? updated[idx] : undefined;
          const nextRec = {
            ...existing,
            id: existing ? existing.id : `att-${entry.karyawanId}-${dStr}`,
            karyawanId: entry.karyawanId,
            lokasiId,
            tanggal: dStr,
            status: entry.status,
            durasiJam: hours,
            nominalUpah: upah,
            jamMasuk: existing?.photoIn ? existing.jamMasuk : hours > 0 ? (loc?.jamMasuk || "08:00") : "-",
            jamPulang: existing?.photoOut ? existing.jamPulang : hours > 0 ? (loc?.jamPulang || "20:00") : "-",
            catatan: entry.catatan.trim(),
          };
          if (idx >= 0) updated[idx] = nextRec;
          else updated.push(nextRec);
        });
        return {
          ...prev,
          attendance: updated,
          auditLogs: withAudit(prev, "Absensi", "Simpan Batch Harian", `${loc ? loc.nama : lokasiId} (${dStr})`, `${entries.length} data kehadiran diperbarui`),
        };
      });
      showToast(`Absensi ${entries.length} karyawan berhasil disimpan.`);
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
        const loc = prev.locations.find((l) => l.id === c.lokasiId);
        const hours = Number.isInteger(Number(c.statusDiajukan)) ? Number(c.statusDiajukan) : 0;
        const upah = calcUpah(prev.locations, c.lokasiId, c.statusDiajukan);
        const attendance = prev.attendance.map((a) =>
          a.karyawanId === c.karyawanId && a.tanggal === c.tanggal
            ? {
                ...a,
                status: c.statusDiajukan,
                durasiJam: hours,
                nominalUpah: upah,
                jamMasuk: hours > 0 ? (loc?.jamMasuk || "08:00") : "-",
                jamPulang: hours > 0 ? (loc?.jamPulang || "20:00") : "-",
                catatan: "Diperbarui via koreksi absensi disetujui",
              }
            : a
        );
        return {
          ...prev,
          corrections: prev.corrections.map((x) => (x.id === corId ? { ...x, status: "Disetujui" } : x)),
          attendance,
          auditLogs: withAudit(prev, "Absensi", "Setujui Koreksi Absen", `${emp ? emp.nama : c.karyawanId} (${c.tanggal})`, `${c.statusLama} -> ${c.statusDiajukan} Jam (${fmtRp(upah)})`),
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
    (karyawanId: string, nominal: number, catatan: string, isManualAdmin = false): { ok: boolean; error?: string; kode?: string } => {
      const emp = data.employees.find((e) => e.id === karyawanId);
      if (!emp) return { ok: false, error: "Karyawan tidak ditemukan." };
      const sum = getPayrollSummary(data, karyawanId);
      if (nominal < data.settings.minLoan || nominal > sum.sisaLimit) {
        return { ok: false, error: `Nominal harus antara ${fmtRp(data.settings.minLoan)} dan sisa limit ${fmtRp(sum.sisaLimit)}.` };
      }
      const kode = `KSB-2612-${String(data.loans.length + 1).padStart(3, "0")}`;
      const fee = data.settings.flatAdminFee;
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
          `${fmtRp(nominal)}${catatan ? " — " + catatan : ""}`
        ),
      }));
      showToast(`Pengajuan ${kode} berhasil dikirim.`);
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
        const nextDeductions = hasPot
          ? prev.deductions
          : [
              ...prev.deductions,
              {
                id: `pot-ksb-${l.id}`,
                karyawanId: l.karyawanId,
                periode: l.periode,
                jenis: "Kasbon Koperasi",
                nominal: l.nominal + l.biayaAdmin,
                isSystemKasbon: true,
                pinjamanId: l.id,
                keterangan: `Auto-sync pencairan ${l.kode} (${l.tanggal})`,
              },
            ];
        return {
          ...prev,
          loans: prev.loans.map((x) =>
            x.id === loanId ? { ...x, status: "Dicairkan", buktiTransfer: fname, dicairkanAt: makeTimestamp() } : x
          ),
          deductions: nextDeductions,
          auditLogs: withAudit(prev, "Koperasi", "Cairkan Kasbon", `${l.kode} (${emp ? emp.nama : ""})`, `${fmtRp(l.nominal)} dicairkan + bukti ${fname} + auto-sync Potongan Gaji`),
        };
      });
      showToast("Kasbon dicairkan & otomatis tercatat di Potongan Gaji.");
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
      keterangan: string
    ): { ok: boolean; error?: string; count?: number } => {
      const cleanJenis = jenis.trim();
      if (!cleanJenis) {
        return { ok: false, error: "Jenis potongan wajib diisi." };
      }
      if (cleanJenis.toLowerCase().includes("kasbon")) {
        return { ok: false, error: "Kategori Kasbon Koperasi dikelola otomatis dari pencairan pinjaman." };
      }
      const uniqueIds = Array.from(new Set(karyawanIds));
      const targets = data.employees.filter((e) => e.status !== "Resign" && uniqueIds.includes(e.id));
      if (targets.length === 0) {
        return { ok: false, error: "Pilih minimal 1 karyawan terlebih dahulu." };
      }
      const targetPeriode = periode || CURRENT_PERIOD;
      const cleanKet = keterangan.trim() || `Potongan ${targetPeriode}`;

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
          if (nominal === 0) {
            if (idx >= 0) nextDeds.splice(idx, 1);
          } else if (idx >= 0) {
            nextDeds[idx] = { ...nextDeds[idx], jenis: cleanJenis, nominal, keterangan: cleanKet };
          } else {
            nextDeds.push({
              id: `pot-${emp.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              karyawanId: emp.id,
              periode: targetPeriode,
              jenis: cleanJenis,
              nominal,
              isSystemKasbon: false,
              pinjamanId: null,
              keterangan: cleanKet,
            });
          }
        });
        const aksi = targets.length === 1 ? "Koreksi Potongan Karyawan" : "Input Potongan Terpilih";
        const targetLabel =
          targets.length === 1 ? `${targets[0].nama} — ${cleanJenis}` : `${cleanJenis} (${targets.length} org)`;
        const detail =
          nominal === 0
            ? `Dihapus (${targetPeriode}) • ${cleanKet}`
            : `Nominal ${fmtRp(nominal)} (${targetPeriode}) • ${cleanKet}`;
        return {
          ...prev,
          deductions: nextDeds,
          auditLogs: withAudit(prev, "Potongan", aksi, targetLabel, detail),
        };
      });

      showToast(
        nominal === 0
          ? `Potongan ${cleanJenis} dihapus untuk ${targets.length} karyawan.`
          : targets.length === 1
            ? `Potongan ${cleanJenis} untuk ${targets[0].nama} diperbarui.`
            : `Potongan ${cleanJenis} diterapkan ke ${targets.length} karyawan.`
      );
      return { ok: true, count: targets.length };
    },
    [data.employees, persist, showToast]
  );

  const togglePayrollLock = useCallback(
    (lock: boolean) => {
      persist((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          payrollLocked: lock,
          payrollLockedBy: lock ? (prev.session?.name || "Admin") : "",
          payrollLockedAt: lock ? makeTimestamp() : "",
        },
        auditLogs: withAudit(
          prev,
          "Payroll",
          lock ? "Kunci Periode Payroll" : "Buka Kunci Periode",
          CURRENT_PERIOD,
          lock ? "Absensi, Potongan & Kasbon dikunci; Slip Resmi diterbitkan" : "Dibuka kembali oleh Super Admin"
        ),
      }));
      showToast(lock ? "Periode Desember 2026 dikunci. Slip Resmi terbit." : "Kunci periode dibuka kembali.");
    },
    [persist, showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      persist((prev) => {
        const next = { ...prev.settings, ...patch };
        return {
          ...prev,
          settings: next,
          auditLogs: withAudit(
            prev,
            "Pengaturan",
            "Ubah Aturan Koperasi",
            "Jadwal & Limit",
            `Tgl ${next.koperasiOpenDay}-${next.koperasiCloseDay}, Limit ${next.limitPercent}%, Admin ${fmtRp(next.flatAdminFee)}, Mode: ${next.overrideMode}`
          ),
        };
      });
      showToast("Pengaturan koperasi tersimpan.");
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
    (locId: string, patch: Partial<Omit<LocationItem, "id">>): { ok: boolean; error?: string } => {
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
      const merged: LocationItem = {
        ...loc,
        ...patch,
        nama: patch.nama !== undefined ? patch.nama.trim() : loc.nama,
        kode: patch.kode !== undefined ? patch.kode.trim().toUpperCase() : loc.kode,
        alamat: patch.alamat !== undefined ? patch.alamat.trim() : loc.alamat,
      };
      persist((prev) => ({
        ...prev,
        locations: prev.locations.map((l) => (l.id === locId ? merged : l)),
        auditLogs: withAudit(
          prev,
          "Pengaturan",
          "Perbarui Lokasi Pabrik",
          merged.nama,
          `Koordinat ${merged.lat.toFixed(5)}, ${merged.lng.toFixed(5)} • Radius ${merged.radiusMeters}m • Tarif ${fmtRp(merged.rate12h)}`
        ),
      }));
      showToast(`Lokasi pabrik ${merged.nama} berhasil diperbarui.`);
      return { ok: true };
    },
    [data.locations, persist, showToast]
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
      const newLoc: LocationItem = {
        ...locInput,
        id: "loc-" + Date.now(),
        nama: cleanName,
        kode: cleanKode,
        alamat: locInput.alamat.trim(),
        radiusMeters: Math.max(20, Math.min(5000, Math.round(locInput.radiusMeters) || 150)),
      };
      persist((prev) => ({
        ...prev,
        locations: [...prev.locations, newLoc],
        auditLogs: withAudit(
          prev,
          "Pengaturan",
          "Tambah Lokasi Pabrik",
          `${newLoc.nama} (${newLoc.kode})`,
          `GPS ${newLoc.lat.toFixed(5)}, ${newLoc.lng.toFixed(5)} • Radius ${newLoc.radiusMeters}m • Tarif ${fmtRp(newLoc.rate12h)}`
        ),
      }));
      showToast(`Lokasi pabrik ${newLoc.nama} ditambahkan.`);
      return { ok: true };
    },
    [data.locations, persist, showToast]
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
      const emp = data.employees.find((e) => e.id === payload.karyawanId);
      if (!emp) return { ok: false, error: "Data karyawan tidak ditemukan." };
      const loc = data.locations.find((l) => l.id === emp.lokasiId);
      if (!loc) return { ok: false, error: "Lokasi pabrik karyawan belum diatur." };
      if (!payload.photoDataUrl) return { ok: false, error: "Foto kehadiran wajib diambil terlebih dahulu." };
      if (payload.distanceMeters > loc.radiusMeters) {
        return {
          ok: false,
          error: `Anda berada ${payload.distanceMeters} m dari ${loc.nama} (maksimal radius ${loc.radiusMeters} m).`,
        };
      }

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      persist((prev) => {
        const updated = [...prev.attendance];
        const idx = updated.findIndex((a) => a.karyawanId === emp.id && a.tanggal === TODAY_DATE);
        const existing = idx >= 0 ? updated[idx] : null;

        if (payload.type === "in") {
          const nextRec = {
            id: existing ? existing.id : `att-${emp.id}-${TODAY_DATE}`,
            karyawanId: emp.id,
            lokasiId: loc.id,
            tanggal: TODAY_DATE,
            status: "Masuk",
            durasiJam: 0,
            nominalUpah: 0,
            jamMasuk: timeStr,
            jamPulang: "-",
            catatan: payload.catatan?.trim() || `Absen masuk via foto GPS (${payload.distanceMeters}m dari ${loc.nama})`,
            checkInMethod: "photo_gps" as const,
            photoIn: payload.photoDataUrl,
            latIn: payload.lat,
            lngIn: payload.lng,
            distanceIn: payload.distanceMeters,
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
              `${emp.nama} — ${loc.nama}`,
              `Masuk ${timeStr} WIB • Jarak ${payload.distanceMeters}m (radius ${loc.radiusMeters}m)`
            ),
          };
        }

        // Check-out: hitung otomatis durasi shift dari jam pertama masuk sampai sekarang
        const firstInTime = existing?.jamMasuk && existing.jamMasuk !== "-" ? existing.jamMasuk : loc.jamMasuk;
        const autoDur = calcAutoShiftDuration(firstInTime, now);
        const hours = autoDur.payableHours;
        const statusStr = String(hours);
        const upah = calcUpah(prev.locations, loc.id, statusStr);
        const nextRec = {
          id: existing ? existing.id : `att-${emp.id}-${TODAY_DATE}`,
          karyawanId: emp.id,
          lokasiId: loc.id,
          tanggal: TODAY_DATE,
          status: statusStr,
          durasiJam: hours,
          nominalUpah: upah,
          jamMasuk: firstInTime,
          jamPulang: timeStr,
          catatan: payload.catatan?.trim() || `Durasi otomatis ${autoDur.elapsedLabel} (${hours} Jam • ${payload.distanceMeters}m)`,
          checkInMethod: "photo_gps" as const,
          photoIn: existing?.photoIn,
          latIn: existing?.latIn,
          lngIn: existing?.lngIn,
          distanceIn: existing?.distanceIn,
          photoOut: payload.photoDataUrl,
          latOut: payload.lat,
          lngOut: payload.lng,
          distanceOut: payload.distanceMeters,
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
            `${emp.nama} — ${loc.nama}`,
            `Pulang ${timeStr} WIB • Otomatis ${autoDur.elapsedLabel} (${hours} Jam / ${fmtRp(upah)}) • Jarak ${payload.distanceMeters}m`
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
      const jumlahHari = countDaysInclusive(payload.tanggalMulai, payload.tanggalSelesai);
      const seq = String((data.leaveRequests?.length || 0) + 1).padStart(3, "0");
      const kode = `IZN-2612-${seq}`;
      const newReq: LeaveRequest = {
        id: "lv-" + Date.now(),
        kode,
        karyawanId: emp.id,
        lokasiId: emp.lokasiId,
        jenis: payload.jenis,
        tanggalMulai: payload.tanggalMulai,
        tanggalSelesai: payload.tanggalSelesai,
        jumlahHari,
        jamDatang: payload.jenis === "Izin Terlambat" ? payload.jamDatang || "09:30" : undefined,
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
          `${payload.tanggalMulai} s/d ${payload.tanggalSelesai} (${jumlahHari} hari)`
        ),
      }));
      showToast(`Pengajuan ${payload.jenis} (${kode}) berhasil dikirim.`);
      return { ok: true, kode };
    },
    [data.employees, data.leaveRequests, persist, showToast]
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

        // Sinkronkan status kehadiran untuk setiap hari pada rentang pengajuan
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
              nominalUpah: 0,
              jamMasuk: "-",
              jamPulang: "-",
              catatan: `${target.jenis} (${target.kode}): ${target.alasan}`,
            };
            if (idx >= 0) updatedAtt[idx] = { ...updatedAtt[idx], ...rec };
            else updatedAtt.push(rec);
          }
        }

        return {
          ...prev,
          attendance: updatedAtt,
          leaveRequests: (prev.leaveRequests || []).map((r) =>
            r.id === id ? { ...r, status: "Disetujui", updatedAt: makeTimestamp() } : r
          ),
          auditLogs: withAudit(
            prev,
            "Pengajuan",
            "Setujui Pengajuan",
            `${target.kode} (${emp?.nama || target.karyawanId})`,
            `${target.jenis} • ${target.tanggalMulai} s/d ${target.tanggalSelesai} (${target.jumlahHari} hari)`
          ),
        };
      });
      showToast("Pengajuan disetujui & disinkronkan ke riwayat absensi.");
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
        importSampleEmployees,
        resetEmployeePassword,
        changeEmployeePassword,
        saveBatchAttendance,
        submitCorrection,
        approveCorrection,
        rejectCorrection,
        createLoan,
        processLoan,
        disburseLoan,
        rejectLoan,
        cancelLoan,
        applyBulkDeduction,
        saveSingleDeduction,
        applySelectedDeductions,
        togglePayrollLock,
        updateSettings,
        addBank,
        updateLocationRate,
        updateLocation,
        addLocation,
        submitPhotoAttendance,
        submitLeaveRequest,
        processLeaveRequest,
        approveLeaveRequest,
        rejectLeaveRequest,
        cancelLeaveRequest,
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

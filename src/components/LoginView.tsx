"use client";

import React, { useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  Lock,
  User,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  X,
  Upload,
  FileText,
  Trash2,
  CheckCircle2,
  AlertCircle,
  CreditCard,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { isHostingApiEnabled } from "@/lib/hostingSync";
import { DEFAULT_COMPANY_LOGO, TODAY_DATE, resolveCompanyLogo } from "@/lib/seed";
import { createDefaultStaffAccounts } from "@/lib/staffConfig";
import { formatFileSize, readKtpFileAsDataUrl, readPdfAsDataUrl } from "@/lib/imageUtils";
import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  PTKP_OPTIONS,
  RELIGION_OPTIONS,
  SHIRT_SIZE_OPTIONS,
  computeAgeYears,
} from "@/lib/employeeMeta";
import type { GenderCode, PtkpStatus, ReligionType, ShirtSize } from "@/lib/types";
import { NumericInput } from "./NumericInput";
import Select from "./Select";
import { SingleDatePicker } from "./DateRangePicker";
import { PWAInstallButton } from "./PWAInstallButton";

const REG_STEPS = [
  { id: 1, title: "Akun & Unit" },
  { id: 2, title: "Data Pribadi" },
  { id: 3, title: "Bank & BPJS" },
  { id: 4, title: "Upload Dokumen" },
] as const;

export function LoginView() {
  const { login, loginHosting, registerEmployee, showToast, data } = useApp();
  const [loginMode, setLoginMode] = useState<"nik" | "mitra">("nik");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [showDemoHelp, setShowDemoHelp] = useState(true);

  // Employee self-registration 4-step wizard state (controlled so step changes preserve inputs)
  const [showRegister, setShowRegister] = useState(false);
  const [regStep, setRegStep] = useState(1);
  const [regSubmitted, setRegSubmitted] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regErrorField, setRegErrorField] = useState<string | null>(null);
  const regFormRef = useRef<HTMLFormElement | null>(null);
  const [regNik, setRegNik] = useState("");
  const [regKk, setRegKk] = useState("");
  const [regNama, setRegNama] = useState("");
  const [regHp, setRegHp] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regTempatLahir, setRegTempatLahir] = useState("");
  const [regTglLahir, setRegTglLahir] = useState("");
  const [regPendidikan, setRegPendidikan] = useState("");
  const [regAgama, setRegAgama] = useState<ReligionType | "">("");
  const [regGender, setRegGender] = useState<GenderCode | "">("");
  const [regAlamat, setRegAlamat] = useState("");
  const [regIbu, setRegIbu] = useState("");
  const [regPtkp, setRegPtkp] = useState<PtkpStatus | "">("");
  const [regBank, setRegBank] = useState("");
  const [regRek, setRegRek] = useState("");
  const [regNamaRek, setRegNamaRek] = useState("");
  const [regShirtSize, setRegShirtSize] = useState<ShirtSize | "">("");
  const [regBpjsTkNo, setRegBpjsTkNo] = useState("");
  const [regBpjsKesNo, setRegBpjsKesNo] = useState("");
  const [regTglJoin, setRegTglJoin] = useState("");
  const [regPw, setRegPw] = useState("");
  const [regShowPw, setRegShowPw] = useState(false);
  const [regLokasiId, setRegLokasiId] = useState("");
  const [regCv, setRegCv] = useState<{ fileName: string; dataUrl: string; size: number } | null>(null);
  const [regCvError, setRegCvError] = useState<string | null>(null);
  const cvInputRef = useRef<HTMLInputElement | null>(null);
  const [regKtp, setRegKtp] = useState<{
    fileName: string;
    dataUrl: string;
    size: number;
    mimeType: string;
  } | null>(null);
  const [regKtpError, setRegKtpError] = useState<string | null>(null);
  const ktpInputRef = useRef<HTMLInputElement | null>(null);

  const businessMode = data.settings.businessMode || "hybrid";
  const outsourcingEnabled = businessMode !== "direct";
  const effectiveLoginMode: "nik" | "mitra" = outsourcingEnabled ? loginMode : "nik";
  const superAdminAccount = (
    data.staffAccounts && data.staffAccounts.length > 0
      ? data.staffAccounts
      : createDefaultStaffAccounts()
  ).find((s) => s.active && s.role === "super_admin");
  const showInitialAdminHint =
    Boolean(superAdminAccount) &&
    data.employees.length === 0 &&
    data.locations.length === 0 &&
    (data.staffAccounts?.length ?? 1) <= 1;

  const clearRegFieldError = (field: string) => {
    if (regErrorField === field) {
      setRegError(null);
      setRegErrorField(null);
    }
  };

  const focusRegField = (field: string, delayMs = 40) => {
    window.setTimeout(() => {
      const formEl = regFormRef.current;
      if (!formEl) return;
      const wrapper = formEl.querySelector<HTMLElement>(`[data-field="${field}"]`);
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

  const triggerRegError = (field: string | null, message: string, targetStep?: number) => {
    const stepChanged = typeof targetStep === "number" && targetStep !== regStep;
    if (typeof targetStep === "number") setRegStep(targetStep);
    setRegError(message);
    setRegErrorField(field);
    showToast(message, "error");
    if (field) {
      focusRegField(field, stepChanged ? 90 : 30);
    }
  };

  const regErrBorder = (field: string) =>
    regErrorField === field
      ? "border-red-500 ring-2 ring-red-200/80 focus:border-red-500"
      : "border-slate-300";

  const renderRegFieldError = (field: string) =>
    regErrorField === field && regError ? (
      <p className="mt-1 text-xs font-medium text-red-600 flex items-center gap-1">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{regError}</span>
      </p>
    ) : null;

  const openRegisterModal = () => {
    setRegSubmitted(false);
    setRegStep(1);
    setRegError(null);
    setRegErrorField(null);
    setRegNik("");
    setRegKk("");
    setRegNama("");
    setRegHp("");
    setRegEmail("");
    setRegTempatLahir("");
    setRegTglLahir("");
    setRegPendidikan("");
    setRegAgama("");
    setRegGender("");
    setRegAlamat("");
    setRegIbu("");
    setRegPtkp("");
    setRegBank("");
    setRegRek("");
    setRegNamaRek("");
    setRegShirtSize("");
    setRegBpjsTkNo("");
    setRegBpjsKesNo("");
    setRegTglJoin("");
    setRegPw("");
    setRegShowPw(false);
    setRegLokasiId("");
    setRegCv(null);
    setRegCvError(null);
    setRegKtp(null);
    setRegKtpError(null);
    setShowRegister(true);
  };

  const validateRegStep = (step: number): { field: string; message: string } | null => {
    if (step === 1) {
      if (!regLokasiId) return { field: "regLokasiId", message: "Lokasi kerja wajib dipilih." };
      if (!regTglJoin) return { field: "regTglJoin", message: "Tanggal bergabung wajib diisi." };
      if (regPw.trim().length < 5) return { field: "regPw", message: "Password akun minimal 5 karakter." };
    } else if (step === 2) {
      if (regNik.length !== 16) return { field: "regNik", message: "NIK wajib tepat 16 digit angka." };
      if (regKk.length !== 16) return { field: "regKk", message: "No KK wajib tepat 16 digit angka." };
      if (!regNama.trim()) return { field: "regNama", message: "Nama lengkap wajib diisi." };
      if (regHp.length < 10) return { field: "regHp", message: "No HP / WA minimal 10 digit angka." };
      if (!regTempatLahir.trim()) return { field: "regTempatLahir", message: "Tempat lahir wajib diisi." };
      if (!regTglLahir) return { field: "regTglLahir", message: "Tanggal lahir wajib diisi." };
      if (!regPendidikan) return { field: "regPendidikan", message: "Pendidikan terakhir wajib dipilih." };
      if (!regAlamat.trim()) return { field: "regAlamat", message: "Alamat lengkap wajib diisi." };
      if (!regIbu.trim()) return { field: "regIbu", message: "Nama ibu kandung wajib diisi." };
    } else if (step === 3) {
      if (regRek.trim() && regRek.trim().length < 6) {
        return {
          field: "regRek",
          message: "Jika diisi, No Rekening minimal 6 digit angka (atau kosongkan jika belum punya).",
        };
      }
    }
    return null;
  };

  const goNextRegStep = () => {
    const err = validateRegStep(regStep);
    if (err) {
      triggerRegError(err.field, err.message);
      return;
    }
    setRegError(null);
    setRegErrorField(null);
    setRegStep((s) => Math.min(4, s + 1));
  };

  const handleRegisterSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (regStep < 4) {
      goNextRegStep();
      return;
    }
    for (const s of [1, 2, 3]) {
      const err = validateRegStep(s);
      if (err) {
        triggerRegError(err.field, err.message, s);
        return;
      }
    }
    setRegError(null);
    setRegErrorField(null);
    const res = registerEmployee({
      nik: regNik,
      noKk: regKk,
      nama: regNama.trim(),
      tempatLahir: regTempatLahir.trim(),
      tglLahir: regTglLahir,
      alamat: regAlamat.trim(),
      noHp: regHp,
      email: regEmail.trim() || undefined,
      pendidikan: regPendidikan,
      agama: regAgama || undefined,
      jenisKelamin: regGender || undefined,
      ibuKandung: regIbu.trim(),
      ptkpStatus: regPtkp || "TK/0",
      tglJoin: regTglJoin,
      lokasiId: regLokasiId,
      bank: regBank.trim(),
      noRek: regRek.trim(),
      namaRek: regNamaRek.trim() || undefined,
      ukuranBaju: regShirtSize || undefined,
      bpjsTkNumber: regBpjsTkNo.trim() || undefined,
      bpjsKesNumber: regBpjsKesNo.trim() || undefined,
      password: regPw.trim(),
      cvFileName: regCv?.fileName,
      cvDataUrl: regCv?.dataUrl,
      cvSize: regCv?.size,
      ktpFileName: regKtp?.fileName,
      ktpDataUrl: regKtp?.dataUrl,
      ktpSize: regKtp?.size,
      ktpMimeType: regKtp?.mimeType,
    });
    if (!res.ok) {
      const msg = res.error || "Gagal mengirim pendaftaran.";
      const low = msg.toLowerCase();
      if (low.includes("lokasi")) triggerRegError("regLokasiId", msg, 1);
      else if (low.includes("password")) triggerRegError("regPw", msg, 1);
      else if (low.includes("nik")) triggerRegError("regNik", msg, 2);
      else if (low.includes("kk")) triggerRegError("regKk", msg, 2);
      else if (low.includes("hp") || low.includes("telepon")) triggerRegError("regHp", msg, 2);
      else if (low.includes("rekening")) triggerRegError("regRek", msg, 3);
      else triggerRegError(null, msg);
      return;
    }
    setRegSubmitted(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (effectiveLoginMode === "nik" && identifier.length !== 16) {
      setError("NIK Karyawan / Staff Pusat wajib tepat 16 digit angka.");
      return;
    }
    if (isHostingApiEnabled()) {
      setLoggingIn(true);
      try {
        const res = await loginHosting(identifier, password, effectiveLoginMode);
        if (!res.ok) setError(res.error || "Gagal masuk.");
      } finally {
        setLoggingIn(false);
      }
      return;
    }
    const res = login(identifier, password, effectiveLoginMode);
    if (!res.ok) setError(res.error || "Gagal masuk.");
  };

  const quickLogin = async (u: string, p: string, mode: "nik" | "mitra" = "nik") => {
    setLoginMode(mode);
    setIdentifier(u);
    setPassword(p);
    setError(null);
    if (isHostingApiEnabled()) {
      setLoggingIn(true);
      try {
        const res = await loginHosting(u, p, mode);
        if (!res.ok) setError(res.error || "Gagal masuk.");
      } finally {
        setLoggingIn(false);
      }
      return;
    }
    const res = login(u, p, mode);
    if (!res.ok) setError(res.error || "Gagal masuk.");
  };

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-hidden overscroll-x-none touch-pan-y bg-canvas flex flex-col items-center justify-center safe-login">
      <div aria-hidden="true" className="fixed top-0 inset-x-0 z-30 bg-brand safe-top-strip pointer-events-none" />
      <div className="w-full max-w-[440px] min-w-0 space-y-4">
        {/* Main Login Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-7 space-y-5">
          <div className="flex flex-col items-center text-center space-y-2.5 pt-1">
            <img
              src={resolveCompanyLogo(data.settings.companyLogo)}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_COMPANY_LOGO;
              }}
              alt="Logo Perusahaan"
              width={64}
              height={64}
              className="w-16 h-16 object-contain select-none"
            />
            <div className="space-y-1">
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                {data.settings.companyName}
              </h1>
              <p className="text-[13px] text-slate-500">Sistem HRIS (Human Resource Information System)</p>
            </div>
          </div>

          {outsourcingEnabled && (
            <div className="grid grid-cols-2 p-1 rounded-md bg-slate-100 border border-slate-200 text-sm font-medium">
              <button
                type="button"
                onClick={() => {
                  setLoginMode("nik");
                  setIdentifier("");
                  setError(null);
                }}
                className={`py-2 rounded transition cursor-pointer ${
                  effectiveLoginMode === "nik" ? "bg-white text-brand font-semibold shadow-xs" : "text-slate-600"
                }`}
              >
                Karyawan &amp; Staff (NIK)
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMode("mitra");
                  setIdentifier("");
                  setError(null);
                }}
                className={`py-2 rounded transition cursor-pointer ${
                  effectiveLoginMode === "mitra" ? "bg-white text-brand font-semibold shadow-xs" : "text-slate-600"
                }`}
              >
                PIC Mitra
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
            <div>
              <label htmlFor="login-id" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                {effectiveLoginMode === "nik"
                  ? "NIK Karyawan / Staff Pusat (16 Digit)"
                  : "Username PIC Mitra"}
              </label>
              {effectiveLoginMode === "nik" ? (
                <NumericInput
                  id="login-id"
                  value={identifier}
                  onValueChange={setIdentifier}
                  exactLength={16}
                  showCounter
                  required
                  placeholder="Masukkan 16 digit NIK"
                  className="w-full px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-brand"
                />
              ) : (
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-id"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="username_mitra"
                    className="w-full pl-9 pr-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-brand tabular"
                  />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="login-pw" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-pw"
                  type={showPass ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password Anda"
                  className="w-full pl-9 pr-10 py-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-[13px] text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover active:opacity-95 transition cursor-pointer disabled:opacity-60"
            >
              {loggingIn ? "Memverifikasi..." : "Masuk"}
            </button>

            {effectiveLoginMode === "nik" && (
              <div className="text-center text-[13px] text-slate-600 pt-0.5">
                Belum punya akun karyawan?{" "}
                <button
                  type="button"
                  onClick={openRegisterModal}
                  className="font-semibold text-brand hover:underline cursor-pointer"
                >
                  Daftar
                </button>
              </div>
            )}
          </form>

          <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Koperasi buka tgl {data.settings.koperasiOpenDay}–{data.settings.koperasiCloseDay}</span>
            <span>Lupa password? Hubungi Admin</span>
          </div>
        </div>

        {/* PWA Install Prompt Card */}
        <PWAInstallButton variant="card" />

        {/* Initial Super Admin Access Info (only shown on a fresh empty workspace) */}
        {showInitialAdminHint && superAdminAccount && (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDemoHelp((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-[13px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand" />
                Akses Awal Admin Perusahaan
              </span>
              {showDemoHelp ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
            </button>

            {showDemoHelp && (
              <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2.5 text-[13px]">
                <p className="text-xs text-slate-500">
                  Data aplikasi dalam kondisi bersih. Masuk menggunakan akun Admin awal di bawah untuk mulai menambahkan lokasi, karyawan, dan rekening perusahaan (password dapat diubah di menu Pengaturan):
                </p>
                {(() => {
                  const pw = data.settings.accountPasswords?.[superAdminAccount.id] ?? superAdminAccount.password;
                  return (
                    <button
                      type="button"
                      onClick={() => quickLogin(superAdminAccount.username, pw, "nik")}
                      className="w-full text-left p-3 rounded-md border border-slate-200 hover:border-brand hover:bg-slate-50 transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900">
                          {superAdminAccount.nama}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          Akses penuh seluruh modul &amp; pengaturan awal
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular text-xs text-slate-600">
                        <div>NIK: <strong className="text-slate-900">{superAdminAccount.username}</strong></div>
                        <div>PW: <strong className="text-slate-900">{pw}</strong></div>
                      </div>
                    </button>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Employee Self-Registration 4-Step Wizard Modal */}
      {showRegister && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setShowRegister(false)}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 pt-4 pb-3 border-b border-slate-200 space-y-3 shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-base text-slate-900">Pendaftaran Akun Karyawan Baru</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {regSubmitted
                      ? "Akun akan aktif setelah disetujui (ACC) oleh Admin."
                      : `Langkah ${regStep} dari ${REG_STEPS.length} • ${REG_STEPS[regStep - 1].title}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRegister(false)}
                  aria-label="Tutup"
                  className="p-2 -m-1 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {!regSubmitted && (
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand transition-all duration-200"
                      style={{ width: `${Math.round((regStep / REG_STEPS.length) * 100)}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {REG_STEPS.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          if (st.id <= regStep) {
                            setRegError(null);
                            setRegErrorField(null);
                            setRegStep(st.id);
                          } else if (st.id === regStep + 1) {
                            goNextRegStep();
                          }
                        }}
                        className={`text-left text-[10px] sm:text-[11px] truncate py-0.5 cursor-pointer ${
                          regStep === st.id
                            ? "font-semibold text-brand"
                            : regStep > st.id
                              ? "font-medium text-emerald-700"
                              : "text-slate-400"
                        }`}
                      >
                        {st.id}. {st.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {regSubmitted ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="font-bold text-base text-slate-900">Pendaftaran Berhasil Dikirim</h4>
                  <p className="text-[13px] text-slate-600 leading-relaxed max-w-sm mx-auto">
                    Data Anda sudah diterima dan saat ini berstatus <strong>Menunggu ACC</strong>. Anda dapat masuk menggunakan NIK dan password setelah disetujui Admin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowRegister(false);
                    setLoginMode("nik");
                    setIdentifier(regNik);
                    setPassword("");
                  }}
                  className="px-5 py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  Kembali ke Halaman Login
                </button>
              </div>
            ) : (
              <form ref={regFormRef} onSubmit={handleRegisterSubmit} autoComplete="off" noValidate className="flex flex-col flex-1 min-h-0">
                <div className="p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm flex-1">
                  {regError && !regErrorField && (
                    <div className="p-3 rounded-md bg-red-50 text-red-700 border border-red-200 text-[13px] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{regError}</span>
                    </div>
                  )}

                  {regStep === 1 && (
                    <div className="space-y-3">
                      <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md p-3 leading-relaxed">
                        Pilih unit penempatan, tanggal mulai bergabung, dan buat password untuk login nanti.
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div data-field="regLokasiId" className="sm:col-span-2">
                          <label className="block text-[13px] font-medium text-slate-700 mb-1">Lokasi / Unit Kerja*</label>
                          <Select
                            value={regLokasiId}
                            onChange={(e) => {
                              setRegLokasiId(e.target.value);
                              clearRegFieldError("regLokasiId");
                            }}
                            className={`w-full px-3 py-2 rounded-md border bg-white ${regErrBorder("regLokasiId")}`}
                          >
                            <option value="">-- Pilih Lokasi / Unit Kerja --</option>
                            {data.locations
                              .filter((l) => l.active !== false)
                              .map((l) => (
                                <option key={l.id} value={l.id}>{l.nama}</option>
                              ))}
                          </Select>
                          {renderRegFieldError("regLokasiId")}
                        </div>
                        <div data-field="regTglJoin" className="min-w-0 sm:col-span-2">
                          <label className="block text-[13px] font-medium text-slate-700 mb-1">Tanggal Mulai Bergabung*</label>
                          <SingleDatePicker
                            value={regTglJoin}
                            onChange={(iso) => {
                              setRegTglJoin(iso);
                              clearRegFieldError("regTglJoin");
                            }}
                            title="Pilih Tanggal Mulai Bergabung"
                            ariaLabel="Tanggal Mulai Bergabung"
                            placeholder="Pilih Tanggal Join"
                            borderClass={regErrorField === "regTglJoin" ? "border-red-500 ring-2 ring-red-200/80" : undefined}
                            className="w-full"
                            heightClass="h-[38px]"
                          />
                          {renderRegFieldError("regTglJoin")}
                        </div>
                        <div data-field="regPw" className="sm:col-span-2">
                          <label className="block text-[13px] font-medium text-slate-700 mb-1">Buat Password Login*</label>
                          <div className="relative">
                            <input
                              type={regShowPw ? "text" : "password"}
                              name="reg_emp_password"
                              autoComplete="new-password"
                              value={regPw}
                              onChange={(e) => {
                                setRegPw(e.target.value);
                                clearRegFieldError("regPw");
                              }}
                              minLength={5}
                              placeholder="Minimal 5 karakter"
                              className={`w-full pl-3 pr-10 py-2 rounded-md border bg-white ${regErrBorder("regPw")}`}
                            />
                            <button
                              type="button"
                              onClick={() => setRegShowPw((v) => !v)}
                              aria-label={regShowPw ? "Sembunyikan password" : "Lihat password"}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700 cursor-pointer"
                            >
                              {regShowPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          {renderRegFieldError("regPw")}
                        </div>
                      </div>
                    </div>
                  )}

                  {regStep === 2 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div data-field="regNik">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">NIK (16 Digit)*</label>
                        <NumericInput
                          value={regNik}
                          onValueChange={(v) => {
                            setRegNik(v);
                            clearRegFieldError("regNik");
                          }}
                          exactLength={16}
                          showCounter
                          placeholder="320401xxxxxxxxxx"
                          className={`w-full px-3 py-2 rounded-md border ${regErrBorder("regNik")}`}
                        />
                        {renderRegFieldError("regNik")}
                      </div>
                      <div data-field="regKk">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">No KK (16 Digit)*</label>
                        <NumericInput
                          value={regKk}
                          onValueChange={(v) => {
                            setRegKk(v);
                            clearRegFieldError("regKk");
                          }}
                          exactLength={16}
                          showCounter
                          placeholder="320401xxxxxxxxxx"
                          className={`w-full px-3 py-2 rounded-md border ${regErrBorder("regKk")}`}
                        />
                        {renderRegFieldError("regKk")}
                      </div>
                      <div data-field="regNama" className="sm:col-span-2">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Lengkap*</label>
                        <input
                          name="reg_emp_nama"
                          autoComplete="off"
                          value={regNama}
                          onChange={(e) => {
                            setRegNama(e.target.value);
                            clearRegFieldError("regNama");
                          }}
                          placeholder="Nama sesuai KTP"
                          className={`w-full px-3 py-2 rounded-md border ${regErrBorder("regNama")}`}
                        />
                        {renderRegFieldError("regNama")}
                      </div>
                      <div data-field="regHp">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">No HP / WA*</label>
                        <NumericInput
                          name="reg_emp_hp"
                          value={regHp}
                          onValueChange={(v) => {
                            setRegHp(v);
                            clearRegFieldError("regHp");
                          }}
                          minLength={10}
                          maxLength={15}
                          showCounter
                          placeholder="08xxxxxxxxxx"
                          className={`w-full px-3 py-2 rounded-md border ${regErrBorder("regHp")}`}
                        />
                        {renderRegFieldError("regHp")}
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Email (Opsional)</label>
                        <input
                          type="email"
                          name="reg_emp_email"
                          autoComplete="new-password"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className="w-full px-3 py-2 rounded-md border border-slate-300"
                        />
                      </div>
                      <div data-field="regTempatLahir">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Tempat Lahir*</label>
                        <input
                          name="reg_emp_tempat_lahir"
                          autoComplete="off"
                          value={regTempatLahir}
                          onChange={(e) => {
                            setRegTempatLahir(e.target.value);
                            clearRegFieldError("regTempatLahir");
                          }}
                          placeholder="Contoh: Bandung"
                          className={`w-full px-3 py-2 rounded-md border ${regErrBorder("regTempatLahir")}`}
                        />
                        {renderRegFieldError("regTempatLahir")}
                      </div>
                      <div data-field="regTglLahir" className="min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[13px] font-medium text-slate-700">Tanggal Lahir*</label>
                          {regTglLahir && (
                            <span className="text-[11px] font-medium text-brand tabular">
                              {computeAgeYears(regTglLahir, TODAY_DATE)}
                            </span>
                          )}
                        </div>
                        <SingleDatePicker
                          value={regTglLahir}
                          onChange={(iso) => {
                            setRegTglLahir(iso);
                            clearRegFieldError("regTglLahir");
                          }}
                          title="Pilih Tanggal Lahir"
                          ariaLabel="Tanggal Lahir"
                          placeholder="Pilih Tanggal Lahir"
                          borderClass={regErrorField === "regTglLahir" ? "border-red-500 ring-2 ring-red-200/80" : undefined}
                          className="w-full"
                          heightClass="h-[38px]"
                        />
                        {renderRegFieldError("regTglLahir")}
                      </div>
                      <div data-field="regPendidikan">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Pendidikan*</label>
                        <Select
                          value={regPendidikan}
                          onChange={(e) => {
                            setRegPendidikan(e.target.value);
                            clearRegFieldError("regPendidikan");
                          }}
                          className={`w-full px-3 py-2 rounded-md border bg-white ${regErrBorder("regPendidikan")}`}
                        >
                          <option value="">-- Pilih Pendidikan --</option>
                          {EDUCATION_OPTIONS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </Select>
                        {renderRegFieldError("regPendidikan")}
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Agama (Opsional)</label>
                        <Select
                          value={regAgama}
                          onChange={(e) => setRegAgama(e.target.value as ReligionType | "")}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                        >
                          <option value="">-- Pilih Agama --</option>
                          {RELIGION_OPTIONS.map((a) => (
                            <option key={a} value={a}>{a}</option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Jenis Kelamin (Opsional)</label>
                        <Select
                          value={regGender}
                          onChange={(e) => setRegGender(e.target.value as GenderCode | "")}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                        >
                          <option value="">-- Pilih --</option>
                          {GENDER_OPTIONS.map((g) => (
                            <option key={g.value} value={g.value}>{g.label}</option>
                          ))}
                        </Select>
                      </div>
                      <div data-field="regAlamat" className="sm:col-span-2">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Alamat Lengkap*</label>
                        <textarea
                          name="reg_emp_alamat"
                          autoComplete="off"
                          rows={2}
                          value={regAlamat}
                          onChange={(e) => {
                            setRegAlamat(e.target.value);
                            clearRegFieldError("regAlamat");
                          }}
                          placeholder="Sesuai domisili / KTP"
                          className={`w-full px-3 py-2 rounded-md border ${regErrBorder("regAlamat")}`}
                        />
                        {renderRegFieldError("regAlamat")}
                      </div>
                      <div data-field="regIbu">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Ibu Kandung*</label>
                        <input
                          name="reg_emp_ibu"
                          autoComplete="off"
                          value={regIbu}
                          onChange={(e) => {
                            setRegIbu(e.target.value);
                            clearRegFieldError("regIbu");
                          }}
                          placeholder="Nama lengkap ibu kandung"
                          className={`w-full px-3 py-2 rounded-md border ${regErrBorder("regIbu")}`}
                        />
                        {renderRegFieldError("regIbu")}
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Status PTKP (Opsional)</label>
                        <Select
                          value={regPtkp}
                          onChange={(e) => setRegPtkp(e.target.value as PtkpStatus | "")}
                          className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                        >
                          <option value="">-- Pilih Status PTKP --</option>
                          {PTKP_OPTIONS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </Select>
                      </div>
                    </div>
                  )}

                  {regStep === 3 && (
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
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Bank</label>
                            <Select
                              value={regBank}
                              onChange={(e) => {
                                const v = e.target.value;
                                setRegBank(v);
                                if (!v) {
                                  setRegRek("");
                                  setRegNamaRek("");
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
                          <div data-field="regRek">
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">No Rekening</label>
                            <NumericInput
                              value={regRek}
                              onValueChange={(v) => {
                                setRegRek(v);
                                clearRegFieldError("regRek");
                              }}
                              maxLength={20}
                              showCounter
                              placeholder="Kosongkan jika belum punya"
                              className={`w-full px-3 py-2 rounded-md border ${regErrBorder("regRek")}`}
                            />
                            {renderRegFieldError("regRek")}
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Pemilik Rekening (Opsional)</label>
                            <input
                              value={regNamaRek}
                              onChange={(e) => setRegNamaRek(e.target.value)}
                              placeholder="Jika berbeda dengan nama Anda"
                              className="w-full px-3 py-2 rounded-md border border-slate-300"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 pt-1">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600 border-b border-slate-100 pb-1.5">
                          Ukuran Baju &amp; Nomor BPJS (Opsional)
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">Ukuran Baju Seragam</label>
                            <Select
                              value={regShirtSize}
                              onChange={(e) => setRegShirtSize(e.target.value as ShirtSize | "")}
                              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                            >
                              <option value="">-- Belum Tahu / Lewati --</option>
                              {SHIRT_SIZE_OPTIONS.map((sz) => (
                                <option key={sz} value={sz}>{sz}</option>
                              ))}
                            </Select>
                          </div>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">No. KPJ / BPJS TK (jika ada)</label>
                            <input
                              value={regBpjsTkNo}
                              onChange={(e) => setRegBpjsTkNo(e.target.value)}
                              placeholder="Kosongkan jika belum ada"
                              className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                            />
                          </div>
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 mb-1">No. BPJS Kesehatan (jika ada)</label>
                            <input
                              value={regBpjsKesNo}
                              onChange={(e) => setRegBpjsKesNo(e.target.value)}
                              placeholder="Kosongkan jika belum ada"
                              className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {regStep === 4 && (
                    <div className="space-y-4">
                      {/* Upload Dokumen CV PDF (Maks. 2 MB) */}
                      <div className="space-y-1.5">
                        <label className="block text-[13px] font-medium text-slate-700">
                          Upload Dokumen CV (PDF, Maks. 2 MB) — Opsional
                        </label>
                        <input
                          ref={cvInputRef}
                          type="file"
                          accept="application/pdf,.pdf"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setRegError(null);
                            setRegCvError(null);
                            try {
                              const pdf = await readPdfAsDataUrl(file, 2 * 1024 * 1024);
                              setRegCv(pdf);
                            } catch (err) {
                              setRegCv(null);
                              setRegCvError(err instanceof Error ? err.message : "Gagal membaca file CV PDF.");
                            }
                          }}
                        />
                        {regCv ? (
                          <div className="flex items-center justify-between gap-2.5 p-3 rounded-lg border border-emerald-200 bg-emerald-50/60">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileText className="w-5 h-5 text-brand shrink-0" />
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-slate-900 truncate">{regCv.fileName}</div>
                                <div className="text-[11px] text-slate-500 tabular">{formatFileSize(regCv.size)} &bull; PDF</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => cvInputRef.current?.click()}
                                className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Ganti
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRegCv(null);
                                  setRegCvError(null);
                                }}
                                aria-label="Hapus CV"
                                className="p-1.5 rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => cvInputRef.current?.click()}
                            className={`w-full py-3.5 px-4 rounded-lg border border-dashed transition flex flex-col items-center justify-center gap-1 cursor-pointer ${
                              regCvError
                                ? "border-red-400 bg-red-50 hover:bg-red-100/70 text-red-700"
                                : "border-slate-300 bg-slate-50/60 hover:bg-slate-100/70 hover:border-brand/50 text-slate-600"
                            }`}
                          >
                            {regCvError ? (
                              <>
                                <AlertCircle className="w-5 h-5 text-red-600" />
                                <span className="text-[13px] font-semibold text-red-700">
                                  Upload Gagal — Pilih Ulang File CV (.pdf)
                                </span>
                                <span className="text-[11px] text-red-600">
                                  Hanya format PDF &bull; Ukuran maksimal 2 MB
                                </span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-5 h-5 text-brand" />
                                <span className="text-[13px] font-medium text-slate-800">Pilih File CV (.pdf)</span>
                                <span className="text-[11px] text-slate-500">Hanya format PDF &bull; Ukuran maksimal 2 MB</span>
                              </>
                            )}
                          </button>
                        )}
                        {regCvError && (
                          <p
                            role="alert"
                            className="flex items-start gap-1.5 text-xs font-medium text-red-600 leading-relaxed pt-0.5"
                          >
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{regCvError}</span>
                          </p>
                        )}
                      </div>

                      {/* Upload Foto / Scan KTP (JPG/PNG/WebP/PDF, Maks. 2 MB) */}
                      <div className="space-y-1.5">
                        <label className="block text-[13px] font-medium text-slate-700">
                          Upload Foto / Scan KTP (JPG, PNG, WebP, atau PDF, Maks. 2 MB) — Opsional
                        </label>
                        <input
                          ref={ktpInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setRegError(null);
                            setRegKtpError(null);
                            try {
                              const ktp = await readKtpFileAsDataUrl(file, 2 * 1024 * 1024);
                              setRegKtp(ktp);
                            } catch (err) {
                              setRegKtp(null);
                              setRegKtpError(err instanceof Error ? err.message : "Gagal membaca file KTP.");
                            }
                          }}
                        />
                        {regKtp ? (
                          <div className="flex items-center justify-between gap-2.5 p-3 rounded-lg border border-emerald-200 bg-emerald-50/60">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {regKtp.mimeType.startsWith("image/") ? (
                                <img
                                  src={regKtp.dataUrl}
                                  alt="Pratinjau KTP"
                                  className="w-12 h-9 object-cover rounded border border-slate-200 bg-white shrink-0"
                                />
                              ) : (
                                <CreditCard className="w-5 h-5 text-brand shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-slate-900 truncate">{regKtp.fileName}</div>
                                <div className="text-[11px] text-slate-500 tabular">
                                  {formatFileSize(regKtp.size)} &bull; {regKtp.mimeType.startsWith("image/") ? "Foto" : "PDF"}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => ktpInputRef.current?.click()}
                                className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Ganti
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRegKtp(null);
                                  setRegKtpError(null);
                                }}
                                aria-label="Hapus KTP"
                                className="p-1.5 rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => ktpInputRef.current?.click()}
                            className={`w-full py-3.5 px-4 rounded-lg border border-dashed transition flex flex-col items-center justify-center gap-1 cursor-pointer ${
                              regKtpError
                                ? "border-red-400 bg-red-50 hover:bg-red-100/70 text-red-700"
                                : "border-slate-300 bg-slate-50/60 hover:bg-slate-100/70 hover:border-brand/50 text-slate-600"
                            }`}
                          >
                            {regKtpError ? (
                              <>
                                <AlertCircle className="w-5 h-5 text-red-600" />
                                <span className="text-[13px] font-semibold text-red-700">
                                  Upload Gagal — Pilih Ulang File KTP
                                </span>
                                <span className="text-[11px] text-red-600">
                                  JPG, PNG, WebP, atau PDF &bull; Ukuran maksimal 2 MB
                                </span>
                              </>
                            ) : (
                              <>
                                <CreditCard className="w-5 h-5 text-brand" />
                                <span className="text-[13px] font-medium text-slate-800">Pilih Foto / Scan KTP</span>
                                <span className="text-[11px] text-slate-500">
                                  JPG, PNG, WebP, atau PDF &bull; Ukuran maksimal 2 MB
                                </span>
                              </>
                            )}
                          </button>
                        )}
                        {regKtpError && (
                          <p
                            role="alert"
                            className="flex items-start gap-1.5 text-xs font-medium text-red-600 leading-relaxed pt-0.5"
                          >
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{regKtpError}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRegError(null);
                      setRegErrorField(null);
                      if (regStep === 1) setShowRegister(false);
                      else setRegStep((s) => Math.max(1, s - 1));
                    }}
                    className="btn-field px-3.5 rounded-md border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {regStep === 1 ? "Batal" : "Sebelumnya"}
                  </button>
                  {regStep < 4 ? (
                    <button
                      type="button"
                      onClick={goNextRegStep}
                      className="btn-field px-4 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                    >
                      Lanjut &rarr;
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="btn-field px-4 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                    >
                      Kirim Pendaftaran
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

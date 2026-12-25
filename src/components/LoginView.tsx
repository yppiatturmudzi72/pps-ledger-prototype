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
import { DEFAULT_COMPANY_LOGO, DEMO_EMPLOYEE_LOGIN, TODAY_DATE, resolveCompanyLogo } from "@/lib/seed";
import { createDefaultStaffAccounts, getStaffRoleMeta } from "@/lib/staffConfig";
import { formatFileSize, readKtpFileAsDataUrl, readPdfAsDataUrl } from "@/lib/imageUtils";
import { NumericInput } from "./NumericInput";
import Select from "./Select";

export function LoginView() {
  const { login, registerEmployee, data } = useApp();
  const [loginMode, setLoginMode] = useState<"employee" | "staff">("employee");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDemoHelp, setShowDemoHelp] = useState(true);

  // Employee self-registration modal state
  const [showRegister, setShowRegister] = useState(false);
  const [regSubmitted, setRegSubmitted] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regNik, setRegNik] = useState("");
  const [regKk, setRegKk] = useState("");
  const [regHp, setRegHp] = useState("");
  const [regRek, setRegRek] = useState("");
  const [regPw, setRegPw] = useState("");
  const [regShowPw, setRegShowPw] = useState(false);
  const [regLokasiId, setRegLokasiId] = useState(data.locations[0]?.id || "loc-1");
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
  const demoStaffAccounts = (
    data.staffAccounts && data.staffAccounts.length > 0
      ? data.staffAccounts
      : createDefaultStaffAccounts()
  ).filter((s) => s.active);
  const demoMitraAccounts = outsourcingEnabled
    ? (data.mitraAccounts || []).filter((m) => m.active).slice(0, 2)
    : [];

  const openRegisterModal = () => {
    setRegSubmitted(false);
    setRegError(null);
    setRegNik("");
    setRegKk("");
    setRegHp("");
    setRegRek("");
    setRegPw("");
    setRegShowPw(false);
    setRegLokasiId(data.locations[0]?.id || "loc-1");
    setRegCv(null);
    setRegCvError(null);
    setRegKtp(null);
    setRegKtpError(null);
    setShowRegister(true);
  };

  const handleRegisterSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setRegError(null);
    if (regNik.length !== 16) {
      setRegError("NIK wajib tepat 16 digit angka.");
      return;
    }
    if (regKk.length !== 16) {
      setRegError("No KK wajib tepat 16 digit angka.");
      return;
    }
    if (regHp.length < 10) {
      setRegError("No HP / WA minimal 10 digit angka.");
      return;
    }
    if (regRek.length < 6) {
      setRegError("No Rekening minimal 6 digit angka.");
      return;
    }
    if (regPw.trim().length < 5) {
      setRegError("Password akun minimal 5 karakter.");
      return;
    }
    const fd = new FormData(e.currentTarget);
    const res = registerEmployee({
      nik: regNik,
      noKk: regKk,
      nama: String(fd.get("nama")),
      tempatLahir: String(fd.get("tempatLahir")),
      tglLahir: String(fd.get("tglLahir")),
      alamat: String(fd.get("alamat")),
      noHp: regHp,
      pendidikan: String(fd.get("pendidikan")),
      ibuKandung: String(fd.get("ibuKandung")),
      tglJoin: String(fd.get("tglJoin")),
      lokasiId: String(fd.get("lokasiId")),
      bank: String(fd.get("bank")),
      noRek: regRek,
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
      setRegError(res.error || "Gagal mengirim pendaftaran.");
      return;
    }
    setRegSubmitted(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (loginMode === "employee" && identifier.length !== 16) {
      setError("NIK Karyawan wajib tepat 16 digit angka.");
      return;
    }
    const res = login(identifier, password);
    if (!res.ok) setError(res.error || "Gagal masuk.");
  };

  const quickLogin = (u: string, p: string) => {
    setIdentifier(u);
    setPassword(p);
    setError(null);
    const res = login(u, p);
    if (!res.ok) setError(res.error || "Gagal masuk dengan akun demo.");
  };

  const quickLoginDemoEmployee = () => {
    const demoEmp =
      data.employees.find((e) => e.nik === DEMO_EMPLOYEE_LOGIN.username && e.status !== "Resign" && e.status !== "Nonaktif") ||
      data.employees.find((e) => e.status === "Aktif");
    const nik = demoEmp ? demoEmp.nik : DEMO_EMPLOYEE_LOGIN.username;
    const pw = demoEmp ? demoEmp.password : DEMO_EMPLOYEE_LOGIN.password;
    setLoginMode("employee");
    quickLogin(nik, pw);
  };

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-hidden overscroll-x-none touch-pan-y bg-canvas flex flex-col items-center justify-center px-4 py-8">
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

          <div className="grid grid-cols-2 p-1 rounded-md bg-slate-100 border border-slate-200 text-sm font-medium">
            <button
              type="button"
              onClick={() => {
                setLoginMode("employee");
                setIdentifier("");
                setError(null);
              }}
              className={`py-2 rounded transition cursor-pointer ${
                loginMode === "employee" ? "bg-white text-brand font-semibold shadow-xs" : "text-slate-600"
              }`}
            >
              Karyawan (NIK)
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode("staff");
                setIdentifier("");
                setError(null);
              }}
              className={`py-2 rounded transition cursor-pointer ${
                loginMode === "staff" ? "bg-white text-brand font-semibold shadow-xs" : "text-slate-600"
              }`}
            >
              {outsourcingEnabled ? "Admin / PIC Mitra" : "Admin / Korlap"}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
            <div>
              <label htmlFor="login-id" className="block text-[13px] font-medium text-slate-700 mb-1.5">
                {loginMode === "employee"
                  ? "NIK Karyawan (16 Digit)"
                  : outsourcingEnabled
                    ? "Username Admin / Korlap / PIC Mitra"
                    : "Username Admin / Korlap"}
              </label>
              {loginMode === "employee" ? (
                <NumericInput
                  id="login-id"
                  value={identifier}
                  onValueChange={setIdentifier}
                  exactLength={16}
                  showCounter
                  required
                  placeholder="3204011205960001"
                  className="w-full px-3 py-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-brand"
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
                    placeholder={outsourcingEnabled ? "admin / korlap / mitra_jnt" : "admin / korlap / keuangan"}
                    className="w-full pl-9 pr-3 py-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-brand"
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
              className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover active:opacity-95 transition cursor-pointer"
            >
              Masuk
            </button>

            {loginMode === "employee" && (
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

        {/* Discreet Demo Accounts Card for Client Testing */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDemoHelp((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-[13px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand" />
              Akun Demo Pengujian ({demoStaffAccounts.length + 1 + (outsourcingEnabled ? 1 : 0)} Peran{outsourcingEnabled ? " · Termasuk HR & PIC Mitra" : " · Termasuk HR"})
            </span>
            {showDemoHelp ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </button>

          {showDemoHelp && (
            <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2.5 text-[13px]">
              <p className="text-xs text-slate-500">
                Ketuk salah satu peran di bawah untuk masuk langsung, atau ketik manual di form atas:
              </p>
              <div className="space-y-2">
                {demoStaffAccounts.map((acc) => {
                  const meta = getStaffRoleMeta(acc.role, businessMode);
                  const pw = data.settings.accountPasswords?.[acc.id] ?? acc.password;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => quickLogin(acc.username, pw)}
                      className="w-full text-left p-3 rounded-md border border-slate-200 hover:border-brand hover:bg-slate-50 transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900">
                          {meta.label}{" "}
                          <span className="text-xs font-normal text-slate-500">({acc.nama})</span>
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {acc.jabatan}
                          {acc.linkedEmployeeId ? " · Bisa Absen & Slip Mandiri" : ""}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular text-xs text-slate-600">
                        <div>ID: <strong className="text-slate-900">{acc.username}</strong></div>
                        <div>PW: <strong className="text-slate-900">{pw}</strong></div>
                      </div>
                    </button>
                  );
                })}
                {demoMitraAccounts.map((m) => {
                  const loc = data.locations.find((l) => l.id === m.lokasiId);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setLoginMode("staff");
                        quickLogin(m.username, m.password);
                      }}
                      className="w-full text-left p-3 rounded-md border border-brand/30 bg-brand/[0.02] hover:border-brand hover:bg-brand/5 transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-brand">
                          PIC Mitra ({loc?.nama || m.namaPic})
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          Cek kehadiran, sanggahan &amp; approval UCC ({m.namaPic})
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular text-xs text-slate-600">
                        <div>ID: <strong className="text-slate-900">{m.username}</strong></div>
                        <div>PW: <strong className="text-slate-900">{m.password}</strong></div>
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={quickLoginDemoEmployee}
                  className="w-full text-left p-3 rounded-md border border-slate-200 hover:border-brand hover:bg-slate-50 transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900">Karyawan ({DEMO_EMPLOYEE_LOGIN.name})</div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">{DEMO_EMPLOYEE_LOGIN.hint}</div>
                  </div>
                  <div className="text-right shrink-0 tabular text-xs text-slate-600">
                    <div>NIK: <strong className="text-slate-900">…960001</strong></div>
                    <div>PW: <strong className="text-slate-900">{DEMO_EMPLOYEE_LOGIN.password}</strong></div>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Employee Self-Registration Modal */}
      {showRegister && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setShowRegister(false)}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-semibold text-base text-slate-900">Pendaftaran Akun Karyawan Baru</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Akun akan aktif setelah disetujui (ACC) oleh Admin.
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

            {regSubmitted ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="font-bold text-base text-slate-900">Pendaftaran Berhasil Dikirim</h4>
                  <p className="text-[13px] text-slate-600 leading-relaxed max-w-sm mx-auto">
                    Data Anda beserta dokumen CV sudah diterima dan saat ini berstatus <strong>Menunggu ACC</strong>. Anda dapat masuk menggunakan NIK dan password setelah disetujui Admin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowRegister(false);
                    setLoginMode("employee");
                    setIdentifier(regNik);
                    setPassword("");
                  }}
                  className="px-5 py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  Kembali ke Halaman Login
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleRegisterSubmit}
                className="p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm"
              >
                {regError && (
                  <div className="p-3 rounded-md bg-red-50 text-red-700 border border-red-200 text-[13px]">
                    {regError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">NIK (16 Digit)*</label>
                    <NumericInput
                      name="nik"
                      value={regNik}
                      onValueChange={setRegNik}
                      exactLength={16}
                      showCounter
                      required
                      placeholder="320401xxxxxxxxxx"
                      className="w-full px-3 py-2 rounded-md border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">No KK (16 Digit)*</label>
                    <NumericInput
                      name="noKk"
                      value={regKk}
                      onValueChange={setRegKk}
                      exactLength={16}
                      showCounter
                      required
                      placeholder="320401xxxxxxxxxx"
                      className="w-full px-3 py-2 rounded-md border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Lengkap*</label>
                    <input name="nama" required placeholder="Nama sesuai KTP" className="w-full px-3 py-2 rounded-md border border-slate-300" />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">No HP / WA*</label>
                    <NumericInput
                      name="noHp"
                      value={regHp}
                      onValueChange={setRegHp}
                      minLength={10}
                      maxLength={15}
                      showCounter
                      required
                      placeholder="08xxxxxxxxxx"
                      className="w-full px-3 py-2 rounded-md border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Tempat Lahir*</label>
                    <input name="tempatLahir" required placeholder="Contoh: Bandung" className="w-full px-3 py-2 rounded-md border border-slate-300" />
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Tanggal Lahir*</label>
                    <input
                      name="tglLahir"
                      type="date"
                      defaultValue="1998-05-10"
                      required
                      className="w-full max-w-full min-w-0 px-3 py-2 rounded-md border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Lokasi Kerja*</label>
                    <Select
                      name="lokasiId"
                      value={regLokasiId}
                      onChange={(e) => setRegLokasiId(e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                    >
                      {data.locations.map((l) => (
                        <option key={l.id} value={l.id}>{l.nama}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Pendidikan*</label>
                    <Select name="pendidikan" defaultValue="SMA/SMK" className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                      {["SD", "SMP", "SMA/SMK", "D3", "S1", "S2"].map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Bank*</label>
                    <Select name="bank" className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                      {data.banks.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">No Rekening*</label>
                    <NumericInput
                      name="noRek"
                      value={regRek}
                      onValueChange={setRegRek}
                      minLength={6}
                      maxLength={20}
                      showCounter
                      required
                      placeholder="Hanya angka rekening"
                      className="w-full px-3 py-2 rounded-md border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Ibu Kandung*</label>
                    <input name="ibuKandung" required className="w-full px-3 py-2 rounded-md border border-slate-300" />
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Tanggal Bergabung*</label>
                    <input
                      name="tglJoin"
                      type="date"
                      defaultValue={TODAY_DATE}
                      required
                      className="w-full max-w-full min-w-0 px-3 py-2 rounded-md border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Alamat Lengkap*</label>
                  <textarea name="alamat" rows={2} required placeholder="Sesuai domisili / KTP" className="w-full px-3 py-2 rounded-md border border-slate-300" />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Buat Password Login*</label>
                  <div className="relative">
                    <input
                      type={regShowPw ? "text" : "password"}
                      value={regPw}
                      onChange={(e) => setRegPw(e.target.value)}
                      required
                      minLength={5}
                      placeholder="Minimal 5 karakter"
                      className="w-full pl-3 pr-10 py-2 rounded-md border border-slate-300 bg-white"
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
                </div>

                {/* Upload Dokumen CV PDF (Maks. 2 MB) */}
                <div className="space-y-1.5 pt-1">
                  <label className="block text-[13px] font-medium text-slate-700">
                    Upload Dokumen CV (PDF, Maks. 2 MB)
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
                <div className="space-y-1.5 pt-1">
                  <label className="block text-[13px] font-medium text-slate-700">
                    Upload Foto / Scan KTP (JPG, PNG, WebP, atau PDF, Maks. 2 MB)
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

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowRegister(false)}
                    className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    Kirim Pendaftaran
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

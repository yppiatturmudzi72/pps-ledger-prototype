"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock, User, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react";
import { useApp } from "@/lib/store";
import { DEFAULT_COMPANY_LOGO, DEMO_EMPLOYEE_LOGIN, STAFF_ACCOUNTS, resolveCompanyLogo } from "@/lib/seed";
import { NumericInput } from "./NumericInput";

export function LoginView() {
  const { login, data } = useApp();
  const [loginMode, setLoginMode] = useState<"employee" | "staff">("employee");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDemoHelp, setShowDemoHelp] = useState(true);
  const outsourcingEnabled = (data.settings.businessMode || "hybrid") !== "direct";
  const demoMitraAccounts = outsourcingEnabled
    ? (data.mitraAccounts || []).filter((m) => m.active).slice(0, 2)
    : [];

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
    <div className="min-h-dvh bg-canvas flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-[440px] space-y-4">
        {/* Main Login Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-7 space-y-5">
          <div className="flex flex-col items-center text-center space-y-2.5 pt-1">
            <img
              src={resolveCompanyLogo(data.settings.companyLogo)}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_COMPANY_LOGO;
              }}
              alt="Logo Perusahaan"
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
              Akun Demo Pengujian ({outsourcingEnabled ? "5 Peran · Termasuk PIC Mitra" : "4 Peran"})
            </span>
            {showDemoHelp ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
          </button>

          {showDemoHelp && (
            <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2.5 text-[13px]">
              <p className="text-xs text-slate-500">
                Ketuk salah satu peran di bawah untuk masuk langsung, atau ketik manual di form atas:
              </p>
              <div className="space-y-2">
                {STAFF_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => quickLogin(acc.username, acc.password)}
                    className="w-full text-left p-3 rounded-md border border-slate-200 hover:border-brand hover:bg-slate-50 transition flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900">{acc.user.roleLabel}</div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">{acc.hint}</div>
                    </div>
                    <div className="text-right shrink-0 tabular text-xs text-slate-600">
                      <div>ID: <strong className="text-slate-900">{acc.username}</strong></div>
                      <div>PW: <strong className="text-slate-900">{acc.password}</strong></div>
                    </div>
                  </button>
                ))}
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
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Lock,
  Settings2,
  ShieldCheck,
  Unlock,
  X,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, fmtDateId, fmtMonthId, fmtRp } from "@/lib/seed";
import {
  computeFinancialStatements,
  resolveFinanceAccounts,
  resolveFinanceSettings,
  shiftMonth,
} from "@/lib/finance";
import { downloadFinanceExcel } from "@/lib/financeExcel";
import { downloadBackupZip } from "@/lib/backupZip";
import { FinancePrintModal } from "./FinancePrintModal";
import { InteractiveReportModal } from "./InteractiveReportModal";
import Select from "./Select";
import { NumericInput } from "./NumericInput";

export function FinanceReportsTab({
  month,
  onMonthChange,
  locked,
}: {
  month: string;
  onMonthChange: (ym: string) => void;
  locked: boolean;
}) {
  const {
    data,
    settleBpjsObligation,
    settlePpnObligation,
    toggleFinancePeriodLock,
    updateFinanceSettings,
    recordBackupDownloaded,
  } = useApp();

  const isSuperAdmin = data.session?.role === "super_admin";
  const accounts = resolveFinanceAccounts(data);
  const finSettings = resolveFinanceSettings(data);

  const prevMonth = shiftMonth(month, -1);
  const st = useMemo(() => computeFinancialStatements(data, month), [data, month]);
  const prev = useMemo(() => computeFinancialStatements(data, prevMonth), [data, prevMonth]);

  const [printOpen, setPrintOpen] = useState(false);
  const [interactiveOpen, setInteractiveOpen] = useState(false);
  const [reportMenuOpen, setReportMenuOpen] = useState(false);
  const [dlState, setDlState] = useState<"idle" | "downloading" | "done">("idle");
  const dlTimersRef = useRef<number[]>([]);
  const [exporting, setExporting] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  // Custom Month Picker popover state
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(() => {
    const y = Number(month.slice(0, 4));
    return Number.isFinite(y) && y > 2000 ? y : new Date().getFullYear();
  });
  const monthPickerRef = useRef<HTMLDivElement | null>(null);
  const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

  useEffect(() => {
    if (!monthPickerOpen) return;
    const onDocClick = (ev: MouseEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(ev.target as Node)) {
        setMonthPickerOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setMonthPickerOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [monthPickerOpen]);

  useEffect(() => {
    return () => {
      dlTimersRef.current.forEach((id) => window.clearTimeout(id));
      dlTimersRef.current = [];
    };
  }, []);

  const triggerDownloadReport = () => {
    if (dlState !== "idle") return;
    dlTimersRef.current.forEach((id) => window.clearTimeout(id));
    dlTimersRef.current = [];
    setDlState("downloading");
    const t1 = window.setTimeout(() => {
      setDlState("done");
      const t2 = window.setTimeout(() => {
        setReportMenuOpen(true);
        setDlState("idle");
      }, 550);
      dlTimersRef.current.push(t2);
    }, 850);
    dlTimersRef.current.push(t1);
  };

  // Settings form state
  const [autoLimit, setAutoLimit] = useState(String(finSettings.autoApproveLimit || 0));
  const [defInvAcc, setDefInvAcc] = useState(finSettings.defaultInvoiceAccountId);
  const [defPayAcc, setDefPayAcc] = useState(finSettings.defaultPayrollAccountId);
  const [defLoanAcc, setDefLoanAcc] = useState(finSettings.defaultLoanAccountId);
  const [defOpAcc, setDefOpAcc] = useState(finSettings.defaultOperatingAccountId);

  // Lock confirmation inline
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [lockNotes, setLockNotes] = useState("");
  const currentLock = (data.financePeriodLocks || []).find((l) => l.periode === month && l.locked);

  // Quick BPJS & PPN settlement state
  const [bpjsAccId, setBpjsAccId] = useState(finSettings.defaultPayrollAccountId || accounts[0]?.id || "");
  const [bpjsDate, setBpjsDate] = useState(TODAY_DATE);
  const [ppnAccId, setPpnAccId] = useState(finSettings.defaultOperatingAccountId || accounts[0]?.id || "");
  const [ppnDate, setPpnDate] = useState(TODAY_DATE);

  const flash = (kind: "ok" | "err", text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 4500);
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const res = await downloadFinanceExcel(data, month);
      flash("ok", `Excel keuangan berhasil diunduh (${res.sheetCount} sheet).`);
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "Gagal mengekspor Excel.");
    } finally {
      setExporting(false);
    }
  };

  const handleBackupZip = async () => {
    setBackingUp(true);
    try {
      const res = await downloadBackupZip(data, {
        includeExcelReport: true,
        reasonLabel: `Backup Tutup Buku Keuangan ${fmtMonthId(month)}`,
        periode: month,
      });
      recordBackupDownloaded(res.filename, `Backup tutup buku keuangan ${fmtMonthId(month)}`);
      flash("ok", `Arsip backup berhasil diunduh: ${res.filename}`);
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "Gagal membuat arsip backup.");
    } finally {
      setBackingUp(false);
    }
  };

  const handleToggleLock = () => {
    const res = toggleFinancePeriodLock(month, !locked, lockNotes.trim() || undefined);
    if (!res.ok) {
      flash("err", res.error || "Gagal mengubah status tutup buku.");
      return;
    }
    setLockModalOpen(false);
    setLockNotes("");
    flash(
      "ok",
      !locked
        ? `Periode ${fmtMonthId(month)} resmi dikunci (tutup buku).`
        : `Kunci buku periode ${fmtMonthId(month)} dibuka kembali.`
    );
  };

  const handleSettleBpjs = () => {
    if (st.bpjsOutstanding <= 0) return;
    const res = settleBpjsObligation(
      month,
      bpjsAccId,
      bpjsDate,
      st.bpjsOutstanding,
      `Setoran BPJS periode ${fmtMonthId(month)}`
    );
    if (!res.ok) {
      flash("err", res.error || "Gagal mencatat setoran BPJS.");
      return;
    }
    flash("ok", `Setoran BPJS sebesar ${fmtRp(st.bpjsOutstanding)} tercatat dibayar.`);
  };

  const handleSettlePpn = () => {
    if (st.ppnNetPayable <= 0) return;
    const res = settlePpnObligation(
      month,
      ppnAccId,
      ppnDate,
      st.ppnNetPayable,
      `Setoran PPN Neto periode ${fmtMonthId(month)}`
    );
    if (!res.ok) {
      flash("err", res.error || "Gagal mencatat setoran PPN.");
      return;
    }
    flash("ok", `Setoran PPN sebesar ${fmtRp(st.ppnNetPayable)} tercatat dibayar.`);
  };

  const handleSaveSettings = () => {
    const res = updateFinanceSettings({
      autoApproveLimit: Math.max(0, Number(autoLimit) || 0),
      defaultInvoiceAccountId: defInvAcc,
      defaultPayrollAccountId: defPayAcc,
      defaultLoanAccountId: defLoanAcc,
      defaultOperatingAccountId: defOpAcc,
    });
    if (!res.ok) {
      flash("err", res.error || "Gagal menyimpan pengaturan.");
      return;
    }
    flash("ok", "Pengaturan akun default & batas approval berhasil disimpan.");
  };

  const deltaClass = (val: number, invertGood = false) => {
    if (val === 0) return "text-slate-500";
    const good = invertGood ? val < 0 : val > 0;
    return good ? "text-emerald-700" : "text-red-700";
  };

  const plRow = (
    label: string,
    cur: number,
    prv: number,
    opts?: { indent?: boolean; bold?: boolean; topBorder?: boolean; invertGood?: boolean }
  ) => {
    const diff = cur - prv;
    return (
      <tr className={opts?.topBorder ? "border-t border-slate-200 bg-slate-50/70" : "border-t border-slate-100"}>
        <td
          className={`py-2 px-3 text-xs sm:text-[13px] ${opts?.indent ? "pl-6 text-slate-600" : "text-slate-900"} ${
            opts?.bold ? "font-semibold" : ""
          }`}
        >
          {label}
        </td>
        <td
          className={`py-2 px-3 text-right text-xs sm:text-[13px] tabular whitespace-nowrap ${
            opts?.bold ? "font-semibold text-slate-900" : "text-slate-800"
          }`}
        >
          {fmtRp(cur)}
        </td>
        <td className="py-2 px-3 text-right text-xs sm:text-[13px] tabular whitespace-nowrap text-slate-500 hidden sm:table-cell">
          {fmtRp(prv)}
        </td>
        <td
          className={`py-2 px-3 text-right text-xs tabular whitespace-nowrap hidden md:table-cell ${deltaClass(
            diff,
            opts?.invertGood
          )}`}
        >
          {diff > 0 ? "+" : ""}
          {fmtRp(diff)}
        </td>
      </tr>
    );
  };

  const activeLocks = (data.financePeriodLocks || [])
    .filter((l) => l.locked)
    .sort((a, b) => b.periode.localeCompare(a.periode));

  return (
    <div className="space-y-4">
      {/* Toolbar Laporan */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:items-center gap-2">
          {/* Custom Month Picker Popover */}
          <div className="relative lg:flex-1 lg:max-w-[200px]" ref={monthPickerRef}>
            <button
              type="button"
              onClick={() => {
                const y = Number(month.slice(0, 4));
                if (Number.isFinite(y) && y > 2000) setPickerYear(y);
                setMonthPickerOpen((v) => !v);
              }}
              aria-expanded={monthPickerOpen}
              className={`w-full h-9 px-3 rounded-md border text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer whitespace-nowrap ${
                monthPickerOpen
                  ? "border-brand bg-brand/5 text-brand ring-2 ring-brand/15"
                  : "border-slate-300 bg-white text-slate-800 hover:border-slate-400"
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <Calendar className="w-3.5 h-3.5 text-brand shrink-0" />
                <span className="truncate">{fmtMonthId(month)}</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                  monthPickerOpen ? "rotate-180 text-brand" : ""
                }`}
              />
            </button>
            {monthPickerOpen && (
              <div className="absolute left-0 top-full mt-1.5 z-40 w-64 rounded-xl bg-white border border-slate-200 shadow-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    aria-label="Tahun sebelumnya"
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="text-sm font-bold text-slate-900 tabular">{pickerYear}</div>
                  <button
                    type="button"
                    aria-label="Tahun berikutnya"
                    onClick={() => setPickerYear((y) => y + 1)}
                    className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {MONTHS_SHORT.map((lbl, idx) => {
                    const ym = `${pickerYear}-${String(idx + 1).padStart(2, "0")}`;
                    const active = ym === month;
                    return (
                      <button
                        key={ym}
                        type="button"
                        onClick={() => {
                          onMonthChange(ym);
                          setMonthPickerOpen(false);
                        }}
                        className={`h-8 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "bg-brand text-white shadow-sm"
                            : "bg-slate-50 text-slate-700 hover:bg-brand/10 hover:text-brand"
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      const now = new Date();
                      const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
                      onMonthChange(cur);
                      setMonthPickerOpen(false);
                    }}
                    className="text-[11px] font-semibold text-brand hover:underline cursor-pointer"
                  >
                    Bulan Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonthPickerOpen(false)}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Status Periode (uniform h-9) */}
          {locked ? (
            <div className="h-9 px-3 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Terkunci</span>
            </div>
          ) : (
            <div className="h-9 px-3 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
              <Unlock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Periode Terbuka</span>
            </div>
          )}

          {/* Pengaturan Akun */}
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Pengaturan Akun</span>
          </button>

          {/* Excel Keuangan */}
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting}
            className="h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{exporting ? "Menyiapkan..." : "Excel Keuangan"}</span>
          </button>

          {/* Unduh Laporan */}
          <button
            type="button"
            onClick={triggerDownloadReport}
            disabled={dlState !== "idle"}
            className={`col-span-2 sm:col-span-1 h-9 px-3.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition lg:ml-auto ${
              dlState === "done"
                ? "bg-emerald-600 text-white"
                : "bg-brand text-white hover:bg-brand-hover"
            }`}
          >
            {dlState === "done" ? (
              <Check className="w-3.5 h-3.5 shrink-0 animate-check-pop" />
            ) : (
              <Download
                className={`w-3.5 h-3.5 shrink-0 ${
                  dlState === "downloading" ? "animate-download-bob" : ""
                }`}
              />
            )}
            <span>
              {dlState === "done"
                ? "Siap Diunduh"
                : dlState === "downloading"
                ? "Menyiapkan..."
                : "Unduh Laporan"}
            </span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs sm:text-[13px] flex items-center gap-2 ${
            notice.kind === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Pengaturan Akun Default & Approval */}
      {showSettings && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Pengaturan Otomasi Keuangan</h3>
              <p className="text-xs text-slate-500">
                Rekening default untuk sinkronisasi otomatis Invoice, Payroll, Kasbon &amp; batas approval pengeluaran.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Batas Auto-Approve (Rp)
              </label>
              <NumericInput
                value={autoLimit}
                onValueChange={setAutoLimit}
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Akun Default Invoice AR</label>
              <Select
                value={defInvAcc}
                onChange={(e) => setDefInvAcc(e.target.value)}
                className="w-full h-9 rounded-md border border-slate-300 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Akun Default Payroll</label>
              <Select
                value={defPayAcc}
                onChange={(e) => setDefPayAcc(e.target.value)}
                className="w-full h-9 rounded-md border border-slate-300 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Akun Default Kasbon</label>
              <Select
                value={defLoanAcc}
                onChange={(e) => setDefLoanAcc(e.target.value)}
                className="w-full h-9 rounded-md border border-slate-300 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Akun Default Operasional</label>
              <Select
                value={defOpAcc}
                onChange={(e) => setDefOpAcc(e.target.value)}
                className="w-full h-9 rounded-md border border-slate-300 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveSettings}
              className="h-9 px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
            >
              Simpan Pengaturan
            </button>
          </div>
        </div>
      )}

      {/* Laba Rugi (P&L) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Laporan Laba Rugi (Akrual)</h3>
            <p className="text-xs text-slate-500">
              {fmtMonthId(month)} dibandingkan dengan {fmtMonthId(prevMonth)}
            </p>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500">Margin Laba Bersih</div>
            <div
              className={`text-sm font-bold tabular ${
                st.netProfit >= 0 ? "text-emerald-700" : "text-red-700"
              }`}
            >
              {st.netMarginPct.toFixed(1)}%
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                <th className="py-2 px-3">Pos Laporan</th>
                <th className="py-2 px-3 text-right whitespace-nowrap">{fmtMonthId(month)}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap hidden sm:table-cell">{fmtMonthId(prevMonth)}</th>
                <th className="py-2 px-3 text-right whitespace-nowrap hidden md:table-cell">Selisih MoM</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50/50">
                <td colSpan={4} className="py-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Pendapatan
                </td>
              </tr>
              {plRow("Pendapatan Jasa / Invoice Mitra (DPP)", st.revenueUccDpp, prev.revenueUccDpp, { indent: true })}
              {plRow("Pendapatan Usaha / Non-UCC", st.revenueDirect, prev.revenueDirect, { indent: true })}
              {plRow("Pendapatan Admin Koperasi", st.revenueLoanAdmin, prev.revenueLoanAdmin, { indent: true })}
              {plRow("Pendapatan Bunga / Jasa Koperasi", st.revenueLoanInterest, prev.revenueLoanInterest, { indent: true })}
              {plRow("Pemulihan Biaya (Seragam / Admin Bank)", st.revenueRecovery, prev.revenueRecovery, { indent: true })}
              {plRow("Pendapatan Lain-lain", st.revenueOther, prev.revenueOther, { indent: true })}
              {plRow("Total Pendapatan", st.totalRevenue, prev.totalRevenue, { bold: true, topBorder: true })}

              <tr className="bg-slate-50/50 border-t border-slate-200">
                <td colSpan={4} className="py-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  HPP / Biaya Langsung Proyek
                </td>
              </tr>
              {plRow("Beban Gaji Karyawan Mitra / Lapangan", st.cogsMitraSalary, prev.cogsMitraSalary, { indent: true, invertGood: true })}
              {plRow("Biaya Operasional Lapangan & APD", st.cogsSiteExpenses, prev.cogsSiteExpenses, { indent: true, invertGood: true })}
              {plRow("Total HPP / Biaya Langsung", st.totalCogs, prev.totalCogs, { bold: true, topBorder: true, invertGood: true })}
              {plRow(
                `Laba Kotor (${st.grossMarginPct.toFixed(1)}%)`,
                st.grossProfit,
                prev.grossProfit,
                { bold: true, topBorder: true }
              )}

              <tr className="bg-slate-50/50 border-t border-slate-200">
                <td colSpan={4} className="py-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Beban Operasional Kantor (OPEX)
                </td>
              </tr>
              {plRow("Beban Gaji Staff Internal", st.opexInternalSalary, prev.opexInternalSalary, { indent: true, invertGood: true })}
              {plRow("Operasional Kantor, Sewa & Utilitas", st.opexOffice, prev.opexOffice, { indent: true, invertGood: true })}
              {plRow("Biaya Admin & Transfer Bank", st.opexBankFee, prev.opexBankFee, { indent: true, invertGood: true })}
              {plRow("Beban Bunga Pinjaman / Leasing", st.opexInterest, prev.opexInterest, { indent: true, invertGood: true })}
              {plRow("Beban Penyusutan Aset Tetap (Non-Kas)", st.opexDepreciation, prev.opexDepreciation, { indent: true, invertGood: true })}
              {plRow("Total Beban Operasional", st.totalOpex, prev.totalOpex, { bold: true, topBorder: true, invertGood: true })}

              <tr className="border-t-2 border-brand bg-slate-100/80">
                <td className="py-2.5 px-3 text-sm font-bold text-brand">LABA / RUGI BERSIH</td>
                <td className={`py-2.5 px-3 text-right text-sm font-bold tabular whitespace-nowrap ${st.netProfit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {fmtRp(st.netProfit)}
                </td>
                <td className="py-2.5 px-3 text-right text-xs font-semibold tabular whitespace-nowrap text-slate-600 hidden sm:table-cell">
                  {fmtRp(prev.netProfit)}
                </td>
                <td className={`py-2.5 px-3 text-right text-xs font-semibold tabular whitespace-nowrap hidden md:table-cell ${deltaClass(st.netProfit - prev.netProfit)}`}>
                  {st.netProfit - prev.netProfit > 0 ? "+" : ""}
                  {fmtRp(st.netProfit - prev.netProfit)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Arus Kas & Neraca Sederhana */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Arus Kas (Kas Riil)</h3>
            <p className="text-xs text-slate-500">3 pos arus kas masuk &amp; keluar periode {fmtMonthId(month)}.</p>
          </div>
          <div className="p-4 space-y-2.5 text-xs sm:text-[13px]">
            <div className="flex justify-between gap-2 text-slate-700">
              <span>Kas Masuk Operasional</span>
              <span className="tabular font-medium text-emerald-700">{fmtRp(st.cashInOperating)}</span>
            </div>
            <div className="flex justify-between gap-2 text-slate-700">
              <span>Kas Keluar Operasional</span>
              <span className="tabular font-medium text-red-700">({fmtRp(st.cashOutOperating)})</span>
            </div>
            <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 font-semibold text-slate-900">
              <span>Arus Kas Operasional</span>
              <span className="tabular">{fmtRp(st.cashFlowOperating)}</span>
            </div>
            <div className="flex justify-between gap-2 pt-2 text-slate-700">
              <span>Arus Kas Investasi (Aset Tetap)</span>
              <span className="tabular">{fmtRp(st.cashFlowInvesting)}</span>
            </div>
            <div className="flex justify-between gap-2 text-slate-700">
              <span>Arus Kas Pendanaan (Modal − Prive − Hutang)</span>
              <span className="tabular">{fmtRp(st.cashFlowFinancing)}</span>
            </div>
            <div className="flex justify-between gap-2 pt-2.5 border-t-2 border-brand font-bold text-sm text-brand">
              <span>Perubahan Kas Bersih</span>
              <span className={`tabular ${st.netCashFlow >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                {fmtRp(st.netCashFlow)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Neraca Sederhana</h3>
            <p className="text-xs text-slate-500">
              Posisi cut-off per akhir {fmtMonthId(month)} (Total Aset = Total Kewajiban + Ekuitas).
            </p>
          </div>
          <div className="p-4 space-y-2 text-xs sm:text-[13px]">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Aset</div>
            <div className="flex justify-between text-slate-700">
              <span>Kas &amp; Saldo Bank</span>
              <span className="tabular">{fmtRp(st.balanceCashTotal)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Piutang Invoice Mitra (AR)</span>
              <span className="tabular">{fmtRp(st.balanceArOutstanding)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Piutang Kasbon Karyawan (Pokok)</span>
              <span className="tabular">{fmtRp(st.balanceKasbonReceivable)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>PPh 23 Dibayar di Muka</span>
              <span className="tabular">{fmtRp(st.balancePph23Asset)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Aset Tetap (Nilai Buku)</span>
              <span className="tabular">{fmtRp(st.balanceFixedAssetBookValue)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 font-semibold text-slate-900">
              <span>Total Aset</span>
              <span className="tabular">{fmtRp(st.totalAssets)}</span>
            </div>

            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 pt-2">
              Kewajiban
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Hutang Gaji (Payroll Terkunci)</span>
              <span className="tabular">{fmtRp(st.balancePayrollPayable)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Hutang Usaha (Biaya Disetujui Belum Bayar)</span>
              <span className="tabular">{fmtRp(st.balanceAccountsPayable)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Hutang / Titipan BPJS</span>
              <span className="tabular">{fmtRp(st.balanceBpjsPayable)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Hutang PPN Neto (Kumulatif)</span>
              <span className="tabular">{fmtRp(st.balancePpnPayable)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Hutang / Leasing Lainnya</span>
              <span className="tabular">{fmtRp(st.balanceOtherLiabilities)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 font-semibold text-slate-900">
              <span>Total Kewajiban</span>
              <span className="tabular">{fmtRp(st.totalLiabilities)}</span>
            </div>

            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 pt-2">
              Ekuitas
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Modal &amp; Saldo Awal</span>
              <span className="tabular">{fmtRp(st.balanceEquityPaidIn)}</span>
            </div>
            {st.balanceEquityDrawings > 0 && (
              <div className="flex justify-between text-slate-700">
                <span>Prive / Penarikan Pemilik</span>
                <span className="tabular text-red-700">({fmtRp(st.balanceEquityDrawings)})</span>
              </div>
            )}
            <div className="flex justify-between text-slate-700">
              <span>Laba Ditahan &amp; Periode Berjalan</span>
              <span className="tabular">{fmtRp(st.balanceRetainedEarnings)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t-2 border-brand font-bold text-sm text-brand">
              <span>Total Ekuitas</span>
              <span className="tabular">{fmtRp(st.balanceEquityNet)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Rekap Pajak & BPJS */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Rekap Pajak &amp; Kewajiban BPJS Bulanan</h3>
          <p className="text-xs text-slate-500">
            Ringkasan PPN Keluaran/Masukan, kredit pajak PPh 23 dari mitra, dan setoran iuran BPJS karyawan.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="border border-slate-200 rounded-lg p-3">
            <div className="text-[11px] font-medium text-slate-500">PPN Kurang Bayar Neto</div>
            <div className={`text-base font-bold tabular mt-1 ${st.ppnNetPayable > 0 ? "text-amber-700" : "text-emerald-700"}`}>
              {fmtRp(st.ppnNetPayable)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular">
              Keluaran {fmtRp(st.ppnOutput)} − Masukan {fmtRp(st.ppnInput)}
              {st.ppnPaid > 0 ? ` − Setor ${fmtRp(st.ppnPaid)}` : ""}
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-3">
            <div className="text-[11px] font-medium text-slate-500">PPh 23 Dibayar di Muka</div>
            <div className="text-base font-bold tabular text-slate-900 mt-1">{fmtRp(st.pph23Prepaid)}</div>
            <div className="text-[11px] text-slate-500 mt-1">Dari bukti potong pelunasan AR</div>
          </div>
          <div className="border border-slate-200 rounded-lg p-3">
            <div className="text-[11px] font-medium text-slate-500">BPJS Terpotong / Disetor</div>
            <div className="text-base font-bold tabular text-slate-900 mt-1">{fmtRp(st.bpjsWithheld)}</div>
            <div className="text-[11px] text-slate-500 mt-1 tabular">Sudah disetor: {fmtRp(st.bpjsPaid)}</div>
          </div>
          <div className="border border-slate-200 rounded-lg p-3">
            <div className="text-[11px] font-medium text-slate-500">Sisa BPJS Belum Disetor</div>
            <div
              className={`text-base font-bold tabular mt-1 ${
                st.bpjsOutstanding > 0 ? "text-amber-700" : "text-emerald-700"
              }`}
            >
              {fmtRp(st.bpjsOutstanding)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {st.bpjsOutstanding > 0 ? "Perlu disetor ke BPJS" : "Sudah lunas / nihil"}
            </div>
          </div>
        </div>
        {st.ppnNetPayable > 0 && !locked && (
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(180px,1fr)_168px_auto] items-end gap-2 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Bayar PPN dari Rekening</label>
              <Select
                value={ppnAccId}
                onChange={(e) => setPpnAccId(e.target.value)}
                className="w-full rounded-md border border-slate-300 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Tanggal Setor PPN</label>
              <input
                type="date"
                value={ppnDate}
                onChange={(e) => setPpnDate(e.target.value)}
                className="w-full px-2.5 rounded-md border border-slate-300 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleSettlePpn}
              className="btn-field px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              Catat Setor PPN ({fmtRp(st.ppnNetPayable)})
            </button>
          </div>
        )}
        {st.bpjsOutstanding > 0 && !locked && (
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(180px,1fr)_168px_auto] items-end gap-2 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Bayar BPJS dari Rekening</label>
              <Select
                value={bpjsAccId}
                onChange={(e) => setBpjsAccId(e.target.value)}
                className="w-full rounded-md border border-slate-300 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Tanggal Setor BPJS</label>
              <input
                type="date"
                value={bpjsDate}
                onChange={(e) => setBpjsDate(e.target.value)}
                className="w-full px-2.5 rounded-md border border-slate-300 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleSettleBpjs}
              className="btn-field px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              Catat Setoran BPJS ({fmtRp(st.bpjsOutstanding)})
            </button>
          </div>
        )}
      </div>

      {/* Tutup Buku Bulanan & Backup Arsip */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-brand shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Tutup Buku Bulanan &amp; Backup ZIP</h3>
              <p className="text-xs text-slate-500">
                {locked && currentLock
                  ? `Dikunci oleh ${currentLock.lockedBy} pada ${fmtDateId(currentLock.lockedAt)}. Transaksi periode ${fmtMonthId(month)} bersifat read-only.`
                  : "Kunci periode setelah rekonsiliasi selesai agar laporan tidak berubah tidak sengaja."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBackupZip}
              disabled={backingUp}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5" /> {backingUp ? "Mengarsipkan..." : "Backup ZIP Lengkap"}
            </button>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setLockModalOpen(true)}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  locked
                    ? "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "bg-slate-900 text-white hover:bg-slate-800"
                }`}
              >
                {locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {locked ? "Buka Kunci Buku" : `Tutup Buku ${fmtMonthId(month)}`}
              </button>
            )}
          </div>
        </div>
        {activeLocks.length > 0 && (
          <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 flex flex-wrap gap-2">
            <span className="font-medium text-slate-500">Periode terkunci:</span>
            {activeLocks.map((l) => (
              <span
                key={l.periode}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
              >
                <Lock className="w-3 h-3" /> {fmtMonthId(l.periode)}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Modal Konfirmasi Tutup / Buka Buku */}
      {lockModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setLockModalOpen(false)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-4 shadow-xl">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {locked ? `Buka Kunci Periode ${fmtMonthId(month)}?` : `Tutup Buku Periode ${fmtMonthId(month)}?`}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {locked
                  ? "Setelah dibuka, transaksi dan pembayaran pada bulan ini dapat ditambah atau diubah kembali."
                  : "Setelah ditutup, seluruh pencatatan baru, edit, hapus, dan pelunasan pada bulan ini akan diblokir untuk menjaga integritas laporan."}
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan (opsional)</label>
              <input
                type="text"
                value={lockNotes}
                onChange={(e) => setLockNotes(e.target.value)}
                placeholder="Contoh: Rekonsiliasi rekening bank selesai"
                className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLockModalOpen(false)}
                className="h-9 px-3.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleToggleLock}
                className="h-9 px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
              >
                {locked ? "Ya, Buka Kunci" : "Ya, Tutup Buku"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pilih Format Unduh Laporan */}
      {reportMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setReportMenuOpen(false)}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Pilih Format Laporan — {fmtMonthId(month)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih tampilan interaktif modern atau dokumen PDF resmi ber-kop surat.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setReportMenuOpen(false)}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setReportMenuOpen(false);
                  setInteractiveOpen(true);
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
                    Grafik tren 6 bulan, donat komposisi, filter unit/mitra, insight otomatis &amp; unduh file HTML offline.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReportMenuOpen(false);
                  setPrintOpen(true);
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
                    Ringkasan KPI visual + Laba Rugi, Arus Kas &amp; Neraca ber-kop surat siap cetak atau simpan PDF.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      <InteractiveReportModal
        open={interactiveOpen}
        onClose={() => setInteractiveOpen(false)}
        data={data}
        month={month}
        onMonthChange={onMonthChange}
        locked={locked}
        preparedBy={data.session?.name || "Finance"}
        onOpenPdf={() => setPrintOpen(true)}
      />

      <FinancePrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        settings={data.settings}
        statements={st}
        preparedBy={data.session?.name || "Finance"}
      />
    </div>
  );
}

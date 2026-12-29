"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  LogOut,
  Printer,
  X,
  Camera,
  Calendar,
  Image as ImageIcon,
  ChevronRight,
  Clock,
  CalendarClock,
  Trash2,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, TODAY_DATE, addDaysIso, fmtDateId, fmtMonthId, fmtRp, fmtWeekRangeShort, getKoperasiSchedule, getPayrollSummary, getWeekMondayIso } from "@/lib/seed";
import type { AttendanceCorrection, AttendanceRecord, LoanRequest } from "@/lib/types";
import { resolveEmployeeShiftForDate, resolveEmployeeWorkRule } from "@/lib/workRules";
import { buildLoanInstallmentSchedule } from "@/lib/hrPayrollExtras";
import { readAndCompressAvatar } from "@/lib/imageUtils";
import { AttendanceHistoryPdfModal, AttendancePhotoModal, ProofModal, SlipGajiModal, StatusBadge } from "./ui";
import { NumericInput } from "./NumericInput";
import { EmployeePhotoAttendance } from "./EmployeePhotoAttendance";
import { EmployeeDashboardView } from "./EmployeeDashboardView";
import { EmployeeLeaveStatusSection, LeaveRequestModal } from "./EmployeeLeavePanel";
import { KasbonDocumentPrintModal, type KasbonDocMode } from "./KasbonDocumentPrintModal";
import { MonthPicker } from "./DateRangePicker";

const WEEK_DAYS_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function getAccessMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function EmployeePortalView({
  tab,
  onChangeTab,
  absenCameraTick = 0,
}: {
  tab: "beranda" | "absen" | "riwayat" | "gaji" | "slip" | "kasbon" | "profil";
  onChangeTab: (t: "beranda" | "absen" | "riwayat" | "gaji" | "slip" | "kasbon" | "profil") => void;
  absenCameraTick?: number;
}) {
  const { data, submitCorrection, createLoan, cancelLoan, changeEmployeePassword, updateEmployeePhoto, setSlipEmpId, showToast, logout } = useApp();
  const profilePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const emp = data.employees.find((e) => e.id === data.session?.karyawanId) || data.employees[0];
  const loc = data.locations.find((l) => l.id === emp.lokasiId) || data.locations[0];
  const empRule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
  const empDefaultShift = data.shifts.find((s) => s.id === emp.defaultShiftId) || data.shifts[0];
  const sum = getPayrollSummary(data, emp.id);
  const sched = getKoperasiSchedule(data.settings);
  const weekMonday = useMemo(() => getWeekMondayIso(TODAY_DATE), []);
  const thisWeekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysIso(weekMonday, i)), [weekMonday]);

  const [absenSubTab, setAbsenSubTab] = useState<"foto" | "riwayat">("foto");
  const [historySlip, setHistorySlip] = useState<{
    periode: string;
    periodId?: string;
    isFinal: boolean;
    statusLabel: string;
  } | null>(null);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  // Filter Riwayat Absensi: langsung aktif pada bulan saat akses aplikasi (tanpa filter pencarian)
  const [histMonth, setHistMonth] = useState<string>(() => getAccessMonthIso());
  const [histStatus, setHistStatus] = useState("all");
  const [histMethod, setHistMethod] = useState("all");

  useEffect(() => {
    setAbsenSubTab("foto");
  }, [absenCameraTick]);

  const effectiveAbsenSubTab: "foto" | "riwayat" = tab === "riwayat" ? "riwayat" : absenSubTab;

  const [corTarget, setCorTarget] = useState<AttendanceRecord | null>(null);
  const [corDetail, setCorDetail] = useState<AttendanceCorrection | null>(null);
  const [corStatus, setCorStatus] = useState(empRule.wageMode === "block" ? "Penuh" : String(empRule.standardHours));
  const [corReason, setCorReason] = useState("");
  const [photoViewRec, setPhotoViewRec] = useState<AttendanceRecord | null>(null);

  // 2-step kasbon modal
  const maxLoanTenor = Math.max(1, Math.min(6, data.settings.maxLoanTenorMonths ?? 3));
  const [loanStep, setLoanStep] = useState<0 | 1 | 2>(0);
  const [loanNominal, setLoanNominal] = useState(Math.min(200000, sum.sisaLimit || 50000));
  const [loanTenor, setLoanTenor] = useState<number>(1);
  const [loanNote, setLoanNote] = useState("");
  const [loanErr, setLoanErr] = useState<string | null>(null);
  const [viewProof, setViewProof] = useState<LoanRequest | null>(null);
  const [kasbonDoc, setKasbonDoc] = useState<{ loan: LoanRequest; mode: KasbonDocMode } | null>(null);

  // Change password state
  const [pwErr, setPwErr] = useState<string | null>(null);

  const myAtt = useMemo(
    () =>
      data.attendance
        .filter((a) => a.karyawanId === emp.id)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [data.attendance, emp.id]
  );

  const filteredAtt = useMemo(() => {
    return myAtt.filter((a) => {
      if (histMonth && !a.tanggal.startsWith(histMonth)) return false;
      if (histStatus === "hadir" && !(a.durasiJam > 0 || ["Penuh", "Setengah Hari", "Kurang Jam"].includes(a.status))) return false;
      if (histStatus === "masuk" && a.status !== "Masuk") return false;
      if (["Izin", "Sakit", "Cuti", "Libur", "Alpa"].includes(histStatus) && a.status !== histStatus) return false;
      if (histMethod === "selfie" && a.checkInMethod !== "photo_gps") return false;
      if (histMethod === "korlap" && a.checkInMethod === "photo_gps") return false;
      return true;
    });
  }, [myAtt, histMonth, histStatus, histMethod]);

  const { rows: pagedAtt, pager: attPager } = usePaged(filteredAtt, 5);
  const hasFilterOverride = histStatus !== "all" || histMethod !== "all";

  const todayRec = myAtt.find((a) => a.tanggal === TODAY_DATE);
  const myCors = data.corrections.filter((c) => c.karyawanId === emp.id);
  const pendingCorCount = myCors.filter((c) => c.status === "Menunggu").length;
  const myLoans = data.loans.filter((l) => l.karyawanId === emp.id);
  const canApplyLoan = sched.open && !data.settings.payrollLocked && sum.sisaLimit >= data.settings.minLoan;

  const openCorrection = (a: AttendanceRecord) => {
    setCorTarget(a);
    setCorStatus(empRule.wageMode === "block" ? "Penuh" : String(empRule.standardHours));
    setCorReason("");
  };

  const slipHistory = useMemo(() => {
    const items: {
      key: string;
      periode: string;
      periodId?: string;
      title: string;
      subtitle: string;
      badgeStatus: string;
      statusLabel: string;
      isFinal: boolean;
      summary: ReturnType<typeof getPayrollSummary>;
    }[] = [];
    const seenKeys = new Set<string>();
    const coveredMonths = new Set<string>();

    // 1. Dari periode payroll resmi yang sesuai lokasi karyawan (atau global)
    const relevantPeriods = (data.payrollPeriods || [])
      .filter((p) => !p.lokasiId || p.lokasiId === emp.lokasiId)
      .slice()
      .sort((a, b) => b.endDate.localeCompare(a.endDate));

    for (const p of relevantPeriods) {
      const key = `p:${p.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      coveredMonths.add(p.periodeBulan);
      const isFinal = p.status === "Terkunci" || p.status === "Dibayar";
      const s = getPayrollSummary(data, emp.id, p.periodeBulan, p.id);
      items.push({
        key,
        periode: p.periodeBulan,
        periodId: p.id,
        title: p.nama,
        subtitle: `${fmtDateId(p.startDate)} – ${fmtDateId(p.endDate)}`,
        badgeStatus: p.status === "Dibayar" ? "Dibayar" : p.status === "Terkunci" ? "Terkunci" : p.status === "Diproses" ? "Diproses" : "Draft",
        statusLabel: p.status === "Dibayar" ? "SUDAH DIBAYAR" : p.status === "Terkunci" ? "FINAL / RESMI" : "ESTIMASI BERJALAN",
        isFinal,
        summary: s,
      });
    }

    // 2. Bulan-bulan lain yang punya catatan absensi, potongan, atau kasbon (+ periode berjalan)
    const monthSet = new Set<string>([CURRENT_PERIOD]);
    myAtt.forEach((a) => {
      if (a.tanggal.length >= 7) monthSet.add(a.tanggal.slice(0, 7));
    });
    data.deductions.forEach((d) => {
      if (d.karyawanId === emp.id && d.periode) monthSet.add(d.periode);
    });
    myLoans.forEach((l) => {
      if (l.periode) monthSet.add(l.periode);
    });

    Array.from(monthSet)
      .filter((m) => !coveredMonths.has(m))
      .sort((a, b) => b.localeCompare(a))
      .forEach((m) => {
        const isCurrent = m === CURRENT_PERIOD;
        const isFinal = isCurrent ? data.settings.payrollLocked : true;
        const s = getPayrollSummary(data, emp.id, m);
        if (!isCurrent && s.hadir === 0 && s.totalPotongan === 0 && s.upahPokok === 0) return;
        items.push({
          key: `m:${m}`,
          periode: m,
          title: `Slip Gaji ${fmtMonthId(m)}`,
          subtitle: isCurrent ? "Periode berjalan saat ini" : "Rekap bulanan",
          badgeStatus: isFinal ? "Aktif" : "Menunggu",
          statusLabel: isFinal ? "FINAL / RESMI" : "ESTIMASI BERJALAN",
          isFinal,
          summary: s,
        });
      });

    return items;
  }, [data, emp.id, emp.lokasiId, myAtt, myLoans]);

  const showSlipTab = tab === "slip" || tab === "gaji";

  return (
    <div className="space-y-4">
      {tab === "beranda" && (
        <EmployeeDashboardView
          emp={emp}
          loc={loc}
          onChangeTab={(nextTab) => {
            if (nextTab === "absen") setAbsenSubTab("foto");
            if (nextTab === "riwayat") setAbsenSubTab("riwayat");
            onChangeTab(nextTab);
          }}
          onOpenHistory={() => {
            setAbsenSubTab("riwayat");
            onChangeTab("absen");
          }}
          onOpenPhoto={setPhotoViewRec}
        />
      )}

      {(tab === "absen" || tab === "riwayat") && (
        <div className="space-y-4">
          {/* Sub-tab gaya segmented tanpa ikon seragam UCC */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto w-fit max-w-full">
            <button
              type="button"
              onClick={() => {
                setAbsenSubTab("foto");
                if (tab === "riwayat") onChangeTab("absen");
              }}
              className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                effectiveAbsenSubTab === "foto"
                  ? "bg-white text-brand font-semibold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Absen Selfie
            </button>
            <button
              type="button"
              onClick={() => {
                setAbsenSubTab("riwayat");
                if (tab === "riwayat") return;
              }}
              className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                effectiveAbsenSubTab === "riwayat"
                  ? "bg-white text-brand font-semibold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Riwayat Absen ({myAtt.length})</span>
              {pendingCorCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-800 font-bold tabular">
                  {pendingCorCount}
                </span>
              )}
            </button>
          </div>

          {effectiveAbsenSubTab === "foto" ? (
            <div className="space-y-4">
              <EmployeePhotoAttendance
                emp={emp}
                loc={loc}
                todayRec={todayRec}
                onOpenPhoto={setPhotoViewRec}
                onGoDashboard={() => onChangeTab("beranda")}
                onOpenLeaveModal={() => setLeaveModalOpen(true)}
                mobileCameraTrigger={absenCameraTick}
              />

              {/* Jadwal Shift Mingguan Karyawan (Rotasi Shift dalam 1 Minggu) */}
              <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-[15px] text-slate-900 inline-flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-brand shrink-0" />
                    <span>Jadwal Shift Minggu Ini</span>
                  </div>
                  <span className="text-xs text-slate-500 tabular">{fmtWeekRangeShort(weekMonday)}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                  {thisWeekDates.map((iso, idx) => {
                    const sInfo = resolveEmployeeShiftForDate(data, emp, iso);
                    const isToday = iso === TODAY_DATE;
                    return (
                      <div
                        key={iso}
                        className={`p-2.5 rounded-md border text-xs space-y-0.5 ${
                          isToday
                            ? "border-brand bg-brand/5"
                            : sInfo.isOff
                            ? "border-slate-200 bg-slate-50/70"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className={`font-semibold ${isToday ? "text-brand" : "text-slate-700"}`}>
                            {WEEK_DAYS_SHORT[idx]} {iso.slice(8)}
                          </span>
                          {isToday && <span className="text-[10px] font-bold text-brand uppercase">Hari Ini</span>}
                        </div>
                        <div className={`font-bold tabular ${sInfo.isOff ? "text-slate-400" : "text-slate-900"}`}>
                          {sInfo.isOff ? "LIBUR" : sInfo.shift.kode}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular truncate">
                          {sInfo.isOff ? "Off" : `${sInfo.shift.jamMasuk}–${sInfo.shift.jamPulang}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Status Pengajuan Izin, Lembur & Tukar Shift + Progress Bar */}
              <EmployeeLeaveStatusSection
                empId={emp.id}
                locName={loc.nama}
              />
            </div>
          ) : (
            <section className="space-y-3.5 text-sm">
              {/* Bar Filter Ringkas (Bulan aktif otomatis, Status, Metode, Unduh PDF — Tanpa Pencarian) */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-base tracking-tight text-slate-900">
                      Riwayat Absensi — {fmtMonthId(histMonth)}
                    </h2>
                    <p className="text-xs text-slate-500 tabular mt-0.5">
                      {filteredAtt.length} catatan ditampilkan
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {hasFilterOverride && (
                      <button
                        type="button"
                        onClick={() => {
                          setHistStatus("all");
                          setHistMethod("all");
                        }}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs text-slate-600 font-medium hover:bg-slate-50 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPdfModalOpen(true)}
                      className="px-3 py-1.5 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" /> Unduh PDF
                    </button>
                  </div>
                </div>

                {/* Filter Ukuran Ringkas (.compact-controls) */}
                <div className="compact-controls grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <MonthPicker
                    value={histMonth}
                    onChange={(ym) => {
                      if (ym) setHistMonth(ym);
                    }}
                    ariaLabel="Filter bulan riwayat absensi"
                    title="Pilih Bulan Riwayat"
                    heightClass="h-[38px] sm:h-9"
                  />

                  <Select
                    value={histStatus}
                    onChange={(e) => setHistStatus(e.target.value)}
                    aria-label="Filter status kehadiran"
                    className="w-full border border-slate-300 bg-white"
                  >
                    <option value="all">Semua Status</option>
                    <option value="hadir">Hadir (Selesai Shift)</option>
                    <option value="masuk">Sedang Masuk</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Cuti">Cuti</option>
                    <option value="Libur">Libur</option>
                    <option value="Alpa">Alpa</option>
                  </Select>

                  <Select
                    value={histMethod}
                    onChange={(e) => setHistMethod(e.target.value)}
                    aria-label="Filter metode absen"
                    className="w-full border border-slate-300 bg-white"
                  >
                    <option value="all">Semua Metode</option>
                    <option value="selfie">Selfie GPS</option>
                    <option value="korlap">Input Korlap</option>
                  </Select>
                </div>
              </div>

              {/* Status Koreksi Anda — Klik untuk Pop-up Detail */}
              {myCors.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900">Status Koreksi Anda ({myCors.length})</span>
                    <span className="text-xs text-slate-400">Ketuk untuk detail</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {myCors.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCorDetail(c)}
                        className="w-full text-left py-2.5 px-2 rounded-md hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer transition"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[13px] tabular text-slate-900">
                            {fmtDateId(c.tanggal)}: {c.statusLama} &rarr; {Number.isInteger(Number(c.statusDiajukan)) ? `${c.statusDiajukan} Jam` : c.statusDiajukan}
                          </div>
                          <div className={`text-xs truncate mt-0.5 ${c.alasanTolak ? "text-red-700" : "text-slate-500"}`}>
                            {c.alasanTolak || c.alasan}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <StatusBadge status={c.status} />
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Daftar Riwayat: KARTU di HP (< md) agar tanpa scroll horizontal, TABEL di Laptop/Tablet (>= md) */}
              {pagedAtt.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500 space-y-2.5">
                  <div className="font-medium text-sm text-slate-700">
                    Belum ada catatan absensi pada bulan {fmtMonthId(histMonth)}.
                  </div>
                  {histMonth !== CURRENT_PERIOD && myAtt.some((a) => a.tanggal.startsWith(CURRENT_PERIOD)) && (
                    <button
                      type="button"
                      onClick={() => setHistMonth(CURRENT_PERIOD)}
                      className="px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold cursor-pointer"
                    >
                      Lihat Periode {fmtMonthId(CURRENT_PERIOD)}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* TAMPILAN KARTU KHUSUS HP (< md) */}
                  <div className="md:hidden space-y-2.5">
                    {pagedAtt.map((a) => (
                      <div key={a.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 tabular flex items-center gap-1.5">
                              <span>{fmtDateId(a.tanggal)}</span>
                              {a.tanggal === TODAY_DATE && (
                                <span className="text-xs font-bold text-brand uppercase">Hari Ini</span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 tabular inline-flex items-center gap-1 mt-0.5">
                              <Clock className="w-3.5 h-3.5" />
                              {a.durasiJam > 0
                                ? `${a.jamMasuk}–${a.jamPulang} WIB`
                                : a.status === "Masuk"
                                  ? `Masuk ${a.jamMasuk} WIB`
                                  : "Tidak ada jam kerja"}
                              {a.shiftName ? ` · ${a.shiftName}` : ""}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <StatusBadge status={a.status} />
                            {a.manualOverride && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 whitespace-nowrap">
                                Diubah Admin
                              </span>
                            )}
                          </div>
                        </div>

                        {((a.overtimeHours || 0) > 0 || (a.lateMinutes || 0) > 0) && (
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular">
                            {(a.overtimeHours || 0) > 0 && (
                              <span className="text-teal-700 font-medium">
                                Lembur +{a.overtimeHours}j (+{fmtRp(a.nominalLembur || 0)})
                              </span>
                            )}
                            {(a.lateMinutes || 0) > 0 && (
                              <span className="text-red-700 font-medium">
                                Telat {a.lateMinutes} mnt{(a.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(a.nominalDendaTelat || 0)})` : ""}
                              </span>
                            )}
                          </div>
                        )}

                        {a.manualOverride && (
                          <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-2 leading-relaxed">
                            <span className="font-semibold">Diubah manual oleh {a.manualOverrideBy || "Admin"}</span>
                            {a.manualOverrideReason ? `: ${a.manualOverrideReason}` : ""}
                          </div>
                        )}

                        {a.catatan && (!a.manualOverride || a.catatan !== a.manualOverrideReason) && (
                          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded px-2.5 py-2 leading-relaxed">
                            {a.catatan}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          {emp.isInternalStaff || sum.salaryType === "monthly_fixed" ? (
                            <div>
                              <div className="text-xs text-slate-500">Kedisiplinan</div>
                              <div className="text-[13px] font-semibold tabular">
                                {a.status === "Alpa" ? (
                                  <span className="text-red-700">Alpa (Prorata)</span>
                                ) : (a.lateMinutes || 0) > 0 ? (
                                  <span className="text-amber-800">Telat {a.lateMinutes} mnt</span>
                                ) : a.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(a.status) ? (
                                  <span className="text-emerald-700">
                                    Tepat Waktu{a.durasiJam > 0 ? ` · ${a.durasiJam}j` : ""}
                                  </span>
                                ) : (
                                  <span className="text-slate-600">{a.status}</span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <div className="text-xs text-slate-500">Estimasi Upah</div>
                              <div className="text-[15px] font-bold tabular text-slate-900">{fmtRp(a.nominalUpah)}</div>
                            </div>
                          )}
                          <div className="flex items-center gap-2">
                            {(a.photoIn || a.photoOut) ? (
                              <button
                                type="button"
                                onClick={() => setPhotoViewRec(a)}
                                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white text-[13px] text-slate-700 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-brand" /> Foto
                              </button>
                            ) : (a.archivedEvidence?.photoIn || a.archivedEvidence?.photoOut) ? (
                              <button
                                type="button"
                                onClick={() => setPhotoViewRec(a)}
                                className="px-3 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-[13px] text-amber-900 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-amber-700" /> Arsip Bukti
                              </button>
                            ) : null}
                            {!data.settings.payrollLocked && (
                              <button
                                type="button"
                                onClick={() => openCorrection(a)}
                                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white text-[13px] text-slate-700 font-medium cursor-pointer"
                              >
                                Koreksi
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}

                    <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
                      <Pager p={attPager} compact />
                    </div>
                  </div>

                  {/* TAMPILAN TABEL KHUSUS LAPTOP / TABLET (>= md) */}
                  <div className="hidden md:block bg-white border border-slate-200 rounded-lg overflow-hidden">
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
                              {emp.isInternalStaff || sum.salaryType === "monthly_fixed" ? "Kedisiplinan" : "Upah"}
                            </th>
                            <th className="py-3 px-3.5 whitespace-nowrap text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pagedAtt.map((a) => (
                            <tr key={a.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-3.5">
                                <div className="font-semibold text-slate-900 tabular flex items-center gap-1.5 whitespace-nowrap">
                                  <span>{fmtDateId(a.tanggal)}</span>
                                  {a.tanggal === TODAY_DATE && (
                                    <span className="text-[11px] font-bold text-brand uppercase">Hari Ini</span>
                                  )}
                                </div>
                                {a.catatan ? (
                                  <div className="text-xs text-slate-500 truncate max-w-[220px] xl:max-w-[300px]" title={a.catatan}>
                                    {a.catatan}
                                  </div>
                                ) : (
                                  <div className="text-xs text-slate-400">&mdash;</div>
                                )}
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap">
                                <div className="tabular text-slate-800 font-medium">
                                  {a.durasiJam > 0
                                    ? `${a.jamMasuk}–${a.jamPulang} WIB`
                                    : a.status === "Masuk"
                                      ? `Masuk ${a.jamMasuk} WIB`
                                      : "-"}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {a.shiftName || (a.durasiJam > 0 ? `${a.durasiJam} jam kerja` : "-")}
                                </div>
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap tabular text-xs">
                                {(a.overtimeHours || 0) > 0 || (a.lateMinutes || 0) > 0 ? (
                                  <div className="space-y-0.5">
                                    {(a.overtimeHours || 0) > 0 && (
                                      <div className="text-teal-700 font-medium">
                                        Lembur +{a.overtimeHours}j (+{fmtRp(a.nominalLembur || 0)})
                                      </div>
                                    )}
                                    {(a.lateMinutes || 0) > 0 && (
                                      <div className="text-red-700 font-medium">
                                        Telat {a.lateMinutes} mnt{(a.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(a.nominalDendaTelat || 0)})` : ""}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap">
                                <div className="flex flex-col items-start gap-1">
                                  <StatusBadge status={a.status} />
                                  {a.manualOverride && (
                                    <span
                                      className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800"
                                      title={a.manualOverrideReason || `Diubah manual oleh ${a.manualOverrideBy || "Admin"}`}
                                    >
                                      Diubah Admin
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap">
                                {a.photoIn || a.photoOut ? (
                                  <button
                                    type="button"
                                    onClick={() => setPhotoViewRec(a)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5 text-brand" /> Foto Selfie
                                  </button>
                                ) : a.archivedEvidence?.photoIn || a.archivedEvidence?.photoOut ? (
                                  <button
                                    type="button"
                                    onClick={() => setPhotoViewRec(a)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-900 hover:bg-amber-100 font-medium cursor-pointer"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5 text-amber-700" /> Arsip Bukti
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">Input Korlap</span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap text-right tabular">
                                {emp.isInternalStaff || sum.salaryType === "monthly_fixed" ? (
                                  a.status === "Alpa" ? (
                                    <span className="text-xs font-semibold text-red-700">Alpa (Prorata)</span>
                                  ) : (a.lateMinutes || 0) > 0 ? (
                                    <span className="text-xs font-semibold text-amber-800">
                                      Telat {a.lateMinutes} mnt
                                    </span>
                                  ) : a.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(a.status) ? (
                                    <span className="text-xs font-semibold text-emerald-700">
                                      Tepat Waktu{a.durasiJam > 0 ? ` · ${a.durasiJam}j` : ""}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-slate-500">{a.status}</span>
                                  )
                                ) : (
                                  <span className="font-semibold text-slate-900">{fmtRp(a.nominalUpah)}</span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 whitespace-nowrap text-right">
                                {!data.settings.payrollLocked ? (
                                  <button
                                    type="button"
                                    onClick={() => openCorrection(a)}
                                    className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                                  >
                                    Koreksi
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">Terkunci</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="px-3.5 py-2.5 border-t border-slate-200 bg-slate-50/50">
                      <Pager p={attPager} compact />
                    </div>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      )}

      {showSlipTab && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start text-sm">
          {/* Kiri: Slip Gaji Periode Berjalan */}
          <div className="lg:col-span-5 lg:sticky lg:top-0">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-base tracking-tight text-slate-900">
                    Slip Gaji {fmtMonthId(CURRENT_PERIOD)}
                  </h2>
                  <div className="text-xs text-slate-500 mt-0.5">{loc?.nama}</div>
                </div>
                <StatusBadge status={data.settings.payrollLocked ? "Aktif" : "Menunggu"} />
              </div>
              <div className="space-y-2 pt-2.5 border-t border-slate-100">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Upah Pokok ({sum.hadir} hr / {sum.totalJam} j)</span>
                  <span className="tabular font-medium text-slate-900">{fmtRp(sum.upahPokok)}</span>
                </div>
                {sum.upahLembur > 0 && (
                  <div className="flex justify-between gap-2 text-teal-700">
                    <span>Upah Lembur ({sum.totalJamLembur} jam disetujui)</span>
                    <span className="tabular font-medium">+ {fmtRp(sum.upahLembur)}</span>
                  </div>
                )}
                {sum.tunjanganTotal > 0 && (
                  <div className="flex justify-between gap-2 text-teal-700">
                    <span>Tunjangan Struktur</span>
                    <span className="tabular font-medium">+ {fmtRp(sum.tunjanganTotal)}</span>
                  </div>
                )}
                {sum.dendaTelat > 0 && (
                  <div className="flex justify-between gap-2 text-red-700">
                    <span>Denda Keterlambatan ({sum.totalMenitTelat} mnt)</span>
                    <span className="tabular font-medium">- {fmtRp(sum.dendaTelat)}</span>
                  </div>
                )}
                {sum.potonganStrukturTotal > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Potongan Struktur / BPJS</span>
                    <span className="tabular text-slate-700">- {fmtRp(sum.potonganStrukturTotal)}</span>
                  </div>
                )}
                {sum.pots.map((p) => (
                  <div key={p.id} className="flex justify-between gap-2">
                    <span className="text-slate-500">{p.jenis}</span>
                    <span className="tabular text-slate-700">- {fmtRp(p.nominal)}</span>
                  </div>
                ))}
                <div className="flex justify-between gap-2 font-bold text-base pt-2.5 border-t border-slate-200 text-slate-900">
                  <span>Gaji Bersih</span>
                  <span className="tabular text-brand">{fmtRp(sum.gajiBersih)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSlipEmpId(emp.id)}
                className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Unduh / Cetak Slip PDF
              </button>
            </div>
          </div>

          {/* Kanan: Riwayat Slip Gaji */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Riwayat Slip Gaji ({slipHistory.length})
              </div>
              <span className="text-xs text-slate-400">Pilih periode untuk lihat / cetak PDF</span>
            </div>

            {slipHistory.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">
                Belum ada riwayat slip gaji tercatat.
              </div>
            ) : (
              slipHistory.map((item) => (
                <div key={item.key} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-slate-900 truncate">{item.title}</div>
                      <div className="text-xs text-slate-500 tabular mt-0.5">{item.subtitle}</div>
                    </div>
                    <StatusBadge status={item.badgeStatus} />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <div className="text-slate-500">Hadir / Jam</div>
                      <div className="tabular font-semibold text-slate-800 mt-0.5">
                        {item.summary.hadir} hr / {item.summary.totalJam} j
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Kotor / Potongan</div>
                      <div className="tabular text-slate-700 mt-0.5">
                        {fmtRp(item.summary.gajiKotor)} / -{fmtRp(item.summary.totalPotongan)}
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-1 sm:text-right">
                      <div className="text-slate-500">Gaji Bersih</div>
                      <div className="tabular font-bold text-[14px] text-brand mt-0.5">
                        {fmtRp(item.summary.gajiBersih)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setHistorySlip({
                          periode: item.periode,
                          periodId: item.periodId,
                          isFinal: item.isFinal,
                          statusLabel: item.statusLabel,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5 text-brand" /> Lihat / Cetak Slip PDF
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "kasbon" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start text-sm">
          {/* Kiri: Transparansi Limit Kasbon */}
          <div className="lg:col-span-5 lg:sticky lg:top-0">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold text-base tracking-tight text-slate-900">Informasi Limit Kasbon Anda</h2>
                <StatusBadge status={sched.open ? "Aktif" : "Nonaktif"} />
              </div>

              {/* Pemberitahuan Pasti Nominal Kasbon */}
              <div
                className={`p-3.5 rounded-lg border ${
                  canApplyLoan
                    ? "bg-slate-50 border-slate-200"
                    : "bg-amber-50/70 border-amber-200"
                }`}
              >
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Maksimal Kasbon yang Bisa Diajukan Saat Ini
                </div>
                <div className="text-2xl font-bold tabular text-brand mt-1">
                  {fmtRp(sum.sisaLimit)}
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {sum.sisaLimit >= data.settings.minLoan ? (
                    <>
                      Anda dapat mengajukan kasbon mulai{" "}
                      <strong className="text-slate-900 tabular">{fmtRp(data.settings.minLoan)}</strong> hingga{" "}
                      <strong className="text-slate-900 tabular">{fmtRp(sum.sisaLimit)}</strong> (kelipatan{" "}
                      {fmtRp(data.settings.loanStep || 50000)}).
                    </>
                  ) : sum.maxCap < data.settings.minLoan ? (
                    <>
                      Plafon Anda saat ini ({fmtRp(sum.maxCap)}) belum mencapai batas minimum pengajuan ({fmtRp(data.settings.minLoan)}). Tambah kehadiran agar plafon meningkat.
                    </>
                  ) : (
                    <>
                      Kuota kasbon bulan ini ({fmtRp(sum.maxCap)}) sudah terpakai oleh pengajuan aktif sebesar {fmtRp(sum.totalKasbonAktif)}.
                    </>
                  )}
                </p>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-100 text-[13px]">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">
                    {sum.limitBasis === "net_before_kasbon"
                      ? "Gaji Bersih Sementara (Basis Limit)"
                      : "Gaji Kotor Berjalan (Basis Limit)"}
                  </span>
                  <span className="tabular text-slate-800">{fmtRp(sum.basisGajiLimit)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">
                    Plafon Perusahaan ({data.settings.limitPercent}%
                    {sum.maxLoanNominal > 0 ? `, maks ${fmtRp(sum.maxLoanNominal)}` : ""})
                  </span>
                  <span className="tabular text-slate-800">{fmtRp(sum.maxCap)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Kasbon Aktif Bulan Ini</span>
                  <span className="tabular text-slate-800">- {fmtRp(sum.totalKasbonAktif)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Bunga / Jasa Koperasi</span>
                  <span className="tabular font-medium text-slate-800">
                    {(data.settings.loanInterestPercent || 0) > 0
                      ? `${data.settings.loanInterestPercent}% flat`
                      : "0% (Tanpa Bunga)"}
                  </span>
                </div>
                {data.settings.flatAdminFee > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Biaya Admin (Potong di Awal)</span>
                    <span className="tabular text-slate-800">{fmtRp(data.settings.flatAdminFee)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 font-bold text-base pt-2 border-t border-slate-100 text-slate-900">
                  <span>Sisa Limit Tersedia</span>
                  <span className="tabular text-brand">{fmtRp(sum.sisaLimit)}</span>
                </div>
              </div>
              {!sched.open ? (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">{sched.reason}</div>
              ) : data.settings.payrollLocked ? (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">
                  Periode payroll bulan ini sudah dikunci.
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!canApplyLoan}
                  onClick={() => {
                    setLoanErr(null);
                    setLoanNominal(Math.min(200000, sum.sisaLimit));
                    setLoanTenor(1);
                    setLoanNote("");
                    setLoanStep(1);
                  }}
                  className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
                >
                  {canApplyLoan ? "Ajukan Kasbon Baru" : "Sisa Limit Belum Mencukupi"}
                </button>
              )}
            </div>
          </div>

          {/* Kanan: Riwayat Pengajuan Kasbon */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Riwayat Pengajuan Kasbon ({myLoans.length})
            </div>
            {myLoans.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">
                Belum ada pengajuan kasbon.
              </div>
            ) : (
              myLoans.map((l) => (
                <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[15px] font-bold tabular text-slate-900">{fmtRp(l.nominal)}</div>
                      <div className="text-xs text-slate-500 tabular mt-0.5">
                        {l.kode} &bull; {fmtDateId(l.tanggal)}
                      </div>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                  <div className="text-xs text-slate-600 tabular">
                    Rekening: {l.bank} &bull; {l.noRek}
                    {(l.tenorMonths || 1) > 1 && (
                      <span className="ml-2 font-semibold text-brand">
                        &bull; Cicilan {l.tenorMonths} bln ({fmtRp(l.installmentPerMonth || 0)}/bln)
                      </span>
                    )}
                  </div>
                  {l.alasanTolak && <div className="text-xs text-red-700">Alasan: {l.alasanTolak}</div>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setKasbonDoc({ loan: l, mode: "pengajuan" })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> Surat Pengajuan
                    </button>
                    {(l.status === "Diproses" || l.status === "Dicairkan") && (
                      <button
                        type="button"
                        onClick={() => setKasbonDoc({ loan: l, mode: "perjanjian" })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-brand/40 bg-brand/5 text-xs font-semibold text-brand hover:bg-brand/10 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Surat Perjanjian
                      </button>
                    )}
                    {l.buktiTransfer && (
                      <button
                        type="button"
                        onClick={() => setViewProof(l)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" /> Bukti Transfer
                      </button>
                    )}
                    {l.status === "Menunggu" && (
                      <button
                        type="button"
                        onClick={() => cancelLoan(l.id)}
                        className="px-3 py-1.5 rounded-md border border-red-200 text-xs text-red-700 font-medium hover:bg-red-50 cursor-pointer"
                      >
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "profil" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start text-sm">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-slate-100">
              <div className="relative w-20 h-20 rounded-full shrink-0">
                {emp.photo ? (
                  <img
                    src={emp.photo}
                    alt={`Foto profil ${emp.nama}`}
                    className="w-20 h-20 rounded-full object-cover border-2 border-slate-200 bg-slate-100"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-brand text-white font-bold text-2xl flex items-center justify-center border-2 border-slate-200">
                    {(emp.nama.trim()[0] || "K").toUpperCase()}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => profilePhotoInputRef.current?.click()}
                  title="Upload / ganti foto profil"
                  aria-label="Upload foto profil"
                  className="absolute -bottom-0.5 -right-0.5 w-8 h-8 rounded-full bg-brand text-white border-2 border-white flex items-center justify-center hover:bg-brand-hover cursor-pointer shadow-xs"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <input
                  ref={profilePhotoInputRef}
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
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="font-bold text-base sm:text-lg tracking-tight text-slate-900 truncate">
                  {emp.nama}
                </h2>
                <div className="text-xs text-slate-500 tabular truncate">
                  NIK {emp.nik} &bull; {loc?.nama}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => profilePhotoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-brand" />
                    {emp.photo ? "Ganti Foto" : "Upload Foto"}
                  </button>
                  {emp.photo && (
                    <button
                      type="button"
                      onClick={() => updateEmployeePhoto(emp.id, undefined)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus
                    </button>
                  )}
                  <span className="text-[11px] text-slate-400">JPG/PNG/WebP maks. 5 MB</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
              <div className="space-y-0.5 pb-2 border-b border-slate-100">
                <div className="text-xs text-slate-500">Nama Lengkap</div>
                <div className="font-semibold text-slate-900">{emp.nama}</div>
              </div>
              <div className="space-y-0.5 pb-2 border-b border-slate-100">
                <div className="text-xs text-slate-500">NIK</div>
                <div className="tabular font-medium text-slate-800">{emp.nik}</div>
              </div>
              <div className="space-y-0.5 pb-2 border-b border-slate-100">
                <div className="text-xs text-slate-500">Lokasi Pabrik</div>
                <div className="font-medium text-slate-800">{loc?.nama}</div>
              </div>
              <div className="space-y-0.5 pb-2 border-b border-slate-100">
                <div className="text-xs text-slate-500">Skema Kerja</div>
                <div className="font-medium text-slate-800">{empRule.nama}</div>
              </div>
              <div className="space-y-0.5 pb-2 border-b border-slate-100">
                <div className="text-xs text-slate-500">Shift Default</div>
                <div className="tabular text-slate-800">
                  {empDefaultShift ? `${empDefaultShift.nama} (${empDefaultShift.jamMasuk}–${empDefaultShift.jamPulang})` : "-"}
                </div>
              </div>
              <div className="space-y-0.5 pb-2 border-b border-slate-100">
                <div className="text-xs text-slate-500">Radius Geofence</div>
                <div className="tabular text-slate-800">{loc?.radiusMeters} meter</div>
              </div>
              <div className="space-y-0.5 pb-2 sm:pb-0 sm:border-b-0 border-b border-slate-100">
                <div className="text-xs text-slate-500">No HP</div>
                <div className="tabular text-slate-800">{emp.noHp}</div>
              </div>
              <div className="space-y-0.5">
                <div className="text-xs text-slate-500">Rekening Payroll</div>
                <div className="tabular font-medium text-slate-800">
                  {emp.bank} &bull; {emp.noRek}
                </div>
              </div>
            </div>

            {/* PENGINGAT ATURAN & PANDUAN ABSENSI FOTO DARI ADMIN */}
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 space-y-1.5 text-xs">
              <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                Aturan &amp; Panduan Absensi Foto
              </div>
              {loc?.attendanceRuleNote?.trim() && (
                <div className="leading-relaxed">
                  <span className="font-semibold text-amber-900">Khusus {loc.nama}:</span>{" "}
                  {loc.attendanceRuleNote.trim()}
                </div>
              )}
              {data.settings.attendanceRuleNote?.trim() && (
                <div className="leading-relaxed">
                  {loc?.attendanceRuleNote?.trim() ? (
                    <span className="font-semibold text-amber-900">Aturan Umum: </span>
                  ) : null}
                  {data.settings.attendanceRuleNote.trim()}
                </div>
              )}
              {!loc?.attendanceRuleNote?.trim() && !data.settings.attendanceRuleNote?.trim() && (
                <div className="leading-relaxed text-amber-900/90">
                  Ambil foto selfie langsung dari kamera depan di dalam area radius geofence ({loc?.radiusMeters || 150} m) sesuai jadwal shift Anda.
                </div>
              )}
              <div className="text-[11px] text-amber-800/90 pt-1 border-t border-amber-200/70">
                Ada kendala di lapangan (hujan, gerbang terkunci, renovasi, atau pindah area)? Tetap absen di area aman terdekat lalu tulis alasannya di kolom Catatan, atau ajukan Koreksi Absensi.
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPwErr(null);
                const fd = new FormData(e.currentTarget);
                const res = changeEmployeePassword(emp.id, String(fd.get("oldPw")), String(fd.get("newPw")));
                if (!res.ok) setPwErr(res.error || "Gagal");
                else e.currentTarget.reset();
              }}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
            >
              <h3 className="font-semibold text-base tracking-tight text-slate-900">Ubah Password</h3>
              {pwErr && <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">{pwErr}</div>}
              <input
                name="oldPw"
                type="password"
                required
                aria-label="Password saat ini"
                placeholder="Password saat ini"
                className="w-full px-3 py-2.5 rounded-md border border-slate-300"
              />
              <input
                name="newPw"
                type="password"
                required
                minLength={5}
                aria-label="Password baru (min. 5 karakter)"
                placeholder="Password baru (min. 5 karakter)"
                className="w-full px-3 py-2.5 rounded-md border border-slate-300"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover cursor-pointer"
              >
                Simpan Password
              </button>
            </form>

            <button
              type="button"
              onClick={logout}
              className="w-full py-2.5 rounded-md border border-red-200 bg-white text-red-700 text-sm font-semibold hover:bg-red-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Keluar dari Akun
            </button>
          </div>
        </div>
      )}

      {/* Attendance Correction Modal */}
      {corTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none" onClick={(e) => e.target === e.currentTarget && setCorTarget(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!corReason.trim()) return;
              submitCorrection(emp.id, corTarget.lokasiId, corTarget.tanggal, corTarget.status, corStatus, corReason);
              setCorTarget(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md max-h-[90dvh] overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y p-5 space-y-3.5 text-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-slate-900">Ajukan Koreksi Absensi</h3>
              <button type="button" onClick={() => setCorTarget(null)} aria-label="Tutup" className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100"><span className="text-slate-500">Tanggal</span><strong className="tabular text-slate-900">{fmtDateId(corTarget.tanggal)}</strong></div>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Status Seharusnya</label>
              <Select value={corStatus} onChange={(e) => setCorStatus(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                {(empRule.wageMode === "block"
                  ? ["Penuh", "Setengah Hari", "Kurang Jam", "Izin", "Sakit"]
                  : [
                      ...Array.from({ length: empRule.standardHours }, (_, i) => String(empRule.standardHours - i)),
                      "Izin",
                      "Sakit",
                    ]
                ).map((o) => (
                  <option key={o} value={o}>
                    {Number.isInteger(Number(o)) ? `${o} Jam` : o}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Alasan*</label>
              <textarea required rows={3} value={corReason} onChange={(e) => setCorReason(e.target.value)} placeholder="Jelaskan kehadiran Anda pada tanggal tersebut..." className="w-full p-3 rounded-md border border-slate-300" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setCorTarget(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer">Kirim ke Korlap</button>
            </div>
          </form>
        </div>
      )}

      {/* 2-Step Kasbon Modal */}
      {loanStep > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none" onClick={(e) => e.target === e.currentTarget && setLoanStep(0)}>
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md max-h-[90dvh] overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y p-5 space-y-3.5 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-slate-900">{loanStep === 1 ? "Ajukan Kasbon (1/2)" : "Konfirmasi Rincian (2/2)"}</h3>
              <button onClick={() => setLoanStep(0)} aria-label="Tutup" className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            {loanErr && <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">{loanErr}</div>}

            {loanStep === 1 ? (
              <div className="space-y-3.5">
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-1.5 text-[13px]">
                  <div className="flex justify-between gap-2"><span className="text-slate-500">Rekening</span><span className="tabular font-medium text-slate-900">{emp.bank} &bull; {emp.noRek}</span></div>
                  <div className="flex justify-between gap-2"><span className="text-slate-500">Sisa Limit</span><strong className="tabular text-slate-900">{fmtRp(sum.sisaLimit)}</strong></div>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Nominal Pinjaman*</label>
                  <NumericInput
                    value={loanNominal ? String(loanNominal) : ""}
                    onValueChange={(digits) => setLoanNominal(digits ? Number(digits) : 0)}
                    maxLength={8}
                    formatThousands
                    prefix="Rp"
                    required
                    placeholder="200.000"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-base font-bold"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {[100000, 200000, 300000, sum.sisaLimit]
                      .filter((v, i, arr) => v >= data.settings.minLoan && v <= sum.sisaLimit && arr.indexOf(v) === i)
                      .map((v) => (
                        <button key={v} type="button" onClick={() => setLoanNominal(v)} className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium tabular hover:bg-slate-50 cursor-pointer">
                          {fmtRp(v)}
                        </button>
                      ))}
                  </div>
                </div>
                {maxLoanTenor > 1 && (
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                      Tenor Cicilan Payroll (Maks. {maxLoanTenor} Bulan)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from({ length: maxLoanTenor }, (_, idx) => idx + 1).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setLoanTenor(t)}
                          className={`px-3 py-1.5 rounded-md border text-xs font-semibold tabular cursor-pointer transition ${
                            loanTenor === t
                              ? "border-brand bg-brand text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {t === 1 ? "1 Bln (Lunas)" : `${t} Bulan`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Keperluan (Opsional)</label>
                  <input type="text" value={loanNote} onChange={(e) => setLoanNote(e.target.value)} placeholder="Kebutuhan mendesak..." className="w-full px-3 py-2 rounded-md border border-slate-300" />
                </div>
                {loanNominal > 0 && (() => {
                  const bungaPct = Math.max(0, Number(data.settings.loanInterestPercent) || 0);
                  const bungaNom = Math.round((loanNominal * bungaPct) / 100);
                  const totalPotong = loanNominal + bungaNom;
                  const terimaBersih = Math.max(0, loanNominal - data.settings.flatAdminFee);
                  const schedCalc = buildLoanInstallmentSchedule(CURRENT_PERIOD, totalPotong, loanTenor);
                  return (
                    <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Uang ditransfer ke rekening Anda</span>
                        <strong className="tabular text-slate-900">{fmtRp(terimaBersih)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Bunga Koperasi ({bungaPct}% flat)</span>
                        <span className="tabular text-slate-700">+ {fmtRp(bungaNom)}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold text-slate-900">
                        <span>
                          {schedCalc.tenor > 1
                            ? `Cicilan Payroll (${schedCalc.tenor}x)`
                            : "Total Potongan Payroll Bulan Ini"}
                        </span>
                        <span className="tabular text-brand">
                          {schedCalc.tenor > 1
                            ? `${fmtRp(schedCalc.installmentPerMonth)}/bln (Total ${fmtRp(totalPotong)})`
                            : fmtRp(totalPotong)}
                        </span>
                      </div>
                    </div>
                  );
                })()}
                <div className="flex justify-end gap-2 pt-1">
                  <button onClick={() => setLoanStep(0)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
                  <button
                    onClick={() => {
                      if (loanNominal < data.settings.minLoan || loanNominal > sum.sisaLimit) {
                        setLoanErr(`Nominal harus antara ${fmtRp(data.settings.minLoan)} dan ${fmtRp(sum.sisaLimit)}.`);
                        return;
                      }
                      setLoanErr(null);
                      setLoanStep(2);
                    }}
                    className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    Lihat Rincian &rarr;
                  </button>
                </div>
              </div>
            ) : (() => {
              const bungaPct = Math.max(0, Number(data.settings.loanInterestPercent) || 0);
              const bungaNom = Math.round((loanNominal * bungaPct) / 100);
              const totalPotong = loanNominal + bungaNom;
              const terimaBersih = Math.max(0, loanNominal - data.settings.flatAdminFee);
              const schedCalc = buildLoanInstallmentSchedule(CURRENT_PERIOD, totalPotong, loanTenor);
              const firstMonthCut = schedCalc.schedule[0]?.nominal ?? totalPotong;
              const estSisaGaji = Math.max(0, sum.gajiBersih - firstMonthCut);
              return (
                <div className="space-y-3.5">
                  <div className="p-3.5 rounded-md border border-slate-200 space-y-2 text-[13px]">
                    <div className="flex justify-between"><span className="text-slate-500">Pokok Pinjaman</span><span className="tabular font-medium text-slate-900">{fmtRp(loanNominal)}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Biaya Admin (Potong di Awal)</span><span className="tabular text-slate-800">{fmtRp(data.settings.flatAdminFee)}</span></div>
                    <div className="flex justify-between font-bold text-base pt-2 border-t border-slate-100 text-slate-900"><span>Uang Ditransfer ke Rekening</span><span className="tabular text-emerald-700">{fmtRp(terimaBersih)}</span></div>
                    <div className="flex justify-between pt-2 border-t border-slate-100"><span className="text-slate-500">Bunga Koperasi ({bungaPct}% flat)</span><span className="tabular text-slate-800">{fmtRp(bungaNom)}</span></div>
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>{schedCalc.tenor > 1 ? `Total Kewajiban (${schedCalc.tenor} Bulan)` : `Total Potong Payroll (${fmtMonthId(CURRENT_PERIOD)})`}</span>
                      <span className="tabular text-brand">{fmtRp(totalPotong)}</span>
                    </div>
                    {schedCalc.tenor > 1 && (
                      <div className="pt-1.5 border-t border-slate-100 space-y-1">
                        <div className="text-xs font-semibold text-slate-600">Jadwal Pemotongan Cicilan:</div>
                        {schedCalc.schedule.map((inst) => (
                          <div key={inst.ke} className="flex justify-between text-xs text-slate-600 tabular">
                            <span>Cicilan {inst.ke}/{schedCalc.tenor} &middot; {fmtMonthId(inst.periode)}</span>
                            <span className="font-medium text-slate-900">{fmtRp(inst.nominal)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex justify-between text-xs text-slate-500"><span>Estimasi Sisa Gaji Bulan Ini</span><span className="tabular font-medium text-slate-700">{fmtRp(estSisaGaji)}</span></div>
                    <div className="flex justify-between pt-1"><span className="text-slate-500">Tujuan</span><span className="tabular text-slate-800">{emp.bank} &bull; {emp.noRek}</span></div>
                  </div>
                  <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-md leading-relaxed">
                    Dengan mengirim, Anda menyetujui pemotongan{" "}
                    {schedCalc.tenor > 1 ? (
                      <>
                        cicilan <strong className="text-slate-900">{schedCalc.tenor} bulan</strong> (total{" "}
                        <strong className="text-slate-900">{fmtRp(totalPotong)}</strong>)
                      </>
                    ) : (
                      <>
                        lunas 1x sebesar <strong className="text-slate-900">{fmtRp(totalPotong)}</strong>
                      </>
                    )}{" "}
                    di slip gaji mulai {fmtMonthId(CURRENT_PERIOD)} bila dicairkan.
                  </p>
                  <div className="flex justify-end gap-2 pt-1">
                    <button onClick={() => setLoanStep(1)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Kembali</button>
                    <button
                      onClick={() => {
                        const res = createLoan(emp.id, loanNominal, loanNote, false, schedCalc.tenor);
                        if (!res.ok) { setLoanErr(res.error || "Gagal"); setLoanStep(1); }
                        else setLoanStep(0);
                      }}
                      className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                    >
                      Kirim Pengajuan
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {viewProof && <ProofModal loan={viewProof} empName={emp.nama} onClose={() => setViewProof(null)} />}
      {kasbonDoc && (
        <KasbonDocumentPrintModal
          mode={kasbonDoc.mode}
          loan={kasbonDoc.loan}
          employee={emp}
          location={loc}
          settings={data.settings}
          onClose={() => setKasbonDoc(null)}
        />
      )}

      {/* Pop-up Detail Status Koreksi Absensi */}
      {corDetail && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setCorDetail(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden text-sm">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-semibold text-base text-slate-900 truncate">Detail Koreksi Absensi</h3>
                <div className="text-xs text-slate-500 tabular mt-0.5">
                  Tanggal {fmtDateId(corDetail.tanggal)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCorDetail(null)}
                aria-label="Tutup"
                className="p-2 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <span className="text-slate-500">Status Pengajuan</span>
                <StatusBadge status={corDetail.status} />
              </div>

              <div className="space-y-2 text-[13px]">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Karyawan</span>
                  <strong className="text-slate-900 text-right">{emp.nama}</strong>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Lokasi Pabrik</span>
                  <span className="font-medium text-slate-800 text-right">
                    {data.locations.find((l) => l.id === corDetail.lokasiId)?.nama || loc.nama}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Waktu Diajukan</span>
                  <span className="tabular text-slate-700">{corDetail.createdAt}</span>
                </div>
              </div>

              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs text-slate-500 font-medium">Perubahan Status Kehadiran</div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={corDetail.statusLama} />
                  <span className="text-slate-400 font-semibold">&rarr;</span>
                  <StatusBadge status={corDetail.statusDiajukan} />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500">Alasan Pengajuan</div>
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-[13px] text-slate-700 leading-relaxed">
                  {corDetail.alasan}
                </div>
              </div>

              {corDetail.alasanTolak && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px] space-y-1">
                  <div className="font-semibold text-xs">Alasan Penolakan</div>
                  <div>{corDetail.alasanTolak}</div>
                </div>
              )}

              {corDetail.status === "Menunggu" && (
                <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                  Pengajuan koreksi sedang menunggu verifikasi Korlap atau Admin.
                </div>
              )}

              {corDetail.status === "Disetujui" && (
                <div className="p-3 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-xs">
                  Koreksi telah disetujui dan catatan absensi otomatis diperbarui.
                </div>
              )}

              <button
                type="button"
                onClick={() => setCorDetail(null)}
                className="w-full py-2.5 rounded-md border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Form Pengajuan Izin (Full), Izin Terlambat, Sakit & Cuti */}
      {leaveModalOpen && (
        <LeaveRequestModal empId={emp.id} onClose={() => setLeaveModalOpen(false)} />
      )}

      {/* Modal Unduh / Cetak PDF Riwayat Absensi */}
      {pdfModalOpen && (
        <AttendanceHistoryPdfModal
          emp={emp}
          loc={loc}
          monthYm={histMonth}
          records={filteredAtt}
          companyName={data.settings.companyName}
          onClose={() => setPdfModalOpen(false)}
        />
      )}

      {photoViewRec && (
        <AttendancePhotoModal
          record={photoViewRec}
          empName={emp.nama}
          location={loc}
          onClose={() => setPhotoViewRec(null)}
        />
      )}

      {historySlip && (
        <SlipGajiModal
          empId={emp.id}
          periode={historySlip.periode}
          periodId={historySlip.periodId}
          lockedOverride={historySlip.isFinal}
          statusLabelOverride={historySlip.statusLabel}
          onClose={() => setHistorySlip(null)}
        />
      )}
    </div>
  );
}

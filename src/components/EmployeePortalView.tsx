"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useMemo, useState } from "react";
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
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, TODAY_DATE, addDaysIso, fmtDateId, fmtMonthId, fmtRp, fmtWeekRangeShort, getKoperasiSchedule, getPayrollSummary, getWeekMondayIso } from "@/lib/seed";
import type { AttendanceCorrection, AttendanceRecord, LoanRequest } from "@/lib/types";
import { resolveEmployeeShiftForDate, resolveEmployeeWorkRule } from "@/lib/workRules";
import { AttendanceHistoryPdfModal, AttendancePhotoModal, ProofModal, StatusBadge } from "./ui";
import { NumericInput } from "./NumericInput";
import { EmployeePhotoAttendance } from "./EmployeePhotoAttendance";
import { EmployeeDashboardView } from "./EmployeeDashboardView";
import { EmployeeLeaveStatusSection, LeaveRequestModal } from "./EmployeeLeavePanel";
import { KasbonDocumentPrintModal, type KasbonDocMode } from "./KasbonDocumentPrintModal";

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
  tab: "beranda" | "absen" | "slip" | "kasbon" | "profil";
  onChangeTab: (t: "beranda" | "absen" | "slip" | "kasbon" | "profil") => void;
  absenCameraTick?: number;
}) {
  const { data, submitCorrection, createLoan, cancelLoan, changeEmployeePassword, setSlipEmpId, logout } = useApp();
  const emp = data.employees.find((e) => e.id === data.session?.karyawanId) || data.employees[0];
  const loc = data.locations.find((l) => l.id === emp.lokasiId) || data.locations[0];
  const empRule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
  const empDefaultShift = data.shifts.find((s) => s.id === emp.defaultShiftId) || data.shifts[0];
  const sum = getPayrollSummary(data, emp.id);
  const sched = getKoperasiSchedule(data.settings);
  const weekMonday = useMemo(() => getWeekMondayIso(TODAY_DATE), []);
  const thisWeekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysIso(weekMonday, i)), [weekMonday]);

  const [absenSubTab, setAbsenSubTab] = useState<"foto" | "riwayat">("foto");
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  // Filter Riwayat Absensi: langsung aktif pada bulan saat akses aplikasi (tanpa filter pencarian)
  const [histMonth, setHistMonth] = useState<string>(() => getAccessMonthIso());
  const [histStatus, setHistStatus] = useState("all");
  const [histMethod, setHistMethod] = useState("all");

  useEffect(() => {
    setAbsenSubTab("foto");
  }, [absenCameraTick]);

  const [corTarget, setCorTarget] = useState<AttendanceRecord | null>(null);
  const [corDetail, setCorDetail] = useState<AttendanceCorrection | null>(null);
  const [corStatus, setCorStatus] = useState(empRule.wageMode === "block" ? "Penuh" : String(empRule.standardHours));
  const [corReason, setCorReason] = useState("");
  const [photoViewRec, setPhotoViewRec] = useState<AttendanceRecord | null>(null);

  // 2-step kasbon modal
  const [loanStep, setLoanStep] = useState<0 | 1 | 2>(0);
  const [loanNominal, setLoanNominal] = useState(Math.min(200000, sum.sisaLimit || 50000));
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

  const containerClass =
    tab === "beranda" || tab === "absen" ? "max-w-5xl mx-auto space-y-4" : "max-w-xl mx-auto space-y-4";

  return (
    <div className={containerClass}>
      {tab === "beranda" && (
        <EmployeeDashboardView
          emp={emp}
          loc={loc}
          onChangeTab={(nextTab) => {
            if (nextTab === "absen") setAbsenSubTab("foto");
            onChangeTab(nextTab);
          }}
          onOpenHistory={() => {
            setAbsenSubTab("riwayat");
            onChangeTab("absen");
          }}
          onOpenPhoto={setPhotoViewRec}
        />
      )}

      {tab === "absen" && (
        <div className="space-y-4">
          {/* Sub-tab garis bawah seragam Admin */}
          <div className="border-b border-slate-200 flex text-sm overflow-x-auto">
            <button
              type="button"
              onClick={() => setAbsenSubTab("foto")}
              className={`px-4 py-3 font-medium border-b-2 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition ${
                absenSubTab === "foto"
                  ? "border-brand text-brand font-semibold"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Camera className="w-4 h-4" /> Absen Selfie
            </button>
            <button
              type="button"
              onClick={() => setAbsenSubTab("riwayat")}
              className={`px-4 py-3 font-medium border-b-2 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition ${
                absenSubTab === "riwayat"
                  ? "border-brand text-brand font-semibold"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Calendar className="w-4 h-4" /> Riwayat Absen
              <span className="tabular text-slate-400">({myAtt.length})</span>
              {pendingCorCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800 font-semibold tabular">
                  {pendingCorCount}
                </span>
              )}
            </button>
          </div>

          {absenSubTab === "foto" ? (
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
                  <input
                    type="month"
                    value={histMonth}
                    onChange={(e) => setHistMonth(e.target.value)}
                    aria-label="Filter bulan riwayat absensi"
                    className="w-full border border-slate-300 bg-white tabular"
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
                        className="w-full text-left py-2.5 px-2 -mx-2 rounded-md hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer transition"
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
                          <StatusBadge status={a.status} />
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

                        {a.catatan && (
                          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded px-2.5 py-2 leading-relaxed">
                            {a.catatan}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div>
                            <div className="text-xs text-slate-500">Estimasi Upah</div>
                            <div className="text-[15px] font-bold tabular text-slate-900">{fmtRp(a.nominalUpah)}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            {(a.photoIn || a.photoOut) && (
                              <button
                                type="button"
                                onClick={() => setPhotoViewRec(a)}
                                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white text-[13px] text-slate-700 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-brand" /> Foto
                              </button>
                            )}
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
                    <table className="w-full text-left border-collapse text-[13px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-600">
                          <th className="py-3 px-3">Tanggal</th>
                          <th className="py-3 px-3">Jam Kerja</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3">Bukti</th>
                          <th className="py-3 px-3 text-right">Upah</th>
                          <th className="py-3 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pagedAtt.map((a) => (
                          <tr key={a.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3">
                              <div className="font-semibold text-slate-900 tabular flex items-center gap-1.5 whitespace-nowrap">
                                <span>{fmtDateId(a.tanggal)}</span>
                                {a.tanggal === TODAY_DATE && (
                                  <span className="text-xs font-bold text-brand uppercase">Hari Ini</span>
                                )}
                              </div>
                              {a.catatan && (
                                <div className="text-xs text-slate-500 truncate max-w-[180px] xl:max-w-[240px]" title={a.catatan}>
                                  {a.catatan}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap tabular text-slate-700">
                              {a.durasiJam > 0
                                ? `${a.jamMasuk}–${a.jamPulang} WIB`
                                : a.status === "Masuk"
                                  ? `Masuk ${a.jamMasuk} WIB`
                                  : "-"}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <StatusBadge status={a.status} />
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {a.photoIn || a.photoOut ? (
                                <button
                                  type="button"
                                  onClick={() => setPhotoViewRec(a)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                                >
                                  <ImageIcon className="w-3.5 h-3.5 text-brand" /> Foto Selfie
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">Input Korlap</span>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-right tabular font-semibold text-slate-900">
                              {fmtRp(a.nominalUpah)}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-right">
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

      {tab === "slip" && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-base tracking-tight text-slate-900">Slip Gaji {fmtMonthId(CURRENT_PERIOD)}</h2>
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
            {sum.dendaTelat > 0 && (
              <div className="flex justify-between gap-2 text-red-700">
                <span>Denda Keterlambatan ({sum.totalMenitTelat} mnt)</span>
                <span className="tabular font-medium">- {fmtRp(sum.dendaTelat)}</span>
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
              <span className="tabular">{fmtRp(sum.gajiBersih)}</span>
            </div>
          </div>
          <button
            onClick={() => setSlipEmpId(emp.id)}
            className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Unduh / Cetak Slip PDF
          </button>
        </div>
      )}

      {tab === "kasbon" && (
        <div className="space-y-4 text-sm">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-base tracking-tight text-slate-900">Transparansi Limit Kasbon</h2>
              <StatusBadge status={sched.open ? "Aktif" : "Nonaktif"} />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between gap-2"><span className="text-slate-500">Gaji Berjalan Bulan Ini</span><span className="tabular text-slate-800">{fmtRp(sum.gajiKotor)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-500">Plafon ({data.settings.limitPercent}%)</span><span className="tabular text-slate-800">{fmtRp(sum.maxCap)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-500">Kasbon Aktif Bulan Ini</span><span className="tabular text-slate-800">- {fmtRp(sum.totalKasbonAktif)}</span></div>
              <div className="flex justify-between gap-2 font-bold text-base pt-2 border-t border-slate-100 text-slate-900">
                <span>Sisa Limit Tersedia</span><span className="tabular">{fmtRp(sum.sisaLimit)}</span>
              </div>
            </div>
            {!sched.open ? (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">{sched.reason}</div>
            ) : data.settings.payrollLocked ? (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">Periode payroll bulan ini sudah dikunci.</div>
            ) : (
              <button
                disabled={!canApplyLoan}
                onClick={() => {
                  setLoanErr(null);
                  setLoanNominal(Math.min(200000, sum.sisaLimit));
                  setLoanNote("");
                  setLoanStep(1);
                }}
                className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
              >
                {canApplyLoan ? "Ajukan Kasbon Baru" : "Sisa Limit Belum Mencukupi"}
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Riwayat Pengajuan ({myLoans.length})</div>
            {myLoans.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">Belum ada pengajuan kasbon.</div>
            ) : (
              myLoans.map((l) => (
                <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[15px] font-bold tabular text-slate-900">{fmtRp(l.nominal)}</div>
                      <div className="text-xs text-slate-500 tabular mt-0.5">{l.kode} &bull; {fmtDateId(l.tanggal)}</div>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                  <div className="text-xs text-slate-600 tabular">Rekening: {l.bank} &bull; {l.noRek}</div>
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
                      <button onClick={() => setViewProof(l)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer">
                        <FileText className="w-3.5 h-3.5" /> Bukti Transfer
                      </button>
                    )}
                    {l.status === "Menunggu" && (
                      <button onClick={() => cancelLoan(l.id)} className="px-3 py-1.5 rounded-md border border-red-200 text-xs text-red-700 font-medium hover:bg-red-50 cursor-pointer">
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
        <div className="space-y-4 text-sm">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5">
            <h2 className="font-semibold text-base tracking-tight text-slate-900 pb-2 border-b border-slate-100">Profil Karyawan</h2>
            <div className="flex justify-between gap-2 py-0.5"><span className="text-slate-500">Nama</span><strong className="text-slate-900 text-right">{emp.nama}</strong></div>
            <div className="flex justify-between gap-2 py-0.5"><span className="text-slate-500">NIK</span><span className="tabular text-slate-800">{emp.nik}</span></div>
            <div className="flex justify-between gap-2 py-0.5"><span className="text-slate-500">Lokasi Pabrik</span><span className="font-medium text-slate-800 text-right">{loc?.nama}</span></div>
            <div className="flex justify-between gap-2 py-0.5"><span className="text-slate-500">Skema Kerja</span><span className="font-medium text-slate-800 text-right">{empRule.nama}</span></div>
            <div className="flex justify-between gap-2 py-0.5"><span className="text-slate-500">Shift Default</span><span className="tabular text-slate-800 text-right">{empDefaultShift ? `${empDefaultShift.nama} (${empDefaultShift.jamMasuk}–${empDefaultShift.jamPulang})` : "-"}</span></div>
            <div className="flex justify-between gap-2 py-0.5"><span className="text-slate-500">Radius Geofence</span><span className="tabular text-slate-800">{loc?.radiusMeters} meter</span></div>
            <div className="flex justify-between gap-2 py-0.5"><span className="text-slate-500">No HP</span><span className="tabular text-slate-800">{emp.noHp}</span></div>
            <div className="flex justify-between gap-2 py-0.5"><span className="text-slate-500">Rekening</span><span className="tabular font-medium text-slate-800 text-right">{emp.bank} &bull; {emp.noRek}</span></div>
          </div>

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
            <input name="oldPw" type="password" required aria-label="Password saat ini" placeholder="Password saat ini" className="w-full px-3 py-2.5 rounded-md border border-slate-300" />
            <input name="newPw" type="password" required minLength={5} aria-label="Password baru (min. 5 karakter)" placeholder="Password baru (min. 5 karakter)" className="w-full px-3 py-2.5 rounded-md border border-slate-300" />
            <button type="submit" className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover cursor-pointer">Simpan Password</button>
          </form>

          <button onClick={logout} className="w-full py-2.5 rounded-md border border-red-200 bg-white text-red-700 text-sm font-semibold hover:bg-red-50 inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <LogOut className="w-4 h-4" /> Keluar dari Akun
          </button>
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
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Keperluan (Opsional)</label>
                  <input type="text" value={loanNote} onChange={(e) => setLoanNote(e.target.value)} placeholder="Kebutuhan mendesak..." className="w-full px-3 py-2 rounded-md border border-slate-300" />
                </div>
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
            ) : (
              <div className="space-y-3.5">
                <div className="p-3.5 rounded-md border border-slate-200 space-y-2 text-[13px]">
                  <div className="flex justify-between"><span className="text-slate-500">Nominal</span><span className="tabular font-medium text-slate-900">{fmtRp(loanNominal)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Biaya Admin</span><span className="tabular text-slate-800">{fmtRp(data.settings.flatAdminFee)}</span></div>
                  <div className="flex justify-between font-bold text-base pt-2 border-t border-slate-100 text-slate-900"><span>Diterima Bersih</span><span className="tabular">{fmtRp(Math.max(0, loanNominal - data.settings.flatAdminFee))}</span></div>
                  <div className="flex justify-between pt-1"><span className="text-slate-500">Tujuan</span><span className="tabular text-slate-800">{emp.bank} &bull; {emp.noRek}</span></div>
                </div>
                <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-md leading-relaxed">Dengan mengirim, Anda menyetujui pemotongan lunas 1x sebesar <strong className="text-slate-900">{fmtRp(loanNominal)}</strong> di slip gaji {fmtMonthId(CURRENT_PERIOD)} bila dicairkan.</p>
                <div className="flex justify-end gap-2 pt-1">
                  <button onClick={() => setLoanStep(1)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Kembali</button>
                  <button
                    onClick={() => {
                      const res = createLoan(emp.id, loanNominal, loanNote, false);
                      if (!res.ok) { setLoanErr(res.error || "Gagal"); setLoanStep(1); }
                      else setLoanStep(0);
                    }}
                    className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    Kirim Pengajuan
                  </button>
                </div>
              </div>
            )}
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
    </div>
  );
}

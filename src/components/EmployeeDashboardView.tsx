"use client";

import React, { useMemo } from "react";
import {
  Camera,
  Calendar,
  Clock,
  Wallet,
  Receipt,
  Printer,
  ChevronRight,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  CalendarClock,
  FileClock,
} from "lucide-react";
import { useApp } from "@/lib/store";
import {
  TODAY_DATE,
  addDaysIso,
  fmtDateId,
  fmtRp,
  fmtWeekRangeShort,
  getKoperasiSchedule,
  getPayrollSummary,
  getWeekMondayIso,
} from "@/lib/seed";
import { resolveEmployeeShiftForDate } from "@/lib/workRules";
import type { AttendanceRecord, Employee, LocationItem } from "@/lib/types";
import { StatusBadge } from "./ui";

const WEEK_DAYS_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function EmployeeDashboardView({
  emp,
  loc,
  onChangeTab,
  onOpenHistory,
  onOpenPhoto,
}: {
  emp: Employee;
  loc: LocationItem;
  onChangeTab: (t: "beranda" | "absen" | "riwayat" | "gaji" | "slip" | "kasbon" | "profil") => void;
  onOpenHistory: () => void;
  onOpenPhoto: (rec: AttendanceRecord) => void;
}) {
  const { data, setSlipEmpId } = useApp();
  const sum = getPayrollSummary(data, emp.id);
  const sched = getKoperasiSchedule(data.settings);
  const todayShift = resolveEmployeeShiftForDate(data, emp, TODAY_DATE);
  const tomorrowIso = addDaysIso(TODAY_DATE, 1);
  const tomorrowShift = resolveEmployeeShiftForDate(data, emp, tomorrowIso);

  const weekMonday = useMemo(() => getWeekMondayIso(TODAY_DATE), []);
  const thisWeekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(weekMonday, i)),
    [weekMonday]
  );

  const myAtt = useMemo(
    () =>
      data.attendance
        .filter((a) => a.karyawanId === emp.id)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [data.attendance, emp.id]
  );

  const todayRec = myAtt.find((a) => a.tanggal === TODAY_DATE);
  const recentAtt = myAtt.slice(0, 5);

  const myLoans = useMemo(
    () => data.loans.filter((l) => l.karyawanId === emp.id),
    [data.loans, emp.id]
  );
  const latestLoan = myLoans[0] || null;
  const activeLoanCount = myLoans.filter((l) =>
    ["Menunggu", "Diproses"].includes(l.status)
  ).length;

  const pendingCorrections = data.corrections.filter(
    (c) => c.karyawanId === emp.id && c.status === "Menunggu"
  );
  const pendingLeaves = (data.leaveRequests || []).filter(
    (r) =>
      r.karyawanId === emp.id &&
      (r.status === "Menunggu" || r.status === "Diproses")
  );
  const totalPendingRequests = pendingCorrections.length + pendingLeaves.length;

  const todayStateLabel = !todayRec
    ? "Belum absen masuk hari ini"
    : todayRec.status === "Masuk"
      ? `Sedang bekerja sejak ${todayRec.jamMasuk} WIB`
      : `Selesai shift · ${todayRec.durasiJam} jam tercatat`;

  return (
    <div className="space-y-4">
      {/* 1. PENGINGAT SHIFT & STATUS ABSENSI HARI INI */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-xs text-slate-500 tabular">
              {fmtDateId(TODAY_DATE)} &middot; {loc.nama} ({loc.kode})
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Halo, {emp.nama}
              </h2>
              <StatusBadge
                status={
                  !todayRec
                    ? "Menunggu"
                    : todayRec.status === "Masuk"
                      ? "Masuk"
                      : todayRec.status
                }
              />
            </div>
            <p className="text-[13px] text-slate-600 inline-flex items-center gap-1.5">
              {!todayRec ? (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
              )}
              <span>{todayStateLabel}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {todayRec && (todayRec.photoIn || todayRec.photoOut) && (
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="px-3 py-2 rounded-md border border-slate-300 bg-white text-slate-700 text-[13px] font-medium hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ImageIcon className="w-4 h-4" /> Bukti Foto
              </button>
            )}
            <button
              type="button"
              onClick={() => onChangeTab("absen")}
              className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              {!todayRec
                ? "Absen Masuk"
                : todayRec.status === "Masuk"
                  ? "Absen Pulang"
                  : "Buka Absensi"}
            </button>
          </div>
        </div>

        {/* Jam Masuk / Keluar + Pengingat Shift Hari Ini & Besok */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between sm:block px-3 py-2.5 rounded-md bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Jam Masuk Hari Ini</div>
            <div className="text-base font-bold tabular text-slate-900 sm:mt-0.5">
              {todayRec?.jamMasuk ? `${todayRec.jamMasuk} WIB` : "--:--"}
            </div>
          </div>

          <div className="flex items-center justify-between sm:block px-3 py-2.5 rounded-md bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Jam Keluar Hari Ini</div>
            <div className="text-base font-bold tabular text-slate-900 sm:mt-0.5">
              {todayRec?.jamPulang ? `${todayRec.jamPulang} WIB` : "--:--"}
            </div>
          </div>

          <div className="px-3 py-2.5 rounded-md bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-brand shrink-0" />
              <span>Pengingat Shift</span>
            </div>
            <div className="text-[13px] font-semibold text-slate-900 mt-0.5 tabular">
              {todayShift.isOff
                ? "Hari Ini: Libur (Roster)"
                : `Hari Ini: ${todayShift.shift.nama} (${todayShift.shift.jamMasuk}–${todayShift.shift.jamPulang})`}
            </div>
            <div className="text-xs text-slate-500 mt-0.5 tabular">
              Besok:{" "}
              {tomorrowShift.isOff
                ? "Libur"
                : `${tomorrowShift.shift.nama} ${tomorrowShift.shift.jamMasuk}–${tomorrowShift.shift.jamPulang}`}
            </div>
          </div>
        </div>
      </section>

      {/* 2. RIWAYAT ABSENSI BEBERAPA HARI TERAKHIR (KLIK -> RIWAYAT KESELURUHAN) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand shrink-0" />
              <span>Riwayat Absensi Terakhir</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {recentAtt.length} hari terakhir &middot; Ketuk untuk melihat riwayat keseluruhan &amp; unduh PDF
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-brand hover:bg-slate-50 cursor-pointer shrink-0 whitespace-nowrap"
          >
            Semua Riwayat <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentAtt.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            Belum ada catatan absensi pada periode ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentAtt.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={onOpenHistory}
                className="w-full px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-[13px] text-slate-900 tabular">
                      {fmtDateId(rec.tanggal)}
                    </span>
                    <span className="text-xs text-slate-500 tabular">
                      {rec.jamMasuk || "--:--"} &ndash; {rec.jamPulang || "--:--"} WIB
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular">
                    {rec.durasiJam > 0 ? `${rec.durasiJam} jam kerja` : rec.status}
                    {rec.lateMinutes ? ` · Telat ${rec.lateMinutes} mnt` : ""}
                    {rec.overtimeHours ? ` · Lembur ${rec.overtimeHours} jam` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={rec.status} />
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 3. INFO PENTING: KASBON KOPERASI & RINGKASAN GAJI */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Koperasi & Kasbon */}
        <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-3.5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-brand shrink-0" />
                <span>Koperasi &amp; Kasbon</span>
              </h3>
              <span
                className={`text-xs font-semibold ${
                  sched.open ? "text-emerald-700" : "text-slate-500"
                }`}
              >
                {sched.open ? "Sedang Buka" : "Sedang Tutup"}
              </span>
            </div>

            <div>
              <div className="text-xs text-slate-500">Sisa Limit Dapat Diajukan</div>
              <div className="text-2xl font-bold tabular text-slate-900 mt-0.5">
                {fmtRp(sum.sisaLimit)}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular">
                Terpakai {fmtRp(sum.totalKasbonAktif)} dari maks. {fmtRp(sum.maxCap)} &middot;{" "}
                {sched.reason}
              </div>
            </div>

            {latestLoan && (
              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 truncate text-slate-600 tabular">
                  Terakhir: <strong className="text-slate-800">{latestLoan.kode}</strong> &middot;{" "}
                  {fmtRp(latestLoan.nominal)}
                </div>
                <StatusBadge status={latestLoan.status} />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onChangeTab("kasbon")}
            className="w-full py-2 px-3 rounded-md border border-slate-200 text-[13px] font-semibold text-brand hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>
              {activeLoanCount > 0
                ? `Pantau ${activeLoanCount} Pengajuan Kasbon`
                : "Buka Kasbon Koperasi"}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>

        {/* Ringkasan Gaji Berjalan */}
        <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-3.5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-brand shrink-0" />
                <span>Ringkasan Gaji Periode Ini</span>
              </h3>
              <span className="text-xs font-medium text-slate-500">
                {data.settings.payrollLocked ? "Final / Resmi" : "Estimasi Berjalan"}
              </span>
            </div>

            <div>
              <div className="text-xs text-slate-500">Estimasi Gaji Bersih</div>
              <div className="text-2xl font-bold tabular text-slate-900 mt-0.5">
                {fmtRp(sum.gajiBersih)}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular">
                {sum.hadir} hari hadir &middot; {sum.totalJam} jam &middot; Potongan{" "}
                {fmtRp(sum.totalPotongan)}
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular">
              <span>Gaji Kotor: {fmtRp(sum.gajiKotor)}</span>
              <span>Kasbon: {fmtRp(sum.potKasbon)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeTab("slip")}
              className="py-2 px-3 rounded-md border border-slate-200 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              Rincian Gaji <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlipEmpId(emp.id)}
              className="py-2 px-3 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak PDF
            </button>
          </div>
        </section>
      </div>

      {/* 4. JADWAL SHIFT MINGGU INI (RINGKAS) */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-brand shrink-0" />
            <span>Jadwal Shift Minggu Ini</span>
          </h3>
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
                  <span
                    className={`font-semibold ${
                      isToday ? "text-brand" : "text-slate-700"
                    }`}
                  >
                    {WEEK_DAYS_SHORT[idx]} {iso.slice(8)}
                  </span>
                  {isToday && (
                    <span className="text-[10px] font-bold text-brand uppercase">
                      Hari Ini
                    </span>
                  )}
                </div>
                <div
                  className={`font-bold tabular ${
                    sInfo.isOff ? "text-slate-400" : "text-slate-900"
                  }`}
                >
                  {sInfo.isOff ? "LIBUR" : sInfo.shift.kode}
                </div>
                <div className="text-[11px] text-slate-500 tabular truncate">
                  {sInfo.isOff
                    ? "Off"
                    : `${sInfo.shift.jamMasuk}–${sInfo.shift.jamPulang}`}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. PENGAJUAN AKTIF (HANYA TAMPIL JIKA ADA ANTREAN) */}
      {totalPendingRequests > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
              <FileClock className="w-4 h-4 text-brand shrink-0" />
              <span>Pengajuan Menunggu Persetujuan ({totalPendingRequests})</span>
            </h3>
            <button
              type="button"
              onClick={() => onChangeTab("absen")}
              className="text-xs font-semibold text-brand hover:underline cursor-pointer"
            >
              Lihat di Absen
            </button>
          </div>
          <div className="divide-y divide-slate-100 text-[13px]">
            {pendingLeaves.map((lv) => (
              <div key={lv.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">
                    {lv.jenis} &middot; {fmtDateId(lv.tanggalMulai)}
                  </div>
                  <div className="text-xs text-slate-500 truncate">{lv.alasan}</div>
                </div>
                <StatusBadge status={lv.status} />
              </div>
            ))}
            {pendingCorrections.map((c) => (
              <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">
                    Koreksi Absensi &middot; {fmtDateId(c.tanggal)}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {c.statusLama} &rarr; {c.statusDiajukan}
                  </div>
                </div>
                <StatusBadge status={c.status} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import {
  Camera,
  Calendar,
  Clock,
  Wallet,
  Receipt,
  Printer,
  ChevronRight,
  MapPin,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/lib/store";
import CountUp from "./CountUp";
import { TODAY_DATE, fmtDateId, fmtRp, getKoperasiSchedule, getPayrollSummary } from "@/lib/seed";
import { resolveEmployeeShiftForDate, resolveEmployeeWorkRule } from "@/lib/workRules";
import type { AttendanceRecord, Employee, LocationItem } from "@/lib/types";
import { StatusBadge } from "./ui";

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function EmployeeDashboardView({
  emp,
  loc,
  onChangeTab,
  onRequestCorrection,
  onOpenPhoto,
}: {
  emp: Employee;
  loc: LocationItem;
  onChangeTab: (t: "beranda" | "absen" | "slip" | "kasbon" | "profil") => void;
  onRequestCorrection: (rec: AttendanceRecord) => void;
  onOpenPhoto: (rec: AttendanceRecord) => void;
}) {
  const { data, setSlipEmpId } = useApp();
  const sum = getPayrollSummary(data, emp.id);
  const sched = getKoperasiSchedule(data.settings);
  const workRule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
  const todayShift = resolveEmployeeShiftForDate(data, emp, TODAY_DATE);

  const [range, setRange] = useState<"7d" | "16d">("16d");
  const [metric, setMetric] = useState<"jam" | "upah">("jam");
  const [selectedDay, setSelectedDay] = useState<string>(TODAY_DATE);

  const myAtt = data.attendance.filter((a) => a.karyawanId === emp.id);
  const attByDate = new Map(myAtt.map((a) => [a.tanggal, a]));
  const todayRec = attByDate.get(TODAY_DATE);
  const myCors = data.corrections.filter((c) => c.karyawanId === emp.id);
  const myLoans = data.loans.filter((l) => l.karyawanId === emp.id);

  // Build daily series Dec 1..16 (or 10..16)
  const startDay = range === "7d" ? 10 : 1;
  const dailySeries = [];
  for (let day = startDay; day <= 16; day++) {
    const dStr = `2026-12-${String(day).padStart(2, "0")}`;
    const rec = attByDate.get(dStr);
    dailySeries.push({
      day,
      dStr,
      rec,
      jam: rec ? rec.durasiJam : 0,
      upah: rec ? rec.nominalUpah : 0,
      status: rec ? rec.status : dStr === TODAY_DATE ? "Belum Absen" : "-",
    });
  }

  const activeDayStr = selectedDay;
  const selectedRec = attByDate.get(activeDayStr);
  const avgHours = sum.hadir > 0 ? (sum.totalJam / sum.hadir).toFixed(1) : "0";
  const potRatio = sum.gajiKotor > 0 ? Math.round((sum.totalPotongan / sum.gajiKotor) * 100) : 0;
  const targetHariKerja = 14;
  const hadirPct = Math.min(100, Math.round((sum.hadir / targetHariKerja) * 100));
  const limitUsedPct = sum.maxCap > 0 ? Math.min(100, Math.round((sum.totalKasbonAktif / sum.maxCap) * 100)) : 0;

  // SVG Bar Chart geometry
  const isUpah = metric === "upah";
  const maxVal = Math.max(1, ...dailySeries.map((d) => (isUpah ? d.upah : d.jam)), isUpah ? workRule.dailyRate : workRule.standardHours);
  const svgW = 580;
  const svgH = 185;
  const padL = 46;
  const padR = 10;
  const padT = 14;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const stepW = plotW / dailySeries.length;
  const barW = Math.min(26, Math.max(12, stepW * 0.62));

  // Payroll Donut
  const donutTotal = Math.max(1, sum.gajiKotor);
  const segs = [
    { label: "Gaji Bersih", val: sum.gajiBersih, color: "#0F2D52" },
    { label: "Kasbon Cair", val: sum.potKasbon, color: "#D97706" },
    { label: "Potongan & Denda", val: sum.potNonKasbon + sum.dendaTelat, color: "#0D9488" },
  ];
  const radius = 42;
  const circ = 2 * Math.PI * radius;
  let donutOffset = 0;

  // Calendar grid for December 2026 (Dec 1, 2026 is Tuesday -> index 1 when Monday=0)
  const calendarCells: ({ day: number; dStr: string } | null)[] = [null];
  for (let d = 1; d <= 31; d++) {
    calendarCells.push({
      day: d,
      dStr: `2026-12-${String(d).padStart(2, "0")}`,
    });
  }

  const todayStateLabel = !todayRec
    ? "Belum absen masuk hari ini"
    : todayRec.status === "Masuk"
      ? `Sedang bekerja sejak ${todayRec.jamMasuk} WIB`
      : `Shift selesai (${todayRec.jamMasuk}–${todayRec.jamPulang} WIB • ${todayRec.durasiJam} Jam)`;

  return (
    <div className="space-y-4">
      {/* BANNER STATUS ABSENSI HARI INI + AKSI CEPAT */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="space-y-1.5 min-w-0">
          <div className="text-xs text-slate-500 tabular">
            {fmtDateId(TODAY_DATE)} &middot; {loc.nama} ({loc.kode}) &middot;{" "}
            {todayShift.isOff
              ? "Hari Libur (Roster)"
              : `${todayShift.shift.nama} ${todayShift.shift.jamMasuk}–${todayShift.shift.jamPulang}`}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">Halo, {emp.nama}</h2>
            <StatusBadge
              status={
                !todayRec ? "Menunggu" : todayRec.status === "Masuk" ? "Masuk" : todayRec.status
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
              className="px-3.5 py-2.5 rounded-md border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4" /> Bukti Foto
            </button>
          )}
          <button
            type="button"
            onClick={() => onChangeTab("absen")}
            className="px-4 py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            {!todayRec ? "Selfie Absen Masuk" : todayRec.status === "Masuk" ? "Selfie Absen Pulang" : "Lihat Absensi"}
          </button>
        </div>
      </div>

      {/* 4 CLICKABLE ANIMATED KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onChangeTab("slip")}
          className="card-in bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          style={{ animationDelay: "0ms" }}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Gaji Bersih</span>
            <Receipt className="w-4 h-4" />
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-bold tabular text-slate-900 truncate">
            <CountUp value={sum.gajiBersih} format={fmtRp} />
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular truncate">
            Potongan {potRatio}% dari kotor
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab("absen")}
          className="card-in bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          style={{ animationDelay: "80ms" }}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Kehadiran</span>
            <span className="text-xs font-semibold tabular text-slate-800">
              <CountUp value={hadirPct} />%
            </span>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold tabular text-slate-900">
            <CountUp value={sum.hadir} /> <span className="text-sm font-normal text-slate-500">hari</span>
          </div>
          <div className="mt-2.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="bar-grow h-full bg-brand rounded-full" style={{ width: `${hadirPct}%` }} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab("absen")}
          className="card-in bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          style={{ animationDelay: "160ms" }}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Total Jam</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold tabular text-slate-900">
            <CountUp value={sum.totalJam} /> <span className="text-sm font-normal text-slate-500">jam</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular truncate">
            Rata-rata {avgHours} jam / hari hadir
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeTab("kasbon")}
          className="card-in bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          style={{ animationDelay: "240ms" }}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Limit Kasbon</span>
            <Wallet className="w-4 h-4" />
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-bold tabular text-slate-900 truncate">
            <CountUp value={sum.sisaLimit} format={fmtRp} />
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {sched.open ? "Koperasi sedang buka" : "Koperasi sedang tutup"}
          </div>
        </button>
      </div>

      {/* ROW 2: TREN HARIAN INTERAKTIF + KOMPOSISI GAJI & KASBON */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 lg:col-span-2 space-y-3.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-base text-slate-900 tracking-tight">
                Tren {isUpah ? "Upah Harian Anda (Rp)" : "Jam Kerja Harian Anda (Jam)"}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Ketuk batang tanggal untuk melihat rincian kehadiran</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMetric("jam")}
                  className={`px-3 py-1.5 rounded-md border font-medium cursor-pointer ${
                    !isUpah ? "bg-brand text-white border-brand" : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  Jam
                </button>
                <button
                  type="button"
                  onClick={() => setMetric("upah")}
                  className={`px-3 py-1.5 rounded-md border font-medium cursor-pointer ${
                    isUpah ? "bg-brand text-white border-brand" : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  Upah
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRange("7d")}
                  className={`px-2.5 py-1.5 rounded-md border font-medium cursor-pointer ${
                    range === "7d" ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  7 Hr
                </button>
                <button
                  type="button"
                  onClick={() => setRange("16d")}
                  className={`px-2.5 py-1.5 rounded-md border font-medium cursor-pointer ${
                    range === "16d" ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  Des 1–16
                </button>
              </div>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[320px] h-auto" role="img" aria-label="Grafik tren jam kerja dan upah harian karyawan">
              {[0, 0.5, 1].map((frac) => {
                const val = maxVal * frac;
                const y = padT + plotH * (1 - frac);
                const label = isUpah ? `${Math.round(val / 1000)}rb` : `${Math.round(val)}j`;
                return (
                  <g key={frac}>
                    <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#E2E8F0" strokeDasharray={frac === 0 ? undefined : "3 3"} />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#64748B" className="tabular">
                      {label}
                    </text>
                  </g>
                );
              })}
              {dailySeries.map((d, i) => {
                const val = isUpah ? d.upah : d.jam;
                const h = val > 0 ? Math.max(4, (val / maxVal) * plotH) : 3;
                const x = padL + i * stepW + (stepW - barW) / 2;
                const y = padT + plotH - h;
                const isSel = d.dStr === activeDayStr;
                const barFill = isSel
                  ? "#0F2D52"
                  : d.status === "Alpa"
                    ? "#DC2626"
                    : d.status === "Masuk"
                      ? "#0D9488"
                      : val === 0
                        ? "#CBD5E1"
                        : isUpah
                          ? "#0D9488"
                          : "#3B82F6";

                return (
                  <g key={d.dStr} onClick={() => setSelectedDay(d.dStr)} className="cursor-pointer hover:opacity-80">
                    <rect x={padL + i * stepW} y={padT} width={stepW} height={plotH} fill="transparent" />
                    <rect x={x} y={y} width={barW} height={h} rx="3" fill={barFill} fillOpacity={isSel ? 1 : 0.72} />
                    <text
                      x={x + barW / 2}
                      y={svgH - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isSel ? "700" : "400"}
                      fill={isSel ? "#0F172A" : "#64748B"}
                      className="tabular"
                    >
                      {d.day}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* INSPEKTOR TANGGAL TERPILIH */}
          <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px]">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="tabular text-slate-900">{fmtDateId(activeDayStr)}</strong>
                {selectedRec ? (
                  <StatusBadge status={selectedRec.status} />
                ) : (
                  <span className="text-slate-500">
                    {activeDayStr === TODAY_DATE ? "Belum absen masuk" : "Tidak ada catatan absensi"}
                  </span>
                )}
              </div>
              {selectedRec && (
                <div className="text-slate-600 tabular flex flex-wrap gap-x-3.5 gap-y-0.5 text-xs">
                  <span>
                    Jam: <strong className="text-slate-900">{selectedRec.jamMasuk}–{selectedRec.jamPulang}</strong>
                  </span>
                  <span>
                    Upah: <strong className="text-slate-900">{fmtRp(selectedRec.nominalUpah)}</strong>
                  </span>
                  {selectedRec.catatan && <span className="text-slate-500 truncate">{selectedRec.catatan}</span>}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {selectedRec && (selectedRec.photoIn || selectedRec.photoOut) && (
                <button
                  type="button"
                  onClick={() => onOpenPhoto(selectedRec)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-800 font-medium hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" /> Foto
                </button>
              )}
              {selectedRec && !data.settings.payrollLocked && (
                <button
                  type="button"
                  onClick={() => onRequestCorrection(selectedRec)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-800 font-medium hover:bg-slate-100 cursor-pointer"
                >
                  Koreksi
                </button>
              )}
              {!selectedRec && activeDayStr === TODAY_DATE && (
                <button
                  type="button"
                  onClick={() => onChangeTab("absen")}
                  className="px-3.5 py-1.5 rounded-md bg-brand text-white font-medium hover:bg-brand-hover cursor-pointer"
                >
                  Absen Sekarang
                </button>
              )}
            </div>
          </div>
        </div>

        {/* KOMPOSISI GAJI DONUT + LIMIT KASBON */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-slate-900 tracking-tight">Komposisi Gaji Des</h3>
              <span className="text-xs text-slate-500 tabular">{fmtRp(sum.gajiKotor)}</span>
            </div>

            <div className="flex items-center gap-3.5">
              <svg width="108" height="108" viewBox="0 0 120 120" className="shrink-0">
                <circle cx="60" cy="60" r={radius} fill="none" stroke="#E2E8F0" strokeWidth="14" />
                {segs.map((s) => {
                  const dash = (s.val / donutTotal) * circ;
                  const el = (
                    <circle
                      key={s.label}
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="14"
                      strokeDasharray={`${dash} ${circ - dash}`}
                      strokeDashoffset={-donutOffset}
                      transform="rotate(-90 60 60)"
                    />
                  );
                  donutOffset += dash;
                  return el;
                })}
                <text x="60" y="57" textAnchor="middle" fontSize="14" fontWeight="700" fill="#0F172A" className="tabular">
                  {100 - potRatio}%
                </text>
                <text x="60" y="72" textAnchor="middle" fontSize="12" fill="#64748B">
                  Bersih
                </text>
              </svg>

              <div className="flex-1 space-y-2 text-[13px] min-w-0">
                {segs.map((s) => (
                  <div key={s.label} className="flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: s.color }} />
                      <span className="text-slate-600 truncate">{s.label}</span>
                    </span>
                    <span className="font-semibold tabular shrink-0">{fmtRp(s.val)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3.5 border-t border-slate-100 space-y-2.5 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-medium">Pemakaian Plafon Kasbon</span>
              <span className="tabular font-semibold text-slate-900">{limitUsedPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-amber-500 rounded-full" style={{ width: `${limitUsedPct}%` }} />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 tabular">
              <span>Terpakai: {fmtRp(sum.totalKasbonAktif)}</span>
              <span>Plafon: {fmtRp(sum.maxCap)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onChangeTab("kasbon")}
                className="py-2.5 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
              >
                Ajukan Kasbon
              </button>
              <button
                type="button"
                onClick={() => setSlipEmpId(emp.id)}
                className="py-2.5 rounded-md border border-slate-300 text-slate-800 text-[13px] font-semibold hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Slip PDF
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3: KALENDER KEHADIRAN INTERAKTIF + PENEMPATAN & AKTIVITAS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 lg:col-span-2 space-y-3.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-base text-slate-900 tracking-tight inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-brand" /> Kalender Kehadiran Desember 2026
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Ketuk tanggal mana saja untuk memeriksa status &amp; bukti absen</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-teal-600" /> Hadir</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Izin/Sakit</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-red-600" /> Alpa</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-slate-200" /> Libur</span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1 text-xs font-semibold text-slate-500">
                {w}
              </div>
            ))}

            {calendarCells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} />;
              const rec = attByDate.get(cell.dStr);
              const isSelected = cell.dStr === activeDayStr;
              const isToday = cell.dStr === TODAY_DATE;
              const isFuture = cell.dStr > TODAY_DATE;

              let cellStyle = "bg-white border-slate-200 text-slate-700";
              let shortLabel = "";
              if (rec) {
                if (rec.durasiJam > 0) {
                  cellStyle = "bg-teal-50 border-teal-200 text-teal-900";
                  shortLabel = `${rec.durasiJam}j`;
                } else if (rec.status === "Masuk") {
                  cellStyle = "bg-teal-600 border-teal-600 text-white";
                  shortLabel = "Aktif";
                } else if (rec.status === "Libur") {
                  cellStyle = "bg-slate-100 border-slate-200 text-slate-500";
                  shortLabel = "Libur";
                } else if (rec.status === "Alpa") {
                  cellStyle = "bg-red-50 border-red-200 text-red-700";
                  shortLabel = "Alpa";
                } else {
                  cellStyle = "bg-amber-50 border-amber-200 text-amber-800";
                  shortLabel = rec.status;
                }
              } else if (isToday) {
                cellStyle = "bg-amber-50 border-amber-300 text-amber-900";
                shortLabel = "Hari ini";
              } else if (isFuture) {
                cellStyle = "bg-slate-50/50 border-slate-100 text-slate-400";
              }

              return (
                <button
                  key={cell.dStr}
                  type="button"
                  disabled={isFuture}
                  onClick={() => setSelectedDay(cell.dStr)}
                  className={`min-h-[50px] p-1 rounded-md border flex flex-col items-center justify-center transition cursor-pointer disabled:cursor-default ${cellStyle} ${
                    isSelected ? "ring-2 ring-brand ring-offset-1 font-bold" : ""
                  }`}
                >
                  <span className="tabular text-[13px] leading-tight">{cell.day}</span>
                  {shortLabel && (
                    <span className="text-[11px] leading-tight truncate max-w-full opacity-90">{shortLabel}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* PENEMPATAN PABRIK & STATUS PENGAJUAN */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3.5 text-[13px] flex flex-col justify-between">
          <div className="space-y-3.5">
            <div>
              <h3 className="font-semibold text-base text-slate-900 tracking-tight inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-brand" /> Lokasi Pabrik &amp; Rekening
              </h3>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Pabrik</span>
                <strong className="text-slate-900 text-right">{loc.nama}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Radius Absen</span>
                <span className="tabular font-medium text-slate-800">{loc.radiusMeters} meter</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Skema Kerja</span>
                <span className="font-medium text-slate-800 text-right">{workRule.nama}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Tarif ({workRule.standardHours} Jam)</span>
                <span className="tabular font-medium text-slate-800">{fmtRp(workRule.dailyRate)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Rekening</span>
                <span className="tabular font-medium text-slate-800">{emp.bank} &bull; {emp.noRek}</span>
              </div>
            </div>

            <div className="pt-3.5 border-t border-slate-100 space-y-2.5">
              <div className="font-semibold text-sm text-slate-800">Status Pengajuan Terkini</div>

              {myCors[0] ? (
                <button
                  type="button"
                  onClick={() => onChangeTab("absen")}
                  className="w-full p-3 rounded-md border border-slate-200 hover:border-brand text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-slate-900 truncate">
                      Koreksi {fmtDateId(myCors[0].tanggal)}
                    </div>
                    <div className="text-xs text-slate-500 tabular mt-0.5">
                      {myCors[0].statusLama} &rarr; {Number.isInteger(Number(myCors[0].statusDiajukan)) ? `${myCors[0].statusDiajukan} Jam` : myCors[0].statusDiajukan}
                    </div>
                  </div>
                  <StatusBadge status={myCors[0].status} />
                </button>
              ) : null}

              {myLoans[0] ? (
                <button
                  type="button"
                  onClick={() => onChangeTab("kasbon")}
                  className="w-full p-3 rounded-md border border-slate-200 hover:border-brand text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-slate-900 tabular">{fmtRp(myLoans[0].nominal)}</div>
                    <div className="text-xs text-slate-500 tabular mt-0.5">
                      {myLoans[0].kode} &bull; {fmtDateId(myLoans[0].tanggal)}
                    </div>
                  </div>
                  <StatusBadge status={myLoans[0].status} />
                </button>
              ) : (
                <div className="p-3 rounded-md bg-slate-50 text-slate-500 text-center">
                  Belum ada pengajuan kasbon bulan ini.
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onChangeTab("profil")}
            className="w-full py-2.5 px-3.5 rounded-md border border-slate-200 text-[13px] text-slate-700 font-medium hover:bg-slate-50 inline-flex items-center justify-between cursor-pointer"
          >
            <span>Lihat Profil &amp; Keamanan Akun</span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { Users, Receipt, Wallet, Calendar, ChevronRight } from "lucide-react";
import { useApp } from "@/lib/store";
import CountUp from "./CountUp";
import { TODAY_DATE, fmtDateId, fmtRp, getKoperasiSchedule, getPayrollSummary } from "@/lib/seed";
import { StatusBadge } from "./ui";

export function DashboardView() {
  const { data, navigateTo, processLoan, disburseLoan, rejectLoan, approveCorrection, rejectCorrection } = useApp();
  const session = data.session!;
  const isKorlap = session.role === "korlap";

  const [dashLokasi, setDashLokasi] = useState<string>(isKorlap ? session.lokasiId || "loc-1" : "");
  const [dashRange, setDashRange] = useState<"7d" | "16d">("16d");
  const [dashMetric, setDashMetric] = useState<"hadir" | "upah">("hadir");
  const [selectedDay, setSelectedDay] = useState<string>(TODAY_DATE);

  // Quick reject modal state
  const [rejectTarget, setRejectTarget] = useState<{ type: "loan" | "cor"; id: string; title: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [disburseTargetId, setDisburseTargetId] = useState<string | null>(null);

  const activeLocId = isKorlap ? session.lokasiId || "loc-1" : dashLokasi;
  const scopedLocs = isKorlap ? data.locations.filter((l) => l.id === session.lokasiId) : data.locations;
  const baseEmps = isKorlap ? data.employees.filter((e) => e.lokasiId === session.lokasiId) : data.employees;
  const emps = activeLocId ? baseEmps.filter((e) => e.lokasiId === activeLocId) : baseEmps;
  const empIdSet = new Set(emps.map((e) => e.id));

  const aktif = emps.filter((e) => e.status === "Aktif").length;
  const cuti = emps.filter((e) => e.status === "Cuti").length;
  const nonaktif = emps.filter((e) => e.status === "Resign" || e.status === "Nonaktif").length;

  let totalGajiKotor = 0;
  let totalPotNon = 0;
  let totalKasbonCair = 0;
  let totalGajiBersih = 0;
  let totalJamBulan = 0;
  emps.forEach((e) => {
    const s = getPayrollSummary(data, e.id);
    totalGajiKotor += s.gajiKotor;
    totalPotNon += s.potNonKasbon;
    totalKasbonCair += s.potKasbon;
    totalGajiBersih += s.gajiBersih;
    totalJamBulan += s.totalJam;
  });

  const scopedLoans = data.loans.filter((l) => empIdSet.has(l.karyawanId));
  const loansMenunggu = scopedLoans.filter((l) => l.status === "Menunggu");
  const loansDiproses = scopedLoans.filter((l) => l.status === "Diproses");
  const loansDicairkan = scopedLoans.filter((l) => l.status === "Dicairkan");
  const loansDitolak = scopedLoans.filter((l) => l.status === "Ditolak");
  const pendingLoanTotal = [...loansMenunggu, ...loansDiproses].reduce((s, l) => s + l.nominal, 0);

  const pendingCor = data.corrections.filter((c) => c.status === "Menunggu" && empIdSet.has(c.karyawanId));
  const sched = getKoperasiSchedule(data.settings);

  const startDay = dashRange === "7d" ? 10 : 1;
  const dailySeries = [];
  for (let day = startDay; day <= 16; day++) {
    const dStr = `2026-12-${String(day).padStart(2, "0")}`;
    const dayAtt = data.attendance.filter((a) => a.tanggal === dStr && empIdSet.has(a.karyawanId));
    dailySeries.push({
      day,
      dStr,
      hadir: dayAtt.filter((a) => a.durasiJam > 0).length,
      libur: dayAtt.filter((a) => a.status === "Libur").length,
      tidakHadir: dayAtt.filter((a) => ["Izin", "Sakit", "Alpa"].includes(a.status)).length,
      upah: dayAtt.reduce((s, a) => s + a.nominalUpah, 0),
    });
  }

  const activeDayStr = dailySeries.some((d) => d.dStr === selectedDay) ? selectedDay : TODAY_DATE;
  const selectedDayInfo = dailySeries.find((d) => d.dStr === activeDayStr) || dailySeries[dailySeries.length - 1];
  const todayInfo = dailySeries[dailySeries.length - 1] || { hadir: 0, upah: 0 };
  const hadirPct = aktif > 0 ? Math.round((todayInfo.hadir / aktif) * 100) : 0;
  const potRatio = totalGajiKotor > 0 ? Math.round(((totalPotNon + totalKasbonCair) / totalGajiKotor) * 100) : 0;

  // SVG Bar Chart geometry
  const isUpah = dashMetric === "upah";
  const maxVal = Math.max(1, ...dailySeries.map((d) => (isUpah ? d.upah : d.hadir)));
  const svgW = 600;
  const svgH = 190;
  const padL = 46;
  const padR = 10;
  const padT = 14;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const stepW = plotW / dailySeries.length;
  const barW = Math.min(26, Math.max(12, stepW * 0.62));

  // Donut composition
  const donutTotal = Math.max(1, totalGajiKotor);
  const segs = [
    { label: "Gaji Bersih", val: totalGajiBersih, color: "#0F2D52" },
    { label: "Kasbon Cair", val: totalKasbonCair, color: "#D97706" },
    { label: "Pot. Non-Kasbon", val: totalPotNon, color: "#0D9488" },
  ];
  const radius = 42;
  const circ = 2 * Math.PI * radius;
  let donutOffset = 0;

  // Location comparison
  const locRows = scopedLocs
    .map((loc) => {
      const lEmps = data.employees.filter((e) => e.lokasiId === loc.id && e.status === "Aktif");
      const lToday = data.attendance.filter((a) => a.tanggal === TODAY_DATE && a.lokasiId === loc.id && a.durasiJam > 0).length;
      let gross = 0;
      let kasbon = 0;
      let potNon = 0;
      let net = 0;
      lEmps.forEach((e) => {
        const s = getPayrollSummary(data, e.id);
        gross += s.gajiKotor;
        kasbon += s.potKasbon;
        potNon += s.potNonKasbon;
        net += s.gajiBersih;
      });
      return { loc, activeCount: lEmps.length, todayHadir: lToday, gross, kasbon, potNon, net };
    })
    .sort((a, b) => b.gross - a.gross);
  const maxLocGross = Math.max(1, ...locRows.map((r) => r.gross));

  const toggleLoc = (id: string) => {
    if (isKorlap) return;
    setDashLokasi((prev) => (prev === id ? "" : id));
  };

  const disburseLoanObj = disburseTargetId ? data.loans.find((l) => l.id === disburseTargetId) : null;
  const disburseEmp = disburseLoanObj ? data.employees.find((e) => e.id === disburseLoanObj.karyawanId) : null;

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px]">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 mr-1 shrink-0">Lokasi:</span>
          {!isKorlap && (
            <button
              onClick={() => setDashLokasi("")}
              className={`px-3 py-1.5 rounded-md border font-medium shrink-0 cursor-pointer ${
                !activeLocId ? "bg-brand text-white border-brand" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              Semua ({scopedLocs.length})
            </button>
          )}
          {scopedLocs
            .filter((l) => data.employees.some((e) => e.lokasiId === l.id))
            .map((l) => (
              <button
                key={l.id}
                disabled={isKorlap}
                onClick={() => toggleLoc(l.id)}
                className={`px-3 py-1.5 rounded-md border font-medium shrink-0 cursor-pointer disabled:cursor-default ${
                  activeLocId === l.id ? "bg-brand text-white border-brand" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {l.nama}
              </button>
            ))}
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
          <span className="text-xs text-slate-500 sm:hidden">Rentang:</span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setDashRange("7d")}
              className={`px-3 py-1.5 rounded-md border font-medium cursor-pointer ${
                dashRange === "7d" ? "bg-brand text-white border-brand" : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              7 Hari
            </button>
            <button
              onClick={() => setDashRange("16d")}
              className={`px-3 py-1.5 rounded-md border font-medium cursor-pointer ${
                dashRange === "16d" ? "bg-brand text-white border-brand" : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              Des 1–16
            </button>
          </div>
        </div>
      </div>

      {/* 4 Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          onClick={() => navigateTo({ page: "employees", lokasiId: activeLocId })}
          className="card-in bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer" style={{ animationDelay: "0ms" }}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Karyawan</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold tabular text-slate-900"><CountUp value={emps.length} /></div>
          <div className="mt-1 text-xs text-slate-500 tabular truncate">
            {aktif} Aktif &bull; {cuti} Cuti &bull; {nonaktif} Resign
          </div>
        </button>

        <button
          onClick={() => navigateTo({ page: "absensi", subTab: "input", date: TODAY_DATE, lokasiId: activeLocId || scopedLocs[0]?.id })}
          className="card-in bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer" style={{ animationDelay: "90ms" }}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Hadir 16 Des</span>
            <span className="text-xs font-semibold tabular text-slate-800"><CountUp value={hadirPct} />%</span>
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold tabular text-slate-900">
            <CountUp value={todayInfo.hadir} /> <span className="text-sm font-normal text-slate-500">/ {aktif}</span>
          </div>
          <div className="mt-2.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="bar-grow h-full bg-brand rounded-full" style={{ width: `${hadirPct}%` }} />
          </div>
        </button>

        <button
          onClick={() => navigateTo({ page: isKorlap ? "absensi" : "payroll" })}
          className="card-in bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer" style={{ animationDelay: "180ms" }}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Gaji Bersih</span>
            <Receipt className="w-4 h-4" />
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-bold tabular text-slate-900 truncate"><CountUp value={totalGajiBersih} format={fmtRp} /></div>
          <div className="mt-1 text-xs text-slate-500 tabular truncate">Potongan {potRatio}% dari kotor</div>
        </button>

        <button
          onClick={() => navigateTo(isKorlap ? { page: "absensi", subTab: "koreksi" } : { page: "koperasi" })}
          className="card-in bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer" style={{ animationDelay: "270ms" }}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">{isKorlap ? "Koreksi" : "Kasbon Cair"}</span>
            {isKorlap ? <Calendar className="w-4 h-4" /> : <Wallet className="w-4 h-4" />}
          </div>
          <div className="mt-2 text-lg sm:text-2xl font-bold tabular text-slate-900 truncate">
            {isKorlap ? <><CountUp value={pendingCor.length} /> ajuan</> : <CountUp value={totalKasbonCair} format={fmtRp} />}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular truncate">
            {isKorlap ? "Menunggu persetujuan" : `Antrean ${fmtRp(pendingLoanTotal)}`}
          </div>
        </button>
      </div>

      {/* Row 2: Daily Trend Chart + Payroll Composition */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 lg:col-span-2 space-y-3.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-base text-slate-900 tracking-tight">
                Tren {isUpah ? "Upah Harian (Rp)" : "Kehadiran Harian (Orang)"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Ketuk batang tanggal untuk rincian &amp; buka input absen</p>
            </div>
            <div className="flex items-center gap-1.5 text-[13px]">
              <button
                onClick={() => setDashMetric("hadir")}
                className={`px-3 py-1.5 rounded-md border font-medium cursor-pointer ${
                  !isUpah ? "bg-brand text-white border-brand" : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                Hadir
              </button>
              <button
                onClick={() => setDashMetric("upah")}
                className={`px-3 py-1.5 rounded-md border font-medium cursor-pointer ${
                  isUpah ? "bg-brand text-white border-brand" : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                Upah
              </button>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[330px] h-auto" role="img" aria-label="Grafik tren harian">
              {[0, 0.5, 1].map((frac) => {
                const val = maxVal * frac;
                const y = padT + plotH * (1 - frac);
                const label = isUpah
                  ? val >= 1000000
                    ? `${(val / 1000000).toFixed(1)}jt`
                    : `${Math.round(val / 1000)}rb`
                  : `${Math.round(val)}`;
                return (
                  <g key={frac}>
                    <line x1={padL} y1={y} x2={svgW - padR} y2={y} stroke="#E2E8F0" strokeDasharray={frac === 0 ? undefined : "3 3"} />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="12" fill="#64748B" className="tabular">
                      {label}
                    </text>
                  </g>
                );
              })}
              {dailySeries.map((d, i) => {
                const val = isUpah ? d.upah : d.hadir;
                const h = Math.max(3, (val / maxVal) * plotH);
                const x = padL + i * stepW + (stepW - barW) / 2;
                const y = padT + plotH - h;
                const isSel = d.dStr === activeDayStr;
                return (
                  <g key={d.dStr} onClick={() => setSelectedDay(d.dStr)} className="cursor-pointer hover:opacity-80">
                    <rect x={padL + i * stepW} y={padT} width={stepW} height={plotH} fill="transparent" />
                    <rect x={x} y={y} width={barW} height={h} rx="3" fill={isSel ? "#0F2D52" : isUpah ? "#0D9488" : "#3B82F6"} fillOpacity={isSel ? 1 : 0.65} />
                    <text x={x + barW / 2} y={svgH - 8} textAnchor="middle" fontSize="12" fontWeight={isSel ? "700" : "400"} fill={isSel ? "#0F172A" : "#64748B"} className="tabular">
                      {d.day}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Date Inspector */}
          <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[13px]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span><span className="text-slate-500">Tgl:</span> <strong className="tabular">{fmtDateId(selectedDayInfo.dStr)}</strong></span>
              <span><span className="text-slate-500">Hadir:</span> <strong className="tabular">{selectedDayInfo.hadir} org</strong></span>
              <span><span className="text-slate-500">Libur:</span> <strong className="tabular">{selectedDayInfo.libur}</strong></span>
              <span><span className="text-slate-500">Absen:</span> <strong className="tabular">{selectedDayInfo.tidakHadir}</strong></span>
              <span><span className="text-slate-500">Upah:</span> <strong className="tabular">{fmtRp(selectedDayInfo.upah)}</strong></span>
            </div>
            <button
              onClick={() => navigateTo({ page: "absensi", subTab: "input", date: selectedDayInfo.dStr, lokasiId: activeLocId || scopedLocs[0]?.id })}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-800 font-medium hover:bg-slate-100 cursor-pointer shrink-0"
            >
              Input Absen <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Composition Donut + Status Kasbon */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base text-slate-900 tracking-tight">Komposisi Payroll</h2>
              <span className="text-xs text-slate-500 tabular">{totalJamBulan} jam</span>
            </div>
            <div className="flex items-center gap-3.5">
              <svg width="110" height="110" viewBox="0 0 120 120" className="shrink-0">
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
                <text x="60" y="57" textAnchor="middle" fontSize="14" fontWeight="700" fill="#0F172A" className="tabular">{100 - potRatio}%</text>
                <text x="60" y="72" textAnchor="middle" fontSize="12" fill="#64748B">Bersih</text>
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

          {!isKorlap ? (
            <div className="pt-3.5 border-t border-slate-100 space-y-2.5 text-[13px]">
              <div className="font-semibold text-slate-800">Status Kasbon (Ketuk untuk Filter)</div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { st: "Menunggu", cnt: loansMenunggu.length },
                  { st: "Diproses", cnt: loansDiproses.length },
                  { st: "Dicairkan", cnt: loansDicairkan.length },
                  { st: "Ditolak", cnt: loansDitolak.length },
                ].map((item) => (
                  <button
                    key={item.st}
                    onClick={() => navigateTo({ page: "koperasi", loanStatus: item.st, lokasiId: activeLocId })}
                    className="px-3 py-2 rounded-md border border-slate-200 hover:border-brand flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-slate-600">{item.st}</span>
                    <strong className="tabular text-slate-900">{item.cnt}</strong>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="pt-3.5 border-t border-slate-100 text-[13px] text-slate-500">
              Jadwal Koperasi: <strong className="text-slate-800">{sched.reason}</strong>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Location Comparison + Live Action Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 lg:col-span-2 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-base text-slate-900 tracking-tight">Beban Payroll Per Lokasi</h2>
              <p className="text-xs text-slate-500 mt-0.5">Ketuk baris lokasi untuk cross-filter dashboard</p>
            </div>
            {activeLocId && !isKorlap && (
              <button onClick={() => setDashLokasi("")} className="px-3 py-1.5 rounded-md border border-slate-200 text-[13px] font-medium cursor-pointer">
                Reset
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {locRows.map((r) => {
              const isSel = activeLocId === r.loc.id;
              return (
                <div
                  key={r.loc.id}
                  onClick={() => toggleLoc(r.loc.id)}
                  className={`p-3 rounded-md border transition cursor-pointer ${
                    isSel ? "border-brand bg-slate-50" : "border-slate-200 hover:bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-sm mb-2">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-slate-900">{r.loc.nama}</span>
                      <span className="text-xs text-slate-500 tabular ml-2">{r.todayHadir}/{r.activeCount} hadir</span>
                    </div>
                    <span className="font-semibold tabular text-slate-900 shrink-0">{fmtRp(r.gross)}</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                    <div style={{ width: `${(r.net / maxLocGross) * 100}%`, background: "#0F2D52" }} />
                    <div style={{ width: `${(r.kasbon / maxLocGross) * 100}%`, background: "#D97706" }} />
                    <div style={{ width: `${(r.potNon / maxLocGross) * 100}%`, background: "#0D9488" }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Action Queue */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base text-slate-900 tracking-tight">Antrean Tindakan Langsung</h2>
            <StatusBadge status={sched.open ? "Aktif" : "Nonaktif"} />
          </div>

          <div className="space-y-2.5 text-[13px]">
            {!isKorlap &&
              [...loansMenunggu, ...loansDiproses].slice(0, 3).map((l) => {
                const emp = data.employees.find((e) => e.id === l.karyawanId);
                return (
                  <div key={l.id} className="p-3 rounded-md border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-900 truncate">{emp?.nama || "-"}</span>
                      <StatusBadge status={l.status} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 tabular">
                      <span>{l.kode} &bull; {l.bank}</span>
                      <strong className="text-sm text-slate-900">{fmtRp(l.nominal)}</strong>
                    </div>
                    {!data.settings.payrollLocked && (
                      <div className="flex gap-2 pt-1">
                        {l.status === "Menunggu" ? (
                          <button
                            onClick={() => processLoan(l.id)}
                            className="flex-1 py-2 rounded-md bg-brand text-white text-[13px] font-medium hover:bg-brand-hover cursor-pointer"
                          >
                            Proses
                          </button>
                        ) : (
                          <button
                            onClick={() => setDisburseTargetId(l.id)}
                            className="flex-1 py-2 rounded-md bg-brand text-white text-[13px] font-medium hover:bg-brand-hover cursor-pointer"
                          >
                            Cairkan
                          </button>
                        )}
                        <button
                          onClick={() => setRejectTarget({ type: "loan", id: l.id, title: `Tolak ${l.kode}` })}
                          className="px-3 py-2 rounded-md border border-red-200 text-red-700 text-[13px] font-medium hover:bg-red-50 cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

            {pendingCor.slice(0, 2).map((c) => {
              const emp = data.employees.find((e) => e.id === c.karyawanId);
              return (
                <div key={c.id} className="p-3 rounded-md border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 truncate">Koreksi: {emp?.nama || "-"}</span>
                    <StatusBadge status="Menunggu" />
                  </div>
                  <div className="text-xs text-slate-500 tabular">
                    {fmtDateId(c.tanggal)}: {c.statusLama} &rarr; {c.statusDiajukan} Jam
                  </div>
                  {(session.role === "super_admin" || session.role === "korlap") && !data.settings.payrollLocked && (
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={() => approveCorrection(c.id)}
                        className="flex-1 py-2 rounded-md bg-brand text-white text-[13px] font-medium hover:bg-brand-hover cursor-pointer"
                      >
                        Setujui
                      </button>
                      <button
                        onClick={() => setRejectTarget({ type: "cor", id: c.id, title: `Tolak Koreksi ${emp?.nama || ""}` })}
                        className="px-3 py-2 rounded-md border border-red-200 text-red-700 text-[13px] font-medium hover:bg-red-50 cursor-pointer"
                      >
                        Tolak
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {(isKorlap ? pendingCor.length === 0 : loansMenunggu.length + loansDiproses.length + pendingCor.length === 0) && (
              <div className="p-4 rounded-md bg-slate-50 text-slate-500 text-center">Semua antrean telah tertangani.</div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Disburse Modal */}
      {disburseLoanObj && disburseEmp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setDisburseTargetId(null)}>
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm">
            <div className="font-semibold text-base text-slate-900">Konfirmasi Pencairan {disburseLoanObj.kode}</div>
            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-1.5 text-[13px]">
              <div className="flex justify-between"><span className="text-slate-500">Karyawan</span><strong>{disburseEmp.nama}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Rekening</span><span className="tabular">{disburseLoanObj.bank} &bull; {disburseLoanObj.noRek}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Nominal</span><strong className="tabular text-base text-slate-900">{fmtRp(disburseLoanObj.diterima)}</strong></div>
            </div>
            <p className="text-[13px] text-slate-500">Otomatis memasukkan potongan <strong>Kasbon Koperasi</strong> ke slip gaji bulan ini.</p>
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setDisburseTargetId(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-sm cursor-pointer">Batal</button>
              <button
                onClick={() => {
                  disburseLoan(disburseLoanObj.id, "");
                  setDisburseTargetId(null);
                }}
                className="px-4 py-2 rounded-md bg-brand text-white text-sm font-medium cursor-pointer"
              >
                Konfirmasi Cairkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setRejectTarget(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rejectReason.trim()) return;
              if (rejectTarget.type === "loan") rejectLoan(rejectTarget.id, rejectReason.trim());
              else rejectCorrection(rejectTarget.id, rejectReason.trim());
              setRejectReason("");
              setRejectTarget(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm"
          >
            <div className="font-semibold text-base text-slate-900">{rejectTarget.title}</div>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan..."
              className="w-full p-3 rounded-md border border-slate-300 text-sm focus:outline-none focus:border-brand"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectTarget(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-sm cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-red-600 text-white text-sm font-medium cursor-pointer">Tolak</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

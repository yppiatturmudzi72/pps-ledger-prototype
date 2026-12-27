"use client";

import React, { useMemo, useState } from "react";
import {
  Users,
  Receipt,
  Wallet,
  Calendar,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  AlertCircle,
  CheckCircle2,
  Lock,
  Unlock,
  Building2,
  FileSpreadsheet,
  Landmark,
} from "lucide-react";
import { useApp } from "@/lib/store";
import CountUp from "./CountUp";
import {
  CURRENT_PERIOD,
  TODAY_DATE,
  fmtDateId,
  fmtMonthId,
  fmtRp,
  getKoperasiSchedule,
  getPayrollSummary,
} from "@/lib/seed";
import { downloadFullExcelReport } from "@/lib/fullReportExcel";
import { calculateLocationUcc } from "@/lib/ucc";
import { resolveEmployeeShiftForDate } from "@/lib/workRules";
import { canViewInternalStaff, getSessionScopedLocationIds, hasModuleAccess } from "@/lib/staffConfig";
import { getEmployeeContractStatus } from "@/lib/hrPayrollExtras";
import { computeFinancialStatements } from "@/lib/finance";
import { StatusBadge } from "./ui";
import { AttendanceReminderCard } from "./AttendanceReminderCard";

export function DashboardView() {
  const {
    data,
    navigateTo,
    processLoan,
    disburseLoan,
    rejectLoan,
    approveCorrection,
    rejectCorrection,
    approveLeaveRequest,
    showToast,
  } = useApp();
  const session = data.session!;
  const isKorlap = session.role === "korlap";
  const isFinance = session.role === "finance";
  const businessMode = data.settings.businessMode || "hybrid";
  const outsourcingEnabled = businessMode !== "direct";
  const [fullReportBusy, setFullReportBusy] = useState(false);

  const handleDownloadFullReport = async () => {
    setFullReportBusy(true);
    try {
      const res = await downloadFullExcelReport(data, { periode: CURRENT_PERIOD });
      showToast(`Laporan Lengkap Excel (${res.sheetCount} sheet berumus) berhasil diunduh.`);
    } catch {
      showToast("Gagal membuat Laporan Lengkap Excel. Silakan coba lagi.");
    } finally {
      setFullReportBusy(false);
    }
  };

  const [dashLokasi, setDashLokasi] = useState<string>(isKorlap ? session.lokasiId || "loc-1" : "");
  const [dashRange, setDashRange] = useState<"7d" | "16d">("16d");
  const [dashMetric, setDashMetric] = useState<"hadir" | "upah">("hadir");
  const [selectedDay, setSelectedDay] = useState<string>(TODAY_DATE);
  const [showAllMitra, setShowAllMitra] = useState(false);
  const [showAllPayrollLocs, setShowAllPayrollLocs] = useState(false);
  const [showContracts, setShowContracts] = useState(false);

  const canSeeFinance = hasModuleAccess(session, "finance", businessMode);
  const finStats = useMemo(
    () => (canSeeFinance ? computeFinancialStatements(data, CURRENT_PERIOD) : null),
    [canSeeFinance, data]
  );

  // Quick reject modal state
  const [rejectTarget, setRejectTarget] = useState<{ type: "loan" | "cor"; id: string; title: string } | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [disburseTargetId, setDisburseTargetId] = useState<string | null>(null);

  const scopedLocIds = getSessionScopedLocationIds(session);
  const canSeeInternal = canViewInternalStaff(session);
  const activeLocId =
    scopedLocIds && scopedLocIds.length === 1 ? scopedLocIds[0] : dashLokasi;
  const scopedLocs = scopedLocIds
    ? data.locations.filter((l) => scopedLocIds.includes(l.id))
    : data.locations;
  const baseEmps = data.employees.filter((e) => {
    if (!canSeeInternal && e.isInternalStaff) return false;
    if (scopedLocIds && !scopedLocIds.includes(e.lokasiId)) return false;
    return true;
  });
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
  const pendingLeaves = (data.leaveRequests || []).filter(
    (r) => (r.status === "Menunggu" || r.status === "Diproses") && empIdSet.has(r.karyawanId)
  );
  const sched = getKoperasiSchedule(data.settings);

  const todayDayNum = Math.max(1, Number(TODAY_DATE.slice(8, 10)) || 16);
  const startDay = dashRange === "7d" ? Math.max(1, todayDayNum - 6) : 1;
  const dailySeries = [];
  for (let day = startDay; day <= todayDayNum; day++) {
    const dStr = `${CURRENT_PERIOD}-${String(day).padStart(2, "0")}`;
    const dayAtt = data.attendance.filter((a) => a.tanggal === dStr && empIdSet.has(a.karyawanId));
    dailySeries.push({
      day,
      dStr,
      hadir: dayAtt.filter((a) => a.durasiJam > 0 || a.status === "Masuk").length,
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

  // SVG Bar Chart geometry (Admin Perusahaan)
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

  // Donut composition (Admin Perusahaan)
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
      const lToday = data.attendance.filter(
        (a) => a.tanggal === TODAY_DATE && a.lokasiId === loc.id && (a.durasiJam > 0 || a.status === "Masuk")
      ).length;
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
      const uccRec = (data.uccRecords || []).find(
        (u) => u.lokasiId === loc.id && u.periode === CURRENT_PERIOD
      );
      return { loc, activeCount: lEmps.length, todayHadir: lToday, gross, kasbon, potNon, net, uccRec };
    })
    .sort((a, b) => b.gross - a.gross);
  const maxLocGross = Math.max(1, ...locRows.map((r) => r.gross));

  const toggleLoc = (id: string) => {
    if (isKorlap) return;
    setDashLokasi((prev) => (prev === id ? "" : id));
  };

  const disburseLoanObj = disburseTargetId ? data.loans.find((l) => l.id === disburseTargetId) : null;
  const disburseEmp = disburseLoanObj ? data.employees.find((e) => e.id === disburseLoanObj.karyawanId) : null;

  // Data operasional hari ini khusus Korlap
  const korlapLoc = scopedLocs[0];
  const korlapTodayRows = isKorlap
    ? emps
        .filter((e) => e.status === "Aktif")
        .map((e) => {
          const rec = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === TODAY_DATE);
          const shiftInfo = resolveEmployeeShiftForDate(data, e, TODAY_DATE);
          return { emp: e, rec, shiftInfo };
        })
    : [];
  const korlapBelumAbsen = korlapTodayRows.filter((r) => !r.rec && !r.shiftInfo.isOff).length;
  const korlapTerlambat = korlapTodayRows.filter((r) => (r.rec?.lateMinutes || 0) > 0).length;
  const korlapUcc = korlapLoc
    ? (data.uccRecords || []).find((u) => u.lokasiId === korlapLoc.id && u.periode === CURRENT_PERIOD)
    : undefined;

  // Progress dengan Mitra — hanya aktif jika mode mendukung mitra & ada lokasi mitra aktif dalam cakupan
  const scopedMitraLocs = useMemo(() => {
    if (!outsourcingEnabled) return [];
    return scopedLocs.filter(
      (l) => l.active && (businessMode === "outsourcing" || (l.unitType || "mitra") === "mitra")
    );
  }, [outsourcingEnabled, scopedLocs, businessMode]);

  const visibleMitraLocs = useMemo(() => {
    if (!activeLocId) return scopedMitraLocs;
    return scopedMitraLocs.filter((l) => l.id === activeLocId);
  }, [activeLocId, scopedMitraLocs]);

  const hasMitra = visibleMitraLocs.length > 0;
  const hasAnyMitraInScope = scopedMitraLocs.length > 0;

  const mitraProgressRows = useMemo(() => {
    if (!hasMitra) return [];
    return visibleMitraLocs
      .map((loc) => {
        const uccRec = (data.uccRecords || []).find(
          (u) => u.lokasiId === loc.id && u.periode === CURRENT_PERIOD
        );
        const picAcc = (data.mitraAccounts || []).find((m) => m.lokasiId === loc.id && m.active);
        const picName = picAcc?.namaPic || loc.uccConfig?.signers?.mitraName || "PIC belum diatur";
        const lEmps = data.employees.filter((e) => e.lokasiId === loc.id && e.status === "Aktif");
        const todayHadir = data.attendance.filter(
          (a) => a.tanggal === TODAY_DATE && a.lokasiId === loc.id && (a.durasiJam > 0 || a.status === "Masuk")
        ).length;
        const openDisputes = (uccRec?.disputes || []).filter((d) => !d.resolved).length;
        const calc = uccRec?.snapshot || calculateLocationUcc(data, loc, CURRENT_PERIOD);

        let step = 1;
        let stageLabel = "Draft Vendor";
        let stageNote = "Rekap belum dikirim ke mitra";
        let tone: "slate" | "amber" | "red" | "teal" | "emerald" = "slate";
        let priority = 5;

        if (uccRec?.invoiceNumber) {
          step = 4;
          stageLabel = "Invoice Terbit";
          stageNote = uccRec.invoiceNumber;
          tone = "emerald";
          priority = 4;
        } else if (uccRec?.status === "Disetujui") {
          step = 3;
          stageLabel = "ACC Mitra · Siap Invoice";
          stageNote = uccRec.approvedBy ? `Disetujui ${uccRec.approvedBy}` : "Menunggu penerbitan invoice";
          tone = "teal";
          priority = 2;
        } else if (uccRec?.status === "Perlu Revisi" || openDisputes > 0) {
          step = 2;
          stageLabel = "Perlu Revisi";
          stageNote = `${Math.max(1, openDisputes)} catatan sanggahan mitra`;
          tone = "red";
          priority = 1;
        } else if (uccRec?.status === "Menunggu Mitra") {
          step = 2;
          stageLabel = "Menunggu ACC Mitra";
          stageNote = uccRec.submittedAt ? `Dikirim ${uccRec.submittedAt}` : "Menunggu verifikasi PIC";
          tone = "amber";
          priority = 3;
        }

        return {
          loc,
          uccRec,
          picName,
          activeCount: lEmps.length,
          todayHadir,
          openDisputes,
          hariEfektif: calc.totalHariEfektif,
          billingTotal: calc.netPayableAfterPph23 ?? calc.grandTotal,
          step,
          stageLabel,
          stageNote,
          tone,
          priority,
        };
      })
      .sort((a, b) => a.priority - b.priority || b.billingTotal - a.billingTotal);
  }, [hasMitra, visibleMitraLocs, data]);

  const mitraStats = useMemo(() => {
    const total = mitraProgressRows.length;
    const invoiced = mitraProgressRows.filter((r) => r.step === 4).length;
    const readyInvoice = mitraProgressRows.filter((r) => r.step === 3).length;
    const waitingMitra = mitraProgressRows.filter((r) => r.step === 2 && r.tone === "amber").length;
    const revisi = mitraProgressRows.filter((r) => r.tone === "red").length;
    const draft = mitraProgressRows.filter((r) => r.step === 1).length;
    const openDisputes = mitraProgressRows.reduce((s, r) => s + r.openDisputes, 0);
    const totalBilling = mitraProgressRows.reduce((s, r) => s + r.billingTotal, 0);
    const completedRatio = total > 0 ? Math.round(((invoiced + readyInvoice * 0.75 + (waitingMitra + revisi) * 0.4 + draft * 0.15) / total) * 100) : 0;
    return { total, invoiced, readyInvoice, waitingMitra, revisi, draft, openDisputes, totalBilling, completedRatio };
  }, [mitraProgressRows]);

  // Ringkasan UCC khusus Finance (berdasarkan lokasi mitra aktif saja)
  const mitraLocIdSet = new Set(scopedMitraLocs.map((l) => l.id));
  const uccReadyForInvoice = (data.uccRecords || []).filter(
    (u) => mitraLocIdSet.has(u.lokasiId) && u.periode === CURRENT_PERIOD && u.status === "Disetujui" && !u.invoiceNumber
  );
  const uccInvoicedCount = (data.uccRecords || []).filter(
    (u) => mitraLocIdSet.has(u.lokasiId) && u.periode === CURRENT_PERIOD && Boolean(u.invoiceNumber)
  ).length;
  const activeLoansQueue = [...loansMenunggu, ...loansDiproses];

  const expiringContracts = useMemo(() => {
    return emps
      .filter((e) => e.status === "Aktif")
      .map((e) => ({ emp: e, status: getEmployeeContractStatus(e, TODAY_DATE) }))
      .filter((x) => x.status.level === "expired" || x.status.level === "critical" || x.status.level === "warning")
      .sort((a, b) => (a.status.daysRemaining ?? 9999) - (b.status.daysRemaining ?? 9999));
  }, [emps]);

  // Komponen Ringkas Progress Mitra untuk Admin Perusahaan & Admin Keuangan
  const mitraProgressSection = hasMitra ? (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold text-[15px] text-slate-900 tracking-tight">
            Progress dengan Mitra
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular">
            {mitraStats.total} mitra aktif &middot; {mitraStats.invoiced} invoice terbit &middot;{" "}
            {mitraStats.readyInvoice} siap invoice &middot; {mitraStats.waitingMitra} menunggu ACC
            {mitraStats.revisi > 0 ? ` · ${mitraStats.revisi} perlu revisi` : ""}
            {mitraStats.draft > 0 ? ` · ${mitraStats.draft} draft` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:block text-right">
            <div className="text-[11px] text-slate-500">Est. Tagihan Mitra</div>
            <div className="text-sm font-bold tabular text-slate-900">{fmtRp(mitraStats.totalBilling)}</div>
          </div>
          <button
            type="button"
            onClick={() =>
              navigateTo({ page: "ucc", lokasiId: activeLocId || mitraProgressRows[0]?.loc.id })
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-brand hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Kelola UCC &amp; Invoice <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bar Progres Keseluruhan Mitra — responsif anti tumpang tindih */}
      <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-slate-600 font-medium whitespace-nowrap">
            Tahapan periode {fmtMonthId(CURRENT_PERIOD)}
          </span>
          <div className="flex items-center gap-2 min-w-[140px] flex-1 sm:flex-none sm:w-44">
            <div className="h-1.5 flex-1 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-brand rounded-full transition-all"
                style={{ width: `${mitraStats.completedRatio}%` }}
              />
            </div>
            <span className="font-semibold tabular text-slate-800 whitespace-nowrap shrink-0">
              {mitraStats.invoiced}/{mitraStats.total} selesai
            </span>
          </div>
        </div>
        {mitraStats.openDisputes > 0 ? (
          <span className="text-red-700 font-medium tabular">
            {mitraStats.openDisputes} sanggahan mitra belum ditanggapi
          </span>
        ) : (
          <span className="text-slate-500">Alur: Draft &rarr; Review PIC &rarr; ACC &rarr; Invoice</span>
        )}
      </div>

      <div className="divide-y divide-slate-100">
        {(showAllMitra ? mitraProgressRows : mitraProgressRows.slice(0, 3)).map((row) => {
          const stepBarColor =
            row.tone === "emerald"
              ? "bg-emerald-600"
              : row.tone === "teal"
                ? "bg-teal-600"
                : row.tone === "red"
                  ? "bg-red-500"
                  : row.tone === "amber"
                    ? "bg-amber-500"
                    : "bg-slate-400";
          const labelColor =
            row.tone === "emerald"
              ? "text-emerald-700"
              : row.tone === "teal"
                ? "text-teal-700"
                : row.tone === "red"
                  ? "text-red-700"
                  : row.tone === "amber"
                    ? "text-amber-700"
                    : "text-slate-600";

          return (
            <button
              key={row.loc.id}
              type="button"
              onClick={() => navigateTo({ page: "ucc", lokasiId: row.loc.id })}
              className="w-full px-4 sm:px-5 py-3 hover:bg-slate-50/80 transition text-left cursor-pointer grid grid-cols-1 md:grid-cols-12 gap-2.5 md:gap-4 items-center"
            >
              {/* Info Mitra */}
              <div className="md:col-span-5 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-sm text-slate-900 truncate">{row.loc.nama}</span>
                  <span className="text-[11px] text-slate-400 tabular shrink-0">{row.loc.kode}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5 tabular truncate">
                  PIC: {row.picName} &middot; {row.todayHadir}/{row.activeCount} hadir hari ini &middot;{" "}
                  {row.hariEfektif} HK
                </div>
              </div>

              {/* 4-Step Progress Bar & Status */}
              <div className="md:col-span-4 space-y-1.5">
                <div className="grid grid-cols-4 gap-1" aria-label={`Tahap ${row.step} dari 4`}>
                  {[1, 2, 3, 4].map((s) => (
                    <div
                      key={s}
                      className={`h-1.5 rounded-sm ${s <= row.step ? stepBarColor : "bg-slate-200"}`}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={`font-semibold truncate ${labelColor}`}>{row.stageLabel}</span>
                  <span className="text-slate-400 tabular shrink-0">Tahap {row.step}/4</span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">{row.stageNote}</div>
              </div>

              {/* Nilai Tagihan & Aksi */}
              <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2.5">
                <div className="md:text-right">
                  <div className="text-[11px] text-slate-500">
                    {row.uccRec?.invoiceNumber ? "Nilai Invoice" : "Est. Tagihan"}
                  </div>
                  <div className="font-semibold text-sm tabular text-slate-900">
                    {fmtRp(row.billingTotal)}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
            </button>
          );
        })}
      </div>

      {mitraProgressRows.length > 3 && (
        <div className="px-4 sm:px-5 py-2.5 border-t border-slate-100 bg-slate-50/50 flex justify-center">
          <button
            type="button"
            onClick={() => setShowAllMitra((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-brand hover:bg-brand/5 cursor-pointer transition"
          >
            <span>
              {showAllMitra
                ? "Tampilkan Lebih Sedikit"
                : `Lihat Selengkapnya (${mitraProgressRows.length - 3} mitra lainnya)`}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllMitra ? "rotate-180" : ""}`} />
          </button>
        </div>
      )}
    </section>
  ) : null;

  // Ringkasan Keuangan & Laba Rugi (tampil di Dashboard Admin & Finance)
  const financeOverviewSection =
    canSeeFinance && finStats ? (() => {
      const totalExpense = finStats.totalCogs + finStats.totalOpex;
      const totalObligations =
        finStats.balancePayrollPayable +
        finStats.balanceBpjsPayable +
        finStats.balancePpnPayable +
        finStats.balanceAccountsPayable;
      const isProfit = finStats.netProfit >= 0;
      return (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-semibold text-[15px] text-slate-900 tracking-tight flex items-center gap-2">
                <Landmark className="w-4 h-4 text-brand shrink-0" />
                <span>Ringkasan Keuangan &amp; Laba Rugi</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular">
                Periode {fmtMonthId(CURRENT_PERIOD)} &middot; Basis akrual otomatis dari Invoice Mitra, Payroll, BPJS &amp; Pengeluaran
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo({ page: "finance" })}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-brand hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              Buka Menu Keuangan <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/50">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Saldo Kas &amp; Bank
              </div>
              <div className="mt-1.5 text-base sm:text-lg font-bold tabular text-slate-900 truncate">
                {fmtRp(finStats.balanceCashTotal)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular truncate">
                Arus kas bersih: {finStats.netCashFlow >= 0 ? "+" : ""}
                {fmtRp(finStats.netCashFlow)}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/50">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Pendapatan Bulan Ini
              </div>
              <div className="mt-1.5 text-base sm:text-lg font-bold tabular text-emerald-700 truncate">
                {fmtRp(finStats.totalRevenue)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular truncate">
                Piutang Mitra (AR): {fmtRp(finStats.balanceArOutstanding)}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/50">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Total Beban (HPP &amp; OPEX)
              </div>
              <div className="mt-1.5 text-base sm:text-lg font-bold tabular text-slate-900 truncate">
                {fmtRp(totalExpense)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular truncate">
                HPP {fmtRp(finStats.totalCogs)} &middot; OPEX {fmtRp(finStats.totalOpex)}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50/50">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Laba / Rugi Bersih
              </div>
              <div
                className={`mt-1.5 text-base sm:text-lg font-bold tabular truncate ${
                  isProfit ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {fmtRp(finStats.netProfit)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 tabular truncate">
                Margin bersih {finStats.netMarginPct.toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Kewajiban Menunggu Bayar: <strong className="text-slate-900">{fmtRp(totalObligations)}</strong>
              </span>
              <span>
                Titipan BPJS: <strong className="text-slate-900">{fmtRp(finStats.bpjsOutstanding)}</strong>
              </span>
              <span>
                PPN Neto: <strong className="text-slate-900">{fmtRp(finStats.ppnNetPayable)}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigateTo({ page: "finance", subTab: "laporan" })}
              className="text-brand font-semibold hover:underline cursor-pointer whitespace-nowrap"
            >
              Lihat Laporan Laba Rugi &amp; Neraca &rarr;
            </button>
          </div>
        </section>
      );
    })() : null;

  // Shared Modals (Disburse & Reject)
  const actionModals = (
    <>
      {disburseLoanObj && disburseEmp && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setDisburseTargetId(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm">
            <div className="font-semibold text-base text-slate-900">
              Konfirmasi Pencairan {disburseLoanObj.kode}
            </div>
            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-1.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Karyawan</span>
                <strong>{disburseEmp.nama}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Rekening</span>
                <span className="tabular">
                  {disburseLoanObj.bank} &bull; {disburseLoanObj.noRek}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Nominal</span>
                <strong className="tabular text-base text-slate-900">
                  {fmtRp(disburseLoanObj.diterima)}
                </strong>
              </div>
            </div>
            <p className="text-[13px] text-slate-500">
              Otomatis memasukkan potongan <strong>Kasbon Koperasi</strong> ke slip gaji bulan ini.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setDisburseTargetId(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-sm cursor-pointer"
              >
                Batal
              </button>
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

      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setRejectTarget(null)}
        >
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
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-sm cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-red-600 text-white text-sm font-medium cursor-pointer"
              >
                Tolak
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );

  // =========================================================================
  // DASHBOARD RINGKAS KORLAP / ADMIN HR (TANPA GRAFIK — FOKUS OPERASIONAL)
  // =========================================================================
  if (isKorlap) {
    return (
      <div className="space-y-4">
        {/* Ringkasan 4 Info Utama Lapangan */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() =>
              navigateTo({ page: "absensi", subTab: "input", date: TODAY_DATE, lokasiId: korlapLoc?.id })
            }
            className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">Hadir Hari Ini</span>
              <CheckCircle2 className="w-4 h-4 text-teal-600" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular text-slate-900">
              {todayInfo.hadir}{" "}
              <span className="text-sm font-normal text-slate-500">/ {aktif}</span>
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular truncate">
              {fmtDateId(TODAY_DATE)} &middot; {hadirPct}% hadir
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              navigateTo({ page: "absensi", subTab: "input", date: TODAY_DATE, lokasiId: korlapLoc?.id })
            }
            className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">Perlu Dicek</span>
              <AlertCircle className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular text-slate-900">
              {korlapBelumAbsen + korlapTerlambat}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular truncate">
              {korlapBelumAbsen} belum absen &middot; {korlapTerlambat} telat
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigateTo({ page: "absensi", subTab: "koreksi", lokasiId: korlapLoc?.id })}
            className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">Antrean ACC</span>
              <Clock className="w-4 h-4 text-brand" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular text-slate-900">
              {pendingCor.length + pendingLeaves.length}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular truncate">
              {pendingCor.length} koreksi &middot; {pendingLeaves.length} izin/lembur
            </div>
          </button>

          {hasMitra ? (
            <button
              type="button"
              onClick={() => navigateTo({ page: "ucc", lokasiId: korlapLoc?.id })}
              className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wide">Status Mitra</span>
                <FileCheck2 className="w-4 h-4 text-brand" />
              </div>
              <div className="mt-2 text-base sm:text-lg font-bold text-slate-900 truncate">
                {korlapUcc?.invoiceNumber ? "Invoice Terbit" : korlapUcc?.status || "Draft"}
              </div>
              <div className="mt-1 text-xs text-slate-500 truncate">
                {korlapLoc?.nama || "Site Tugas"} &middot; Des 2026
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateTo({ page: "employees", lokasiId: korlapLoc?.id })}
              className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wide">Tim Aktif</span>
                <Users className="w-4 h-4 text-brand" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular text-slate-900">{aktif}</div>
              <div className="mt-1 text-xs text-slate-500 tabular truncate">
                {cuti} cuti &middot; {nonaktif} nonaktif
              </div>
            </button>
          )}
        </div>

        {/* Pengingat Karyawan Belum Absen Melewati Batas Waktu */}
        <AttendanceReminderCard
          employees={emps}
          locations={scopedLocs}
          showLocationFilter={false}
          canConfigure={false}
        />

        {/* Progress dengan Mitra (hanya tampil jika lokasi tugas Korlap adalah site Mitra) */}
        {hasMitra && mitraProgressRows[0] && (() => {
          const m = mitraProgressRows[0];
          const steps = ["Draft Rekap", "Review PIC Mitra", "ACC Mitra", "Invoice Terbit"];
          return (
            <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-slate-900">
                    <Building2 className="w-4 h-4 text-brand shrink-0" />
                    <h2 className="font-semibold text-[15px] truncate">
                      Progress dengan Mitra &mdash; {m.loc.nama}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 tabular">
                    PIC Mitra: {m.picName} &middot; {m.hariEfektif} hari efektif &middot; {m.stageNote}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo({ page: "ucc", lokasiId: m.loc.id })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-brand hover:bg-slate-50 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Buka UCC Mitra <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {steps.map((label, idx) => {
                  const num = idx + 1;
                  const done = num <= m.step;
                  const isCurrent = num === m.step;
                  const barCls = done
                    ? m.tone === "red" && isCurrent
                      ? "bg-red-500"
                      : m.tone === "amber" && isCurrent
                        ? "bg-amber-500"
                        : m.tone === "emerald"
                          ? "bg-emerald-600"
                          : "bg-brand"
                    : "bg-slate-200";
                  return (
                    <div key={label} className="space-y-1">
                      <div className={`h-1.5 rounded-sm ${barCls}`} />
                      <div
                        className={`text-xs truncate ${
                          isCurrent
                            ? "font-semibold text-slate-900"
                            : done
                              ? "text-slate-700"
                              : "text-slate-400"
                        }`}
                      >
                        {num}. {label}
                      </div>
                    </div>
                  );
                })}
              </div>

              {m.openDisputes > 0 && (
                <div className="text-xs font-medium text-red-700">
                  Ada {m.openDisputes} catatan sanggahan dari PIC Mitra yang perlu ditanggapi sebelum ACC.
                </div>
              )}
            </section>
          );
        })()}

        {/* Daftar Kehadiran Hari Ini + Antrean Persetujuan */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-[15px] text-slate-900">
                  Status Absensi Tim Hari Ini
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular">
                  {korlapLoc?.nama} &middot; {fmtDateId(TODAY_DATE)}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  navigateTo({ page: "absensi", subTab: "input", date: TODAY_DATE, lokasiId: korlapLoc?.id })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
              >
                Input Absen <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {korlapTodayRows.map(({ emp, rec, shiftInfo }) => (
                <div
                  key={emp.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-[13px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-900 truncate">{emp.nama}</div>
                    <div className="text-xs text-slate-500 tabular mt-0.5">
                      {shiftInfo.isOff
                        ? "Jadwal: Libur"
                        : `Shift ${shiftInfo.shift.kode} (${shiftInfo.shift.jamMasuk}–${shiftInfo.shift.jamPulang})`}
                      {rec?.jamMasuk
                        ? ` · Masuk ${rec.jamMasuk}${rec.jamPulang ? ` – Pulang ${rec.jamPulang}` : ""}`
                        : ""}
                      {rec?.lateMinutes ? ` · Telat ${rec.lateMinutes} mnt` : ""}
                    </div>
                  </div>
                  <StatusBadge
                    status={rec ? rec.status : shiftInfo.isOff ? "Libur" : "Menunggu"}
                  />
                </div>
              ))}
              {korlapTodayRows.length === 0 && (
                <div className="p-6 text-center text-sm text-slate-500">
                  Belum ada karyawan aktif di lokasi ini.
                </div>
              )}
            </div>
          </section>

          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-[15px] text-slate-900">
                Antrean Persetujuan ({pendingCor.length + pendingLeaves.length})
              </h2>
              <button
                type="button"
                onClick={() => navigateTo({ page: "absensi", subTab: "koreksi", lokasiId: korlapLoc?.id })}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer shrink-0"
              >
                Lihat Semua
              </button>
            </div>

            <div className="space-y-2.5 text-[13px]">
              {pendingCor.slice(0, 3).map((c) => {
                const emp = data.employees.find((e) => e.id === c.karyawanId);
                return (
                  <div key={c.id} className="p-3 rounded-md border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">
                        Koreksi: {emp?.nama || "-"}
                      </span>
                      <StatusBadge status="Menunggu" />
                    </div>
                    <div className="text-xs text-slate-500 tabular">
                      {fmtDateId(c.tanggal)} &middot; {c.statusLama} &rarr; {c.statusDiajukan}
                    </div>
                    {!data.settings.payrollLocked && (
                      <div className="flex gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => approveCorrection(c.id)}
                          className="flex-1 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRejectTarget({
                              type: "cor",
                              id: c.id,
                              title: `Tolak Koreksi ${emp?.nama || ""}`,
                            })
                          }
                          className="px-3 py-1.5 rounded-md border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {pendingLeaves.slice(0, 3).map((lv) => {
                const emp = data.employees.find((e) => e.id === lv.karyawanId);
                return (
                  <div key={lv.id} className="p-3 rounded-md border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">
                        {lv.jenis}: {emp?.nama || "-"}
                      </span>
                      <StatusBadge status={lv.status} />
                    </div>
                    <div className="text-xs text-slate-500 tabular">
                      {fmtDateId(lv.tanggalMulai)} &middot; {lv.alasan}
                    </div>
                    {!data.settings.payrollLocked && (
                      <div className="flex gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => approveLeaveRequest(lv.id)}
                          className="flex-1 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigateTo({ page: "absensi", subTab: "koreksi", lokasiId: korlapLoc?.id })
                          }
                          className="px-3 py-1.5 rounded-md border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                        >
                          Detail
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {pendingCor.length === 0 && pendingLeaves.length === 0 && (
                <div className="p-5 rounded-md bg-slate-50 text-slate-500 text-center text-xs">
                  Semua koreksi dan pengajuan izin/lembur sudah tertangani.
                </div>
              )}
            </div>
          </section>
        </div>

        {actionModals}
      </div>
    );
  }

  // =========================================================================
  // DASHBOARD RINGKAS ADMIN KEUANGAN (TANPA GRAFIK — FOKUS KASBON, PAYROLL & INVOICE)
  // =========================================================================
  if (isFinance) {
    return (
      <div className="space-y-4">
        {/* 4 Info Utama Tugas Keuangan */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => navigateTo({ page: "koperasi", loanStatus: "Menunggu" })}
            className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">Antrean Kasbon</span>
              <Wallet className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-2 text-2xl font-bold tabular text-slate-900">
              {activeLoansQueue.length}{" "}
              <span className="text-sm font-normal text-slate-500">ajuan</span>
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular truncate">
              Total {fmtRp(pendingLoanTotal)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigateTo({ page: "payroll" })}
            className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">Gaji Bersih</span>
              {data.settings.payrollLocked ? (
                <Lock className="w-4 h-4 text-red-600" />
              ) : (
                <Unlock className="w-4 h-4 text-teal-600" />
              )}
            </div>
            <div className="mt-2 text-lg sm:text-xl font-bold tabular text-slate-900 truncate">
              {fmtRp(totalGajiBersih)}
            </div>
            <div className="mt-1 text-xs text-slate-500 truncate">
              {data.settings.payrollLocked ? "Periode terkunci (Resmi)" : "Periode terbuka"}
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigateTo({ page: "koperasi", loanStatus: "Dicairkan" })}
            className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wide">Kasbon Cair</span>
              <Receipt className="w-4 h-4 text-brand" />
            </div>
            <div className="mt-2 text-lg sm:text-xl font-bold tabular text-slate-900 truncate">
              {fmtRp(totalKasbonCair)}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular truncate">
              {loansDicairkan.length} pencairan &middot; Auto-sync slip
            </div>
          </button>

          {hasAnyMitraInScope ? (
            <button
              type="button"
              onClick={() => navigateTo({ page: "ucc" })}
              className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wide">UCC &amp; Invoice</span>
                <FileCheck2 className="w-4 h-4 text-brand" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular text-slate-900">
                {uccReadyForInvoice.length}{" "}
                <span className="text-sm font-normal text-slate-500">siap terbit</span>
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular truncate">
                {uccInvoicedCount} invoice sudah terbit
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateTo({ page: "payroll", subTab: "potongan" })}
              className="bg-white border border-slate-200 hover:border-brand rounded-lg p-4 text-left transition cursor-pointer"
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wide">Pot. Non-Kasbon</span>
                <Receipt className="w-4 h-4 text-brand" />
              </div>
              <div className="mt-2 text-lg sm:text-xl font-bold tabular text-slate-900 truncate">
                {fmtRp(totalPotNon)}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular truncate">
                Potongan {potRatio}% dari gaji kotor
              </div>
            </button>
          )}
        </div>

        {/* Ringkasan Keuangan & Laba Rugi */}
        {financeOverviewSection}

        {/* Progress dengan Mitra (hanya tampil jika ada mitra aktif) */}
        {mitraProgressSection}

        {/* Antrean Kasbon + Rekap Payroll & Tagihan Per Lokasi */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-[15px] text-slate-900">
                  Antrean Kasbon ({activeLoansQueue.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Koperasi: {sched.open ? "Buka" : "Tutup"} &middot; {sched.reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo({ page: "koperasi" })}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer shrink-0"
              >
                Semua
              </button>
            </div>

            <div className="space-y-2.5 text-[13px]">
              {activeLoansQueue.slice(0, 5).map((l) => {
                const emp = data.employees.find((e) => e.id === l.karyawanId);
                return (
                  <div key={l.id} className="p-3 rounded-md border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">
                        {emp?.nama || "-"}
                      </span>
                      <StatusBadge status={l.status} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 tabular">
                      <span>
                        {l.kode} &middot; {l.bank} {l.noRek}
                      </span>
                      <strong className="text-sm text-slate-900">{fmtRp(l.nominal)}</strong>
                    </div>
                    {!data.settings.payrollLocked && (
                      <div className="flex gap-2 pt-0.5">
                        {l.status === "Menunggu" ? (
                          <button
                            type="button"
                            onClick={() => processLoan(l.id)}
                            className="flex-1 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                          >
                            Proses
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDisburseTargetId(l.id)}
                            className="flex-1 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                          >
                            Cairkan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setRejectTarget({ type: "loan", id: l.id, title: `Tolak ${l.kode}` })
                          }
                          className="px-3 py-1.5 rounded-md border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {activeLoansQueue.length === 0 && (
                <div className="p-5 rounded-md bg-slate-50 text-slate-500 text-center text-xs">
                  Tidak ada antrean kasbon menunggu saat ini.
                </div>
              )}
            </div>
          </section>

          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-[15px] text-slate-900">
                  Ringkasan Payroll{hasAnyMitraInScope ? " & Status Invoice" : ""} per Lokasi
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Periode {fmtMonthId(CURRENT_PERIOD)} &middot; Ketuk baris untuk membuka rincian
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={fullReportBusy}
                  onClick={handleDownloadFullReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-brand hover:text-brand disabled:opacity-55 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  {fullReportBusy ? "Menyusun..." : "Laporan Lengkap (.xlsx)"}
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo({ page: "payroll" })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-brand hover:bg-slate-50 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Buka Payroll <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px] tabular">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <th className="py-2.5 px-4">Lokasi / Unit</th>
                    <th className="py-2.5 px-3 text-right">Aktif</th>
                    <th className="py-2.5 px-3 text-right">Kasbon</th>
                    <th className="py-2.5 px-3 text-right">Gaji Bersih</th>
                    {hasAnyMitraInScope && <th className="py-2.5 px-4 text-right">UCC / Invoice</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(showAllPayrollLocs ? locRows : locRows.slice(0, 3)).map((r) => {
                    const rowIsMitra = mitraLocIdSet.has(r.loc.id);
                    return (
                      <tr
                        key={r.loc.id}
                        onClick={() =>
                          navigateTo(
                            rowIsMitra && r.uccRec
                              ? { page: "ucc", lokasiId: r.loc.id }
                              : { page: "payroll", lokasiId: r.loc.id }
                          )
                        }
                        className="hover:bg-slate-50/80 cursor-pointer transition"
                      >
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{r.loc.nama}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{r.activeCount} org</td>
                        <td className="py-2.5 px-3 text-right text-amber-700">{fmtRp(r.kasbon)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                          {fmtRp(r.net)}
                        </td>
                        {hasAnyMitraInScope && (
                          <td className="py-2.5 px-4 text-right">
                            {!rowIsMitra ? (
                              <span className="text-xs text-slate-400">Unit Internal</span>
                            ) : r.uccRec?.invoiceNumber ? (
                              <span className="text-xs font-semibold text-emerald-700">
                                Invoice Terbit
                              </span>
                            ) : r.uccRec ? (
                              <StatusBadge status={r.uccRec.status} />
                            ) : (
                              <span className="text-xs text-slate-400">Draft</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {locRows.length > 3 && (
              <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/50 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllPayrollLocs((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-brand hover:bg-brand/5 cursor-pointer transition"
                >
                  <span>
                    {showAllPayrollLocs
                      ? "Tampilkan Lebih Sedikit"
                      : `Lihat Selengkapnya (${locRows.length - 3} lokasi lainnya)`}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showAllPayrollLocs ? "rotate-180" : ""}`}
                  />
                </button>
              </div>
            )}
          </section>
        </div>

        {actionModals}
      </div>
    );
  }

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
              className={`px-3 py-1.5 rounded-md border font-medium cursor-pointer whitespace-nowrap ${
                dashRange === "16d" ? "bg-brand text-white border-brand" : "bg-white text-slate-700 border-slate-200"
              }`}
            >
              1–{todayDayNum} {fmtDateId(TODAY_DATE).split(" ")[1] || "Bln"}
            </button>
            <button
              type="button"
              disabled={fullReportBusy}
              onClick={handleDownloadFullReport}
              title="Unduh Laporan Lengkap Excel Multi-Sheet Berumus (Ringkasan, Karyawan, Absensi, Kasbon, Payroll, UCC & Invoice)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-800 font-semibold hover:border-brand hover:text-brand disabled:opacity-55 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span className="hidden md:inline">
                {fullReportBusy ? "Menyusun..." : "Laporan Lengkap (.xlsx)"}
              </span>
              <span className="md:hidden">{fullReportBusy ? "..." : "Excel"}</span>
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
            <span className="text-xs font-semibold uppercase tracking-wide">
              Hadir {fmtDateId(TODAY_DATE).replace(/\s+\d{4}$/, "")}
            </span>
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

      {/* Pengingat Karyawan Belum Absen Melewati Batas Waktu */}
      <AttendanceReminderCard
        employees={emps}
        locations={scopedLocs}
        showLocationFilter={!activeLocId}
        canConfigure={session.role === "super_admin"}
      />

      {/* Pengingat Kontrak PKWT Habis / Segera Berakhir */}
      {expiringContracts.length > 0 && (
        <section className="bg-white border border-amber-200 rounded-lg overflow-hidden text-sm">
          <div className="px-4 sm:px-5 py-3 bg-amber-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-md bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                <AlertCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-[14px] text-slate-900 tracking-tight">
                    Pengingat Kontrak Kerja
                  </h2>
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-600 text-white text-xs font-bold tabular">
                    {expiringContracts.length} orang
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 tabular">
                  {expiringContracts.filter((x) => x.status.level === "expired").length} habis masa berlaku &middot;{" "}
                  {expiringContracts.filter((x) => x.status.level === "critical").length} kritis (&le;7 hari) &middot;{" "}
                  {expiringContracts.filter((x) => x.status.level === "warning").length} segera habis (&le;30 hari)
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => navigateTo({ page: "employees", lokasiId: activeLocId })}
                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-md border border-amber-300 bg-white text-xs font-semibold text-amber-900 hover:bg-amber-50 cursor-pointer whitespace-nowrap"
              >
                Kelola Kontrak <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowContracts((v) => !v)}
                className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap transition ${
                  showContracts
                    ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    : "border-brand bg-brand text-white hover:bg-brand-hover"
                }`}
              >
                {showContracts ? (
                  <>
                    Sembunyikan <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Tampilkan <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
          {showContracts && (
            <div className="p-4 bg-white border-t border-amber-200/80">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {expiringContracts.map(({ emp, status }) => {
                  const empLoc = data.locations.find((l) => l.id === emp.lokasiId);
                  const isDanger = status.level === "expired" || status.level === "critical";
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => navigateTo({ page: "employees", lokasiId: emp.lokasiId })}
                      className="bg-slate-50/60 hover:bg-white border border-slate-200 hover:border-brand rounded-md p-2.5 text-left transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-semibold text-xs text-slate-900 truncate">{emp.nama}</span>
                        <span
                          className={`text-[11px] font-semibold tabular shrink-0 ${
                            isDanger ? "text-red-700" : "text-amber-700"
                          }`}
                        >
                          {status.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">{empLoc?.nama || "-"}</div>
                      <div className="text-[11px] text-slate-600 tabular mt-1">
                        {status.contractType} &middot; Habis {emp.contractEndDate ? fmtDateId(emp.contractEndDate) : "-"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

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

      {/* Ringkasan Keuangan & Laba Rugi (Admin / Finance) */}
      {financeOverviewSection}

      {/* Progress dengan Mitra (otomatis tersembunyi jika mode langsung atau lokasi internal) */}
      {mitraProgressSection}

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
            {(showAllPayrollLocs ? locRows : locRows.slice(0, 3)).map((r) => {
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
          {locRows.length > 3 && (
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllPayrollLocs((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-brand hover:bg-brand/5 cursor-pointer transition"
              >
                <span>
                  {showAllPayrollLocs
                    ? "Tampilkan Lebih Sedikit"
                    : `Lihat Selengkapnya (${locRows.length - 3} lokasi lainnya)`}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showAllPayrollLocs ? "rotate-180" : ""}`}
                />
              </button>
            </div>
          )}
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

      {actionModals}
    </div>
  );
}

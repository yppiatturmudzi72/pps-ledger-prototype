"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Lightbulb,
  PieChart,
  ShieldAlert,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import type { AppDataState } from "@/lib/types";
import {
  computeAccountBalances,
  computeFinancialStatements,
  endOfMonthIso,
  shiftMonth,
} from "@/lib/finance";
import { fmtMonthId, fmtRp } from "@/lib/seed";
import {
  buildInteractiveReportPayload,
  triggerInteractiveHtmlDownload,
} from "@/lib/interactiveReportHtml";

type ReportTab = "ringkasan" | "tren" | "komposisi" | "unit" | "insight";

const SLICE_COLORS = ["#0f2942", "#0284c7", "#059669", "#d97706", "#4f46e5", "#64748b", "#dc2626"];

function shortMonthLabel(ym: string): string {
  const full = fmtMonthId(ym);
  const parts = full.split(" ");
  if (parts.length < 2) return full;
  return `${parts[0].slice(0, 3)} '${parts[1].slice(-2)}`;
}

function InteractiveDonut({
  items,
  activeIdx,
  onSelect,
  totalLabel,
  totalValue,
}: {
  items: { label: string; value: number; color: string }[];
  activeIdx: number | null;
  onSelect: (idx: number | null) => void;
  totalLabel: string;
  totalValue: string;
}) {
  const total = items.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 64;
  const cx = 86;
  const cy = 86;
  const circ = 2 * Math.PI * r;
  let acc = 0;

  const activeItem = activeIdx !== null && items[activeIdx] ? items[activeIdx] : null;
  const centerLabel = activeItem ? activeItem.label : totalLabel;
  const centerVal = activeItem ? fmtRp(activeItem.value) : totalValue;
  const centerPct =
    activeItem && total > 0 ? `${((activeItem.value / total) * 100).toFixed(1)}%` : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-[172px] h-[172px] shrink-0">
        <svg viewBox="0 0 172 172" className="w-full h-full">
          {total > 0 ? (
            items.map((item, idx) => {
              const val = Math.max(0, item.value);
              const len = (val / total) * circ;
              const offset = acc;
              acc += len;
              const isAct = activeIdx === idx;
              return (
                <circle
                  key={item.label}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={isAct ? 28 : 22}
                  strokeDasharray={`${len} ${Math.max(0, circ - len)}`}
                  strokeDashoffset={-offset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  className="cursor-pointer transition-all duration-200"
                  style={{ opacity: activeIdx === null || isAct ? 1 : 0.35 }}
                  onClick={() => onSelect(isAct ? null : idx)}
                />
              );
            })
          ) : (
            <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e2e8f0" strokeWidth={22} />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
          <span className="text-[10px] font-semibold text-slate-500 line-clamp-1 max-w-[100px]">
            {centerLabel}
          </span>
          <span className="text-[11px] sm:text-xs font-extrabold text-slate-900 tabular leading-tight mt-0.5">
            {centerVal}
          </span>
          {centerPct && (
            <span className="text-[10px] font-semibold text-brand tabular mt-0.5">{centerPct}</span>
          )}
        </div>
      </div>

      <div className="w-full flex-1 space-y-1.5 min-w-0">
        {items.length === 0 ? (
          <div className="text-xs text-slate-400 py-4 text-center sm:text-left">
            Belum ada data pada periode ini.
          </div>
        ) : (
          items.map((item, idx) => {
            const pct = total > 0 ? (item.value / total) * 100 : 0;
            const isAct = activeIdx === idx;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onSelect(isAct ? null : idx)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs transition cursor-pointer ${
                  isAct
                    ? "bg-slate-100 border-slate-300 text-slate-900"
                    : "bg-transparent border-transparent hover:bg-slate-50 text-slate-700"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate font-medium">{item.label}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0 tabular">
                  <span className="text-slate-500 hidden sm:inline">{fmtRp(item.value)}</span>
                  <span className="font-bold text-slate-900 w-11 text-right">{pct.toFixed(1)}%</span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function InteractiveReportModal({
  open,
  onClose,
  data,
  month,
  onMonthChange,
  locked,
  preparedBy,
  onOpenPdf,
}: {
  open: boolean;
  onClose: () => void;
  data: AppDataState;
  month: string;
  onMonthChange: (ym: string) => void;
  locked: boolean;
  preparedBy: string;
  onOpenPdf: () => void;
}) {
  const [tab, setTab] = useState<ReportTab>("ringkasan");
  const [activeTrendIdx, setActiveTrendIdx] = useState(5);
  const [activeIncomeSlice, setActiveIncomeSlice] = useState<number | null>(null);
  const [activeCostSlice, setActiveCostSlice] = useState<number | null>(null);
  const [unitFilter, setUnitFilter] = useState<"all" | "pos" | "neg">("all");
  const [unitSort, setUnitSort] = useState<"margin" | "rev" | "hc">("margin");
  const [htmlDlState, setHtmlDlState] = useState<"idle" | "downloading" | "done">("idle");
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const prevMonth = shiftMonth(month, -1);
  const st = useMemo(() => computeFinancialStatements(data, month), [data, month]);
  const prev = useMemo(() => computeFinancialStatements(data, prevMonth), [data, prevMonth]);

  const trend = useMemo(() => {
    return [5, 4, 3, 2, 1, 0].map((offset) => {
      const ym = shiftMonth(month, -offset);
      const s = offset === 0 ? st : offset === 1 ? prev : computeFinancialStatements(data, ym);
      return {
        periode: ym,
        label: fmtMonthId(ym),
        shortLabel: shortMonthLabel(ym),
        revenue: s.totalRevenue,
        expense: s.totalCogs + s.totalOpex,
        netProfit: s.netProfit,
        netCashFlow: s.netCashFlow,
        marginPct: s.netMarginPct,
      };
    });
  }, [data, month, st, prev]);

  const accountBalances = useMemo(
    () => computeAccountBalances(data, endOfMonthIso(month)),
    [data, month]
  );

  if (!open) return null;

  const totalCost = st.totalCogs + st.totalOpex;
  const revDiff = st.totalRevenue - prev.totalRevenue;
  const profitDiff = st.netProfit - prev.netProfit;
  const maxBridge = Math.max(st.totalRevenue, totalCost, Math.abs(st.netProfit), 1);
  const maxTrend = Math.max(...trend.flatMap((t) => [t.revenue, t.expense]), 1);
  const selectedTrend = trend[activeTrendIdx] || trend[trend.length - 1];

  const incomeItems = [
    { label: "Invoice Mitra (DPP)", value: st.revenueUccDpp, color: SLICE_COLORS[0] },
    { label: "Usaha / Non-UCC", value: st.revenueDirect, color: SLICE_COLORS[1] },
    { label: "Admin Koperasi", value: st.revenueLoanAdmin, color: SLICE_COLORS[2] },
    { label: "Bunga Koperasi", value: st.revenueLoanInterest, color: SLICE_COLORS[3] },
    { label: "Pemulihan Biaya", value: st.revenueRecovery, color: SLICE_COLORS[4] },
    { label: "Lain-lain", value: st.revenueOther, color: SLICE_COLORS[5] },
  ].filter((x) => x.value > 0);

  const costItems = [
    { label: "Gaji Lapangan (HPP)", value: st.cogsMitraSalary, color: SLICE_COLORS[0] },
    { label: "Ops & APD Site", value: st.cogsSiteExpenses, color: SLICE_COLORS[1] },
    { label: "Gaji Staff Internal", value: st.opexInternalSalary, color: SLICE_COLORS[4] },
    { label: "Operasional Kantor", value: st.opexOffice, color: SLICE_COLORS[3] },
    {
      label: "Admin Bank & Bunga",
      value: st.opexBankFee + st.opexInterest,
      color: SLICE_COLORS[6],
    },
    { label: "Penyusutan Aset", value: st.opexDepreciation, color: SLICE_COLORS[5] },
  ].filter((x) => x.value > 0);

  const units = [...(st.siteMargins || [])]
    .filter((u) =>
      unitFilter === "all" ? true : unitFilter === "pos" ? u.grossMargin >= 0 : u.grossMargin < 0
    )
    .sort((a, b) =>
      unitSort === "rev"
        ? b.revenueDpp - a.revenueDpp
        : unitSort === "hc"
        ? b.headcount - a.headcount
        : b.marginPct - a.marginPct
    );
  const maxUnitVal = Math.max(
    ...(st.siteMargins || []).map((u) => Math.max(u.revenueDpp, u.salaryExpense + u.directExpense)),
    1
  );
  const totalAccPositive = accountBalances.reduce(
    (sum, a) => sum + Math.max(0, a.currentBalance),
    0
  );

  const cashCoverRatio = st.totalLiabilities > 0 ? st.balanceCashTotal / st.totalLiabilities : 99;
  const costRatio = st.totalRevenue > 0 ? (totalCost / st.totalRevenue) * 100 : 0;

  const insights: { kind: "ok" | "warn" | "bad" | "info"; title: string; body: string }[] = [];
  if (st.netProfit >= 0) {
    insights.push({
      kind: "ok",
      title: "Kinerja Laba Positif",
      body: `Periode ${fmtMonthId(month)} mencatat laba bersih ${fmtRp(st.netProfit)} dengan margin ${st.netMarginPct.toFixed(1)}%.`,
    });
  } else {
    insights.push({
      kind: "bad",
      title: "Perlu Evaluasi Defisit",
      body: `Periode ${fmtMonthId(month)} mencatat rugi bersih ${fmtRp(st.netProfit)}. Total biaya melampaui pendapatan sebesar ${fmtRp(Math.abs(st.netProfit))}.`,
    });
  }
  if (st.netCashFlow >= 0) {
    insights.push({
      kind: "ok",
      title: "Arus Kas Sehat",
      body: `Kas bertambah bersih ${fmtRp(st.netCashFlow)} bulan ini (kas operasional ${fmtRp(st.cashFlowOperating)}).`,
    });
  } else {
    insights.push({
      kind: "warn",
      title: "Tekanan Arus Kas Keluar",
      body: `Kas bersih turun ${fmtRp(Math.abs(st.netCashFlow))}. Pertimbangkan percepatan penagihan piutang (${fmtRp(st.balanceArOutstanding)}).`,
    });
  }
  if (st.bpjsOutstanding > 0 || st.ppnNetPayable > 0) {
    insights.push({
      kind: "warn",
      title: "Kewajiban Pajak & BPJS Menunggu Setor",
      body: `PPN Kurang Bayar Neto: ${fmtRp(st.ppnNetPayable)} dan sisa BPJS belum disetor: ${fmtRp(st.bpjsOutstanding)}.`,
    });
  } else {
    insights.push({
      kind: "info",
      title: "Kewajiban Pajak & BPJS Terkendali",
      body: "Tidak ada tunggakan PPN kurang bayar maupun iuran BPJS pada periode ini.",
    });
  }
  if (st.totalLiabilities > 0) {
    insights.push({
      kind: cashCoverRatio >= 1 ? "ok" : "warn",
      title: `Rasio Likuiditas Kas: ${cashCoverRatio >= 90 ? "Sangat Tinggi" : `${cashCoverRatio.toFixed(2)}x`}`,
      body: `Total kas & bank (${fmtRp(st.balanceCashTotal)}) dibandingkan total kewajiban (${fmtRp(st.totalLiabilities)}).`,
    });
  }

  const handleDownloadHtml = () => {
    if (htmlDlState !== "idle") return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setHtmlDlState("downloading");
    const t1 = window.setTimeout(() => {
      const payload = buildInteractiveReportPayload({
        data,
        month,
        current: st,
        previous: prev,
        trend,
        accountBalances,
        locked,
        preparedBy,
      });
      triggerInteractiveHtmlDownload(payload);
      setHtmlDlState("done");
      const t2 = window.setTimeout(() => {
        setHtmlDlState("idle");
      }, 650);
      timersRef.current.push(t2);
    }, 850);
    timersRef.current.push(t1);
  };

  const tabs: { id: ReportTab; label: string; icon: React.ReactNode }[] = [
    { id: "ringkasan", label: "Ringkasan", icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: "tren", label: "Tren 6 Bulan", icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { id: "komposisi", label: "Komposisi", icon: <PieChart className="w-3.5 h-3.5" /> },
    { id: "unit", label: "Unit & Rekening", icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: "insight", label: "Rasio & Insight", icon: <Lightbulb className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-slate-50 sm:rounded-2xl border border-slate-200 w-full max-w-5xl h-full sm:h-auto sm:max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Action Bar */}
        <div className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 overflow-hidden h-9">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() => onMonthChange(shiftMonth(month, -1))}
                className="px-2 h-full hover:bg-slate-100 border-r border-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 text-slate-600" />
              </button>
              <span className="px-2.5 text-xs font-bold text-slate-900 whitespace-nowrap tabular">
                {fmtMonthId(month)}
              </span>
              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() => onMonthChange(shiftMonth(month, 1))}
                className="px-2 h-full hover:bg-slate-100 border-l border-slate-200 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 text-slate-600" />
              </button>
            </div>
            <span className="hidden md:inline text-xs text-slate-500 truncate">
              Laporan Eksekutif Interaktif
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              disabled={htmlDlState !== "idle"}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                htmlDlState === "done"
                  ? "bg-emerald-600 text-white"
                  : "bg-brand text-white hover:bg-brand-hover"
              }`}
            >
              {htmlDlState === "done" ? (
                <Check className="w-3.5 h-3.5 shrink-0 animate-check-pop" />
              ) : (
                <Download
                  className={`w-3.5 h-3.5 shrink-0 ${
                    htmlDlState === "downloading" ? "animate-download-bob" : ""
                  }`}
                />
              )}
              <span>
                {htmlDlState === "done"
                  ? "Terunduh"
                  : htmlDlState === "downloading"
                  ? "Menyiapkan..."
                  : "Unduh Interaktif (.html)"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPdf();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-brand" /> PDF Resmi
            </button>
            <button
              type="button"
              aria-label="Tutup laporan interaktif"
              onClick={onClose}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Executive Hero Banner */}
          <div className="rounded-xl bg-brand text-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                  {data.settings.companyName} &middot; Snapshot Keuangan
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5">
                  {fmtMonthId(month)}
                </h2>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/15 border border-white/20">
                {locked ? "Tutup Buku Terkunci" : "Periode Terbuka"}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
              <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                <div className="text-[11px] text-slate-200">Total Pendapatan</div>
                <div className="text-sm sm:text-lg font-extrabold tabular mt-0.5">
                  {fmtRp(st.totalRevenue)}
                </div>
                <div className="text-[11px] text-slate-200 flex items-center gap-0.5 mt-0.5 tabular">
                  {revDiff >= 0 ? (
                    <ArrowUpRight className="w-3 h-3 text-emerald-300 shrink-0" />
                  ) : (
                    <ArrowDownRight className="w-3 h-3 text-rose-300 shrink-0" />
                  )}
                  <span className="truncate">
                    {revDiff >= 0 ? "+" : ""}
                    {fmtRp(revDiff)} vs lalu
                  </span>
                </div>
              </div>
              <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                <div className="text-[11px] text-slate-200">Laba / (Rugi) Bersih</div>
                <div className="text-sm sm:text-lg font-extrabold tabular mt-0.5">
                  {fmtRp(st.netProfit)}
                </div>
                <div className="text-[11px] text-slate-200 mt-0.5 tabular">
                  Margin {st.netMarginPct.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                <div className="text-[11px] text-slate-200">Arus Kas Bersih</div>
                <div className="text-sm sm:text-lg font-extrabold tabular mt-0.5">
                  {fmtRp(st.netCashFlow)}
                </div>
                <div className="text-[11px] text-slate-200 mt-0.5 tabular truncate">
                  Ops: {fmtRp(st.cashFlowOperating)}
                </div>
              </div>
              <div className="rounded-lg bg-white/10 border border-white/15 p-3">
                <div className="text-[11px] text-slate-200">Kas &amp; Saldo Bank</div>
                <div className="text-sm sm:text-lg font-extrabold tabular mt-0.5">
                  {fmtRp(st.balanceCashTotal)}
                </div>
                <div className="text-[11px] text-slate-200 mt-0.5 tabular">
                  MoM laba {profitDiff >= 0 ? "+" : ""}
                  {fmtRp(profitDiff)}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap transition cursor-pointer ${
                  tab === t.id
                    ? "bg-brand text-white border-brand shadow-xs"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Panels */}
          {tab === "ringkasan" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Jembatan Laba Rugi</h3>
                  <p className="text-xs text-slate-500">
                    Alur konversi pendapatan menjadi laba bersih periode {fmtMonthId(month)}.
                  </p>
                </div>
                <div className="space-y-3">
                  {[
                    {
                      label: "Total Pendapatan",
                      val: st.totalRevenue,
                      color: "bg-brand",
                      pct: (st.totalRevenue / maxBridge) * 100,
                    },
                    {
                      label: "HPP / Biaya Langsung",
                      val: -st.totalCogs,
                      color: "bg-amber-500",
                      pct: (st.totalCogs / maxBridge) * 100,
                    },
                    {
                      label: `Laba Kotor (${st.grossMarginPct.toFixed(1)}%)`,
                      val: st.grossProfit,
                      color: "bg-sky-600",
                      pct: (Math.max(0, st.grossProfit) / maxBridge) * 100,
                    },
                    {
                      label: "Beban Operasional (OPEX)",
                      val: -st.totalOpex,
                      color: "bg-slate-500",
                      pct: (st.totalOpex / maxBridge) * 100,
                    },
                    {
                      label: "Laba / (Rugi) Bersih",
                      val: st.netProfit,
                      color: st.netProfit >= 0 ? "bg-emerald-600" : "bg-red-600",
                      pct: (Math.abs(st.netProfit) / maxBridge) * 100,
                    },
                  ].map((r) => (
                    <div key={r.label} className="space-y-1">
                      <div className="flex justify-between gap-2 text-xs">
                        <span className="text-slate-700 font-medium">{r.label}</span>
                        <span
                          className={`tabular font-bold ${
                            r.val < 0 ? "text-red-700" : "text-slate-900"
                          }`}
                        >
                          {r.val < 0 ? `(${fmtRp(Math.abs(r.val))})` : fmtRp(r.val)}
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${r.color}`}
                          style={{ width: `${Math.max(2, Math.min(100, r.pct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Posisi Neraca &amp; Kas Riil</h3>
                  <p className="text-xs text-slate-500">
                    Perbandingan aset, kewajiban, ekuitas, dan pergerakan kas masuk/keluar.
                  </p>
                </div>
                <div className="space-y-3">
                  {[
                    { label: "Total Aset", val: st.totalAssets, color: "bg-brand" },
                    { label: "Total Kewajiban", val: st.totalLiabilities, color: "bg-amber-500" },
                    { label: "Total Ekuitas", val: st.balanceEquityNet, color: "bg-emerald-600" },
                    {
                      label: "Kas Masuk Operasional",
                      val: st.cashInOperating,
                      color: "bg-sky-600",
                    },
                    {
                      label: "Kas Keluar Operasional",
                      val: st.cashOutOperating,
                      color: "bg-rose-600",
                    },
                  ].map((r) => {
                    const mx = Math.max(
                      st.totalAssets,
                      st.cashInOperating,
                      st.cashOutOperating,
                      1
                    );
                    return (
                      <div key={r.label} className="space-y-1">
                        <div className="flex justify-between gap-2 text-xs">
                          <span className="text-slate-700 font-medium">{r.label}</span>
                          <span className="tabular font-bold text-slate-900">{fmtRp(r.val)}</span>
                        </div>
                        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${r.color}`}
                            style={{
                              width: `${Math.max(2, Math.min(100, (Math.abs(r.val) / mx) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === "tren" && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Tren 6 Bulan Terakhir</h3>
                  <p className="text-xs text-slate-500">
                    Ketuk salah satu bulan untuk melihat perbandingan lengkap.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-brand" /> Pendapatan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[3px] bg-slate-300" /> Total Biaya
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-2 items-end h-52 pt-4 px-1 border-b border-slate-200">
                {trend.map((t, idx) => {
                  const isAct = idx === activeTrendIdx;
                  return (
                    <button
                      key={t.periode}
                      type="button"
                      onClick={() => setActiveTrendIdx(idx)}
                      className={`flex flex-col items-center justify-end h-full rounded-t-lg px-1 transition cursor-pointer ${
                        isAct ? "bg-slate-100" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-end justify-center gap-1 w-full h-36">
                        <div
                          className="w-3 sm:w-5 rounded-t bg-brand transition-all duration-300"
                          style={{ height: `${Math.max(3, (t.revenue / maxTrend) * 100)}%` }}
                        />
                        <div
                          className="w-3 sm:w-5 rounded-t bg-slate-300 transition-all duration-300"
                          style={{ height: `${Math.max(3, (t.expense / maxTrend) * 100)}%` }}
                        />
                      </div>
                      <span
                        className={`text-[11px] py-2 font-semibold whitespace-nowrap ${
                          isAct ? "text-brand" : "text-slate-500"
                        }`}
                      >
                        {t.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedTrend && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
                  <div>
                    <div className="text-slate-500 text-[11px]">Bulan Terpilih</div>
                    <div className="font-bold text-slate-900 mt-0.5">{selectedTrend.label}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">Pendapatan</div>
                    <div className="font-bold text-brand tabular mt-0.5">
                      {fmtRp(selectedTrend.revenue)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">Total Biaya</div>
                    <div className="font-bold text-slate-900 tabular mt-0.5">
                      {fmtRp(selectedTrend.expense)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">
                      Laba Bersih ({selectedTrend.marginPct.toFixed(1)}%)
                    </div>
                    <div
                      className={`font-bold tabular mt-0.5 ${
                        selectedTrend.netProfit >= 0 ? "text-emerald-700" : "text-red-700"
                      }`}
                    >
                      {fmtRp(selectedTrend.netProfit)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">Arus Kas Bersih</div>
                    <div className="font-bold text-slate-900 tabular mt-0.5">
                      {fmtRp(selectedTrend.netCashFlow)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "komposisi" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Komposisi Pendapatan</h3>
                  <p className="text-xs text-slate-500">
                    Ketuk segmen grafik atau label untuk melihat detail nilai rupiahnya.
                  </p>
                </div>
                <InteractiveDonut
                  items={incomeItems}
                  activeIdx={activeIncomeSlice}
                  onSelect={setActiveIncomeSlice}
                  totalLabel="Total"
                  totalValue={fmtRp(st.totalRevenue)}
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Komposisi Beban &amp; Biaya</h3>
                  <p className="text-xs text-slate-500">
                    Rincian proporsi HPP lapangan dan biaya operasional kantor.
                  </p>
                </div>
                <InteractiveDonut
                  items={costItems}
                  activeIdx={activeCostSlice}
                  onSelect={setActiveCostSlice}
                  totalLabel="Total Biaya"
                  totalValue={fmtRp(totalCost)}
                />
              </div>
            </div>
          )}

          {tab === "unit" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Margin per Lokasi / Mitra</h3>
                  <p className="text-xs text-slate-500">
                    Filter dan urutkan kinerja profitabilitas setiap unit.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ["all", "Semua"],
                        ["pos", "Surplus"],
                        ["neg", "Perhatian"],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setUnitFilter(id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                          unitFilter === id
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ["margin", "Margin"],
                        ["rev", "Omzet"],
                        ["hc", "SDM"],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setUnitSort(id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                          unitSort === id
                            ? "bg-slate-100 text-brand border-slate-300"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {units.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">
                      Tidak ada unit sesuai filter.
                    </div>
                  ) : (
                    units.map((u) => (
                      <div
                        key={u.lokasiId}
                        className="rounded-lg border border-slate-200 p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{u.lokasiNama}</span>
                          <span
                            className={`text-xs font-bold tabular ${
                              u.grossMargin >= 0 ? "text-emerald-700" : "text-red-700"
                            }`}
                          >
                            {fmtRp(u.grossMargin)} ({u.marginPct.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 tabular">
                          {u.headcount} SDM &middot; Pendapatan {fmtRp(u.revenueDpp)} &middot; Biaya{" "}
                          {fmtRp(u.salaryExpense + u.directExpense)}
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              u.grossMargin >= 0 ? "bg-emerald-600" : "bg-red-600"
                            }`}
                            style={{
                              width: `${Math.max(3, Math.min(100, (u.revenueDpp / maxUnitVal) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <Wallet className="w-4 h-4 text-brand mt-0.5 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Distribusi Saldo Rekening &amp; Kas
                    </h3>
                    <p className="text-xs text-slate-500">
                      Posisi dana per akun pada akhir {fmtMonthId(month)}.
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {accountBalances.map((b) => {
                    const share =
                      totalAccPositive > 0
                        ? (Math.max(0, b.currentBalance) / totalAccPositive) * 100
                        : 0;
                    return (
                      <div
                        key={b.account.id}
                        className="rounded-lg border border-slate-200 p-3 space-y-1.5"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{b.account.nama}</span>
                          <span className="text-xs font-bold text-slate-900 tabular">
                            {fmtRp(b.currentBalance)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex justify-between gap-2">
                          <span>
                            {b.account.kode}
                            {b.account.bankName ? ` · ${b.account.bankName}` : ""}
                          </span>
                          <span className="tabular font-medium">{share.toFixed(1)}%</span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-brand"
                            style={{ width: `${Math.max(2, Math.min(100, share))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === "insight" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-medium text-slate-500">Margin Kotor</div>
                  <div className="text-2xl font-extrabold text-slate-900 tabular mt-1">
                    {st.grossMarginPct.toFixed(1)}%
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-medium text-slate-500">Margin Bersih</div>
                  <div
                    className={`text-2xl font-extrabold tabular mt-1 ${
                      st.netMarginPct >= 0 ? "text-emerald-700" : "text-red-700"
                    }`}
                  >
                    {st.netMarginPct.toFixed(1)}%
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-medium text-slate-500">
                    Rasio Biaya / Pendapatan
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 tabular mt-1">
                    {costRatio.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Evaluasi Otomatis Manajemen</h3>
                  <p className="text-xs text-slate-500">
                    Sorotan kondisi laba, arus kas, likuiditas, dan kewajiban pajak/BPJS.
                  </p>
                </div>
                <div className="space-y-2.5">
                  {insights.map((ins) => (
                    <div
                      key={ins.title}
                      className={`rounded-lg border p-3 flex items-start gap-2.5 ${
                        ins.kind === "ok"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : ins.kind === "warn"
                          ? "bg-amber-50 border-amber-200 text-amber-900"
                          : ins.kind === "bad"
                          ? "bg-red-50 border-red-200 text-red-900"
                          : "bg-slate-50 border-slate-200 text-slate-900"
                      }`}
                    >
                      {ins.kind === "ok" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                      ) : ins.kind === "warn" || ins.kind === "bad" ? (
                        <ShieldAlert
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            ins.kind === "bad" ? "text-red-600" : "text-amber-600"
                          }`}
                        />
                      ) : (
                        <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-brand" />
                      )}
                      <div>
                        <div className="text-xs font-bold">{ins.title}</div>
                        <div className="text-xs opacity-90 mt-0.5">{ins.body}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

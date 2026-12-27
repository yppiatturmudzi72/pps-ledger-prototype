import type { AppDataState } from "./types";
import type { AccountBalanceSummary, FinancialStatements } from "./finance";
import { fmtDateId, fmtMonthId, TODAY_DATE } from "./seed";

function escHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

export interface InteractiveReportPayload {
  companyName: string;
  companyCity: string;
  preparedBy: string;
  generatedDate: string;
  month: string;
  monthLabel: string;
  prevMonthLabel: string;
  locked: boolean;
  current: FinancialStatements;
  previous: FinancialStatements;
  trend: {
    periode: string;
    label: string;
    shortLabel: string;
    revenue: number;
    expense: number;
    netProfit: number;
    netCashFlow: number;
    marginPct: number;
  }[];
  accounts: {
    id: string;
    nama: string;
    kode: string;
    type: string;
    bankName?: string;
    currentBalance: number;
  }[];
  headcountActive: number;
  headcountTotal: number;
}

export function buildInteractiveReportPayload(args: {
  data: AppDataState;
  month: string;
  current: FinancialStatements;
  previous: FinancialStatements;
  trend: InteractiveReportPayload["trend"];
  accountBalances: AccountBalanceSummary[];
  locked: boolean;
  preparedBy: string;
}): InteractiveReportPayload {
  const { data, month, current, previous, trend, accountBalances, locked, preparedBy } = args;
  return {
    companyName: data.settings.companyName || "Perusahaan",
    companyCity: data.settings.companyCity || "Bandung",
    preparedBy: preparedBy || "Finance",
    generatedDate: fmtDateId(TODAY_DATE),
    month,
    monthLabel: fmtMonthId(month),
    prevMonthLabel: fmtMonthId(previous.periode),
    locked,
    current,
    previous,
    trend,
    accounts: accountBalances.map((b) => ({
      id: b.account.id,
      nama: b.account.nama,
      kode: b.account.kode,
      type: b.account.type,
      bankName: b.account.bankName,
      currentBalance: b.currentBalance,
    })),
    headcountActive: data.employees.filter((e) => e.status === "Aktif").length,
    headcountTotal: data.employees.length,
  };
}

export function generateInteractiveReportHtml(payload: InteractiveReportPayload): string {
  const dataJson = safeJsonForScript(payload);
  const title = `Laporan Interaktif — ${payload.monthLabel} | ${payload.companyName}`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escHtml(title)}</title>
<style>
  @page {
    size: A4 portrait;
    margin: 9mm 10mm;
  }
  :root {
    --brand: #0f2942;
    --brand-soft: #e8eef5;
    --emerald: #059669;
    --emerald-bg: #ecfdf5;
    --rose: #dc2626;
    --rose-bg: #fef2f2;
    --amber: #d97706;
    --amber-bg: #fffbeb;
    --sky: #0284c7;
    --indigo: #4f46e5;
    --ink: #0f172a;
    --muted: #64748b;
    --line: #e2e8f0;
    --bg: #f8fafc;
    --card: #ffffff;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    background: var(--bg);
    color: var(--ink);
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
  }
  .tabular { font-variant-numeric: tabular-nums; }
  .shell { max-width: 1120px; margin: 0 auto; padding: 20px 16px 56px; }

  .hero {
    background: linear-gradient(135deg, #0f2942 0%, #1b4266 100%);
    color: #fff;
    border-radius: 16px;
    padding: 22px 24px 18px;
    position: relative;
    overflow: hidden;
    box-shadow: 0 12px 32px rgba(15,41,66,0.16);
  }
  .hero-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .hero-kicker { font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.78; font-weight: 600; }
  .hero-title { font-size: clamp(20px, 3vw, 26px); font-weight: 800; margin: 3px 0 3px; letter-spacing: -0.02em; }
  .hero-sub { font-size: 12.5px; opacity: 0.85; }
  .hero-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; background: rgba(255,255,255,0.14); color: #fff; border: 1px solid rgba(255,255,255,0.22); }
  .btn-print { background: #fff; color: var(--brand); border: none; padding: 7px 14px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
  .btn-print:hover { background: #f1f5f9; }
  .hero-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 16px; }
  .h-metric { background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.16); border-radius: 11px; padding: 11px 13px; min-width: 0; }
  .h-metric-label { font-size: 11px; opacity: 0.8; font-weight: 500; }
  .h-metric-val { font-size: 18px; font-weight: 800; margin-top: 2px; letter-spacing: -0.01em; white-space: nowrap; }
  .h-metric-delta { font-size: 10.5px; margin-top: 2px; opacity: 0.88; }

  .tabs { display: flex; gap: 6px; overflow-x: auto; padding: 14px 0 6px; margin-bottom: 10px; scrollbar-width: none; }
  .tabs::-webkit-scrollbar { display: none; }
  .tab {
    border: 1px solid var(--line);
    background: var(--card);
    color: var(--muted);
    padding: 8px 14px;
    border-radius: 10px;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition: all 0.16s ease;
  }
  .tab:hover { color: var(--ink); border-color: #cbd5e1; }
  .tab.active { background: var(--brand); color: #fff; border-color: var(--brand); }

  .grid { display: grid; gap: 14px; }
  .grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; min-width: 0; }
  .card-title { font-size: 14px; font-weight: 700; margin: 0 0 2px; color: var(--ink); }
  .card-sub { font-size: 12px; color: var(--muted); margin: 0 0 12px; }

  .bridge-row { margin-bottom: 10px; }
  .bridge-row:last-child { margin-bottom: 0; }
  .bridge-head { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; gap: 8px; }
  .bar-svg { display: block; width: 100%; height: 9px; border-radius: 999px; overflow: hidden; }
  .bar-svg-sm { display: block; width: 100%; height: 7px; border-radius: 999px; overflow: hidden; }

  .donut-wrap { display: flex; align-items: center; gap: 16px; }
  .donut-svg { width: 150px; height: 150px; flex-shrink: 0; }
  .legend { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
  .legend-item {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    font-size: 11.5px; padding: 5px 7px; border-radius: 7px; cursor: pointer;
    border: 1px solid transparent; transition: all 0.14s ease;
  }
  .legend-item:hover, .legend-item.active { background: #f8fafc; border-color: #cbd5e1; }
  .legend-left { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .legend-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .legend-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
  .legend-val { color: var(--muted); font-size: 10.5px; }
  .dot { width: 9px; height: 9px; border-radius: 2.5px; flex-shrink: 0; display: inline-block; }

  .trend-chart { width: 100%; overflow-x: auto; }
  .trend-svg { display: block; width: 100%; height: auto; min-width: 520px; }
  .trend-legend { display: flex; flex-wrap: wrap; gap: 14px; font-size: 11px; color: var(--muted); margin-top: 6px; align-items: center; }
  .trend-legend-item { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; }
  .t-detail {
    margin-top: 12px;
    background: #f8fafc;
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 11px 13px;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 10px;
  }
  .t-detail-lbl { font-size: 10.5px; color: var(--muted); }
  .t-detail-val { font-size: 13px; font-weight: 700; margin-top: 1px; white-space: nowrap; }

  .filter-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; align-items: center; justify-content: space-between; }
  .chip-group { display: flex; flex-wrap: wrap; gap: 5px; }
  .chip { padding: 5px 10px; border-radius: 7px; border: 1px solid var(--line); background: #fff; font-size: 11.5px; font-weight: 600; color: var(--muted); cursor: pointer; }
  .chip.active { background: var(--brand-soft); color: var(--brand); border-color: #93c5fd; }

  .unit-row { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; margin-bottom: 7px; background: #fff; }
  .unit-row:last-child { margin-bottom: 0; }
  .unit-top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
  .unit-name { font-weight: 700; font-size: 12.5px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .unit-meta { font-size: 11px; color: var(--muted); margin: 2px 0 6px; }

  .ratio-val { font-size: 21px; font-weight: 800; margin-top: 3px; }
  .ratio-lbl { font-size: 11px; color: var(--muted); }

  .insight { border-radius: 10px; padding: 11px 13px; border: 1px solid var(--line); border-left-width: 3.5px; margin-bottom: 8px; }
  .insight:last-child { margin-bottom: 0; }
  .insight.ok { background: var(--emerald-bg); border-color: #a7f3d0; border-left-color: #059669; }
  .insight.warn { background: var(--amber-bg); border-color: #fde68a; border-left-color: #d97706; }
  .insight.bad { background: var(--rose-bg); border-color: #fecaca; border-left-color: #dc2626; }
  .insight.info { background: var(--brand-soft); border-color: #cbd5e1; border-left-color: #0f2942; }
  .i-title { font-size: 12.5px; font-weight: 700; margin-bottom: 2px; color: var(--ink); }
  .i-body { font-size: 11.5px; color: #334155; }

  .footer { text-align: center; font-size: 11px; color: var(--muted); margin-top: 22px; }
  .print-only-header { display: none; }

  @media (max-width: 780px) {
    .hero-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .grid-2 { grid-template-columns: 1fr; }
    .grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .donut-wrap { flex-direction: column; align-items: center; }
    .legend { width: 100%; }
    .t-detail { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  @media print {
    html, body {
      background: #fff !important;
      font-size: 9.5px !important;
      line-height: 1.35 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .tabs, .btn-print, .filter-row { display: none !important; }
    .shell { max-width: 100% !important; padding: 0 !important; margin: 0 !important; }

    .hero {
      box-shadow: none !important;
      border-radius: 10px !important;
      padding: 13px 15px 11px !important;
      margin-bottom: 10px !important;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .hero-kicker { font-size: 8px !important; letter-spacing: 0.1em !important; }
    .hero-title { font-size: 17px !important; margin: 2px 0 1px !important; }
    .hero-sub { font-size: 8.5px !important; }
    .badge { font-size: 8px !important; padding: 2px 8px !important; }
    .hero-metrics {
      grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
      gap: 7px !important;
      margin-top: 10px !important;
    }
    .h-metric { padding: 7px 9px !important; border-radius: 7px !important; }
    .h-metric-label { font-size: 8px !important; }
    .h-metric-val { font-size: 12px !important; margin-top: 1px !important; }
    .h-metric-delta { font-size: 7.5px !important; margin-top: 1px !important; }

    .section-panel {
      display: block !important;
      margin-top: 9px !important;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .section-panel.print-break-before {
      break-before: page;
      page-break-before: always;
      margin-top: 0 !important;
    }
    .print-only-header {
      display: flex !important;
      justify-content: space-between;
      align-items: baseline;
      border-bottom: 1.5px solid #0f2942;
      padding-bottom: 5px;
      margin-bottom: 10px;
      font-size: 9px;
      color: #334155;
    }
    .print-only-header strong { color: #0f2942; font-size: 10.5px; }

    .grid { gap: 9px !important; }
    .grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    .grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }

    .card {
      padding: 10px 11px !important;
      border-radius: 8px !important;
      border-color: #cbd5e1 !important;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .card-title { font-size: 10.5px !important; margin-bottom: 1px !important; }
    .card-sub { font-size: 8px !important; margin-bottom: 8px !important; }

    .bridge-row { margin-bottom: 8px !important; }
    .bridge-head { font-size: 9px !important; margin-bottom: 3px !important; }
    .bar-svg { height: 7.5px !important; }
    .bar-svg-sm { height: 5.5px !important; }

    .trend-chart { overflow: visible !important; }
    .trend-svg { min-width: 0 !important; width: 100% !important; max-height: 205px !important; }
    .trend-legend { font-size: 8.5px !important; gap: 12px !important; margin-top: 5px !important; }
    .t-detail {
      grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
      gap: 6px !important;
      padding: 8px 10px !important;
      margin-top: 8px !important;
      border-radius: 7px !important;
    }
    .t-detail-lbl { font-size: 7.5px !important; }
    .t-detail-val { font-size: 9.5px !important; }

    .donut-wrap { flex-direction: row !important; gap: 12px !important; align-items: center !important; }
    .donut-svg { width: 124px !important; height: 124px !important; }
    .legend { gap: 3.5px !important; }
    .legend-item { font-size: 8.2px !important; padding: 2.5px 4px !important; gap: 4px !important; }
    .legend-val { font-size: 7.8px !important; }
    .dot { width: 7px !important; height: 7px !important; }

    .unit-row { padding: 6.5px 8px !important; margin-bottom: 5px !important; border-radius: 6px !important; }
    .unit-name { font-size: 8.5px !important; }
    .unit-top strong { font-size: 8.5px !important; }
    .unit-meta { font-size: 7.5px !important; margin: 1px 0 4px !important; }

    .ratio-lbl { font-size: 8px !important; }
    .ratio-val { font-size: 14px !important; margin-top: 1px !important; }

    .insight { padding: 7.5px 9px !important; margin-bottom: 6px !important; border-radius: 6px !important; border-left-width: 3px !important; }
    .i-title { font-size: 9px !important; margin-bottom: 1px !important; }
    .i-body { font-size: 8px !important; }

    .footer {
      font-size: 7.8px !important;
      margin-top: 12px !important;
      padding-top: 6px !important;
      border-top: 1px solid #cbd5e1;
    }
  }
</style>
</head>
<body>
<div class="shell" id="app"></div>
<script>
const REPORT = ${dataJson};
const fmtRp = (n) => {
  const neg = n < 0;
  const v = Math.abs(Math.round(Number(n) || 0)).toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g, ".");
  return (neg ? "-Rp " : "Rp ") + v;
};
const fmtShort = (n) => {
  const abs = Math.abs(Number(n) || 0);
  if (abs === 0) return "0";
  const sign = n < 0 ? "-" : "";
  if (abs >= 1e9) return sign + (abs / 1e9).toFixed(1).replace(".", ",") + "M";
  if (abs >= 1e6) return sign + (abs / 1e6).toFixed(1).replace(".", ",") + "jt";
  if (abs >= 1e3) return sign + Math.round(abs / 1e3) + "rb";
  return sign + Math.round(abs);
};
const fmtPct = (n) => (Number.isFinite(n) ? n.toFixed(1) : "0.0") + "%";
const esc = (s) => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");

let activeTab = "ringkasan";
let activeTrendIdx = REPORT.trend.length - 1;
let activeIncomeSlice = -1;
let activeCostSlice = -1;
let unitFilter = "all";
let unitSort = "margin";

const colors = ["#0f2942", "#0284c7", "#059669", "#d97706", "#4f46e5", "#64748b", "#dc2626"];

function svgBar(pct, color, small) {
  const w = Math.max(0, Math.min(100, Number(pct) || 0));
  const fillW = w > 0 ? Math.max(1.5, w) : 0;
  const cls = small ? "bar-svg-sm" : "bar-svg";
  return \`<svg viewBox="0 0 100 6" preserveAspectRatio="none" class="\${cls}"><rect x="0" y="0" width="100" height="6" fill="#e2e8f0" />\` +
    (fillW > 0 ? \`<rect x="0" y="0" width="\${fillW.toFixed(2)}" height="6" fill="\${color}" />\` : "") +
    \`</svg>\`;
}

function makeDonutSvg(items, activeIdx, centerLabel, centerValue) {
  const total = items.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 60, cx = 80, cy = 80, circ = 2 * Math.PI * r;
  let offset = 0;
  const segs = total > 0 ? items.map((x, idx) => {
    const val = Math.max(0, x.value);
    const len = (val / total) * circ;
    const isAct = activeIdx === idx;
    const sw = isAct ? 26 : 21;
    const el = \`<circle cx="\${cx}" cy="\${cy}" r="\${r}" fill="none" stroke="\${x.color}" stroke-width="\${sw}" stroke-dasharray="\${len.toFixed(2)} \${Math.max(0, circ - len).toFixed(2)}" stroke-dashoffset="\${(-offset).toFixed(2)}" transform="rotate(-90 \${cx} \${cy})" style="cursor:pointer;opacity:\${activeIdx === -1 || isAct ? 1 : 0.4};transition:all 0.2s ease" data-slice="\${idx}" />\`;
    offset += len;
    return el;
  }).join("") : \`<circle cx="\${cx}" cy="\${cy}" r="\${r}" fill="none" stroke="#e2e8f0" stroke-width="21" />\`;
  return \`<svg viewBox="0 0 160 160" class="donut-svg">\${segs}<text x="80" y="74" text-anchor="middle" font-size="9.5" fill="#64748b" font-weight="600">\${esc(centerLabel)}</text><text x="80" y="92" text-anchor="middle" font-size="11.5" fill="#0f172a" font-weight="800" class="tabular">\${esc(centerValue)}</text></svg>\`;
}

function makeTrendSvg(trend, activeIdx) {
  const W = 680, H = 190;
  const padL = 52, padR = 12, padT = 22, padB = 28;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const maxVal = Math.max(...trend.flatMap(t => [t.revenue, t.expense]), 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const grid = ticks.map(f => {
    const y = padT + chartH * (1 - f);
    const val = maxVal * f;
    return \`<line x1="\${padL}" y1="\${y.toFixed(1)}" x2="\${W - padR}" y2="\${y.toFixed(1)}" stroke="\${f === 0 ? "#cbd5e1" : "#e2e8f0"}" stroke-width="1" \${f > 0 ? 'stroke-dasharray="3 3"' : ""} />\` +
           \`<text x="\${padL - 7}" y="\${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#64748b" class="tabular">\${esc(fmtShort(val))}</text>\`;
  }).join("");

  const n = Math.max(trend.length, 1);
  const colW = chartW / n;
  const barW = Math.min(22, colW * 0.28);
  const gap = 4;

  const cols = trend.map((t, i) => {
    const cx = padL + colW * i + colW / 2;
    const isAct = i === activeIdx;
    const revH = t.revenue > 0 ? Math.max(3, (t.revenue / maxVal) * chartH) : 2;
    const expH = t.expense > 0 ? Math.max(3, (t.expense / maxVal) * chartH) : 2;
    const revY = padT + chartH - revH;
    const expY = padT + chartH - expH;
    const revX = cx - barW - gap / 2;
    const expX = cx + gap / 2;
    return \`<g data-trend="\${i}" style="cursor:pointer">
      \${isAct ? \`<rect x="\${(padL + colW * i + 4).toFixed(1)}" y="\${padT - 6}" width="\${(colW - 8).toFixed(1)}" height="\${chartH + 30}" rx="7" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="0.7" />\` : \`<rect x="\${(padL + colW * i + 4).toFixed(1)}" y="\${padT - 6}" width="\${(colW - 8).toFixed(1)}" height="\${chartH + 30}" rx="7" fill="transparent" />\`}
      <rect x="\${revX.toFixed(1)}" y="\${revY.toFixed(1)}" width="\${barW.toFixed(1)}" height="\${revH.toFixed(1)}" rx="3" fill="#0f2942"><title>Pendapatan \${esc(t.label)}: \${fmtRp(t.revenue)}</title></rect>
      <rect x="\${expX.toFixed(1)}" y="\${expY.toFixed(1)}" width="\${barW.toFixed(1)}" height="\${expH.toFixed(1)}" rx="3" fill="#94a3b8"><title>Biaya \${esc(t.label)}: \${fmtRp(t.expense)}</title></rect>
      \${t.revenue > 0 ? \`<text x="\${(revX + barW / 2).toFixed(1)}" y="\${(revY - 4).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0f2942" class="tabular">\${esc(fmtShort(t.revenue))}</text>\` : ""}
      \${t.expense > 0 ? \`<text x="\${(expX + barW / 2).toFixed(1)}" y="\${(expY - 4).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="600" fill="#475569" class="tabular">\${esc(fmtShort(t.expense))}</text>\` : ""}
      <text x="\${cx.toFixed(1)}" y="\${H - 9}" text-anchor="middle" font-size="10.5" font-weight="\${isAct ? 800 : 600}" fill="\${isAct ? "#0f2942" : "#64748b"}">\${esc(t.shortLabel)}</text>
    </g>\`;
  }).join("");

  return \`<svg viewBox="0 0 \${W} \${H}" class="trend-svg" role="img" aria-label="Grafik Tren 6 Bulan Terakhir">\${grid}\${cols}</svg>\`;
}

function render() {
  const s = REPORT.current;
  const p = REPORT.previous;
  const revDiff = s.totalRevenue - p.totalRevenue;
  const profitDiff = s.netProfit - p.netProfit;
  const totalCost = s.totalCogs + s.totalOpex;

  const incomeItems = [
    { label: "Invoice Mitra (DPP)", value: s.revenueUccDpp, color: colors[0] },
    { label: "Usaha / Non-UCC", value: s.revenueDirect, color: colors[1] },
    { label: "Admin Koperasi", value: s.revenueLoanAdmin, color: colors[2] },
    { label: "Bunga Koperasi", value: s.revenueLoanInterest, color: colors[3] },
    { label: "Pemulihan Biaya", value: s.revenueRecovery, color: colors[4] },
    { label: "Lain-lain", value: s.revenueOther, color: colors[5] },
  ].filter(x => x.value > 0);

  const costItems = [
    { label: "Gaji Lapangan (HPP)", value: s.cogsMitraSalary, color: colors[0] },
    { label: "Ops & APD Site", value: s.cogsSiteExpenses, color: colors[1] },
    { label: "Gaji Staff Internal", value: s.opexInternalSalary, color: colors[4] },
    { label: "Operasional Kantor", value: s.opexOffice, color: colors[3] },
    { label: "Admin Bank & Bunga", value: s.opexBankFee + s.opexInterest, color: colors[6] },
    { label: "Penyusutan Aset", value: s.opexDepreciation, color: colors[5] },
  ].filter(x => x.value > 0);

  const maxBridge = Math.max(s.totalRevenue, totalCost, Math.abs(s.netProfit), 1);
  const maxBal = Math.max(s.totalAssets, s.cashInOperating, s.cashOutOperating, 1);

  const incActive = activeIncomeSlice >= 0 && incomeItems[activeIncomeSlice] ? incomeItems[activeIncomeSlice] : null;
  const costActive = activeCostSlice >= 0 && costItems[activeCostSlice] ? costItems[activeCostSlice] : null;

  const selTrend = REPORT.trend[activeTrendIdx] || REPORT.trend[REPORT.trend.length - 1];

  const units = [...(s.siteMargins || [])]
    .filter(u => unitFilter === "all" ? true : unitFilter === "pos" ? u.grossMargin >= 0 : u.grossMargin < 0)
    .sort((a, b) => unitSort === "rev" ? b.revenueDpp - a.revenueDpp : unitSort === "hc" ? b.headcount - a.headcount : b.marginPct - a.marginPct);
  const maxUnitRev = Math.max(...(s.siteMargins || []).map(u => Math.max(u.revenueDpp, u.salaryExpense + u.directExpense)), 1);

  const totalAccBal = REPORT.accounts.reduce((sum, a) => sum + Math.max(0, a.currentBalance), 0);
  const cashCoverRatio = s.totalLiabilities > 0 ? s.balanceCashTotal / s.totalLiabilities : 99;
  const costRatio = s.totalRevenue > 0 ? (totalCost / s.totalRevenue) * 100 : 0;

  const insights = [];
  if (s.netProfit >= 0) {
    insights.push({ kind: "ok", title: "Kinerja Laba Positif", body: \`Periode \${REPORT.monthLabel} mencatat laba bersih \${fmtRp(s.netProfit)} dengan margin \${fmtPct(s.netMarginPct)}.\` });
  } else {
    insights.push({ kind: "bad", title: "Perlu Evaluasi Defisit", body: \`Periode \${REPORT.monthLabel} mencatat rugi bersih \${fmtRp(s.netProfit)}. Total biaya melebihi pendapatan sebesar \${fmtRp(Math.abs(s.netProfit))}.\` });
  }
  if (s.netCashFlow >= 0) {
    insights.push({ kind: "ok", title: "Arus Kas Sehat", body: \`Kas bertambah bersih \${fmtRp(s.netCashFlow)} bulan ini (kas operasional \${fmtRp(s.cashFlowOperating)}).\` });
  } else {
    insights.push({ kind: "warn", title: "Tekanan Arus Kas Keluar", body: \`Kas bersih turun \${fmtRp(Math.abs(s.netCashFlow))}. Pastikan jadwal penagihan piutang (\${fmtRp(s.balanceArOutstanding)}) dipercepat.\` });
  }
  if (s.bpjsOutstanding > 0 || s.ppnNetPayable > 0) {
    insights.push({ kind: "warn", title: "Kewajiban Pajak & BPJS Menunggu Setor", body: \`Sisa PPN Neto: \${fmtRp(s.ppnNetPayable)} dan sisa BPJS belum disetor: \${fmtRp(s.bpjsOutstanding)}.\` });
  } else {
    insights.push({ kind: "info", title: "Kewajiban Pajak & BPJS Terkendali", body: "Tidak ada tunggakan PPN kurang bayar maupun iuran BPJS pada periode ini." });
  }
  if (s.totalLiabilities > 0) {
    insights.push({
      kind: cashCoverRatio >= 1 ? "ok" : "warn",
      title: \`Rasio Likuiditas Kas: \${cashCoverRatio >= 90 ? "Sangat Tinggi" : cashCoverRatio.toFixed(2) + "x"}\`,
      body: \`Total kas & bank (\${fmtRp(s.balanceCashTotal)}) dibandingkan total kewajiban (\${fmtRp(s.totalLiabilities)}).\`
    });
  }

  document.getElementById("app").innerHTML = \`
    <div class="hero">
      <div class="hero-top">
        <div>
          <div class="hero-kicker">\${esc(REPORT.companyName)} &middot; Laporan Eksekutif Interaktif</div>
          <h1 class="hero-title">\${esc(REPORT.monthLabel)}</h1>
          <div class="hero-sub">Disusun oleh \${esc(REPORT.preparedBy)} pada \${esc(REPORT.generatedDate)} &middot; Dibandingkan \${esc(REPORT.prevMonthLabel)}</div>
        </div>
        <div class="hero-actions">
          <span class="badge">\${REPORT.locked ? "Tutup Buku Terkunci" : "Periode Terbuka"}</span>
          <button class="btn-print" onclick="window.print()">Cetak / PDF</button>
        </div>
      </div>
      <div class="hero-metrics">
        <div class="h-metric">
          <div class="h-metric-label">Total Pendapatan</div>
          <div class="h-metric-val tabular">\${fmtRp(s.totalRevenue)}</div>
          <div class="h-metric-delta">\${revDiff >= 0 ? "+" : ""}\${fmtRp(revDiff)} vs bln lalu</div>
        </div>
        <div class="h-metric">
          <div class="h-metric-label">Laba / (Rugi) Bersih</div>
          <div class="h-metric-val tabular">\${fmtRp(s.netProfit)}</div>
          <div class="h-metric-delta">Margin \${fmtPct(s.netMarginPct)} (\${profitDiff >= 0 ? "+" : ""}\${fmtRp(profitDiff)})</div>
        </div>
        <div class="h-metric">
          <div class="h-metric-label">Arus Kas Bersih</div>
          <div class="h-metric-val tabular">\${fmtRp(s.netCashFlow)}</div>
          <div class="h-metric-delta">Operasional \${fmtRp(s.cashFlowOperating)}</div>
        </div>
        <div class="h-metric">
          <div class="h-metric-label">Posisi Kas &amp; Bank</div>
          <div class="h-metric-val tabular">\${fmtRp(s.balanceCashTotal)}</div>
          <div class="h-metric-delta">Karyawan aktif: \${REPORT.headcountActive}/\${REPORT.headcountTotal}</div>
        </div>
      </div>
    </div>

    <div class="tabs">
      \${[
        ["ringkasan","Ringkasan Eksekutif"],
        ["tren","Tren 6 Bulan"],
        ["komposisi","Komposisi Dana"],
        ["unit","Unit & Rekening"],
        ["insight","Rasio & Insight"]
      ].map(([id, lbl]) => \`<button class="tab \${activeTab === id ? "active" : ""}" data-tab="\${id}">\${lbl}</button>\`).join("")}
    </div>

    <div class="section-panel" style="display:\${activeTab === "ringkasan" ? "block" : "none"}">
      <div class="grid grid-2">
        <div class="card">
          <h2 class="card-title">Jembatan Laba Rugi (Profit Bridge)</h2>
          <p class="card-sub">Alur dari pendapatan akrual hingga laba bersih periode \${esc(REPORT.monthLabel)}.</p>
          \${[
            { label: "Total Pendapatan", val: s.totalRevenue, color: "#0f2942", pct: (s.totalRevenue/maxBridge)*100 },
            { label: "HPP / Biaya Langsung", val: -s.totalCogs, color: "#d97706", pct: (s.totalCogs/maxBridge)*100 },
            { label: "Laba Kotor (" + fmtPct(s.grossMarginPct) + ")", val: s.grossProfit, color: "#0284c7", pct: (Math.max(0,s.grossProfit)/maxBridge)*100 },
            { label: "Beban Operasional (OPEX)", val: -s.totalOpex, color: "#64748b", pct: (s.totalOpex/maxBridge)*100 },
            { label: "Laba / Rugi Bersih", val: s.netProfit, color: s.netProfit >= 0 ? "#059669" : "#dc2626", pct: (Math.abs(s.netProfit)/maxBridge)*100 },
          ].map(r => \`<div class="bridge-row"><div class="bridge-head"><span>\${r.label}</span><strong class="tabular" style="color:\${r.val < 0 ? "#dc2626" : "#0f172a"}">\${r.val < 0 ? "(" + fmtRp(Math.abs(r.val)) + ")" : fmtRp(r.val)}</strong></div>\${svgBar(r.pct, r.color, false)}</div>\`).join("")}
        </div>
        <div class="card">
          <h2 class="card-title">Keseimbangan Neraca &amp; Kas Riil</h2>
          <p class="card-sub">Ringkasan posisi aset, kewajiban, ekuitas, dan pergerakan kas.</p>
          \${[
            { label: "Total Aset", val: s.totalAssets, color: "#0f2942" },
            { label: "Total Kewajiban", val: s.totalLiabilities, color: "#d97706" },
            { label: "Total Ekuitas", val: s.balanceEquityNet, color: "#059669" },
            { label: "Kas Masuk Operasional", val: s.cashInOperating, color: "#0284c7" },
            { label: "Kas Keluar Operasional", val: s.cashOutOperating, color: "#dc2626" },
          ].map(r => \`<div class="bridge-row"><div class="bridge-head"><span>\${r.label}</span><strong class="tabular">\${fmtRp(r.val)}</strong></div>\${svgBar((Math.abs(r.val)/maxBal)*100, r.color, false)}</div>\`).join("")}
        </div>
      </div>
    </div>

    <div class="section-panel" style="display:\${activeTab === "tren" ? "block" : "none"}">
      <div class="card">
        <h2 class="card-title">Tren 6 Bulan Terakhir</h2>
        <p class="card-sub">Perbandingan pendapatan dan total biaya 6 bulan terakhir (klik bulan pada versi interaktif untuk rincian).</p>
        <div class="trend-chart">
          \${makeTrendSvg(REPORT.trend, activeTrendIdx)}
        </div>
        <div class="trend-legend">
          <span class="trend-legend-item"><span class="dot" style="background:#0f2942"></span> Pendapatan</span>
          <span class="trend-legend-item"><span class="dot" style="background:#94a3b8"></span> Total Biaya (HPP + OPEX)</span>
        </div>
        \${selTrend ? \`
          <div class="t-detail">
            <div><div class="t-detail-lbl">Bulan Terpilih</div><div class="t-detail-val">\${esc(selTrend.label)}</div></div>
            <div><div class="t-detail-lbl">Pendapatan</div><div class="t-detail-val tabular" style="color:var(--brand)">\${fmtRp(selTrend.revenue)}</div></div>
            <div><div class="t-detail-lbl">Total Biaya</div><div class="t-detail-val tabular">\${fmtRp(selTrend.expense)}</div></div>
            <div><div class="t-detail-lbl">Laba Bersih (\${fmtPct(selTrend.marginPct)})</div><div class="t-detail-val tabular" style="color:\${selTrend.netProfit >= 0 ? "var(--emerald)" : "var(--rose)"}">\${fmtRp(selTrend.netProfit)}</div></div>
            <div><div class="t-detail-lbl">Arus Kas Bersih</div><div class="t-detail-val tabular">\${fmtRp(selTrend.netCashFlow)}</div></div>
          </div>
        \` : ""}
      </div>
    </div>

    <div class="section-panel" style="display:\${activeTab === "komposisi" ? "block" : "none"}">
      <div class="grid grid-2">
        <div class="card">
          <h2 class="card-title">Komposisi Sumber Pendapatan</h2>
          <p class="card-sub">Proporsi pendapatan menurut sumber utama periode ini.</p>
          <div class="donut-wrap" data-donut="income">
            \${makeDonutSvg(incomeItems, activeIncomeSlice, incActive ? incActive.label.slice(0,18) : "Total", incActive ? fmtRp(incActive.value) : fmtRp(s.totalRevenue))}
            <div class="legend">
              \${incomeItems.length ? incomeItems.map((it, idx) => \`
                <div class="legend-item \${activeIncomeSlice === idx ? "active" : ""}" data-inc="\${idx}">
                  <span class="legend-left"><span class="dot" style="background:\${it.color}"></span><span class="legend-label">\${esc(it.label)}</span></span>
                  <span class="legend-right tabular"><span class="legend-val">\${fmtShort(it.value)}</span><strong>\${s.totalRevenue > 0 ? fmtPct((it.value/s.totalRevenue)*100) : "0%"}</strong></span>
                </div>
              \`).join("") : '<div style="font-size:11px;color:var(--muted)">Belum ada pendapatan pada periode ini.</div>'}
            </div>
          </div>
        </div>
        <div class="card">
          <h2 class="card-title">Komposisi Beban &amp; Biaya</h2>
          <p class="card-sub">Distribusi HPP lapangan dan biaya operasional kantor.</p>
          <div class="donut-wrap" data-donut="cost">
            \${makeDonutSvg(costItems, activeCostSlice, costActive ? costActive.label.slice(0,18) : "Total Biaya", costActive ? fmtRp(costActive.value) : fmtRp(totalCost))}
            <div class="legend">
              \${costItems.length ? costItems.map((it, idx) => \`
                <div class="legend-item \${activeCostSlice === idx ? "active" : ""}" data-cost="\${idx}">
                  <span class="legend-left"><span class="dot" style="background:\${it.color}"></span><span class="legend-label">\${esc(it.label)}</span></span>
                  <span class="legend-right tabular"><span class="legend-val">\${fmtShort(it.value)}</span><strong>\${totalCost > 0 ? fmtPct((it.value/totalCost)*100) : "0%"}</strong></span>
                </div>
              \`).join("") : '<div style="font-size:11px;color:var(--muted)">Belum ada beban pada periode ini.</div>'}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="section-panel print-break-before" style="display:\${activeTab === "unit" ? "block" : "none"}">
      <div class="print-only-header">
        <strong>\${esc(REPORT.companyName)} &mdash; Laporan Eksekutif Interaktif</strong>
        <span>Periode \${esc(REPORT.monthLabel)} &middot; Halaman 2</span>
      </div>
      <div class="grid grid-2">
        <div class="card">
          <h2 class="card-title">Margin per Lokasi / Mitra</h2>
          <p class="card-sub">Performa pendapatan dan biaya tiap site pada periode ini.</p>
          <div class="filter-row">
            <div class="chip-group">
              <button class="chip \${unitFilter==="all"?"active":""}" data-ufilter="all">Semua</button>
              <button class="chip \${unitFilter==="pos"?"active":""}" data-ufilter="pos">Surplus</button>
              <button class="chip \${unitFilter==="neg"?"active":""}" data-ufilter="neg">Perhatian</button>
            </div>
            <div class="chip-group">
              <button class="chip \${unitSort==="margin"?"active":""}" data-usort="margin">Margin</button>
              <button class="chip \${unitSort==="rev"?"active":""}" data-usort="rev">Omzet</button>
              <button class="chip \${unitSort==="hc"?"active":""}" data-usort="hc">SDM</button>
            </div>
          </div>
          \${units.length ? units.map(u => {
            const costU = u.salaryExpense + u.directExpense;
            const barPct = u.revenueDpp > 0 ? (u.revenueDpp / maxUnitRev) * 100 : (costU / maxUnitRev) * 100;
            const barColor = u.grossMargin >= 0 ? "#059669" : "#dc2626";
            return \`
            <div class="unit-row">
              <div class="unit-top">
                <span class="unit-name">\${esc(u.lokasiNama)}</span>
                <strong class="tabular" style="font-size:12px;color:\${barColor};white-space:nowrap">\${fmtRp(u.grossMargin)} (\${fmtPct(u.marginPct)})</strong>
              </div>
              <div class="unit-meta">SDM: \${u.headcount} &middot; Pendapatan: \${fmtRp(u.revenueDpp)} &middot; Biaya: \${fmtRp(costU)}</div>
              \${svgBar(barPct, barColor, true)}
            </div>\`;
          }).join("") : '<div style="font-size:11px;color:var(--muted)">Tidak ada data unit sesuai filter.</div>'}
        </div>
        <div class="card">
          <h2 class="card-title">Distribusi Saldo Rekening &amp; Kas</h2>
          <p class="card-sub">Posisi kas per akun pada akhir periode.</p>
          \${REPORT.accounts.map(a => \`
            <div class="unit-row">
              <div class="unit-top">
                <span class="unit-name">\${esc(a.nama)}</span>
                <strong class="tabular" style="font-size:12px;white-space:nowrap">\${fmtRp(a.currentBalance)}</strong>
              </div>
              <div class="unit-meta">\${esc(a.kode)}\${a.bankName ? " &middot; " + esc(a.bankName) : ""}</div>
              \${svgBar(totalAccBal > 0 ? (Math.max(0,a.currentBalance)/totalAccBal)*100 : 0, "#0f2942", true)}
            </div>
          \`).join("")}
        </div>
      </div>
    </div>

    <div class="section-panel" style="display:\${activeTab === "insight" ? "block" : "none"}">
      <div class="grid grid-3" style="margin-bottom:10px">
        <div class="card"><div class="ratio-lbl">Margin Kotor</div><div class="ratio-val tabular">\${fmtPct(s.grossMarginPct)}</div></div>
        <div class="card"><div class="ratio-lbl">Margin Bersih</div><div class="ratio-val tabular" style="color:\${s.netMarginPct >= 0 ? "var(--emerald)" : "var(--rose)"}">\${fmtPct(s.netMarginPct)}</div></div>
        <div class="card"><div class="ratio-lbl">Rasio Biaya / Pendapatan</div><div class="ratio-val tabular">\${fmtPct(costRatio)}</div></div>
      </div>
      <div class="card">
        <h2 class="card-title">Ringkasan Evaluasi Otomatis</h2>
        <p class="card-sub">Sorotan penting untuk pengambilan keputusan manajemen.</p>
        \${insights.map(i => \`<div class="insight \${i.kind}"><div><div class="i-title">\${esc(i.title)}</div><div class="i-body">\${esc(i.body)}</div></div></div>\`).join("")}
      </div>
    </div>

    <div class="footer">\${esc(REPORT.companyName)} &middot; Laporan Interaktif Offline &middot; Disusun oleh \${esc(REPORT.preparedBy)} &middot; \${esc(REPORT.generatedDate)}</div>
  \`;

  document.querySelectorAll("[data-tab]").forEach(el => el.onclick = () => { activeTab = el.dataset.tab; render(); });
  document.querySelectorAll("[data-trend]").forEach(el => el.onclick = () => { activeTrendIdx = Number(el.dataset.trend); render(); });
  document.querySelectorAll("[data-inc]").forEach(el => el.onclick = () => { const i = Number(el.dataset.inc); activeIncomeSlice = activeIncomeSlice === i ? -1 : i; render(); });
  document.querySelectorAll("[data-cost]").forEach(el => el.onclick = () => { const i = Number(el.dataset.cost); activeCostSlice = activeCostSlice === i ? -1 : i; render(); });
  document.querySelectorAll('[data-donut="income"] [data-slice]').forEach(el => el.onclick = () => { const i = Number(el.dataset.slice); activeIncomeSlice = activeIncomeSlice === i ? -1 : i; render(); });
  document.querySelectorAll('[data-donut="cost"] [data-slice]').forEach(el => el.onclick = () => { const i = Number(el.dataset.slice); activeCostSlice = activeCostSlice === i ? -1 : i; render(); });
  document.querySelectorAll("[data-ufilter]").forEach(el => el.onclick = () => { unitFilter = el.dataset.ufilter; render(); });
  document.querySelectorAll("[data-usort]").forEach(el => el.onclick = () => { unitSort = el.dataset.usort; render(); });
}
render();
</script>
</body>
</html>`;
}

export function triggerInteractiveHtmlDownload(payload: InteractiveReportPayload): string {
  const html = generateInteractiveReportHtml(payload);
  const safeCompany = payload.companyName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "perusahaan";
  const filename = `laporan_interaktif_${safeCompany}_${payload.month}.html`;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}

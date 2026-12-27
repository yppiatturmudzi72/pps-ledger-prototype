import type { AppDataState, Employee, PayrollSummary } from "./types";
import { fmtDateId, TODAY_DATE } from "./seed";

function escHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export interface PayrollReportLine {
  karyawanId: string;
  nik: string;
  nama: string;
  jabatan: string;
  lokasiId: string;
  lokasiNama: string;
  isInternalStaff: boolean;
  groupLabel: string;
  structureName: string;
  bankName: string;
  rekening: string;
  hasBank: boolean;
  hadir: number;
  hariPenuh: number;
  hariSetengah: number;
  libur: number;
  tidakHadir: number;
  totalJam: number;
  totalJamLembur: number;
  totalMenitTelat: number;
  upahPokok: number;
  upahLembur: number;
  tunjanganTotal: number;
  thrNominal: number;
  gajiKotor: number;
  dendaTelat: number;
  potonganAlpa: number;
  potonganStrukturTotal: number;
  potNonKasbon: number;
  potKasbon: number;
  pph21Potong: number;
  totalPotongan: number;
  gajiBersih: number;
  earningLines: { label: string; amount: number }[];
  deductionLines: { label: string; amount: number }[];
}

export interface PayrollLocationSummary {
  lokasiId: string;
  lokasiNama: string;
  employeeCount: number;
  gajiKotor: number;
  totalPotongan: number;
  gajiBersih: number;
}

export interface PayrollReportBundle {
  companyName: string;
  companyCity: string;
  preparedBy: string;
  generatedDate: string;
  periodKode: string;
  periodLabel: string;
  filterLabel: string;
  locked: boolean;
  totals: {
    employeeCount: number;
    internalCount: number;
    mitraCount: number;
    withBankCount: number;
    withoutBankCount: number;
    totalTransferBank: number;
    totalCashPay: number;
    upahPokok: number;
    upahLembur: number;
    tunjanganTotal: number;
    thrNominal: number;
    gajiKotor: number;
    dendaTelat: number;
    potonganAlpa: number;
    potonganStrukturTotal: number;
    potNonKasbon: number;
    potKasbon: number;
    pph21Potong: number;
    totalPotongan: number;
    gajiBersih: number;
    gajiBersihInternal: number;
    gajiBersihMitra: number;
    totalJam: number;
    totalJamLembur: number;
  };
  employees: PayrollReportLine[];
  locations: PayrollLocationSummary[];
}

export function buildPayrollReportBundle(args: {
  data: AppDataState;
  rows: { emp: Employee; sum: PayrollSummary }[];
  periodKode: string;
  periodLabel: string;
  filterLabel: string;
  locked: boolean;
  preparedBy: string;
}): PayrollReportBundle {
  const { data, rows, periodKode, periodLabel, filterLabel, locked, preparedBy } = args;
  const locMap = new Map(data.locations.map((l) => [l.id, l]));

  const totals: PayrollReportBundle["totals"] = {
    employeeCount: 0,
    internalCount: 0,
    mitraCount: 0,
    withBankCount: 0,
    withoutBankCount: 0,
    totalTransferBank: 0,
    totalCashPay: 0,
    upahPokok: 0,
    upahLembur: 0,
    tunjanganTotal: 0,
    thrNominal: 0,
    gajiKotor: 0,
    dendaTelat: 0,
    potonganAlpa: 0,
    potonganStrukturTotal: 0,
    potNonKasbon: 0,
    potKasbon: 0,
    pph21Potong: 0,
    totalPotongan: 0,
    gajiBersih: 0,
    gajiBersihInternal: 0,
    gajiBersihMitra: 0,
    totalJam: 0,
    totalJamLembur: 0,
  };

  const locAgg = new Map<string, PayrollLocationSummary>();

  const employees: PayrollReportLine[] = rows
    .map(({ emp, sum }) => {
      const locNama = locMap.get(emp.lokasiId)?.nama || "-";
      const bankName = (emp.bank || "").trim();
      const rekening = (emp.noRek || "").trim();
      const hasBank = Boolean(rekening && rekening !== "-");
      const pph21Potong = sum.pph21Method === "gross" ? sum.pph21Nominal || 0 : 0;
      const potAlpa = sum.potonganAlpa || 0;
      const thrNom = sum.thrNominal || 0;
      const totalPot =
        sum.potNonKasbon +
        sum.dendaTelat +
        sum.potonganStrukturTotal +
        potAlpa +
        pph21Potong +
        sum.potKasbon;

      const earningLines: { label: string; amount: number }[] = [
        { label: "Upah Pokok", amount: sum.upahPokok },
        { label: "Upah Lembur", amount: sum.upahLembur },
        ...(sum.earningLines || [])
          .filter((l) => l.nominal > 0)
          .map((l) => ({ label: l.nama, amount: l.nominal })),
        ...(thrNom > 0 ? [{ label: "THR", amount: thrNom }] : []),
      ].filter((x) => x.amount > 0);

      const deductionLines: { label: string; amount: number }[] = [
        ...(sum.dendaTelat > 0
          ? [{ label: `Denda Terlambat (${sum.totalMenitTelat} mnt)`, amount: sum.dendaTelat }]
          : []),
        ...(potAlpa > 0 ? [{ label: "Potongan Alpa", amount: potAlpa }] : []),
        ...(sum.deductionLines || [])
          .filter((l) => l.nominal > 0)
          .map((l) => ({ label: l.nama, amount: l.nominal })),
        ...(sum.pots || [])
          .filter((p) => p.nominal > 0)
          .map((p) => ({
            label: p.keterangan ? `${p.jenis} (${p.keterangan})` : p.jenis,
            amount: p.nominal,
          })),
        ...(pph21Potong > 0 ? [{ label: "PPh 21 (Gross)", amount: pph21Potong }] : []),
        ...(sum.potKasbon > 0 ? [{ label: "Potongan Kasbon Koperasi", amount: sum.potKasbon }] : []),
      ].filter((x) => x.amount > 0);

      totals.employeeCount += 1;
      if (emp.isInternalStaff) {
        totals.internalCount += 1;
        totals.gajiBersihInternal += sum.gajiBersih;
      } else {
        totals.mitraCount += 1;
        totals.gajiBersihMitra += sum.gajiBersih;
      }
      if (hasBank) {
        totals.withBankCount += 1;
        totals.totalTransferBank += sum.gajiBersih;
      } else {
        totals.withoutBankCount += 1;
        totals.totalCashPay += sum.gajiBersih;
      }

      totals.upahPokok += sum.upahPokok;
      totals.upahLembur += sum.upahLembur;
      totals.tunjanganTotal += sum.tunjanganTotal;
      totals.thrNominal += thrNom;
      totals.gajiKotor += sum.gajiKotor;
      totals.dendaTelat += sum.dendaTelat;
      totals.potonganAlpa += potAlpa;
      totals.potonganStrukturTotal += sum.potonganStrukturTotal;
      totals.potNonKasbon += sum.potNonKasbon;
      totals.potKasbon += sum.potKasbon;
      totals.pph21Potong += pph21Potong;
      totals.totalPotongan += totalPot;
      totals.gajiBersih += sum.gajiBersih;
      totals.totalJam += sum.totalJam;
      totals.totalJamLembur += sum.totalJamLembur;

      let ls = locAgg.get(emp.lokasiId);
      if (!ls) {
        ls = {
          lokasiId: emp.lokasiId,
          lokasiNama: locNama,
          employeeCount: 0,
          gajiKotor: 0,
          totalPotongan: 0,
          gajiBersih: 0,
        };
        locAgg.set(emp.lokasiId, ls);
      }
      ls.employeeCount += 1;
      ls.gajiKotor += sum.gajiKotor;
      ls.totalPotongan += totalPot;
      ls.gajiBersih += sum.gajiBersih;

      return {
        karyawanId: emp.id,
        nik: emp.nik || "-",
        nama: emp.nama,
        jabatan: emp.jabatan || "-",
        lokasiId: emp.lokasiId,
        lokasiNama: locNama,
        isInternalStaff: Boolean(emp.isInternalStaff),
        groupLabel: emp.isInternalStaff ? "Staff Internal" : "Lapangan / Mitra",
        structureName: sum.structureName || "-",
        bankName,
        rekening,
        hasBank,
        hadir: sum.hadir,
        hariPenuh: sum.hariPenuh,
        hariSetengah: sum.hariSetengah,
        libur: sum.libur,
        tidakHadir: sum.tidakHadir,
        totalJam: Math.round(sum.totalJam * 10) / 10,
        totalJamLembur: Math.round(sum.totalJamLembur * 10) / 10,
        totalMenitTelat: sum.totalMenitTelat,
        upahPokok: sum.upahPokok,
        upahLembur: sum.upahLembur,
        tunjanganTotal: sum.tunjanganTotal,
        thrNominal: thrNom,
        gajiKotor: sum.gajiKotor,
        dendaTelat: sum.dendaTelat,
        potonganAlpa: potAlpa,
        potonganStrukturTotal: sum.potonganStrukturTotal,
        potNonKasbon: sum.potNonKasbon,
        potKasbon: sum.potKasbon,
        pph21Potong,
        totalPotongan: totalPot,
        gajiBersih: sum.gajiBersih,
        earningLines,
        deductionLines,
      };
    })
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));

  totals.totalJam = Math.round(totals.totalJam * 10) / 10;
  totals.totalJamLembur = Math.round(totals.totalJamLembur * 10) / 10;

  const locations = Array.from(locAgg.values()).sort((a, b) => b.gajiBersih - a.gajiBersih);

  return {
    companyName: data.settings.companyName || "Perusahaan",
    companyCity: data.settings.companyCity || "Bandung",
    preparedBy: preparedBy || "HR / Finance",
    generatedDate: fmtDateId(TODAY_DATE),
    periodKode,
    periodLabel,
    filterLabel,
    locked,
    totals,
    employees,
    locations,
  };
}

export function generatePayrollInteractiveHtml(bundle: PayrollReportBundle): string {
  const dataJson = safeJsonForScript(bundle);
  const title = `Laporan Payroll Interaktif — ${bundle.periodLabel} | ${bundle.companyName}`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escHtml(title)}</title>
<style>
  :root { --brand:#0f2942; --emerald:#059669; --amber:#d97706; --rose:#dc2626; --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --bg:#f8fafc; --card:#fff; }
  * { box-sizing: border-box; }
  body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif; background:var(--bg); color:var(--ink); line-height:1.4; }
  .tabular { font-variant-numeric: tabular-nums; }
  .shell { max-width: 1120px; margin: 0 auto; padding: 18px 14px 48px; }
  .hero { background: linear-gradient(135deg,#0f2942 0%,#1b4266 100%); color:#fff; border-radius:14px; padding:18px 22px; box-shadow:0 10px 28px rgba(15,41,66,0.14); }
  .hero-top { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-start; gap:10px; }
  .kicker { font-size:10.5px; letter-spacing:0.1em; text-transform:uppercase; opacity:0.8; font-weight:600; }
  .title { font-size:clamp(19px,2.8vw,24px); font-weight:800; margin:3px 0; }
  .sub { font-size:12px; opacity:0.85; }
  .btn-print { background:#fff; color:var(--brand); border:none; padding:7px 13px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer; }
  .metrics { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:9px; margin-top:14px; }
  .m-card { background:rgba(255,255,255,0.11); border:1px solid rgba(255,255,255,0.16); border-radius:10px; padding:9px 12px; }
  .m-lbl { font-size:10.5px; opacity:0.8; }
  .m-val { font-size:16px; font-weight:800; margin-top:2px; }
  .m-sub { font-size:10px; opacity:0.85; margin-top:1px; }
  .tabs { display:flex; gap:6px; overflow-x:auto; padding:12px 0 8px; }
  .tab { border:1px solid var(--line); background:var(--card); color:var(--muted); padding:7px 13px; border-radius:9px; font-size:12px; font-weight:600; cursor:pointer; white-space:nowrap; }
  .tab.active { background:var(--brand); color:#fff; border-color:var(--brand); }
  .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px 16px; margin-bottom:12px; }
  .card-title { margin:0 0 2px; font-size:13px; font-weight:700; color:var(--ink); }
  .card-sub { margin:0 0 10px; font-size:11px; color:var(--muted); }
  .grid-2 { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; margin-bottom:12px; }
  .grid-2 > .card { margin-bottom:0; }
  .donut-wrap { display:flex; align-items:center; gap:14px; }
  .legend { flex:1; min-width:140px; display:flex; flex-direction:column; gap:4px; }
  .leg-item { display:flex; justify-content:space-between; align-items:center; font-size:11.5px; padding:4px 7px; border-radius:6px; background:#f8fafc; gap:8px; }
  .dot { width:9px; height:9px; border-radius:2px; display:inline-block; margin-right:6px; flex-shrink:0; }
  .toolbar { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; align-items:center; justify-content:space-between; }
  .search { padding:7px 11px; border:1px solid #cbd5e1; border-radius:8px; font-size:12px; min-width:190px; flex:1; max-width:290px; }
  .chips { display:flex; flex-wrap:wrap; gap:5px; }
  .chip { padding:5px 9px; border:1px solid var(--line); background:#fff; border-radius:7px; font-size:11px; font-weight:600; color:var(--muted); cursor:pointer; }
  .chip.active { background:#e8eef5; color:var(--brand); border-color:#93c5fd; }
  .emp-card { border:1px solid var(--line); border-radius:10px; margin-bottom:8px; overflow:hidden; background:#fff; }
  .emp-head { width:100%; text-align:left; border:none; background:#fff; padding:11px 14px; cursor:pointer; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; }
  .emp-head:hover { background:#f8fafc; }
  .emp-name { font-size:13px; font-weight:700; }
  .emp-meta { font-size:11px; color:var(--muted); }
  .emp-stats { display:flex; flex-wrap:wrap; gap:5px; align-items:center; font-size:11px; }
  .pill { padding:2.5px 7px; border-radius:6px; font-weight:600; border:1px solid var(--line); background:#f8fafc; }
  .pill.bad { background:#fef2f2; border-color:#fecaca; color:#991b1b; }
  .pill.warn { background:#fffbeb; border-color:#fde68a; color:#92400e; }
  .emp-body { border-top:1px solid var(--line); padding:11px 14px; background:#f8fafc; }
  .split { display:grid; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); gap:10px; }
  .box { background:#fff; border:1px solid var(--line); border-radius:8px; padding:9px 11px; font-size:11.5px; }
  .row { display:flex; justify-content:space-between; gap:8px; padding:3px 0; border-bottom:1px dashed #f1f5f9; }
  .row:last-child { border-bottom:none; }
  .print-emp-wrap { display:none; }
  .print-emp-table { width:100%; border-collapse:collapse; font-size:9px; }
  .print-emp-table th { background:#f1f5f9; color:#334155; font-weight:700; text-transform:uppercase; letter-spacing:0.03em; padding:4px 5px; border-top:1px solid #cbd5e1; border-bottom:1px solid #cbd5e1; text-align:left; font-size:8px; }
  .print-emp-table td { padding:3.5px 5px; border-bottom:1px solid #e2e8f0; vertical-align:top; }
  .print-emp-table tbody tr:nth-child(even) td { background:#f8fafc; }
  .print-emp-table tfoot td { padding:5px; border-top:1.5px solid #0f2942; font-weight:800; background:#f1f5f9; }
  .num { text-align:right !important; white-space:nowrap; font-variant-numeric:tabular-nums; }
  .footer { text-align:center; font-size:10.5px; color:var(--muted); margin-top:18px; }
  @media (max-width: 720px) {
    .metrics { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .grid-2 { grid-template-columns:1fr; }
    .donut-wrap { flex-wrap:wrap; }
  }
  @page { size: A4 portrait; margin: 9mm 10mm; }
  @media print {
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { background:#fff !important; font-size:10px; line-height:1.3; }
    .shell { max-width:none; padding:0; margin:0; }
    .hero { border-radius:10px; padding:12px 15px; box-shadow:none; margin-bottom:9px; }
    .kicker { font-size:8.5px; }
    .title { font-size:16px; margin:2px 0; }
    .sub { font-size:9px; }
    .metrics { grid-template-columns:repeat(4,minmax(0,1fr)); gap:6px; margin-top:9px; }
    .m-card { padding:6px 8px; border-radius:7px; }
    .m-lbl { font-size:8px; }
    .m-val { font-size:11.5px; }
    .m-sub { font-size:7.5px; }
    .tabs, .toolbar, .btn-print, .chips, .emp-cards-screen { display:none !important; }
    .panel { display:block !important; }
    .panel-ringkasan { break-inside:avoid; page-break-inside:avoid; }
    .grid-2 { grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-bottom:8px; }
    .card { padding:9px 11px; border-radius:8px; margin-bottom:8px; break-inside:avoid; page-break-inside:avoid; }
    .card-print-allow-break { break-inside:auto !important; page-break-inside:auto !important; }
    .card-title { font-size:10.5px; }
    .card-sub { font-size:8px; margin-bottom:6px; }
    .donut-wrap svg { width:92px !important; height:92px !important; flex-shrink:0; }
    .leg-item { font-size:8.5px; padding:2.5px 5px; }
    .print-emp-wrap { display:block !important; }
    .print-emp-table thead { display:table-header-group; }
    .print-emp-table tr { break-inside:avoid; page-break-inside:avoid; }
    .row { font-size:8.5px; padding:2px 0; }
    .transfer-big { font-size:13px !important; }
    .footer { font-size:8px; margin-top:10px; }
  }
</style>
</head>
<body>
<div class="shell" id="app"></div>
<script>
const R = ${dataJson};
const fmtRp = (n) => {
  const neg = n < 0;
  const v = Math.abs(Math.round(Number(n) || 0)).toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g, ".");
  return (neg ? "-Rp " : "Rp ") + v;
};
const esc = (s) => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
let tab = "ringkasan", search = "", filter = "all", sortBy = "net", expanded = new Set();

function donutSvg(items, centerLbl, centerVal) {
  const total = items.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 56, cx = 76, cy = 76, circ = 2 * Math.PI * r;
  let off = 0;
  const segs = total > 0 ? items.map(x => {
    const len = (Math.max(0, x.value) / total) * circ;
    const el = \`<circle cx="\${cx}" cy="\${cy}" r="\${r}" fill="none" stroke="\${x.color}" stroke-width="20" stroke-dasharray="\${len} \${Math.max(0, circ-len)}" stroke-dashoffset="\${-off}" transform="rotate(-90 \${cx} \${cy})" />\`;
    off += len;
    return el;
  }).join("") : \`<circle cx="\${cx}" cy="\${cy}" r="\${r}" fill="none" stroke="#e2e8f0" stroke-width="20" />\`;
  return \`<svg viewBox="0 0 152 152" width="128" height="128" style="flex-shrink:0">\${segs}<text x="76" y="71" text-anchor="middle" font-size="9.5" fill="#64748b" font-weight="600">\${esc(centerLbl)}</text><text x="76" y="88" text-anchor="middle" font-size="10.5" fill="#0f172a" font-weight="800" class="tabular">\${esc(centerVal)}</text></svg>\`;
}

function barSvg(pct, color) {
  const w = Math.max(2, Math.min(100, pct));
  return \`<svg viewBox="0 0 100 6" preserveAspectRatio="none" style="width:100%;height:7px;border-radius:999px;overflow:hidden;display:block;background:#e2e8f0"><rect x="0" y="0" width="100" height="6" fill="#e2e8f0"/><rect x="0" y="0" width="\${w.toFixed(1)}" height="6" fill="\${color}"/></svg>\`;
}

function render() {
  const t = R.totals;
  const earnItems = [
    { label: "Upah Pokok", value: t.upahPokok, color: "#0f2942" },
    { label: "Lembur", value: t.upahLembur, color: "#0284c7" },
    { label: "Tunjangan", value: t.tunjanganTotal, color: "#059669" },
    { label: "THR", value: t.thrNominal, color: "#d97706" },
  ].filter(x => x.value > 0);
  const potItems = [
    { label: "Kasbon Koperasi", value: t.potKasbon, color: "#0f2942" },
    { label: "Pot. Struktur / BPJS", value: t.potonganStrukturTotal, color: "#0284c7" },
    { label: "Pot. Non-Kasbon", value: t.potNonKasbon, color: "#4f46e5" },
    { label: "Denda Terlambat", value: t.dendaTelat, color: "#dc2626" },
    { label: "Pot. Alpa", value: t.potonganAlpa, color: "#d97706" },
    { label: "PPh 21 (Gross)", value: t.pph21Potong, color: "#64748b" },
  ].filter(x => x.value > 0);

  const q = search.trim().toLowerCase();
  const emps = R.employees.filter(e => {
    if (q && !(e.nama.toLowerCase().includes(q) || e.nik.toLowerCase().includes(q) || e.lokasiNama.toLowerCase().includes(q))) return false;
    if (filter === "internal") return e.isInternalStaff;
    if (filter === "mitra") return !e.isInternalStaff;
    if (filter === "kasbon") return e.potKasbon > 0;
    if (filter === "late") return e.dendaTelat > 0;
    if (filter === "nobank") return !e.hasBank;
    return true;
  }).sort((a, b) => sortBy === "gross" ? b.gajiKotor - a.gajiKotor : sortBy === "pot" ? b.totalPotongan - a.totalPotongan : sortBy === "name" ? a.nama.localeCompare(b.nama, "id") : b.gajiBersih - a.gajiBersih);

  const maxLoc = Math.max(...R.locations.map(l => l.gajiBersih), 1);

  document.getElementById("app").innerHTML = \`
    <div class="hero">
      <div class="hero-top">
        <div>
          <div class="kicker">\${esc(R.companyName)} &middot; Laporan Payroll Interaktif</div>
          <h1 class="title">\${esc(R.periodLabel)}</h1>
          <div class="sub">Disusun oleh \${esc(R.preparedBy)} pada \${esc(R.generatedDate)} &middot; \${esc(R.filterLabel)} &middot; \${R.locked ? "Terkunci" : "Draft / Terbuka"}</div>
        </div>
        <button class="btn-print" onclick="window.print()">Cetak / PDF</button>
      </div>
      <div class="metrics">
        <div class="m-card"><div class="m-lbl">Karyawan</div><div class="m-val tabular">\${t.employeeCount} org</div><div class="m-sub">Internal \${t.internalCount} &middot; Lapangan \${t.mitraCount}</div></div>
        <div class="m-card"><div class="m-lbl">Total Gaji Kotor</div><div class="m-val tabular">\${fmtRp(t.gajiKotor)}</div><div class="m-sub">Lembur: \${fmtRp(t.upahLembur)}</div></div>
        <div class="m-card"><div class="m-lbl">Total Potongan</div><div class="m-val tabular">\${fmtRp(t.totalPotongan)}</div><div class="m-sub">Kasbon \${fmtRp(t.potKasbon)} &middot; Telat \${fmtRp(t.dendaTelat)}</div></div>
        <div class="m-card"><div class="m-lbl">Total Gaji Bersih</div><div class="m-val tabular">\${fmtRp(t.gajiBersih)}</div><div class="m-sub">Transfer \${t.withBankCount} &middot; Tunai \${t.withoutBankCount}</div></div>
      </div>
    </div>

    <div class="tabs">
      <button class="tab \${tab==="ringkasan"?"active":""}" data-tab="ringkasan">Ringkasan &amp; Grafik</button>
      <button class="tab \${tab==="detail"?"active":""}" data-tab="detail">Detail Per Karyawan (\${R.employees.length})</button>
      <button class="tab \${tab==="transfer"?"active":""}" data-tab="transfer">Kesiapan Transfer Bank</button>
    </div>

    <div class="panel panel-ringkasan" style="display:\${tab==="ringkasan"?"block":"none"}">
      <div class="grid-2">
        <div class="card">
          <h3 class="card-title">Komposisi Pendapatan (Gaji Kotor)</h3>
          <p class="card-sub">Sebaran upah pokok, lembur, tunjangan, dan THR.</p>
          <div class="donut-wrap">
            \${donutSvg(earnItems, "Gaji Kotor", fmtRp(t.gajiKotor))}
            <div class="legend">
              \${earnItems.map(i => \`<div class="leg-item"><span><span class="dot" style="background:\${i.color}"></span>\${esc(i.label)}</span><strong class="tabular">\${fmtRp(i.value)}</strong></div>\`).join("")}
            </div>
          </div>
        </div>
        <div class="card">
          <h3 class="card-title">Komposisi Potongan</h3>
          <p class="card-sub">Kasbon, BPJS/struktur, denda terlambat, alpa, dan PPh 21.</p>
          <div class="donut-wrap">
            \${donutSvg(potItems, "Potongan", fmtRp(t.totalPotongan))}
            <div class="legend">
              \${potItems.length ? potItems.map(i => \`<div class="leg-item"><span><span class="dot" style="background:\${i.color}"></span>\${esc(i.label)}</span><strong class="tabular">\${fmtRp(i.value)}</strong></div>\`).join("") : '<div style="font-size:11px;color:var(--muted)">Tidak ada potongan pada periode ini.</div>'}
            </div>
          </div>
        </div>
      </div>
      <div class="card">
        <h3 class="card-title">Distribusi Payroll per Lokasi / Unit</h3>
        <p class="card-sub">Perbandingan gaji bersih yang dibayarkan pada setiap lokasi.</p>
        <div style="display:flex;flex-direction:column;gap:7px">
          \${R.locations.map(l => \`
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:3px;gap:8px">
                <span><strong>\${esc(l.lokasiNama)}</strong> <span style="color:var(--muted)">(\${l.employeeCount} org)</span></span>
                <strong class="tabular">\${fmtRp(l.gajiBersih)}</strong>
              </div>
              \${barSvg((l.gajiBersih / maxLoc) * 100, "#0f2942")}
            </div>
          \`).join("")}
        </div>
      </div>
    </div>

    <div class="panel" style="display:\${tab==="detail"?"block":"none"}">
      <div class="card card-print-allow-break">
        <div class="toolbar">
          <input class="search" id="pSearch" value="\${esc(search)}" placeholder="Cari nama, NIK, atau lokasi..." />
          <div class="chips">
            <button class="chip \${filter==="all"?"active":""}" data-f="all">Semua</button>
            <button class="chip \${filter==="internal"?"active":""}" data-f="internal">Internal</button>
            <button class="chip \${filter==="mitra"?"active":""}" data-f="mitra">Lapangan</button>
            <button class="chip \${filter==="kasbon"?"active":""}" data-f="kasbon">Kasbon</button>
            <button class="chip \${filter==="late"?"active":""}" data-f="late">Telat</button>
            <button class="chip \${filter==="nobank"?"active":""}" data-f="nobank">Tanpa Rek</button>
          </div>
          <div class="chips">
            <button class="chip \${sortBy==="net"?"active":""}" data-s="net">Bersih</button>
            <button class="chip \${sortBy==="gross"?"active":""}" data-s="gross">Kotor</button>
            <button class="chip \${sortBy==="pot"?"active":""}" data-s="pot">Potongan</button>
            <button class="chip \${sortBy==="name"?"active":""}" data-s="name">A-Z</button>
          </div>
        </div>

        <div class="print-emp-wrap">
          <h3 class="card-title" style="margin-bottom:2px">Ringkasan Rekap Payroll per Karyawan (\${R.employees.length} orang)</h3>
          <p class="card-sub" style="margin-bottom:6px">Tabel ringkas seluruh karyawan periode \${esc(R.periodLabel)} — diurutkan berdasarkan nama.</p>
          <table class="print-emp-table">
            <thead>
              <tr>
                <th style="width:22px">No</th>
                <th>Nama &amp; NIK</th>
                <th>Unit / Lokasi</th>
                <th class="num">Hadir</th>
                <th class="num">Gaji Kotor</th>
                <th class="num">Potongan</th>
                <th class="num">Gaji Bersih</th>
                <th>Pembayaran</th>
              </tr>
            </thead>
            <tbody>
              \${R.employees.map((e, i) => \`
                <tr>
                  <td class="num" style="color:#64748b">\${i + 1}</td>
                  <td><div style="font-weight:700;color:#0f172a">\${esc(e.nama)}</div><div style="font-size:7.5px;color:#64748b">\${esc(e.nik)} &middot; \${esc(e.jabatan)}</div></td>
                  <td>\${esc(e.lokasiNama)}</td>
                  <td class="num">\${e.hadir}hr/\${e.totalJam}j</td>
                  <td class="num">\${fmtRp(e.gajiKotor)}</td>
                  <td class="num" style="color:\${e.totalPotongan>0?"#b91c1c":"#64748b"}">\${e.totalPotongan>0 ? "-" + fmtRp(e.totalPotongan) : "Rp 0"}</td>
                  <td class="num" style="font-weight:700;color:#0f2942">\${fmtRp(e.gajiBersih)}</td>
                  <td style="font-size:8px">\${e.hasBank ? esc(e.bankName + " " + e.rekening) : "<span style='color:#b45309;font-weight:600'>Tunai</span>"}</td>
                </tr>
              \`).join("")}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="4">TOTAL (\${t.employeeCount} karyawan)</td>
                <td class="num">\${fmtRp(t.gajiKotor)}</td>
                <td class="num" style="color:#b91c1c">-\${fmtRp(t.totalPotongan)}</td>
                <td class="num">\${fmtRp(t.gajiBersih)}</td>
                <td style="font-size:7.5px">Bank \${t.withBankCount} &middot; Tunai \${t.withoutBankCount}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="emp-cards-screen">
          \${emps.map(e => {
            const isOpen = expanded.has(e.karyawanId);
            return \`
              <div class="emp-card">
                <button class="emp-head" data-exp="\${esc(e.karyawanId)}">
                  <div>
                    <div class="emp-name">\${esc(e.nama)}</div>
                    <div class="emp-meta">\${esc(e.nik)} &middot; \${esc(e.jabatan)} &middot; \${esc(e.lokasiNama)} &middot; \${e.hadir} hr (\${e.totalJam}j)</div>
                  </div>
                  <div class="emp-stats tabular">
                    \${e.dendaTelat ? \`<span class="pill bad">Telat -\${fmtRp(e.dendaTelat)}</span>\` : ""}
                    \${e.potKasbon ? \`<span class="pill warn">Kasbon -\${fmtRp(e.potKasbon)}</span>\` : ""}
                    \${!e.hasBank ? \`<span class="pill warn">Tunai</span>\` : ""}
                    <span class="pill" style="background:#0f2942;color:#fff;border-color:#0f2942">\${fmtRp(e.gajiBersih)}</span>
                  </div>
                </button>
                <div class="emp-body" style="display:\${isOpen?"block":"none"}">
                  <div class="split">
                    <div class="box">
                      <div style="font-weight:700;margin-bottom:6px;color:var(--emerald)">Pendapatan</div>
                      \${e.earningLines.map(x => \`<div class="row"><span>\${esc(x.label)}</span><strong class="tabular">\${fmtRp(x.amount)}</strong></div>\`).join("") || '<div style="color:var(--muted)">-</div>'}
                      <div class="row" style="border-top:1px solid var(--line);margin-top:4px;padding-top:5px"><strong>Gaji Kotor</strong><strong class="tabular">\${fmtRp(e.gajiKotor)}</strong></div>
                    </div>
                    <div class="box">
                      <div style="font-weight:700;margin-bottom:6px;color:var(--rose)">Potongan</div>
                      \${e.deductionLines.map(x => \`<div class="row"><span>\${esc(x.label)}</span><strong class="tabular" style="color:var(--rose)">-\${fmtRp(x.amount)}</strong></div>\`).join("") || '<div style="color:var(--muted)">Tidak ada potongan</div>'}
                      <div class="row" style="border-top:1px solid var(--line);margin-top:4px;padding-top:5px"><strong>Total Potongan</strong><strong class="tabular" style="color:var(--rose)">-\${fmtRp(e.totalPotongan)}</strong></div>
                    </div>
                  </div>
                  <div style="margin-top:10px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:11.5px">
                    <span style="color:var(--muted)">Pembayaran: <strong>\${e.hasBank ? esc(e.bankName + " " + e.rekening) : "Tunai / Belum Ada Rekening"}</strong></span>
                    <span class="tabular">Gaji Bersih: <strong style="color:var(--brand);font-size:13px">\${fmtRp(e.gajiBersih)}</strong></span>
                  </div>
                </div>
              </div>
            \`;
          }).join("") || '<div style="text-align:center;color:var(--muted);padding:20px;font-size:12.5px">Tidak ada karyawan sesuai filter.</div>'}
        </div>
      </div>
    </div>

    <div class="panel" style="display:\${tab==="transfer"?"block":"none"}">
      <div class="grid-2">
        <div class="card">
          <h3 class="card-title">Siap Transfer Bank (\${t.withBankCount} org)</h3>
          <div class="tabular transfer-big" style="font-size:20px;font-weight:800;color:var(--brand);margin-bottom:8px">\${fmtRp(t.totalTransferBank)}</div>
          <div class="row" style="font-size:11px;color:var(--muted)"><span>Total Transfer Rekening</span><strong class="tabular">\${t.withBankCount} karyawan</strong></div>
          \${t.withBankCount <= 25 ? R.employees.filter(e => e.hasBank).map(e => \`<div class="row" style="font-size:11px"><span><strong>\${esc(e.nama)}</strong> <span style="color:var(--muted)">(\${esc(e.bankName)} \${esc(e.rekening)})</span></span><strong class="tabular">\${fmtRp(e.gajiBersih)}</strong></div>\`).join("") : '<div style="font-size:10.5px;color:var(--muted);margin-top:6px">Daftar lengkap rekening tersedia pada tabel rekap karyawan di atas.</div>'}
        </div>
        <div class="card">
          <h3 class="card-title">Tunai / Belum Ada Rekening (\${t.withoutBankCount} org)</h3>
          <div class="tabular transfer-big" style="font-size:20px;font-weight:800;color:var(--amber);margin-bottom:8px">\${fmtRp(t.totalCashPay)}</div>
          <div class="row" style="font-size:11px;color:var(--muted)"><span>Total Pembayaran Tunai</span><strong class="tabular">\${t.withoutBankCount} karyawan</strong></div>
          \${t.withoutBankCount > 0 ? R.employees.filter(e => !e.hasBank).slice(0, 25).map(e => \`<div class="row" style="font-size:11px"><span><strong>\${esc(e.nama)}</strong> <span style="color:var(--muted)">(\${esc(e.lokasiNama)})</span></span><strong class="tabular">\${fmtRp(e.gajiBersih)}</strong></div>\`).join("") : '<div style="font-size:11px;color:var(--emerald);margin-top:6px">Seluruh karyawan sudah memiliki rekening bank.</div>'}
        </div>
      </div>
    </div>

    <div class="footer">\${esc(R.companyName)} &middot; Laporan Payroll Interaktif Offline &middot; Dihasilkan \${esc(R.generatedDate)}</div>
  \`;
  document.querySelectorAll("[data-tab]").forEach(el => el.onclick = () => { tab = el.dataset.tab; render(); });
  document.querySelectorAll("[data-f]").forEach(el => el.onclick = () => { filter = el.dataset.f; render(); });
  document.querySelectorAll("[data-s]").forEach(el => el.onclick = () => { sortBy = el.dataset.s; render(); });
  document.querySelectorAll("[data-exp]").forEach(el => el.onclick = () => { const id = el.dataset.exp; if (expanded.has(id)) expanded.delete(id); else expanded.add(id); render(); });
  const inp = document.getElementById("pSearch");
  if (inp) { inp.oninput = (ev) => { search = ev.target.value; const pos = ev.target.selectionStart; render(); const nx = document.getElementById("pSearch"); if (nx) { nx.focus(); try { nx.setSelectionRange(pos, pos); } catch {} } }; }
}
render();
</script>
</body>
</html>`;
}

export function triggerPayrollInteractiveHtmlDownload(bundle: PayrollReportBundle): string {
  const html = generatePayrollInteractiveHtml(bundle);
  const safeKode = bundle.periodKode.replace(/[^a-zA-Z0-9_-]+/g, "_") || "periode";
  const filename = `laporan_payroll_interaktif_${safeKode}.html`;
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

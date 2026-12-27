import type { AppDataState, AttendanceRecord } from "./types";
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

export interface EmployeeAttendanceDayItem {
  id: string;
  tanggal: string;
  tanggalLabel: string;
  shiftName: string;
  status: string;
  jamMasuk: string;
  jamPulang: string;
  durasiJam: number;
  overtimeHours: number;
  nominalLembur: number;
  lateMinutes: number;
  nominalDendaTelat: number;
  nominalPokok: number;
  nominalUpah: number;
  catatan: string;
  isLate: boolean;
}

export interface EmployeeAttendanceSummary {
  karyawanId: string;
  nik: string;
  nama: string;
  jabatan: string;
  lokasiId: string;
  lokasiNama: string;
  totalRecords: number;
  hadirPenuh: number;
  setengahHari: number;
  kurangJam: number;
  totalHadir: number;
  izin: number;
  sakit: number;
  cuti: number;
  alpa: number;
  libur: number;
  totalJam: number;
  lemburJam: number;
  nominalLembur: number;
  telatCount: number;
  telatMenit: number;
  nominalDendaTelat: number;
  nominalPokok: number;
  nominalUpah: number;
  days: EmployeeAttendanceDayItem[];
  lateDays: EmployeeAttendanceDayItem[];
}

export interface AttendanceLocationSummary {
  lokasiId: string;
  lokasiNama: string;
  employeeCount: number;
  totalHadir: number;
  telatCount: number;
  nominalDendaTelat: number;
  nominalUpah: number;
}

export interface AttendanceReportBundle {
  companyName: string;
  companyCity: string;
  preparedBy: string;
  generatedDate: string;
  startDate: string;
  endDate: string;
  periodLabel: string;
  filterLabel: string;
  totals: {
    employeeCount: number;
    totalRecords: number;
    totalHadir: number;
    hadirPenuh: number;
    setengahHari: number;
    kurangJam: number;
    izin: number;
    sakit: number;
    cuti: number;
    alpa: number;
    libur: number;
    totalJam: number;
    lemburJam: number;
    nominalLembur: number;
    telatCount: number;
    telatMenit: number;
    nominalDendaTelat: number;
    nominalPokok: number;
    nominalUpah: number;
  };
  employees: EmployeeAttendanceSummary[];
  locations: AttendanceLocationSummary[];
}

function classifyStatus(r: AttendanceRecord): {
  kind: "penuh" | "setengah" | "kurang" | "izin" | "sakit" | "cuti" | "alpa" | "libur";
} {
  if (r.status === "Izin") return { kind: "izin" };
  if (r.status === "Sakit") return { kind: "sakit" };
  if (r.status === "Cuti") return { kind: "cuti" };
  if (r.status === "Alpa") return { kind: "alpa" };
  if (r.status === "Libur") return { kind: "libur" };
  if (r.status === "Setengah Hari") return { kind: "setengah" };
  if (r.status === "Kurang Jam") return { kind: "kurang" };
  if (r.durasiJam > 0 || r.status === "Penuh" || r.status === "Masuk") {
    return { kind: "penuh" };
  }
  return { kind: "libur" };
}

export function buildAttendanceReportBundle(args: {
  data: AppDataState;
  rows: AttendanceRecord[];
  startDate: string;
  endDate: string;
  filterLabel: string;
  preparedBy: string;
}): AttendanceReportBundle {
  const { data, rows, startDate, endDate, filterLabel, preparedBy } = args;
  const empMap = new Map(data.employees.map((e) => [e.id, e]));
  const locMap = new Map(data.locations.map((l) => [l.id, l]));

  const byEmp = new Map<string, EmployeeAttendanceSummary>();

  const totals: AttendanceReportBundle["totals"] = {
    employeeCount: 0,
    totalRecords: 0,
    totalHadir: 0,
    hadirPenuh: 0,
    setengahHari: 0,
    kurangJam: 0,
    izin: 0,
    sakit: 0,
    cuti: 0,
    alpa: 0,
    libur: 0,
    totalJam: 0,
    lemburJam: 0,
    nominalLembur: 0,
    telatCount: 0,
    telatMenit: 0,
    nominalDendaTelat: 0,
    nominalPokok: 0,
    nominalUpah: 0,
  };

  for (const r of rows) {
    const emp = empMap.get(r.karyawanId);
    const loc = locMap.get(r.lokasiId);
    const locNama = loc?.nama || "-";
    let summary = byEmp.get(r.karyawanId);
    if (!summary) {
      summary = {
        karyawanId: r.karyawanId,
        nik: emp?.nik || "-",
        nama: emp?.nama || "Karyawan",
        jabatan: emp?.jabatan || "-",
        lokasiId: r.lokasiId,
        lokasiNama: locNama,
        totalRecords: 0,
        hadirPenuh: 0,
        setengahHari: 0,
        kurangJam: 0,
        totalHadir: 0,
        izin: 0,
        sakit: 0,
        cuti: 0,
        alpa: 0,
        libur: 0,
        totalJam: 0,
        lemburJam: 0,
        nominalLembur: 0,
        telatCount: 0,
        telatMenit: 0,
        nominalDendaTelat: 0,
        nominalPokok: 0,
        nominalUpah: 0,
        days: [],
        lateDays: [],
      };
      byEmp.set(r.karyawanId, summary);
    }

    const lateMin = Math.max(0, Number(r.lateMinutes || 0));
    const latePenalty = Math.max(0, Number(r.nominalDendaTelat || 0));
    const otHours = Math.max(0, Number(r.overtimeHours || 0));
    const otPay = Math.max(0, Number(r.nominalLembur || 0));
    const basePay = Math.max(
      0,
      Number(r.nominalPokok ?? Math.max(0, (r.nominalUpah || 0) - otPay + latePenalty))
    );
    const netPay = Math.max(0, Number(r.nominalUpah || 0));
    const isLate = lateMin > 0 || latePenalty > 0 || (r.catatan || "").toLowerCase().includes("terlambat");

    const dayItem: EmployeeAttendanceDayItem = {
      id: r.id,
      tanggal: r.tanggal,
      tanggalLabel: fmtDateId(r.tanggal),
      shiftName: r.shiftName || "-",
      status: r.status,
      jamMasuk: r.jamMasuk || "-",
      jamPulang: r.jamPulang || "-",
      durasiJam: Number(r.durasiJam || 0),
      overtimeHours: otHours,
      nominalLembur: otPay,
      lateMinutes: lateMin,
      nominalDendaTelat: latePenalty,
      nominalPokok: basePay,
      nominalUpah: netPay,
      catatan: r.catatan || "",
      isLate,
    };

    summary.totalRecords += 1;
    summary.days.push(dayItem);
    totals.totalRecords += 1;

    const { kind } = classifyStatus(r);
    if (kind === "penuh") {
      summary.hadirPenuh += 1;
      summary.totalHadir += 1;
      totals.hadirPenuh += 1;
      totals.totalHadir += 1;
    } else if (kind === "setengah") {
      summary.setengahHari += 1;
      summary.totalHadir += 1;
      totals.setengahHari += 1;
      totals.totalHadir += 1;
    } else if (kind === "kurang") {
      summary.kurangJam += 1;
      totals.kurangJam += 1;
    } else if (kind === "izin") {
      summary.izin += 1;
      totals.izin += 1;
    } else if (kind === "sakit") {
      summary.sakit += 1;
      totals.sakit += 1;
    } else if (kind === "cuti") {
      summary.cuti += 1;
      totals.cuti += 1;
    } else if (kind === "alpa") {
      summary.alpa += 1;
      totals.alpa += 1;
    } else {
      summary.libur += 1;
      totals.libur += 1;
    }

    summary.totalJam += dayItem.durasiJam;
    summary.lemburJam += otHours;
    summary.nominalLembur += otPay;
    summary.nominalPokok += basePay;
    summary.nominalUpah += netPay;

    totals.totalJam += dayItem.durasiJam;
    totals.lemburJam += otHours;
    totals.nominalLembur += otPay;
    totals.nominalPokok += basePay;
    totals.nominalUpah += netPay;

    if (isLate) {
      summary.telatCount += 1;
      summary.telatMenit += lateMin;
      summary.nominalDendaTelat += latePenalty;
      summary.lateDays.push(dayItem);

      totals.telatCount += 1;
      totals.telatMenit += lateMin;
      totals.nominalDendaTelat += latePenalty;
    }
  }

  const employees = Array.from(byEmp.values())
    .map((e) => ({
      ...e,
      totalJam: Math.round(e.totalJam * 10) / 10,
      lemburJam: Math.round(e.lemburJam * 10) / 10,
      days: [...e.days].sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
      lateDays: [...e.lateDays].sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));

  totals.employeeCount = employees.length;
  totals.totalJam = Math.round(totals.totalJam * 10) / 10;
  totals.lemburJam = Math.round(totals.lemburJam * 10) / 10;

  const locAgg = new Map<string, AttendanceLocationSummary>();
  for (const e of employees) {
    let ls = locAgg.get(e.lokasiId);
    if (!ls) {
      ls = {
        lokasiId: e.lokasiId,
        lokasiNama: e.lokasiNama,
        employeeCount: 0,
        totalHadir: 0,
        telatCount: 0,
        nominalDendaTelat: 0,
        nominalUpah: 0,
      };
      locAgg.set(e.lokasiId, ls);
    }
    ls.employeeCount += 1;
    ls.totalHadir += e.totalHadir;
    ls.telatCount += e.telatCount;
    ls.nominalDendaTelat += e.nominalDendaTelat;
    ls.nominalUpah += e.nominalUpah;
  }

  const locations = Array.from(locAgg.values()).sort((a, b) =>
    a.lokasiNama.localeCompare(b.lokasiNama, "id")
  );

  return {
    companyName: data.settings.companyName || "Perusahaan",
    companyCity: data.settings.companyCity || "Bandung",
    preparedBy: preparedBy || "Admin",
    generatedDate: fmtDateId(TODAY_DATE),
    startDate,
    endDate,
    periodLabel:
      startDate === endDate
        ? fmtDateId(startDate)
        : `${fmtDateId(startDate)} s.d. ${fmtDateId(endDate)}`,
    filterLabel,
    totals,
    employees,
    locations,
  };
}

export function generateAttendanceInteractiveHtml(bundle: AttendanceReportBundle): string {
  const dataJson = safeJsonForScript(bundle);
  const title = `Laporan Absensi Interaktif — ${bundle.periodLabel} | ${bundle.companyName}`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escHtml(title)}</title>
<style>
  :root {
    --brand: #0f2942;
    --emerald: #059669;
    --amber: #d97706;
    --rose: #dc2626;
    --sky: #0284c7;
    --ink: #0f172a;
    --muted: #64748b;
    --line: #e2e8f0;
    --bg: #f8fafc;
    --card: #ffffff;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; background: var(--bg); color: var(--ink); line-height: 1.45; }
  .tabular { font-variant-numeric: tabular-nums; }
  .shell { max-width: 1140px; margin: 0 auto; padding: 20px 16px 56px; }
  .hero { background: linear-gradient(135deg, #0f2942 0%, #1b4266 100%); color: #fff; border-radius: 16px; padding: 22px 24px; box-shadow: 0 12px 32px rgba(15,41,66,0.16); }
  .hero-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .kicker { font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; opacity: 0.8; font-weight: 600; }
  .title { font-size: clamp(20px, 3vw, 26px); font-weight: 800; margin: 4px 0; }
  .sub { font-size: 12.5px; opacity: 0.85; }
  .btn-print { background: #fff; color: var(--brand); border: none; padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
  .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-top: 18px; }
  .m-card { background: rgba(255,255,255,0.11); border: 1px solid rgba(255,255,255,0.16); border-radius: 11px; padding: 11px 13px; }
  .m-lbl { font-size: 11px; opacity: 0.8; }
  .m-val { font-size: 19px; font-weight: 800; margin-top: 2px; }
  .m-sub { font-size: 11px; opacity: 0.85; margin-top: 1px; }

  .tabs { display: flex; gap: 6px; overflow-x: auto; padding: 14px 0 8px; }
  .tab { border: 1px solid var(--line); background: var(--card); color: var(--muted); padding: 8px 14px; border-radius: 10px; font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
  .tab.active { background: var(--brand); color: #fff; border-color: var(--brand); }

  .card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; margin-bottom: 14px; }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
  .donut-wrap { display: flex; flex-wrap: wrap; align-items: center; gap: 18px; }
  .legend { flex: 1; min-width: 180px; display: flex; flex-direction: column; gap: 6px; }
  .leg-item { display: flex; justify-content: space-between; align-items: center; font-size: 12px; padding: 5px 8px; border-radius: 8px; background: #f8fafc; }
  .dot { width: 10px; height: 10px; border-radius: 3px; display: inline-block; margin-right: 7px; }
  .bar-track { height: 9px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 999px; }

  .toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; align-items: center; justify-content: space-between; }
  .search { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12.5px; min-width: 210px; flex: 1; max-width: 320px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { padding: 6px 11px; border: 1px solid var(--line); background: #fff; border-radius: 8px; font-size: 11.5px; font-weight: 600; color: var(--muted); cursor: pointer; }
  .chip.active { background: #e8eef5; color: var(--brand); border-color: #93c5fd; }

  .emp-card { border: 1px solid var(--line); border-radius: 12px; margin-bottom: 10px; overflow: hidden; background: #fff; }
  .emp-head { width: 100%; text-align: left; border: none; background: #fff; padding: 13px 15px; cursor: pointer; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
  .emp-head:hover { background: #f8fafc; }
  .emp-name { font-size: 13.5px; font-weight: 700; color: var(--ink); }
  .emp-meta { font-size: 11.5px; color: var(--muted); }
  .emp-stats { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 11.5px; }
  .pill { padding: 3px 8px; border-radius: 6px; font-weight: 600; border: 1px solid var(--line); background: #f8fafc; }
  .pill.ok { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
  .pill.warn { background: #fffbeb; border-color: #fde68a; color: #92400e; }
  .pill.bad { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
  .emp-body { border-top: 1px solid var(--line); padding: 12px 15px; background: #f8fafc; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 7px 9px; border-bottom: 1px solid var(--line); text-align: left; white-space: nowrap; }
  th { font-size: 11px; text-transform: uppercase; color: var(--muted); background: #f1f5f9; font-weight: 700; }
  td.num, th.num { text-align: right; }
  tr.late-row td { background: #fff7ed; }
  .footer { text-align: center; font-size: 11px; color: var(--muted); margin-top: 24px; }
  @media print {
    body { background: #fff; }
    .tabs, .toolbar, .btn-print { display: none !important; }
    .hero { box-shadow: none; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    .panel { display: block !important; page-break-inside: avoid; }
    .emp-body { display: block !important; }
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

let tab = "ringkasan";
let search = "";
let filter = "all";
let sortBy = "penalty";
let expanded = new Set();

function donutSvg(items) {
  const total = items.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 60, cx = 80, cy = 80, circ = 2 * Math.PI * r;
  let off = 0;
  const segs = total > 0 ? items.map(x => {
    const len = (Math.max(0, x.value) / total) * circ;
    const el = \`<circle cx="\${cx}" cy="\${cy}" r="\${r}" fill="none" stroke="\${x.color}" stroke-width="22" stroke-dasharray="\${len} \${Math.max(0, circ-len)}" stroke-dashoffset="\${-off}" transform="rotate(-90 \${cx} \${cy})" />\`;
    off += len;
    return el;
  }).join("") : \`<circle cx="\${cx}" cy="\${cy}" r="\${r}" fill="none" stroke="#e2e8f0" stroke-width="22" />\`;
  return \`<svg viewBox="0 0 160 160" width="160" height="160">\${segs}<text x="80" y="75" text-anchor="middle" font-size="10" fill="#64748b" font-weight="600">Total Catatan</text><text x="80" y="94" text-anchor="middle" font-size="16" fill="#0f172a" font-weight="800" class="tabular">\${total}</text></svg>\`;
}

function render() {
  const t = R.totals;
  const statusItems = [
    { label: "Hadir Penuh", value: t.hadirPenuh, color: "#059669" },
    { label: "Setengah Hari", value: t.setengahHari, color: "#0284c7" },
    { label: "Izin", value: t.izin, color: "#d97706" },
    { label: "Sakit", value: t.sakit, color: "#7c3aed" },
    { label: "Cuti", value: t.cuti, color: "#4f46e5" },
    { label: "Alpa / Kurang Jam", value: t.alpa + t.kurangJam, color: "#dc2626" },
    { label: "Libur", value: t.libur, color: "#94a3b8" },
  ].filter(x => x.value > 0);

  const q = search.trim().toLowerCase();
  const emps = R.employees.filter(e => {
    if (q && !(e.nama.toLowerCase().includes(q) || e.nik.toLowerCase().includes(q) || e.lokasiNama.toLowerCase().includes(q))) return false;
    if (filter === "late") return e.telatCount > 0;
    if (filter === "ot") return e.lemburJam > 0;
    if (filter === "abs") return (e.izin + e.sakit + e.cuti + e.alpa) > 0;
    return true;
  }).sort((a, b) => {
    if (sortBy === "penalty") return b.nominalDendaTelat - a.nominalDendaTelat || b.telatMenit - a.telatMenit;
    if (sortBy === "hadir") return b.totalHadir - a.totalHadir;
    if (sortBy === "pay") return b.nominalUpah - a.nominalUpah;
    return a.nama.localeCompare(b.nama, "id");
  });

  const maxLoc = Math.max(...R.locations.map(l => l.totalHadir), 1);
  const lateEmps = R.employees.filter(e => e.lateDays.length > 0).sort((a, b) => b.nominalDendaTelat - a.nominalDendaTelat);

  document.getElementById("app").innerHTML = \`
    <div class="hero">
      <div class="hero-top">
        <div>
          <div class="kicker">\${esc(R.companyName)} &middot; Laporan Absensi Interaktif</div>
          <h1 class="title">\${esc(R.periodLabel)}</h1>
          <div class="sub">Disusun oleh \${esc(R.preparedBy)} pada \${esc(R.generatedDate)} &middot; \${esc(R.filterLabel)}</div>
        </div>
        <button class="btn-print" onclick="window.print()">Cetak / PDF</button>
      </div>
      <div class="metrics">
        <div class="m-card"><div class="m-lbl">Jumlah Karyawan</div><div class="m-val tabular">\${t.employeeCount}</div><div class="m-sub">\${t.totalRecords} total catatan hari</div></div>
        <div class="m-card"><div class="m-lbl">Total Hadir</div><div class="m-val tabular">\${t.totalHadir} hari</div><div class="m-sub">\${t.totalJam} jam kerja</div></div>
        <div class="m-card"><div class="m-lbl">Total Terlambat</div><div class="m-val tabular">\${t.telatCount} kali</div><div class="m-sub">\${t.telatMenit} menit akumulasi</div></div>
        <div class="m-card"><div class="m-lbl">Potongan Telat</div><div class="m-val tabular">\${fmtRp(t.nominalDendaTelat)}</div><div class="m-sub">Lembur: \${t.lemburJam} jam</div></div>
        <div class="m-card"><div class="m-lbl">Total Upah Bersih</div><div class="m-val tabular">\${fmtRp(t.nominalUpah)}</div><div class="m-sub">Setelah lembur &amp; denda</div></div>
      </div>
    </div>

    <div class="tabs">
      <button class="tab \${tab==="ringkasan"?"active":""}" data-tab="ringkasan">Ringkasan &amp; Grafik</button>
      <button class="tab \${tab==="detail"?"active":""}" data-tab="detail">Detail Per Orang (\${R.employees.length})</button>
      <button class="tab \${tab==="telat"?"active":""}" data-tab="telat">Potongan Terlambat (\${t.telatCount})</button>
    </div>

    <div class="panel" style="display:\${tab==="ringkasan"?"block":"none"}">
      <div class="grid-2">
        <div class="card">
          <h3 style="margin:0 0 4px;font-size:14px">Komposisi Kehadiran</h3>
          <p style="margin:0 0 14px;font-size:12px;color:var(--muted)">Sebaran status harian seluruh karyawan pada periode ini.</p>
          <div class="donut-wrap">
            \${donutSvg(statusItems)}
            <div class="legend">
              \${statusItems.map(i => \`<div class="leg-item"><span><span class="dot" style="background:\${i.color}"></span>\${esc(i.label)}</span><strong class="tabular">\${i.value} hr</strong></div>\`).join("")}
            </div>
          </div>
        </div>
        <div class="card">
          <h3 style="margin:0 0 4px;font-size:14px">Ringkasan per Lokasi / Mitra</h3>
          <p style="margin:0 0 14px;font-size:12px;color:var(--muted)">Jumlah hadir, keterlambatan, dan potongan telat tiap lokasi.</p>
          \${R.locations.map(l => \`
            <div style="margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;gap:8px">
                <strong>\${esc(l.lokasiNama)} <span style="font-weight:400;color:var(--muted)">(\${l.employeeCount} org)</span></strong>
                <span class="tabular">\${l.totalHadir} hr hadir &middot; <span style="color:\${l.nominalDendaTelat>0?"var(--rose)":"var(--muted)"}">Pot. \${fmtRp(l.nominalDendaTelat)}</span></span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:\${Math.max(3, (l.totalHadir/maxLoc)*100)}%;background:#0f2942"></div></div>
            </div>
          \`).join("")}
        </div>
      </div>
    </div>

    <div class="panel" style="display:\${tab==="detail"?"block":"none"}">
      <div class="card">
        <div class="toolbar">
          <input class="search" id="empSearch" value="\${esc(search)}" placeholder="Cari nama, NIK, atau lokasi..." />
          <div class="chips">
            <button class="chip \${filter==="all"?"active":""}" data-f="all">Semua</button>
            <button class="chip \${filter==="late"?"active":""}" data-f="late">Ada Telat</button>
            <button class="chip \${filter==="ot"?"active":""}" data-f="ot">Ada Lembur</button>
            <button class="chip \${filter==="abs"?"active":""}" data-f="abs">Izin/Sakit/Alpa</button>
          </div>
          <div class="chips">
            <button class="chip \${sortBy==="penalty"?"active":""}" data-s="penalty">Potongan</button>
            <button class="chip \${sortBy==="hadir"?"active":""}" data-s="hadir">Hadir</button>
            <button class="chip \${sortBy==="pay"?"active":""}" data-s="pay">Upah</button>
            <button class="chip \${sortBy==="name"?"active":""}" data-s="name">A-Z</button>
          </div>
        </div>
        \${emps.map(e => {
          const isOpen = expanded.has(e.karyawanId);
          return \`
            <div class="emp-card">
              <button class="emp-head" data-exp="\${esc(e.karyawanId)}">
                <div>
                  <div class="emp-name">\${esc(e.nama)}</div>
                  <div class="emp-meta">\${esc(e.nik)} &middot; \${esc(e.jabatan)} &middot; \${esc(e.lokasiNama)}</div>
                </div>
                <div class="emp-stats tabular">
                  <span class="pill ok">Hadir \${e.totalHadir}h</span>
                  \${e.izin ? \`<span class="pill warn">Izin \${e.izin}h</span>\` : ""}
                  \${e.sakit ? \`<span class="pill warn">Sakit \${e.sakit}h</span>\` : ""}
                  \${e.cuti ? \`<span class="pill">Cuti \${e.cuti}h</span>\` : ""}
                  \${e.alpa ? \`<span class="pill bad">Alpa \${e.alpa}h</span>\` : ""}
                  \${e.libur ? \`<span class="pill">Libur \${e.libur}h</span>\` : ""}
                  \${e.telatCount ? \`<span class="pill bad">Telat \${e.telatCount}x (-\${fmtRp(e.nominalDendaTelat)})</span>\` : ""}
                  <span class="pill" style="background:#0f2942;color:#fff;border-color:#0f2942">\${fmtRp(e.nominalUpah)}</span>
                </div>
              </button>
              <div class="emp-body" style="display:\${isOpen?"block":"none"}">
                <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px">
                  Total Jam: <strong class="tabular">\${e.totalJam} j</strong> &middot; Lembur: <strong class="tabular">\${e.lemburJam} j (\${fmtRp(e.nominalLembur)})</strong> &middot; Total Telat: <strong class="tabular">\${e.telatCount}x / \${e.telatMenit} mnt</strong> &middot; Total Potongan Telat: <strong class="tabular" style="color:var(--rose)">\${fmtRp(e.nominalDendaTelat)}</strong>
                </div>
                <table>
                  <thead><tr><th>Tanggal</th><th>Shift</th><th>Status</th><th>Masuk/Pulang</th><th class="num">Jam</th><th class="num">Lembur</th><th class="num">Telat</th><th class="num">Pot. Telat</th><th class="num">Upah Bersih</th><th>Catatan</th></tr></thead>
                  <tbody>
                    \${e.days.map(d => \`
                      <tr class="\${d.isLate?"late-row":""}">
                        <td class="tabular">\${esc(d.tanggalLabel)}</td>
                        <td>\${esc(d.shiftName)}</td>
                        <td><strong>\${esc(d.status)}</strong></td>
                        <td class="tabular">\${esc(d.jamMasuk)}–\${esc(d.jamPulang)}</td>
                        <td class="num tabular">\${d.durasiJam}</td>
                        <td class="num tabular">\${d.overtimeHours ? d.overtimeHours + "j" : "-"}</td>
                        <td class="num tabular">\${d.lateMinutes ? d.lateMinutes + " mnt" : "-"}</td>
                        <td class="num tabular" style="color:\${d.nominalDendaTelat>0?"var(--rose)":"var(--muted)"};font-weight:\${d.nominalDendaTelat>0?"700":"400"}">\${d.nominalDendaTelat ? "-" + fmtRp(d.nominalDendaTelat) : "-"}</td>
                        <td class="num tabular"><strong>\${fmtRp(d.nominalUpah)}</strong></td>
                        <td>\${esc(d.catatan || "-")}</td>
                      </tr>
                    \`).join("")}
                  </tbody>
                </table>
              </div>
            </div>
          \`;
        }).join("") || '<div style="text-align:center;color:var(--muted);padding:20px;font-size:13px">Tidak ada karyawan sesuai filter.</div>'}
      </div>
    </div>

    <div class="panel" style="display:\${tab==="telat"?"block":"none"}">
      <div class="card">
        <h3 style="margin:0 0 4px;font-size:14px">Rincian Keterlambatan &amp; Potongan</h3>
        <p style="margin:0 0 14px;font-size:12px;color:var(--muted)">Daftar lengkap tanggal terlambat, menit keterlambatan, dan potongan upah per karyawan.</p>
        \${lateEmps.length ? lateEmps.map(e => \`
          <div style="border:1px solid #fecaca;background:#fffbfb;border-radius:11px;padding:12px 14px;margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:8px">
              <div><strong>\${esc(e.nama)}</strong> <span style="font-size:11.5px;color:var(--muted)">(\${esc(e.nik)} &middot; \${esc(e.lokasiNama)})</span></div>
              <div class="tabular" style="font-size:12.5px;color:var(--rose);font-weight:700">\${e.telatCount}x telat (\${e.telatMenit} mnt) &middot; Potongan: -\${fmtRp(e.nominalDendaTelat)}</div>
            </div>
            <table>
              <thead><tr><th>Tanggal</th><th>Shift</th><th>Jam Masuk</th><th class="num">Telat (Mnt)</th><th class="num">Potongan</th><th>Catatan</th></tr></thead>
              <tbody>
                \${e.lateDays.map(d => \`
                  <tr>
                    <td class="tabular">\${esc(d.tanggalLabel)}</td>
                    <td>\${esc(d.shiftName)}</td>
                    <td class="tabular">\${esc(d.jamMasuk)}</td>
                    <td class="num tabular">\${d.lateMinutes} mnt</td>
                    <td class="num tabular" style="color:var(--rose);font-weight:700">\${d.nominalDendaTelat ? "-" + fmtRp(d.nominalDendaTelat) : "Rp 0"}</td>
                    <td>\${esc(d.catatan || "-")}</td>
                  </tr>
                \`).join("")}
              </tbody>
            </table>
          </div>
        \`).join("") : '<div style="text-align:center;color:var(--emerald);padding:20px;font-size:13px;font-weight:600">Tidak ada keterlambatan maupun potongan telat pada periode ini.</div>'}
      </div>
    </div>

    <div class="footer">\${esc(R.companyName)} &middot; Laporan Absensi Interaktif Offline &middot; Dihasilkan \${esc(R.generatedDate)}</div>
  \`;

  document.querySelectorAll("[data-tab]").forEach(el => el.onclick = () => { tab = el.dataset.tab; render(); });
  document.querySelectorAll("[data-f]").forEach(el => el.onclick = () => { filter = el.dataset.f; render(); });
  document.querySelectorAll("[data-s]").forEach(el => el.onclick = () => { sortBy = el.dataset.s; render(); });
  document.querySelectorAll("[data-exp]").forEach(el => el.onclick = () => {
    const id = el.dataset.exp;
    if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
    render();
  });
  const inp = document.getElementById("empSearch");
  if (inp) {
    inp.oninput = (ev) => {
      search = ev.target.value;
      const pos = ev.target.selectionStart;
      render();
      const next = document.getElementById("empSearch");
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
    };
  }
}
render();
</script>
</body>
</html>`;
}

export function triggerAttendanceInteractiveHtmlDownload(bundle: AttendanceReportBundle): string {
  const html = generateAttendanceInteractiveHtml(bundle);
  const filename = `laporan_absensi_interaktif_${bundle.startDate}_sd_${bundle.endDate}.html`;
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

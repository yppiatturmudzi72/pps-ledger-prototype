"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Phone,
  Settings2,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, fmtDateId } from "@/lib/seed";
import {
  parseTimeToMinutes,
  resolveEmployeeShiftForDate,
  resolveEmployeeWorkRule,
} from "@/lib/workRules";
import type { Employee, LocationItem } from "@/lib/types";

interface AttendanceReminderCardProps {
  employees: Employee[];
  locations: LocationItem[];
  showLocationFilter?: boolean;
  canConfigure?: boolean;
}

interface OverdueEntry {
  emp: Employee;
  locNama: string;
  locKode: string;
  shiftKode: string;
  shiftNama: string;
  jamMasuk: string;
  graceMinutes: number;
  deadlineMinutes: number;
  deadlineLabel: string;
  overdueMinutes: number;
  sourceNote: string;
}

function formatMinutesHHMM(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatOverdueDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} mnt`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
}

function copyTextFallback(text: string): boolean {
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function AttendanceReminderCard({
  employees,
  locations,
  showLocationFilter = true,
  canConfigure = false,
}: AttendanceReminderCardProps) {
  const { data, navigateTo, updateSettings, showToast } = useApp();

  // Client-only clock to avoid SSR/static export hydration mismatches
  const [nowDate, setNowDate] = useState<Date | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [showList, setShowList] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selectedLocFilter, setSelectedLocFilter] = useState<string>("");

  const savedMode = data.settings.attendanceReminderMode || "shift";
  const savedTime = data.settings.attendanceReminderTime || "08:30";
  const savedBuffer = Math.max(0, data.settings.attendanceReminderBufferMinutes ?? 0);

  const [draftMode, setDraftMode] = useState<"shift" | "custom">(savedMode);
  const [draftTime, setDraftTime] = useState<string>(savedTime);
  const [draftBuffer, setDraftBuffer] = useState<string>(String(savedBuffer));

  useEffect(() => {
    setNowDate(new Date());
    const id = window.setInterval(() => setNowDate(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setDraftMode(savedMode);
    setDraftTime(savedTime);
    setDraftBuffer(String(savedBuffer));
  }, [savedMode, savedTime, savedBuffer]);

  const locMap = useMemo(() => {
    return new Map(locations.map((l) => [l.id, l]));
  }, [locations]);

  const evaluation = useMemo(() => {
    if (!nowDate) {
      return {
        overdue: [] as OverdueEntry[],
        upcomingCount: 0,
        leaveExcusedCount: 0,
        nowLabel: "--:--",
      };
    }

    const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
    const nowLabel = formatMinutesHHMM(nowMinutes);

    const todayAttSet = new Set(
      data.attendance.filter((a) => a.tanggal === TODAY_DATE).map((a) => a.karyawanId)
    );

    const activeLeavesToday = (data.leaveRequests || []).filter(
      (r) =>
        r.status === "Disetujui" &&
        r.tanggalMulai <= TODAY_DATE &&
        r.tanggalSelesai >= TODAY_DATE
    );

    const fullLeaveSet = new Set(
      activeLeavesToday
        .filter((r) => ["Izin (Full)", "Sakit", "Cuti"].includes(r.jenis))
        .map((r) => r.karyawanId)
    );

    const latePermitMap = new Map<string, string>();
    activeLeavesToday
      .filter((r) => r.jenis === "Izin Terlambat" && r.jamDatang)
      .forEach((r) => {
        if (r.jamDatang) latePermitMap.set(r.karyawanId, r.jamDatang);
      });

    const customDeadlineMin =
      savedMode === "custom" ? parseTimeToMinutes(savedTime) : null;

    const overdue: OverdueEntry[] = [];
    let upcomingCount = 0;
    let leaveExcusedCount = 0;

    employees.forEach((emp) => {
      if (emp.status !== "Aktif") return;
      if (todayAttSet.has(emp.id)) return;

      const shiftInfo = resolveEmployeeShiftForDate(data, emp, TODAY_DATE);
      if (shiftInfo.isOff) return;

      if (fullLeaveSet.has(emp.id)) {
        leaveExcusedCount += 1;
        return;
      }

      const loc = locMap.get(emp.lokasiId);
      const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
      const shiftStartMin =
        parseTimeToMinutes(shiftInfo.shift.jamMasuk) ??
        parseTimeToMinutes(loc?.jamMasuk) ??
        480;
      const graceMin = Math.max(0, rule.graceMinutes ?? loc?.graceMinutes ?? 0);

      let deadlineMinutes =
        customDeadlineMin !== null
          ? customDeadlineMin
          : shiftStartMin + graceMin + savedBuffer;
      let sourceNote =
        customDeadlineMin !== null
          ? `Batas kustom ${savedTime}`
          : graceMin > 0 || savedBuffer > 0
            ? `Shift ${shiftInfo.shift.jamMasuk} + ${graceMin + savedBuffer} mnt`
            : `Shift ${shiftInfo.shift.jamMasuk}`;

      const approvedLateTime = latePermitMap.get(emp.id);
      if (approvedLateTime) {
        const permitMin = parseTimeToMinutes(approvedLateTime);
        if (permitMin !== null && permitMin > deadlineMinutes) {
          deadlineMinutes = permitMin;
          sourceNote = `Izin telat s/d ${approvedLateTime}`;
        }
      }

      if (deadlineMinutes < 1440 && nowMinutes >= deadlineMinutes) {
        overdue.push({
          emp,
          locNama: loc?.nama || "-",
          locKode: loc?.kode || "-",
          shiftKode: shiftInfo.shift.kode,
          shiftNama: shiftInfo.shift.nama,
          jamMasuk: shiftInfo.shift.jamMasuk,
          graceMinutes: graceMin,
          deadlineMinutes,
          deadlineLabel: formatMinutesHHMM(deadlineMinutes),
          overdueMinutes: nowMinutes - deadlineMinutes,
          sourceNote,
        });
      } else {
        upcomingCount += 1;
      }
    });

    overdue.sort(
      (a, b) =>
        b.overdueMinutes - a.overdueMinutes ||
        a.locNama.localeCompare(b.locNama) ||
        a.emp.nama.localeCompare(b.emp.nama)
    );

    return { overdue, upcomingCount, leaveExcusedCount, nowLabel };
  }, [nowDate, employees, data, locMap, savedMode, savedTime, savedBuffer]);

  // Reset sub-location filter if it no longer has overdue entries
  const overdueByLoc = useMemo(() => {
    const map = new Map<string, { id: string; nama: string; count: number }>();
    evaluation.overdue.forEach((row) => {
      const existing = map.get(row.emp.lokasiId);
      if (existing) existing.count += 1;
      else map.set(row.emp.lokasiId, { id: row.emp.lokasiId, nama: row.locNama, count: 1 });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.nama.localeCompare(b.nama));
  }, [evaluation.overdue]);

  const effectiveLocFilter =
    selectedLocFilter && overdueByLoc.some((l) => l.id === selectedLocFilter)
      ? selectedLocFilter
      : "";

  const filteredRows = useMemo(() => {
    if (!effectiveLocFilter) return evaluation.overdue;
    return evaluation.overdue.filter((r) => r.emp.lokasiId === effectiveLocFilter);
  }, [evaluation.overdue, effectiveLocFilter]);

  const showAllLocCols = showLocationFilter && overdueByLoc.length > 1 && !effectiveLocFilter;
  const visibleRows = expanded ? filteredRows : filteredRows.slice(0, 6);
  const hiddenCount = Math.max(0, filteredRows.length - visibleRows.length);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftMode === "custom") {
      if (parseTimeToMinutes(draftTime) === null) {
        showToast("Format jam batas harus HH:MM (contoh 08:30).");
        return;
      }
      updateSettings({
        attendanceReminderMode: "custom",
        attendanceReminderTime: draftTime,
      });
    } else {
      const parsedBuf = Math.max(0, Math.min(240, Math.round(Number(draftBuffer) || 0)));
      updateSettings({
        attendanceReminderMode: "shift",
        attendanceReminderBufferMinutes: parsedBuf,
      });
    }
    setShowConfig(false);
  };

  const handleCopyReminder = async () => {
    if (filteredRows.length === 0) return;
    const header = `Pengingat Belum Absen — ${fmtDateId(TODAY_DATE)} (Pukul ${evaluation.nowLabel} WIB)\nTotal: ${filteredRows.length} karyawan melewati batas waktu\n`;
    const lines = filteredRows.map(
      (r, idx) =>
        `${idx + 1}. ${r.emp.nama} (${r.locNama}) — ${r.shiftKode} ${r.jamMasuk}, batas ${r.deadlineLabel} (lewat ${formatOverdueDuration(r.overdueMinutes)})`
    );
    const fullText = `${header}\n${lines.join("\n")}`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(fullText);
        showToast(`${filteredRows.length} nama karyawan belum absen disalin.`);
        return;
      }
    } catch {
      // fall through to textarea fallback
    }
    if (copyTextFallback(fullText)) {
      showToast(`${filteredRows.length} nama karyawan belum absen disalin.`);
    } else {
      showToast("Gagal menyalin daftar. Silakan coba lagi.");
    }
  };

  const ruleSummary =
    savedMode === "custom"
      ? `Batas kustom pukul ${savedTime} WIB`
      : savedBuffer > 0
        ? `Jam shift + toleransi + ${savedBuffer} mnt`
        : "Jam shift + toleransi lokasi";

  if (!nowDate) {
    return null;
  }

  const configPanel = showConfig && canConfigure && (
    <form
      onSubmit={handleSaveConfig}
      className="compact-controls px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-b last:border-b-0 border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-3 text-[13px]"
    >
      <div className="flex flex-col sm:flex-row sm:items-end gap-3 flex-1 min-w-0">
        <div className="w-full sm:w-auto min-w-0">
          <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
            Aturan Batas Waktu
          </label>
          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto h-[var(--field-h)] rounded-md border border-slate-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setDraftMode("shift")}
              className={`h-full px-2 sm:px-3 text-[11px] sm:text-xs font-medium cursor-pointer transition flex items-center justify-center whitespace-nowrap ${
                draftMode === "shift"
                  ? "bg-brand text-white"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              Ikuti Shift &amp; Toleransi
            </button>
            <button
              type="button"
              onClick={() => setDraftMode("custom")}
              className={`h-full px-2 sm:px-3 text-[11px] sm:text-xs font-medium cursor-pointer transition flex items-center justify-center whitespace-nowrap border-l border-slate-300 ${
                draftMode === "custom"
                  ? "bg-brand text-white"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              Jam Batas Kustom
            </button>
          </div>
        </div>

        {draftMode === "shift" ? (
          <div className="w-full sm:w-48 shrink-0">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5 whitespace-nowrap">
              Tambahan Waktu (Menit)
            </label>
            <input
              type="number"
              min={0}
              max={240}
              value={draftBuffer}
              onChange={(e) => setDraftBuffer(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white tabular focus:outline-none focus:border-brand"
            />
          </div>
        ) : (
          <div className="w-full sm:w-48 shrink-0">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5 whitespace-nowrap">
              Jam Batas Harian (WIB)
            </label>
            <input
              type="time"
              value={draftTime}
              onChange={(e) => setDraftTime(e.target.value)}
              required
              className="w-full rounded-md border border-slate-300 bg-white tabular focus:outline-none focus:border-brand"
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0 pt-0.5 sm:pt-0">
        <button
          type="button"
          onClick={() => {
            setDraftMode(savedMode);
            setDraftTime(savedTime);
            setDraftBuffer(String(savedBuffer));
            setShowConfig(false);
          }}
          className="btn-field px-3.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
        >
          Batal
        </button>
        <button
          type="submit"
          className="btn-field px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
        >
          Simpan Batas
        </button>
      </div>
    </form>
  );

  // State tenang saat tidak ada yang melewati batas waktu
  if (evaluation.overdue.length === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-slate-900 leading-snug">
                Tidak ada karyawan yang terlambat absen
              </div>
              <div className="text-xs text-slate-500 tabular mt-0.5">
                Pukul {evaluation.nowLabel} WIB &middot; {ruleSummary}
                {evaluation.upcomingCount > 0
                  ? ` · ${evaluation.upcomingCount} org shift berikutnya (belum lewat batas)`
                  : ""}
                {evaluation.leaveExcusedCount > 0
                  ? ` · ${evaluation.leaveExcusedCount} izin/sakit/cuti disetujui`
                  : ""}
              </div>
            </div>
          </div>

          {canConfigure && (
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 w-full sm:w-auto h-9 px-3 rounded-md border text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap transition ${
                showConfig
                  ? "border-brand bg-brand text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:border-brand hover:text-brand"
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              Atur Batas
            </button>
          )}
        </div>
        {configPanel}
      </section>
    );
  }

  return (
    <section className="bg-white border border-red-200 rounded-lg overflow-hidden">
      {/* Header Pengingat */}
      <div className={`px-4 sm:px-5 py-3 bg-red-50/60 ${showList || showConfig ? "border-b border-red-100" : ""} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}>
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-red-100 border border-red-200 text-red-700 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-[14px] text-slate-900 tracking-tight">
                Pengingat Belum Absen
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-red-600 text-white text-xs font-bold tabular">
                {evaluation.overdue.length} orang
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5 tabular">
              Pukul {evaluation.nowLabel} WIB &middot; {ruleSummary}
              {evaluation.upcomingCount > 0
                ? ` · ${evaluation.upcomingCount} shift berikutnya belum lewat batas`
                : ""}
            </p>
          </div>
        </div>

        <div className={`grid ${canConfigure ? "grid-cols-2" : "grid-cols-1"} sm:flex items-center gap-2 w-full sm:w-auto shrink-0`}>
          {canConfigure && (
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap transition ${
                showConfig
                  ? "border-brand bg-brand text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:border-brand hover:text-brand"
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              Atur Batas
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowList((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap transition ${
              showList
                ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                : "border-brand bg-brand text-white hover:bg-brand-hover"
            }`}
          >
            {showList ? (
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

      {configPanel}

      {showList && (
        <>
          {/* Bar Filter Lokasi & Salin Daftar */}
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2">
            {showLocationFilter && overdueByLoc.length > 1 ? (
              <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mr-1 shrink-0">
                  Unit:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedLocFilter("")}
                  className={`px-2.5 py-1 rounded-md border text-xs font-medium shrink-0 cursor-pointer tabular ${
                    !effectiveLocFilter
                      ? "bg-brand text-white border-brand"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Semua ({evaluation.overdue.length})
                </button>
                {overdueByLoc.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setSelectedLocFilter((prev) => (prev === l.id ? "" : l.id))}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium shrink-0 cursor-pointer tabular ${
                      effectiveLocFilter === l.id
                        ? "bg-brand text-white border-brand"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {l.nama} ({l.count})
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-500 tabular">
                {filteredRows.length} karyawan melewati batas absen hari ini
              </span>
            )}
            <button
              type="button"
              onClick={handleCopyReminder}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              Salin Daftar
            </button>
          </div>

      {/* Tampilan Mobile: Kartu Ringkas */}
      <div className="md:hidden divide-y divide-slate-100">
        {visibleRows.map((row) => (
          <div key={row.emp.id} className="px-4 py-3 space-y-2 text-[13px]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 truncate">{row.emp.nama}</div>
                <div className="text-xs text-slate-500 tabular truncate">
                  {showAllLocCols ? `${row.locNama} · ` : ""}
                  {row.shiftKode} ({row.jamMasuk}) &middot; Batas {row.deadlineLabel}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold tabular shrink-0">
                <Clock className="w-3 h-3" />+{formatOverdueDuration(row.overdueMinutes)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              {row.emp.noHp && row.emp.noHp !== "-" ? (
                <a
                  href={`tel:${row.emp.noHp}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-brand tabular"
                >
                  <Phone className="w-3 h-3" />
                  {row.emp.noHp}
                </a>
              ) : (
                <span className="text-xs text-slate-400">No. HP belum diisi</span>
              )}
              <button
                type="button"
                onClick={() =>
                  navigateTo({
                    page: "absensi",
                    subTab: "input",
                    date: TODAY_DATE,
                    lokasiId: row.emp.lokasiId,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
              >
                Input Absen <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Tampilan Desktop: Tabel Ledger */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <th className="py-2.5 px-4">Karyawan</th>
              {showAllLocCols && <th className="py-2.5 px-3">Lokasi / Unit</th>}
              <th className="py-2.5 px-3">Shift</th>
              <th className="py-2.5 px-3">Batas Absen</th>
              <th className="py-2.5 px-3">Lewat Batas</th>
              <th className="py-2.5 px-3">Kontak</th>
              <th className="py-2.5 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleRows.map((row) => (
              <tr key={row.emp.id} className="hover:bg-slate-50/70 transition">
                <td className="py-2.5 px-4">
                  <div className="font-semibold text-slate-900">{row.emp.nama}</div>
                  <div className="text-[11px] text-slate-500 tabular">{row.emp.nik}</div>
                </td>
                {showAllLocCols && (
                  <td className="py-2.5 px-3">
                    <div className="text-slate-800 font-medium">{row.locNama}</div>
                    <div className="text-[11px] text-slate-400 tabular">{row.locKode}</div>
                  </td>
                )}
                <td className="py-2.5 px-3 tabular">
                  <div className="text-slate-800 font-medium">{row.shiftKode}</div>
                  <div className="text-[11px] text-slate-500">Masuk {row.jamMasuk}</div>
                </td>
                <td className="py-2.5 px-3 tabular">
                  <div className="font-semibold text-slate-900">{row.deadlineLabel} WIB</div>
                  <div className="text-[11px] text-slate-500">{row.sourceNote}</div>
                </td>
                <td className="py-2.5 px-3 tabular">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                    <Clock className="w-3 h-3" />+{formatOverdueDuration(row.overdueMinutes)}
                  </span>
                </td>
                <td className="py-2.5 px-3 tabular">
                  {row.emp.noHp && row.emp.noHp !== "-" ? (
                    <a
                      href={`tel:${row.emp.noHp}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-brand"
                    >
                      <Phone className="w-3 h-3 text-slate-400" />
                      {row.emp.noHp}
                    </a>
                  ) : (
                    <span className="text-xs text-slate-400">-</span>
                  )}
                </td>
                <td className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      navigateTo({
                        page: "absensi",
                        subTab: "input",
                        date: TODAY_DATE,
                        lokasiId: row.emp.lokasiId,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-brand hover:border-brand hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Input Absen <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

          {/* Expand / Collapse Footer */}
          {filteredRows.length > 6 && (
            <div className="px-4 sm:px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 tabular">
                Menampilkan {visibleRows.length} dari {filteredRows.length} karyawan belum absen
              </span>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 font-semibold text-brand hover:underline cursor-pointer"
              >
                {expanded ? (
                  <>
                    Ringkas <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Tampilkan semua (+{hiddenCount}) <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

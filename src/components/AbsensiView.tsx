"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Check,
  Download,
  FileText,
  Lock,
  X,
  Camera,
  CalendarPlus,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Copy,
  CalendarClock,
  ArrowRight,
  Search,
  Sparkles,
  History,
  Unlock,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, TODAY_DATE, addDaysIso, fmtDateId, fmtMonthId, fmtRp, getWeekMondayIso } from "@/lib/seed";
import { downloadExcel } from "@/lib/excel";
import type { AttendanceRecord, WorkRule } from "@/lib/types";
import {
  calcLatePenalty,
  calcManualStatusWage,
  getShiftsForLocation,
  resolveEmployeeShiftForDate,
  resolveEmployeeWorkRule,
} from "@/lib/workRules";
import { AttendancePhotoModal, StatusBadge } from "./ui";
import { NumericInput } from "./NumericInput";
import { getLeaveProgress } from "./EmployeeLeavePanel";
import { ShiftManagementPanel } from "./ShiftManagementPanel";
import { DateRangePicker, SingleDatePicker } from "./DateRangePicker";
import { AttendanceReportModal } from "./AttendanceReportModal";

const DAY_SHORT_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function getRuleStatusOptions(rule: WorkRule, currentStatus?: string): string[] {
  const base =
    rule.wageMode === "block"
      ? ["Penuh", "Setengah Hari", "Kurang Jam", "Masuk", "Libur", "Izin", "Sakit", "Cuti", "Alpa"]
      : [
          ...Array.from({ length: Math.max(1, rule.standardHours) }, (_, i) => String(rule.standardHours - i)),
          "Masuk",
          "Libur",
          "Izin",
          "Sakit",
          "Cuti",
          "Alpa",
        ];
  if (currentStatus && !base.includes(currentStatus)) {
    return [currentStatus, ...base];
  }
  return base;
}

function formatStatusOptionLabel(rule: WorkRule, opt: string): string {
  if (opt === "Penuh") return `Penuh (≥${rule.fullDayMinHours}j · ${fmtRp(rule.dailyRate)})`;
  if (opt === "Setengah Hari")
    return `Setengah Hari (${rule.halfDayMinHours}–${rule.fullDayMinHours - 1}j · ${fmtRp(Math.round(rule.dailyRate * 0.5))})`;
  if (opt === "Kurang Jam") return `Kurang Jam (<${rule.halfDayMinHours}j · Rp 0)`;
  if (Number.isInteger(Number(opt))) {
    const w = calcManualStatusWage(rule, opt).nominalPokok;
    return `${opt} Jam (${fmtRp(w)})`;
  }
  return `${opt} (Rp 0)`;
}

export function AbsensiView({
  initialTab,
  initialDate,
  initialLokasi,
}: {
  initialTab?: string;
  initialDate?: string;
  initialLokasi?: string;
}) {
  const {
    data,
    saveBatchAttendance,
    unlockAttendanceOverride,
    setShiftAssignment,
    copyWeekShiftSchedule,
    approveCorrection,
    rejectCorrection,
    processLeaveRequest,
    approveLeaveRequest,
    rejectLeaveRequest,
    showToast,
  } = useApp();
  const session = data.session!;
  const isKorlap = session.role === "korlap";
  const locked = data.settings.payrollLocked;
  const readOnly = locked || session.role === "finance";

  const scopedLocs = isKorlap ? data.locations.filter((l) => l.id === session.lokasiId) : data.locations;
  const [subTab, setSubTab] = useState<"input" | "jadwal" | "koreksi" | "laporan">(
    initialTab === "koreksi" || initialTab === "laporan" || initialTab === "jadwal" || initialTab === "shift"
      ? initialTab === "shift"
        ? "jadwal"
        : initialTab
      : "input"
  );
  const [shiftSubView, setShiftSubView] = useState<"roster" | "master">(
    initialTab === "shift" ? "master" : "roster"
  );
  const [dStr, setDStr] = useState(initialDate || TODAY_DATE);
  const [locId, setLocId] = useState(isKorlap ? session.lokasiId || "loc-1" : initialLokasi || scopedLocs[0]?.id || "loc-1");
  const [rosterMonday, setRosterMonday] = useState(() => getWeekMondayIso(TODAY_DATE));
  const [expandedRosterIds, setExpandedRosterIds] = useState<string[]>([]);

  // Local draft map for batch attendance
  const [draft, setDraft] = useState<
    Record<string, { status: string; catatan: string; shiftId: string; lateMinutes: string }>
  >({});
  const [selectedInputIds, setSelectedInputIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<string>("Penuh");
  const [bulkLate, setBulkLate] = useState<string>("");
  const [bulkNote, setBulkNote] = useState<string>("");
  const [rejectCorId, setRejectCorId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectLeaveId, setRejectLeaveId] = useState<string | null>(null);
  const [rejectLeaveReason, setRejectLeaveReason] = useState("");
  const [photoView, setPhotoView] = useState<{ rec: AttendanceRecord; empName: string } | null>(null);

  // Riwayat & Laporan state
  const [lapPreset, setLapPreset] = useState<"hari_ini" | "minggu_ini" | "bulan_ini" | "custom">("bulan_ini");
  const [lapDari, setLapDari] = useState(`${CURRENT_PERIOD}-01`);
  const [lapSampai, setLapSampai] = useState(TODAY_DATE);
  const [lapLokasi, setLapLokasi] = useState(isKorlap ? session.lokasiId || "loc-1" : "");
  const [lapStatusFilter, setLapStatusFilter] = useState<
    "all" | "hadir" | "telat" | "lembur" | "izin_sakit" | "libur"
  >("all");
  const [lapSearch, setLapSearch] = useState("");
  const [lapMenuOpen, setLapMenuOpen] = useState(false);
  const [lapReportOpen, setLapReportOpen] = useState(false);
  const [lapReportMode, setLapReportMode] = useState<"interactive" | "pdf">("interactive");
  const [lapDlState, setLapDlState] = useState<"idle" | "downloading" | "done">("idle");
  const lapTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      lapTimersRef.current.forEach((id) => window.clearTimeout(id));
      lapTimersRef.current = [];
    };
  }, []);

  const triggerLapReportDownload = () => {
    if (lapDlState !== "idle") return;
    lapTimersRef.current.forEach((id) => window.clearTimeout(id));
    lapTimersRef.current = [];
    setLapDlState("downloading");
    const t1 = window.setTimeout(() => {
      setLapDlState("done");
      const t2 = window.setTimeout(() => {
        setLapMenuOpen(true);
        setLapDlState("idle");
      }, 550);
      lapTimersRef.current.push(t2);
    }, 850);
    lapTimersRef.current.push(t1);
  };

  useEffect(() => {
    if (initialTab === "shift") {
      setSubTab("jadwal");
      setShiftSubView("master");
    } else if (initialTab === "input" || initialTab === "jadwal" || initialTab === "koreksi" || initialTab === "laporan") {
      setSubTab(initialTab);
      if (initialTab === "jadwal") setShiftSubView("roster");
    }
  }, [initialTab]);
  useEffect(() => {
    if (initialDate) setDStr(initialDate);
  }, [initialDate]);
  useEffect(() => {
    if (initialLokasi && !isKorlap) setLocId(initialLokasi);
  }, [initialLokasi, isKorlap]);

  const activeEmps = data.employees.filter((e) => e.lokasiId === locId && e.status === "Aktif");

  // Sync draft when date/loc/attendance/roster changes
  useEffect(() => {
    const next: Record<string, { status: string; catatan: string; shiftId: string; lateMinutes: string }> = {};
    activeEmps.forEach((e) => {
      const rec = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === dStr);
      const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
      const shiftInfo = resolveEmployeeShiftForDate(data, e, dStr);
      const defaultStatus = shiftInfo.isOff
        ? "Libur"
        : rule.wageMode === "block"
        ? "Penuh"
        : String(rule.standardHours);
      next[e.id] = {
        status: rec ? rec.status : defaultStatus,
        catatan: rec ? rec.catatan : "",
        shiftId: rec?.shiftId || (shiftInfo.isOff ? "LIBUR" : shiftInfo.shift.id),
        lateMinutes: rec?.lateMinutes ? String(rec.lateMinutes) : "",
      };
    });
    setDraft(next);
    setSelectedInputIds([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dStr, locId, data.attendance.length, data.shiftSchedules.length]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(rosterMonday, i)),
    [rosterMonday]
  );

  const pendingCorList = data.corrections.filter((c) => !isKorlap || c.lokasiId === session.lokasiId);
  const pendingCorCount = pendingCorList.filter((c) => c.status === "Menunggu").length;
  const scopedLeaveList = (data.leaveRequests || []).filter((r) => !isKorlap || r.lokasiId === session.lokasiId);
  const pendingLeaveCount = scopedLeaveList.filter((r) => r.status === "Menunggu" || r.status === "Diproses").length;
  const totalReviewBadge = pendingCorCount + pendingLeaveCount;

  const setAllFull = () => {
    const next: Record<string, { status: string; catatan: string; shiftId: string; lateMinutes: string }> = {};
    activeEmps.forEach((e) => {
      const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
      const prev = draft[e.id];
      const shiftInfo = resolveEmployeeShiftForDate(data, e, dStr);
      next[e.id] = {
        status: rule.wageMode === "block" ? "Penuh" : String(rule.standardHours),
        catatan: prev?.catatan || "",
        shiftId: prev?.shiftId || shiftInfo.shift.id,
        lateMinutes: prev?.lateMinutes || "",
      };
    });
    setDraft(next);
    showToast("Semua baris diset ke Hadir Penuh sesuai skema kerja masing-masing. Klik Simpan Absensi.");
  };

  const setAllLibur = () => {
    const next: Record<string, { status: string; catatan: string; shiftId: string; lateMinutes: string }> = {};
    activeEmps.forEach((e) => {
      const prev = draft[e.id];
      next[e.id] = {
        status: "Libur",
        catatan: prev?.catatan || "",
        shiftId: prev?.shiftId || "LIBUR",
        lateMinutes: "",
      };
    });
    setDraft(next);
    showToast("Semua baris diset ke Libur. Klik Simpan Absensi.");
  };

  const toggleInputOne = (empId: string) => {
    setSelectedInputIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const applyBulkToSelected = () => {
    if (selectedInputIds.length === 0) return;
    const isNonWork = ["Libur", "Izin", "Sakit", "Cuti", "Alpa"].includes(bulkStatus);
    const idSet = new Set(selectedInputIds);
    setDraft((prev) => {
      const next = { ...prev };
      activeEmps.forEach((e) => {
        if (!idSet.has(e.id)) return;
        const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
        const shiftInfo = resolveEmployeeShiftForDate(data, e, dStr);
        const cur = next[e.id] || {
          status: rule.wageMode === "block" ? "Penuh" : String(rule.standardHours),
          catatan: "",
          shiftId: shiftInfo.shift.id,
          lateMinutes: "",
        };
        let resolvedStatus = bulkStatus;
        if (bulkStatus === "Penuh" && rule.wageMode !== "block") {
          resolvedStatus = String(rule.standardHours);
        } else if (bulkStatus === "Setengah Hari" && rule.wageMode !== "block") {
          resolvedStatus = String(Math.max(1, Math.round(rule.standardHours / 2)));
        }
        next[e.id] = {
          ...cur,
          status: resolvedStatus,
          shiftId: bulkStatus === "Libur" ? "LIBUR" : cur.shiftId || shiftInfo.shift.id,
          lateMinutes: isNonWork ? "" : bulkLate !== "" ? bulkLate : cur.lateMinutes,
          catatan: bulkNote.trim() ? bulkNote.trim() : cur.catatan,
        };
      });
      return next;
    });
    const labelMap: Record<string, string> = {
      Penuh: "Hadir Penuh",
      "Setengah Hari": "Setengah Hari",
    };
    showToast(
      `${selectedInputIds.length} karyawan diset ke ${labelMap[bulkStatus] || bulkStatus}. Klik Simpan Absensi untuk menyimpan.`
    );
    setBulkLate("");
    setBulkNote("");
  };

  const handleSaveBatch = () => {
    const entries = activeEmps.map((e) => {
      const cur = draft[e.id];
      const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
      return {
        karyawanId: e.id,
        status: cur?.status || (rule.wageMode === "block" ? "Penuh" : String(rule.standardHours)),
        catatan: cur?.catatan || "",
        shiftId: cur?.shiftId,
        lateMinutes: Number(cur?.lateMinutes || 0) || 0,
      };
    });
    saveBatchAttendance(dStr, locId, entries);
  };

  // Riwayat & Laporan filtering (terbaru di atas)
  let lapStart = `${CURRENT_PERIOD}-01`;
  let lapEnd = TODAY_DATE;
  if (lapPreset === "hari_ini") {
    lapStart = TODAY_DATE;
    lapEnd = TODAY_DATE;
  } else if (lapPreset === "minggu_ini") {
    // Benar-benar 7 hari terakhir (hari ini dan 6 hari sebelumnya)
    lapStart = addDaysIso(TODAY_DATE, -6);
    lapEnd = TODAY_DATE;
  } else if (lapPreset === "custom") {
    lapStart = lapDari <= lapSampai ? lapDari : lapSampai;
    lapEnd = lapDari <= lapSampai ? lapSampai : lapDari;
  }

  const lapBaseRows = useMemo(() => {
    const empMap = new Map(data.employees.map((e) => [e.id, e]));
    return data.attendance
      .filter((a) => {
        if (a.tanggal < lapStart || a.tanggal > lapEnd) return false;
        if (isKorlap && a.lokasiId !== session.lokasiId) return false;
        if (lapLokasi && a.lokasiId !== lapLokasi) return false;
        if (lapSearch) {
          const emp = empMap.get(a.karyawanId);
          const q = lapSearch.toLowerCase();
          if (!emp || !(emp.nama.toLowerCase().includes(q) || emp.nik.includes(q))) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmpDate = b.tanggal.localeCompare(a.tanggal);
        if (cmpDate !== 0) return cmpDate;
        const nA = empMap.get(a.karyawanId)?.nama || "";
        const nB = empMap.get(b.karyawanId)?.nama || "";
        return nA.localeCompare(nB, "id");
      });
  }, [data.attendance, data.employees, lapStart, lapEnd, isKorlap, session.lokasiId, lapLokasi, lapSearch]);

  const isHadirRec = (r: AttendanceRecord) =>
    r.durasiJam > 0 || ["Penuh", "Setengah Hari", "Masuk"].includes(r.status);
  const isTelatRec = (r: AttendanceRecord) =>
    (r.lateMinutes || 0) > 0 || r.catatan.toLowerCase().includes("terlambat");
  const isLemburRec = (r: AttendanceRecord) => (r.overtimeHours || 0) > 0;
  const isIzinSakitRec = (r: AttendanceRecord) =>
    ["Izin", "Sakit", "Cuti", "Alpa"].includes(r.status);

  const lapRows = useMemo(() => {
    if (lapStatusFilter === "all") return lapBaseRows;
    if (lapStatusFilter === "hadir") return lapBaseRows.filter(isHadirRec);
    if (lapStatusFilter === "telat") return lapBaseRows.filter(isTelatRec);
    if (lapStatusFilter === "lembur") return lapBaseRows.filter(isLemburRec);
    if (lapStatusFilter === "izin_sakit") return lapBaseRows.filter(isIzinSakitRec);
    if (lapStatusFilter === "libur") return lapBaseRows.filter((r) => r.status === "Libur");
    return lapBaseRows;
  }, [lapBaseRows, lapStatusFilter]);

  const lapSummary = useMemo(() => {
    return {
      hadir: lapBaseRows.filter(isHadirRec).length,
      telat: lapBaseRows.filter(isTelatRec).length,
      lemburJam: lapBaseRows.reduce((s, r) => s + (r.overtimeHours || 0), 0),
      izinSakitAlpa: lapBaseRows.filter(isIzinSakitRec).length,
      totalUpah: lapRows.reduce((s, r) => s + (r.nominalUpah || 0), 0),
    };
  }, [lapBaseRows, lapRows]);

  const pgInput = usePaged(activeEmps);
  const pgRoster = usePaged(activeEmps, 10);
  const pgLeave = usePaged(scopedLeaveList, 5);
  const pgCor = usePaged(pendingCorList, 5);
  const pgLap = usePaged(lapRows);

  return (
    <div className="space-y-4">
      {/* Sub-tabs (gaya segmented tanpa ikon, seragam UCC) */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {[
          { id: "input", label: "Input Harian" },
          { id: "jadwal", label: "Manajemen Shift" },
          { id: "koreksi", label: "Koreksi & Pengajuan", badge: totalReviewBadge },
          { id: "laporan", label: "Riwayat & Laporan" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as "input" | "jadwal" | "koreksi" | "laporan")}
            className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              subTab === t.id
                ? "bg-white text-brand font-semibold shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>{t.label}</span>
            {t.badge ? (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-800 font-bold tabular">{t.badge}</span>
            ) : null}
          </button>
        ))}
      </div>

      {/* TAB 1: INPUT BATCH */}
      {subTab === "input" && (
        <div className="space-y-3.5">
          {locked && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" /> Periode {fmtMonthId(CURRENT_PERIOD)} terkunci. Input absensi dinonaktifkan.
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-nowrap items-center gap-2 w-full md:w-auto min-w-0">
                <div className="w-full md:w-auto shrink-0">
                  <SingleDatePicker
                    value={dStr}
                    onChange={setDStr}
                    ariaLabel="Pilih tanggal input absensi"
                  />
                </div>
                <Select disabled={isKorlap} value={locId} onChange={(e) => setLocId(e.target.value)} className="w-full md:w-48 xl:w-52 rounded-md border border-slate-300 bg-white disabled:bg-slate-50">
                  {scopedLocs.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
                </Select>
                <button
                  type="button"
                  onClick={() => {
                    if (!isKorlap) setLapLokasi(locId);
                    setSubTab("laporan");
                  }}
                  className="sm:col-span-2 md:col-span-1 btn-field gap-1.5 px-3 rounded-md border border-brand/25 bg-brand/5 text-brand text-xs font-semibold hover:bg-brand/10 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <History className="w-3.5 h-3.5 shrink-0" /> Lihat Riwayat
                </button>
              </div>

              {!readOnly && (
                <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center justify-end gap-2 w-full md:w-auto md:ml-auto shrink-0">
                  <button type="button" onClick={setAllFull} className="btn-field gap-1.5 px-3 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                    <Check className="w-3.5 h-3.5 shrink-0" /> Semua Penuh
                  </button>
                  <button type="button" onClick={setAllLibur} className="btn-field gap-1.5 px-3 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                    <X className="w-3.5 h-3.5 shrink-0" /> Semua Libur
                  </button>
                  <button type="button" onClick={handleSaveBatch} className="col-span-2 sm:col-span-1 btn-field px-3.5 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap">
                    Simpan Absensi ({fmtDateId(dStr)})
                  </button>
                </div>
              )}
            </div>
            <div className="text-xs text-slate-500 tabular">
              {activeEmps.length} karyawan aktif &bull; Upah otomatis mengikuti skema kerja (Blok / Per Jam) &amp; denda telat masing-masing karyawan
            </div>
          </div>

          {/* Bar Aksi Massal Checkbox (mempermudah input banyak karyawan sekaligus) */}
          {!readOnly && activeEmps.length > 0 && (() => {
            const pageIds = pgInput.rows.map((e) => e.id);
            const allPageSelected =
              pageIds.length > 0 && pageIds.every((id) => selectedInputIds.includes(id));
            const allLocSelected =
              activeEmps.length > 0 && activeEmps.every((e) => selectedInputIds.includes(e.id));

            if (selectedInputIds.length === 0) {
              return (
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Ceklis beberapa karyawan di bawah untuk mengubah status absen sekaligus.
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedInputIds(pageIds)}
                      className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-100 cursor-pointer"
                    >
                      Pilih Halaman ({pageIds.length})
                    </button>
                    {activeEmps.length > pageIds.length && (
                      <button
                        type="button"
                        onClick={() => setSelectedInputIds(activeEmps.map((e) => e.id))}
                        className="px-2.5 py-1 rounded-md border border-brand/30 bg-brand/5 text-brand font-semibold hover:bg-brand/10 cursor-pointer"
                      >
                        Pilih Semua ({activeEmps.length})
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div className="bg-brand/5 border border-brand/30 rounded-lg p-3 sm:p-3.5 space-y-2.5 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-brand text-white text-xs font-semibold tabular">
                      {selectedInputIds.length} dipilih
                    </span>
                    {!allLocSelected && (
                      <button
                        type="button"
                        onClick={() => setSelectedInputIds(activeEmps.map((e) => e.id))}
                        className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                      >
                        Pilih semua ({activeEmps.length} org)
                      </button>
                    )}
                    {!allPageSelected && pageIds.length < activeEmps.length && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedInputIds((prev) => Array.from(new Set([...prev, ...pageIds])))
                        }
                        className="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
                      >
                        + Halaman ini
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedInputIds([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Batal Pilih
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 items-center">
                  <div className="lg:col-span-3 min-w-0">
                    <Select
                      value={bulkStatus}
                      onChange={(e) => setBulkStatus(e.target.value)}
                      aria-label="Status massal untuk karyawan terpilih"
                      className="w-full border border-slate-300 bg-white"
                    >
                      <option value="Penuh">Hadir Penuh</option>
                      <option value="Setengah Hari">Setengah Hari</option>
                      <option value="Libur">Libur</option>
                      <option value="Izin">Izin</option>
                      <option value="Sakit">Sakit</option>
                      <option value="Cuti">Cuti</option>
                      <option value="Alpa">Alpa</option>
                    </Select>
                  </div>
                  <div className="lg:col-span-2 min-w-0">
                    <NumericInput
                      disabled={["Libur", "Izin", "Sakit", "Cuti", "Alpa"].includes(bulkStatus)}
                      value={bulkLate}
                      onValueChange={setBulkLate}
                      maxLength={3}
                      placeholder="Telat (mnt)"
                      className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white tabular disabled:bg-slate-100"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 min-w-0">
                    <input
                      type="text"
                      value={bulkNote}
                      onChange={(e) => setBulkNote(e.target.value)}
                      placeholder="Catatan massal (opsional)..."
                      className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3 min-w-0">
                    <button
                      type="button"
                      onClick={applyBulkToSelected}
                      className="w-full px-3.5 py-2 rounded-md bg-brand text-white text-xs sm:text-[13px] font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
                    >
                      Terapkan ({selectedInputIds.length} Org)
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Mobile Cards */}
          <div className="lg:hidden space-y-2.5 text-sm">
            {pgInput.rows.map((e) => {
              const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
              const shiftInfo = resolveEmployeeShiftForDate(data, e, dStr);
              const cur = draft[e.id] || {
                status: rule.wageMode === "block" ? "Penuh" : String(rule.standardHours),
                catatan: "",
                shiftId: shiftInfo.shift.id,
                lateMinutes: "",
              };
              const recToday = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === dStr);
              const opts = getRuleStatusOptions(rule, cur.status);
              const calc = calcManualStatusWage(rule, cur.status, recToday?.overtimeHours || 0);
              const lateM = Number(cur.lateMinutes || 0) || 0;
              const isWork = calc.durasiJam > 0 || cur.status === "Masuk";
              const penalty = isWork && lateM > 0 ? calcLatePenalty(rule, lateM, 0).penalty : 0;
              const netUpah = Math.max(0, calc.nominalUpah - penalty);
              const isChecked = selectedInputIds.includes(e.id);

              return (
                <div
                  key={e.id}
                  className={`border rounded-lg p-4 space-y-2.5 transition ${
                    isChecked
                      ? "bg-brand/5 border-brand/50"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {!readOnly && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleInputOne(e.id)}
                          aria-label={`Pilih ${e.nama}`}
                          className="mt-1 w-4 h-4 rounded border-slate-300 accent-[#0F2D52] shrink-0 cursor-pointer"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[15px] text-slate-900 truncate">{e.nama}</span>
                          {recToday?.manualOverride && (
                            <span
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 whitespace-nowrap"
                              title={recToday.manualOverrideReason || `Diubah manual oleh ${recToday.manualOverrideBy || "Admin"}`}
                            >
                              Override Admin
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 tabular">
                          {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot;{" "}
                          {shiftInfo.isOff ? "Roster: Libur" : `${shiftInfo.shift.kode} (${shiftInfo.shift.jamMasuk}–${shiftInfo.shift.jamPulang})`}
                        </div>
                      </div>
                    </div>
                    <div className="text-right space-y-1 shrink-0">
                      <span className="font-bold text-[15px] tabular text-slate-900 block">{fmtRp(netUpah)}</span>
                      {penalty > 0 && <div className="text-[11px] text-red-700 tabular">Denda -{fmtRp(penalty)}</div>}
                      {(recToday?.overtimeHours || 0) > 0 && (
                        <div className="text-[11px] text-teal-700 tabular">Lembur +{recToday?.overtimeHours}j</div>
                      )}
                      <div className="flex flex-wrap justify-end gap-1">
                        {recToday && (recToday.photoIn || recToday.photoOut) ? (
                          <button
                            type="button"
                            onClick={() => setPhotoView({ rec: recToday, empName: e.nama })}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-teal-200 bg-teal-50 text-[11px] text-teal-700 font-medium cursor-pointer"
                          >
                            <Camera className="w-3 h-3" /> Foto GPS
                          </button>
                        ) : recToday && (recToday.archivedEvidence?.photoIn || recToday.archivedEvidence?.photoOut) ? (
                          <button
                            type="button"
                            onClick={() => setPhotoView({ rec: recToday, empName: e.nama })}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-200 bg-amber-50 text-[11px] text-amber-900 font-medium cursor-pointer"
                          >
                            <Camera className="w-3 h-3" /> Arsip Bukti
                          </button>
                        ) : null}
                        {!readOnly && recToday?.manualOverrideLocked && dStr === TODAY_DATE && (
                          <button
                            type="button"
                            onClick={() => unlockAttendanceOverride(e.id, dStr)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white text-[11px] text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                            title="Buka kunci agar karyawan dapat absen foto lagi hari ini"
                          >
                            <Unlock className="w-3 h-3" /> Buka Kunci
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <Select
                        disabled={readOnly}
                        value={cur.status}
                        onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, status: ev.target.value } }))}
                        className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white tabular disabled:bg-slate-50 text-[13px]"
                      >
                        {opts.map((o) => (
                          <option key={o} value={o}>
                            {formatStatusOptionLabel(rule, o)}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <NumericInput
                        disabled={readOnly || !isWork}
                        value={cur.lateMinutes}
                        onValueChange={(v) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, lateMinutes: v } }))}
                        maxLength={3}
                        placeholder="Telat (mnt)"
                        className="w-full px-2.5 py-2 rounded-md border border-slate-300 text-[13px] tabular disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                  <input
                    disabled={readOnly}
                    type="text"
                    value={cur.catatan}
                    onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, catatan: ev.target.value } }))}
                    placeholder="Catatan opsional..."
                    className="w-full px-3 py-2 rounded-md border border-slate-200 disabled:bg-slate-50"
                  />
                </div>
              );
            })}
          </div>

          {/* Desktop Table (zero horizontal scroll) */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 text-left">
                  {!readOnly && (
                    <th scope="col" className="py-3 pl-3.5 pr-1 w-10">
                      <input
                        type="checkbox"
                        checked={
                          pgInput.rows.length > 0 &&
                          pgInput.rows.every((row) => selectedInputIds.includes(row.id))
                        }
                        onChange={(ev) => {
                          const pageIds = pgInput.rows.map((row) => row.id);
                          if (ev.target.checked) {
                            setSelectedInputIds((prev) => Array.from(new Set([...prev, ...pageIds])));
                          } else {
                            setSelectedInputIds((prev) => prev.filter((id) => !pageIds.includes(id)));
                          }
                        }}
                        aria-label="Pilih semua karyawan di halaman ini"
                        className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] cursor-pointer align-middle"
                      />
                    </th>
                  )}
                  <th scope="col" className="py-3 px-3.5 font-semibold">Karyawan &amp; Shift</th>
                  <th scope="col" className="py-3 px-3.5 font-semibold">Status &amp; Telat (Mnt)</th>
                  <th scope="col" className="py-3 px-3.5 font-semibold text-right">Upah Harian</th>
                  <th scope="col" className="py-3 px-3.5 font-semibold">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pgInput.rows.map((e) => {
                  const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
                  const shiftInfo = resolveEmployeeShiftForDate(data, e, dStr);
                  const cur = draft[e.id] || {
                    status: rule.wageMode === "block" ? "Penuh" : String(rule.standardHours),
                    catatan: "",
                    shiftId: shiftInfo.shift.id,
                    lateMinutes: "",
                  };
                  const recToday = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === dStr);
                  const opts = getRuleStatusOptions(rule, cur.status);
                  const calc = calcManualStatusWage(rule, cur.status, recToday?.overtimeHours || 0);
                  const lateM = Number(cur.lateMinutes || 0) || 0;
                  const isWork = calc.durasiJam > 0 || cur.status === "Masuk";
                  const penalty = isWork && lateM > 0 ? calcLatePenalty(rule, lateM, 0).penalty : 0;
                  const netUpah = Math.max(0, calc.nominalUpah - penalty);
                  const isChecked = selectedInputIds.includes(e.id);

                  return (
                    <tr
                      key={e.id}
                      className={isChecked ? "bg-brand/5" : "hover:bg-slate-50/70"}
                    >
                      {!readOnly && (
                        <td className="py-3 pl-3.5 pr-1 align-middle">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleInputOne(e.id)}
                            aria-label={`Pilih ${e.nama}`}
                            className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] cursor-pointer align-middle"
                          />
                        </td>
                      )}
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-slate-900">{e.nama}</span>
                              {recToday?.manualOverride && (
                                <span
                                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 whitespace-nowrap"
                                  title={recToday.manualOverrideReason || `Diubah manual oleh ${recToday.manualOverrideBy || "Admin"}`}
                                >
                                  Override Admin
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 tabular">
                              {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot;{" "}
                              {shiftInfo.isOff
                                ? "Roster: Libur"
                                : `${shiftInfo.shift.kode} (${shiftInfo.shift.jamMasuk}–${shiftInfo.shift.jamPulang})`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {recToday && (recToday.photoIn || recToday.photoOut) ? (
                              <button
                                type="button"
                                onClick={() => setPhotoView({ rec: recToday, empName: e.nama })}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-teal-200 bg-teal-50 text-xs text-teal-700 font-medium hover:bg-teal-100 cursor-pointer"
                              >
                                <Camera className="w-3.5 h-3.5" /> Foto
                              </button>
                            ) : recToday && (recToday.archivedEvidence?.photoIn || recToday.archivedEvidence?.photoOut) ? (
                              <button
                                type="button"
                                onClick={() => setPhotoView({ rec: recToday, empName: e.nama })}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-900 font-medium hover:bg-amber-100 cursor-pointer"
                              >
                                <Camera className="w-3.5 h-3.5" /> Arsip Bukti
                              </button>
                            ) : null}
                            {!readOnly && recToday?.manualOverrideLocked && dStr === TODAY_DATE && (
                              <button
                                type="button"
                                onClick={() => unlockAttendanceOverride(e.id, dStr)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 bg-white text-xs text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                                title="Buka kunci agar karyawan dapat absen foto lagi hari ini"
                              >
                                <Unlock className="w-3.5 h-3.5" /> Buka Kunci
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-2">
                          <Select
                            disabled={readOnly}
                            value={cur.status}
                            onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, status: ev.target.value } }))}
                            className="w-52 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white tabular"
                          >
                            {opts.map((o) => (
                              <option key={o} value={o}>
                                {formatStatusOptionLabel(rule, o)}
                              </option>
                            ))}
                          </Select>
                          <NumericInput
                            disabled={readOnly || !isWork}
                            value={cur.lateMinutes}
                            onValueChange={(v) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, lateMinutes: v } }))}
                            maxLength={3}
                            placeholder="Telat"
                            className="w-20 px-2 py-1.5 rounded-md border border-slate-300 bg-white tabular text-center disabled:bg-slate-50"
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <div className="font-semibold tabular text-slate-900">{fmtRp(netUpah)}</div>
                        {penalty > 0 && <div className="text-[11px] text-red-700 tabular">Denda -{fmtRp(penalty)}</div>}
                        {(recToday?.overtimeHours || 0) > 0 && (
                          <div className="text-[11px] text-teal-700 tabular">+{recToday?.overtimeHours}j lembur</div>
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        <input
                          disabled={readOnly}
                          type="text"
                          value={cur.catatan}
                          onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, catatan: ev.target.value } }))}
                          placeholder="Catatan opsional..."
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-200"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager p={pgInput.pager} />
        </div>
      )}

      {/* TAB 2: MANAJEMEN SHIFT (ROSTER MINGGUAN + MASTER SHIFT & PENUGASAN LOKASI) */}
      {subTab === "jadwal" && (
        <div className="space-y-3.5 text-sm">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setShiftSubView("roster")}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                shiftSubView === "roster"
                  ? "bg-white text-brand font-semibold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Jadwal Roster Mingguan
            </button>
            <button
              type="button"
              onClick={() => setShiftSubView("master")}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                shiftSubView === "master"
                  ? "bg-white text-brand font-semibold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Master Shift &amp; Penugasan Lokasi ({data.shifts.length})
            </button>
          </div>

          {shiftSubView === "master" ? (
            <ShiftManagementPanel />
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 text-[13px]">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full lg:w-auto">
                  <div className="flex w-full sm:w-auto items-center justify-between rounded-md border border-slate-300 bg-white overflow-hidden h-[var(--field-h)]">
                    <button
                      type="button"
                      onClick={() => setRosterMonday((m) => addDaysIso(m, -7))}
                      aria-label="Minggu sebelumnya"
                      className="h-full px-3 hover:bg-slate-50 border-r border-slate-200 cursor-pointer flex items-center justify-center shrink-0"
                    >
                      <ChevronLeft className="w-4 h-4 text-slate-700" />
                    </button>
                    <span className="flex-1 sm:flex-initial px-2 sm:px-3 font-semibold tabular text-slate-900 inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-xs sm:text-[13px]">
                      <CalendarClock className="w-4 h-4 text-brand shrink-0" />
                      {fmtDateId(weekDates[0])} &ndash; {fmtDateId(weekDates[6])}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRosterMonday((m) => addDaysIso(m, 7))}
                      aria-label="Minggu berikutnya"
                      className="h-full px-3 hover:bg-slate-50 border-l border-slate-200 cursor-pointer flex items-center justify-center shrink-0"
                    >
                      <ChevronRight className="w-4 h-4 text-slate-700" />
                    </button>
                  </div>

                  <Select
                    disabled={isKorlap}
                    value={locId}
                    onChange={(e) => setLocId(e.target.value)}
                    className="w-full sm:w-52 px-3 rounded-md border border-slate-300 bg-white disabled:bg-slate-50"
                  >
                    {scopedLocs.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nama}
                      </option>
                    ))}
                  </Select>
                </div>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      copyWeekShiftSchedule(
                        activeEmps.map((e) => e.id),
                        addDaysIso(rosterMonday, -7),
                        rosterMonday
                      )
                    }
                    className="btn-field w-full lg:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 rounded-md border border-slate-300 bg-white font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5 text-brand" /> Salin Jadwal Minggu Lalu
                  </button>
                )}
              </div>

          <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-semibold text-slate-800">Keterangan Shift:</span>
            {data.shifts.map((sh) => (
              <span key={sh.id} className="tabular">
                <strong className="text-slate-900">{sh.kode}</strong> ({sh.jamMasuk}–{sh.jamPulang}
                {sh.crossDay ? " +1h" : ""})
              </span>
            ))}
            <span>
              <strong className="text-slate-900">LIBUR</strong> = Off
            </span>
          </div>

          {/* Mobile & Tablet Roster Cards (< xl) — Default tampil Hari Ini saja + panah ke bawah untuk seluruh minggu */}
          <div className="xl:hidden space-y-3">
            {pgRoster.rows.map((e) => {
              const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
              const empLoc = data.locations.find((l) => l.id === e.lokasiId);
              const locShifts = getShiftsForLocation(data.shifts, empLoc);
              const isExpanded = expandedRosterIds.includes(e.id);
              const todayIdx = weekDates.indexOf(TODAY_DATE);
              const primaryIdx = todayIdx >= 0 ? todayIdx : 0;
              const primaryIso = weekDates[primaryIdx];
              const visibleIndices = isExpanded ? weekDates.map((_, idx) => idx) : [primaryIdx];

              const toggleCardExpand = () => {
                setExpandedRosterIds((prev) =>
                  prev.includes(e.id) ? prev.filter((id) => id !== e.id) : [...prev, e.id]
                );
              };

              return (
                <div key={e.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 truncate">{e.nama}</div>
                      <div className="text-xs text-slate-500 tabular">
                        {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"}
                        {!isExpanded && primaryIso ? ` • Fokus: ${todayIdx >= 0 ? "Hari Ini" : fmtDateId(primaryIso)}` : " • 7 Hari Penuh"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={toggleCardExpand}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <span>{isExpanded ? "Ringkas" : "7 Hari"}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                  <div className={isExpanded ? "grid grid-cols-2 sm:grid-cols-4 gap-2" : "grid grid-cols-1 gap-2"}>
                    {visibleIndices.map((idx) => {
                      const iso = weekDates[idx];
                      if (!iso) return null;
                      const info = resolveEmployeeShiftForDate(data, e, iso);
                      const currentVal = info.isOff ? "LIBUR" : info.shift.id;
                      const shiftOpts =
                        !info.isOff && !locShifts.some((s) => s.id === info.shift.id)
                          ? [info.shift, ...locShifts]
                          : locShifts;
                      const isToday = iso === TODAY_DATE;
                      return (
                        <div
                          key={iso}
                          className={`p-2.5 rounded-md border space-y-1.5 ${
                            isToday ? "border-brand/50 bg-brand/5" : "border-slate-200 bg-slate-50/60"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className={`font-semibold ${isToday ? "text-brand" : "text-slate-700"}`}>
                              {DAY_SHORT_ID[idx]} {iso.slice(8)}
                              {isToday ? " (Hari Ini)" : ""}
                            </span>
                            {info.source === "roster" && (
                              <span className="text-[10px] text-teal-700 font-semibold">Roster</span>
                            )}
                          </div>
                          <Select
                            compact
                            menuMinWidth={152}
                            disabled={readOnly}
                            value={currentVal}
                            onChange={(ev) => setShiftAssignment(e.id, iso, ev.target.value)}
                            className={`w-full rounded-md border text-xs font-medium tabular ${
                              info.isOff
                                ? "bg-slate-100 text-slate-500 border-slate-200"
                                : info.source === "roster"
                                ? "bg-teal-50/70 text-brand border-teal-200"
                                : "bg-white text-slate-800 border-slate-300"
                            }`}
                          >
                            {shiftOpts.map((sh) => (
                              <option key={sh.id} value={sh.id}>
                                {sh.kode} ({sh.jamMasuk})
                              </option>
                            ))}
                            <option value="LIBUR">LIBUR</option>
                          </Select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Matrix (>= xl, fits cleanly with zero horizontal scroll) */}
          <div className="hidden xl:block bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs border-collapse table-fixed">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                  <th scope="col" className="py-2.5 px-3 font-semibold w-[22%]">Karyawan</th>
                  {weekDates.map((iso, idx) => {
                    const isToday = iso === TODAY_DATE;
                    return (
                      <th
                        key={iso}
                        scope="col"
                        className={`py-2.5 px-1.5 font-semibold text-center ${isToday ? "bg-brand/10 text-brand" : ""}`}
                      >
                        <div>{DAY_SHORT_ID[idx]}</div>
                        <div className="text-[11px] font-normal tabular opacity-80">{iso.slice(8)}/{iso.slice(5, 7)}</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pgRoster.rows.map((e) => {
                  const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
                  const empLoc = data.locations.find((l) => l.id === e.lokasiId);
                  const locShifts = getShiftsForLocation(data.shifts, empLoc);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 truncate">{e.nama}</div>
                        <div className="text-[11px] text-slate-500 tabular truncate">
                          {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"}
                        </div>
                      </td>
                      {weekDates.map((iso) => {
                        const info = resolveEmployeeShiftForDate(data, e, iso);
                        const currentVal = info.isOff ? "LIBUR" : info.shift.id;
                        const shiftOpts =
                          !info.isOff && !locShifts.some((s) => s.id === info.shift.id)
                            ? [info.shift, ...locShifts]
                            : locShifts;
                        const isToday = iso === TODAY_DATE;
                        return (
                          <td key={iso} className={`py-2 px-1.5 ${isToday ? "bg-brand/[0.03]" : ""}`}>
                            <Select
                              compact
                              menuMinWidth={136}
                              disabled={readOnly}
                              value={currentVal}
                              onChange={(ev) => setShiftAssignment(e.id, iso, ev.target.value)}
                              className={`w-full rounded-md border text-xs font-medium tabular ${
                                info.isOff
                                  ? "bg-slate-100 text-slate-500 border-slate-200"
                                  : info.source === "roster"
                                  ? "bg-teal-50/70 text-brand border-teal-200"
                                  : "bg-white text-slate-700 border-slate-300"
                              }`}
                            >
                              {shiftOpts.map((sh) => (
                                <option key={sh.id} value={sh.id}>
                                  {sh.kode}
                                </option>
                              ))}
                              <option value="LIBUR">LIBUR</option>
                            </Select>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager p={pgRoster.pager} />
            </>
          )}
        </div>
      )}

      {/* TAB 3: KOREKSI ABSENSI & PENGAJUAN IZIN/LEMBUR/SHIFT */}
      {subTab === "koreksi" && (
        <div className="space-y-6 text-sm">
          {/* Pengajuan Izin (Full), Izin Terlambat, Sakit, Cuti, Lembur & Tukar Shift */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-base tracking-tight text-slate-900">
                <CalendarPlus className="w-4 h-4 text-brand" />
                <span>Pengajuan Izin, Lembur &amp; Tukar Shift ({scopedLeaveList.length})</span>
              </div>
              {pendingLeaveCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold tabular">
                  {pendingLeaveCount} perlu ditindaklanjuti
                </span>
              )}
            </div>

            {scopedLeaveList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">
                Belum ada pengajuan izin, lembur, atau tukar shift.
              </div>
            ) : (
              pgLeave.rows.map((r) => {
                const emp = data.employees.find((e) => e.id === r.karyawanId);
                const l = data.locations.find((x) => x.id === r.lokasiId);
                const prog = getLeaveProgress(r.status);
                const dateLabel =
                  r.jumlahHari > 1
                    ? `${fmtDateId(r.tanggalMulai)} – ${fmtDateId(r.tanggalSelesai)} (${r.jumlahHari} hari)`
                    : `${fmtDateId(r.tanggalMulai)} (1 hari)`;
                const shiftFrom = r.shiftSebelumnyaId
                  ? data.shifts.find((s) => s.id === r.shiftSebelumnyaId)
                  : undefined;
                const shiftTo = r.shiftDimintaId
                  ? data.shifts.find((s) => s.id === r.shiftDimintaId)
                  : undefined;

                return (
                  <div key={r.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[15px] text-slate-900">{emp?.nama || "-"}</span>
                          <StatusBadge status={r.jenis} />
                        </div>
                        <div className="text-xs text-slate-500 tabular mt-0.5">
                          {l?.nama} &bull; {dateLabel}
                          {r.jamDatang ? ` • Perkiraan tiba ${r.jamDatang} WIB` : ""}
                        </div>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>

                    {/* Rincian khusus Lembur */}
                    {r.jenis === "Lembur" && (
                      <div className="p-3 rounded-md bg-teal-50/70 border border-teal-200 text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-teal-900 inline-flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                            Lembur +{r.lemburJam || 1} Jam
                            {r.lemburMulai && r.lemburSelesai ? ` (${r.lemburMulai}–${r.lemburSelesai} WIB)` : ""}
                          </span>
                          <strong className="tabular text-teal-900">
                            Estimasi +{fmtRp(r.estimasiUpahLembur || 0)}
                          </strong>
                        </div>
                        <div className="text-teal-800/90">
                          Jika disetujui, upah lembur otomatis ditambahkan ke catatan absensi &amp; slip gaji karyawan.
                        </div>
                      </div>
                    )}

                    {/* Rincian khusus Tukar Shift */}
                    {r.jenis === "Tukar Shift" && (
                      <div className="p-3 rounded-md bg-indigo-50/70 border border-indigo-200 text-xs space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-indigo-950 tabular">
                          <CalendarClock className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                          <span>
                            {shiftFrom ? `${shiftFrom.nama} (${shiftFrom.jamMasuk}–${shiftFrom.jamPulang})` : "Shift Sebelumnya"}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span>
                            {shiftTo ? `${shiftTo.nama} (${shiftTo.jamMasuk}–${shiftTo.jamPulang})` : r.shiftDimintaId || "-"}
                          </span>
                        </div>
                        <div className="text-indigo-900/80">
                          Jika disetujui, Jadwal Roster Mingguan karyawan pada tanggal tersebut otomatis diperbarui.
                        </div>
                      </div>
                    )}

                    {/* Progress bar ringkas */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Progress Persetujuan</span>
                        <span className="tabular font-semibold text-slate-700">{prog.percent}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${prog.barColor}`} style={{ width: `${prog.percent}%` }} />
                      </div>
                    </div>

                    <div className="p-3 rounded-md bg-slate-50 text-[13px] text-slate-700 space-y-1.5 leading-relaxed">
                      <div>{r.alasan}</div>
                      {r.lampiran && (
                        <div className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" /> Lampiran: <strong className="text-slate-700">{r.lampiran}</strong>
                        </div>
                      )}
                    </div>

                    {r.alasanTolak && <div className="text-[13px] text-red-700">Ditolak: {r.alasanTolak}</div>}

                    {(r.status === "Menunggu" || r.status === "Diproses") && !readOnly && (
                      <div className="flex flex-wrap gap-2 pt-1 text-[13px]">
                        {r.status === "Menunggu" && (
                          <button
                            type="button"
                            onClick={() => processLeaveRequest(r.id)}
                            className="px-3.5 py-2 rounded-md border border-brand/30 bg-brand/5 text-brand font-semibold hover:bg-brand/10 cursor-pointer"
                          >
                            Tinjau (Diproses)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => approveLeaveRequest(r.id)}
                          className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectLeaveId(r.id);
                            setRejectLeaveReason("");
                          }}
                          className="px-3.5 py-2 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <Pager p={pgLeave.pager} compact />
          </div>

          {/* Koreksi Absensi */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-base tracking-tight text-slate-900">
                Koreksi Catatan Absensi ({pendingCorList.length})
              </div>
              {pendingCorCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold tabular">
                  {pendingCorCount} menunggu
                </span>
              )}
            </div>

            {pendingCorList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">
                Belum ada pengajuan koreksi absensi.
              </div>
            ) : (
              pgCor.rows.map((c) => {
                const emp = data.employees.find((e) => e.id === c.karyawanId);
                const l = data.locations.find((x) => x.id === c.lokasiId);
                return (
                  <div key={c.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[15px] text-slate-900">{emp?.nama || "-"}</div>
                        <div className="text-xs text-slate-500 tabular mt-0.5">{l?.nama} &bull; {fmtDateId(c.tanggal)}</div>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={c.statusLama} /> <span className="text-slate-400 font-semibold">&rarr;</span> <StatusBadge status={c.statusDiajukan} />
                    </div>
                    <div className="p-3 rounded-md bg-slate-50 text-[13px] text-slate-700 leading-relaxed">{c.alasan}</div>
                    {c.alasanTolak && <div className="text-[13px] text-red-700">Ditolak: {c.alasanTolak}</div>}
                    {c.status === "Menunggu" && !readOnly && (
                      <div className="flex gap-2 pt-1 text-[13px]">
                        <button onClick={() => approveCorrection(c.id)} className="flex-1 sm:flex-none px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer">Setujui</button>
                        <button onClick={() => setRejectCorId(c.id)} className="px-3.5 py-2 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer">Tolak</button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <Pager p={pgCor.pager} compact />
          </div>
        </div>
      )}

      {/* TAB 4: RIWAYAT & LAPORAN */}
      {subTab === "laporan" && (
        <div className="space-y-3.5 text-sm">
          {/* Kartu Ringkasan Interaktif — klik untuk memfilter status */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            {(
              [
                {
                  id: "hadir",
                  label: "Hadir",
                  val: String(lapSummary.hadir),
                  sub: "Klik untuk filter",
                  valCls: "text-slate-900",
                },
                {
                  id: "telat",
                  label: "Terlambat",
                  val: String(lapSummary.telat),
                  sub: "Catatan telat",
                  valCls: lapSummary.telat > 0 ? "text-red-700" : "text-slate-900",
                },
                {
                  id: "lembur",
                  label: "Lembur Disetujui",
                  val: `${lapSummary.lemburJam}j`,
                  sub: "Total jam lembur",
                  valCls: "text-teal-700",
                },
                {
                  id: "izin_sakit",
                  label: "Izin / Sakit / Alpa",
                  val: String(lapSummary.izinSakitAlpa),
                  sub: "Termasuk cuti",
                  valCls: "text-slate-900",
                },
              ] as const
            ).map((c) => {
              const active = lapStatusFilter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setLapStatusFilter((prev) => (prev === c.id ? "all" : c.id))}
                  className={`text-left bg-white rounded-lg p-3.5 sm:p-4 border transition cursor-pointer ${
                    active
                      ? "border-brand ring-1 ring-brand bg-brand/5"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="text-xs font-medium text-slate-500 truncate">{c.label}</div>
                  <div className={`text-xl sm:text-2xl font-bold tabular mt-0.5 ${c.valCls}`}>
                    {c.val}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {active ? "Filter aktif (klik batal)" : c.sub}
                  </div>
                </button>
              );
            })}
            <div className="col-span-2 sm:col-span-2 lg:col-span-1 bg-slate-900 text-white rounded-lg p-3.5 sm:p-4 flex flex-col justify-between">
              <div className="text-xs font-medium text-slate-300">Total Upah Terfilter</div>
              <div className="text-lg sm:text-xl font-bold tabular mt-0.5 truncate">
                {fmtRp(lapSummary.totalUpah)}
              </div>
              <div className="text-[11px] text-slate-400 tabular mt-0.5">
                {lapRows.length} catatan ditampilkan
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 space-y-3 text-[13px]">
            {/* Baris 1: Segmented rentang waktu + info ringkas & aksi Export Excel */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-3 border-b border-slate-100">
              <div
                role="group"
                aria-label="Rentang waktu riwayat absensi"
                className="grid grid-cols-4 sm:inline-flex items-center p-1 rounded-lg bg-slate-100 gap-1 w-full sm:w-auto"
              >
                {(
                  [
                    ["hari_ini", "Hari Ini"],
                    ["minggu_ini", "7 Hari"],
                    ["bulan_ini", "Bulan Ini"],
                    ["custom", "Kustom"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLapPreset(id)}
                    className={`px-2 sm:px-3.5 py-2 sm:py-1.5 rounded-md text-xs sm:text-[13px] font-medium whitespace-nowrap text-center transition cursor-pointer ${
                      lapPreset === id
                        ? "bg-brand text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/80"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 shrink-0 w-full sm:w-auto">
                <span className="hidden lg:inline text-xs text-slate-500 tabular whitespace-nowrap mr-1">
                  {fmtDateId(lapStart)} &ndash; {fmtDateId(lapEnd)} &middot; {lapRows.length} catatan
                </span>
                <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const excelRows = lapRows.map((a) => {
                          const e = data.employees.find((x) => x.id === a.karyawanId);
                          const l = data.locations.find((x) => x.id === a.lokasiId);
                          return [
                            a.tanggal,
                            e?.nik || "",
                            e?.nama || "",
                            l?.nama || "",
                            a.shiftName || "",
                            a.status,
                            a.durasiJam,
                            a.overtimeHours || 0,
                            a.nominalLembur || 0,
                            a.lateMinutes || 0,
                            a.nominalDendaTelat || 0,
                            a.nominalUpah,
                            a.catatan,
                          ];
                        });
                        await downloadExcel({
                          filename: `laporan_absensi_${lapStart}_sd_${lapEnd}.xlsx`,
                          sheetName: "Laporan Absensi",
                          title: `Laporan Rekap Absensi (${fmtDateId(lapStart)} s.d. ${fmtDateId(lapEnd)})`,
                          subtitle: data.settings.companyName,
                          columns: [
                            { header: "Tanggal", kind: "date" },
                            { header: "NIK", kind: "text" },
                            { header: "Nama", kind: "text" },
                            { header: "Lokasi", kind: "text" },
                            { header: "Shift", kind: "text" },
                            { header: "Status", kind: "text", align: "center" },
                            { header: "Jam", kind: "decimal" },
                            { header: "Lembur (Jam)", kind: "decimal" },
                            { header: "Upah Lembur (Rp)", kind: "currency" },
                            { header: "Telat (Mnt)", kind: "integer" },
                            { header: "Denda Telat (Rp)", kind: "currency" },
                            { header: "Upah Bersih (Rp)", kind: "currency" },
                            { header: "Catatan", kind: "text" },
                          ],
                          rows: excelRows,
                        });
                        showToast("File laporan Excel (.xlsx) berhasil diunduh.");
                      } catch {
                        showToast("Gagal membuat file Excel. Coba ulangi.");
                      }
                    }}
                    className="btn-field inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-3 rounded-md border border-slate-300 bg-white text-xs sm:text-[13px] font-semibold text-slate-700 hover:border-brand hover:text-brand hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" /> Export Excel
                  </button>
                  <button
                    type="button"
                    onClick={triggerLapReportDownload}
                    disabled={lapDlState !== "idle"}
                    className={`btn-field inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-3.5 rounded-md text-xs sm:text-[13px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition ${
                      lapDlState === "done"
                        ? "bg-emerald-600 text-white"
                        : "bg-brand text-white hover:bg-brand-hover"
                    }`}
                  >
                    {lapDlState === "done" ? (
                      <Check className="w-3.5 h-3.5 shrink-0 animate-check-pop" />
                    ) : (
                      <Download
                        className={`w-3.5 h-3.5 shrink-0 ${
                          lapDlState === "downloading" ? "animate-download-bob" : ""
                        }`}
                      />
                    )}
                    <span>
                      {lapDlState === "done"
                        ? "Siap"
                        : lapDlState === "downloading"
                        ? "Menyiapkan..."
                        : "Unduh Laporan"}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Baris 2: Kalender kustom modern + filter lokasi + status + pencarian */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
              {lapPreset === "custom" && (
                <div className="sm:col-span-2 lg:col-span-4 min-w-0">
                  <DateRangePicker
                    startDate={lapDari}
                    endDate={lapSampai}
                    onApply={(s, e) => {
                      setLapDari(s);
                      setLapSampai(e);
                    }}
                  />
                </div>
              )}

              <div className={lapPreset === "custom" ? "lg:col-span-2 min-w-0" : "lg:col-span-3 min-w-0"}>
                <Select
                  disabled={isKorlap}
                  value={lapLokasi}
                  onChange={(e) => setLapLokasi(e.target.value)}
                  className="w-full border border-slate-300 bg-white"
                >
                  <option value="">Semua Lokasi</option>
                  {scopedLocs.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nama}
                    </option>
                  ))}
                </Select>
              </div>

              <div className={lapPreset === "custom" ? "lg:col-span-2 min-w-0" : "lg:col-span-3 min-w-0"}>
                <Select
                  value={lapStatusFilter}
                  onChange={(e) =>
                    setLapStatusFilter(
                      e.target.value as "all" | "hadir" | "telat" | "lembur" | "izin_sakit" | "libur"
                    )
                  }
                  aria-label="Filter status absensi"
                  className="w-full border border-slate-300 bg-white"
                >
                  <option value="all">Semua Status</option>
                  <option value="hadir">Hadir</option>
                  <option value="telat">Terlambat</option>
                  <option value="lembur">Lembur</option>
                  <option value="izin_sakit">Izin / Sakit / Cuti / Alpa</option>
                  <option value="libur">Libur</option>
                </Select>
              </div>

              <div className={`relative min-w-0 ${lapPreset === "custom" ? "sm:col-span-2 lg:col-span-4" : "sm:col-span-2 lg:col-span-6"}`}>
                <Search className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lapSearch}
                  onChange={(e) => setLapSearch(e.target.value)}
                  placeholder="Cari nama atau NIK karyawan..."
                  className="w-full pl-9 pr-8 py-2 rounded-md border border-slate-300 bg-white"
                />
                {lapSearch && (
                  <button
                    type="button"
                    onClick={() => setLapSearch("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Info periode ringkas pada mobile/tablet kecil */}
            <div className="md:hidden flex items-center justify-between gap-2 text-xs text-slate-500 tabular pt-0.5">
              <span>
                {fmtDateId(lapStart)} &ndash; {fmtDateId(lapEnd)}
              </span>
              <span>{lapRows.length} catatan</span>
            </div>
          </div>

          {pgLap.rows.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-center space-y-2">
              <div className="text-sm font-medium text-slate-700">
                Tidak ada catatan absensi yang sesuai dengan filter.
              </div>
              {(lapSearch || (!isKorlap && lapLokasi) || lapStatusFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setLapSearch("");
                    setLapStatusFilter("all");
                    if (!isKorlap) setLapLokasi("");
                  }}
                  className="inline-flex items-center px-3 py-1.5 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Tampilan kartu khusus HP (< md) */}
              <div className="md:hidden space-y-2.5">
                {pgLap.rows.map((r) => {
                  const emp = data.employees.find((e) => e.id === r.karyawanId);
                  const l = data.locations.find((x) => x.id === r.lokasiId);
                  return (
                    <div key={r.id} className="bg-white border border-slate-200 rounded-lg p-3.5 flex items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[15px] text-slate-900 truncate">{emp?.nama || "-"}</span>
                          {r.manualOverride && (
                            <span
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 whitespace-nowrap"
                              title={r.manualOverrideReason || `Diubah manual oleh ${r.manualOverrideBy || "Admin"}`}
                            >
                              Override Admin
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 tabular mt-0.5">
                          {fmtDateId(r.tanggal)} &bull; {l?.nama}
                          {r.shiftName ? ` • ${r.shiftName}` : ""}
                        </div>
                        {((r.overtimeHours || 0) > 0 || (r.lateMinutes || 0) > 0) && (
                          <div className="text-xs tabular mt-0.5 flex flex-wrap gap-x-3">
                            {(r.overtimeHours || 0) > 0 && (
                              <span className="text-teal-700 font-medium">Lembur +{r.overtimeHours}j</span>
                            )}
                            {(r.lateMinutes || 0) > 0 && (
                              <span className="text-red-700 font-medium">
                                Telat {r.lateMinutes} mnt{(r.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(r.nominalDendaTelat || 0)})` : ""}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {(r.photoIn || r.photoOut) ? (
                          <button
                            type="button"
                            onClick={() => setPhotoView({ rec: r, empName: emp?.nama || "-" })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-teal-200 bg-teal-50 text-xs text-teal-700 font-medium hover:bg-teal-100 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" /> Foto
                          </button>
                        ) : (r.archivedEvidence?.photoIn || r.archivedEvidence?.photoOut) ? (
                          <button
                            type="button"
                            onClick={() => setPhotoView({ rec: r, empName: emp?.nama || "-" })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-900 font-medium hover:bg-amber-100 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" /> Arsip Bukti
                          </button>
                        ) : null}
                        <div className="text-right space-y-1">
                          <StatusBadge status={r.status} />
                          <div className="font-semibold text-[13px] tabular text-slate-900">{fmtRp(r.nominalUpah)}</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tampilan tabel penuh untuk Tablet / PC (>= md) */}
              <div className="hidden md:block bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-600">
                        <th className="py-3 px-3.5 whitespace-nowrap">Tanggal</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Karyawan &amp; Lokasi</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Shift &amp; Jam</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Lembur / Telat</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Status</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">Bukti</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">Upah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pgLap.rows.map((r) => {
                        const emp = data.employees.find((e) => e.id === r.karyawanId);
                        const l = data.locations.find((x) => x.id === r.lokasiId);
                        return (
                          <tr key={r.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3.5 whitespace-nowrap tabular font-medium text-slate-900">
                              {fmtDateId(r.tanggal)}
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="font-semibold text-slate-900 truncate max-w-[240px]">
                                {emp?.nama || "-"}
                              </div>
                              <div className="text-xs text-slate-500 truncate max-w-[240px]">
                                {emp?.nik ? `${emp.nik} • ` : ""}{l?.nama || "-"}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <div className="tabular text-slate-800">
                                {r.durasiJam > 0
                                  ? `${r.jamMasuk}–${r.jamPulang} WIB`
                                  : r.status === "Masuk"
                                    ? `Masuk ${r.jamMasuk} WIB`
                                    : "-"}
                              </div>
                              <div className="text-xs text-slate-500">
                                {r.shiftName || (r.durasiJam > 0 ? `${r.durasiJam} jam kerja` : "-")}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap tabular text-xs">
                              {(r.overtimeHours || 0) > 0 || (r.lateMinutes || 0) > 0 ? (
                                <div className="space-y-0.5">
                                  {(r.overtimeHours || 0) > 0 && (
                                    <div className="text-teal-700 font-medium">Lembur +{r.overtimeHours}j</div>
                                  )}
                                  {(r.lateMinutes || 0) > 0 && (
                                    <div className="text-red-700 font-medium">
                                      Telat {r.lateMinutes} mnt{(r.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(r.nominalDendaTelat || 0)})` : ""}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                <StatusBadge status={r.status} />
                                {r.manualOverride && (
                                  <span
                                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800"
                                    title={r.manualOverrideReason || `Diubah manual oleh ${r.manualOverrideBy || "Admin"}`}
                                  >
                                    Override Admin
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              {r.photoIn || r.photoOut ? (
                                <button
                                  type="button"
                                  onClick={() => setPhotoView({ rec: r, empName: emp?.nama || "-" })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-teal-200 bg-teal-50 text-xs text-teal-700 font-medium hover:bg-teal-100 cursor-pointer"
                                >
                                  <Camera className="w-3.5 h-3.5" /> Foto
                                </button>
                              ) : r.archivedEvidence?.photoIn || r.archivedEvidence?.photoOut ? (
                                <button
                                  type="button"
                                  onClick={() => setPhotoView({ rec: r, empName: emp?.nama || "-" })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-900 font-medium hover:bg-amber-100 cursor-pointer"
                                >
                                  <Camera className="w-3.5 h-3.5" /> Arsip Bukti
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">Input Korlap</span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap text-right tabular font-semibold text-slate-900">
                              {fmtRp(r.nominalUpah)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
          <Pager p={pgLap.pager} />
        </div>
      )}

      {/* Reject Correction Modal */}
      {rejectCorId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-hidden overscroll-none" onClick={(e) => e.target === e.currentTarget && setRejectCorId(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rejectReason.trim()) return;
              rejectCorrection(rejectCorId, rejectReason.trim());
              setRejectReason("");
              setRejectCorId(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm"
          >
            <div className="font-semibold text-base text-slate-900">Tolak Koreksi Absensi</div>
            <textarea required rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Alasan penolakan..." className="w-full p-3 rounded-md border border-slate-300" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectCorId(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700 cursor-pointer">Tolak</button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Leave Request Modal */}
      {rejectLeaveId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-hidden overscroll-none" onClick={(e) => e.target === e.currentTarget && setRejectLeaveId(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rejectLeaveReason.trim()) return;
              rejectLeaveRequest(rejectLeaveId, rejectLeaveReason.trim());
              setRejectLeaveReason("");
              setRejectLeaveId(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm"
          >
            <div className="font-semibold text-base text-slate-900">Tolak Pengajuan</div>
            <textarea required rows={3} value={rejectLeaveReason} onChange={(e) => setRejectLeaveReason(e.target.value)} placeholder="Alasan penolakan pengajuan..." className="w-full p-3 rounded-md border border-slate-300" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectLeaveId(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700 cursor-pointer">Tolak</button>
            </div>
          </form>
        </div>
      )}

      {photoView && (
        <AttendancePhotoModal
          record={photoView.rec}
          empName={photoView.empName}
          location={data.locations.find((l) => l.id === photoView.rec.lokasiId)}
          onClose={() => setPhotoView(null)}
        />
      )}

      {lapMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setLapMenuOpen(false)}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Unduh Laporan Absensi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {fmtDateId(lapStart)} s.d. {fmtDateId(lapEnd)} &middot; lengkap detail per orang &amp; potongan telat.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setLapMenuOpen(false)}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setLapMenuOpen(false);
                  setLapReportMode("interactive");
                  setLapReportOpen(true);
                }}
                className="w-full text-left rounded-xl border border-slate-200 hover:border-brand hover:bg-slate-50 p-3.5 flex items-start gap-3 transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-brand text-white flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-bold text-slate-900">
                    Laporan Interaktif Modern
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Rekap per orang bisa dibuka per tanggal, tab khusus potongan telat, grafik donat &amp; unduh HTML offline.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLapMenuOpen(false);
                  setLapReportMode("pdf");
                  setLapReportOpen(true);
                }}
                className="w-full text-left rounded-xl border border-slate-200 hover:border-brand hover:bg-slate-50 p-3.5 flex items-start gap-3 transition cursor-pointer"
              >
                <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 text-brand flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-bold text-slate-900">
                    Laporan PDF Resmi
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Tabel rekap jumlah hari tiap orang (Hadir/Izin/Sakit/Cuti/Alpa/Libur), rincian tanggal telat &amp; potongan siap cetak PDF.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      <AttendanceReportModal
        open={lapReportOpen}
        mode={lapReportMode}
        onModeChange={setLapReportMode}
        onClose={() => setLapReportOpen(false)}
        data={data}
        rows={lapRows}
        startDate={lapStart}
        endDate={lapEnd}
        filterLabel={`${lapLokasi ? data.locations.find((l) => l.id === lapLokasi)?.nama || "Lokasi" : "Semua Lokasi"}${lapStatusFilter !== "all" ? ` · Status: ${lapStatusFilter}` : ""}`}
        preparedBy={session.name || "Admin"}
      />
    </div>
  );
}

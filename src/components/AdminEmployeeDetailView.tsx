"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Clock,
  FileText,
  HeartPulse,
  Image as ImageIcon,
  MapPin,
  Printer,
  RefreshCw,
  User,
  Wallet,
  XCircle,
  Layers,
  Check,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, fmtDateId, fmtMonthId, fmtRp, getPayrollSummary } from "@/lib/seed";
import type { AttendanceRecord, Employee } from "@/lib/types";
import {
  formatLatePenaltySummary,
  getShiftsForLocation,
  resolveEmployeeWorkRule,
  resolveLocationDefaultWorkRule,
  resolveWorkRuleForLocation,
} from "@/lib/workRules";
import { AttendanceHistoryPdfModal, AttendancePhotoModal, StatusBadge } from "./ui";
import Pager, { usePaged } from "./Pager";
import Select from "./Select";

const DAYS_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function fmtDayNameId(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? "-" : DAYS_ID[d.getDay()];
}

export function AdminEmployeeDetailView({
  emp,
  canEdit,
  onBack,
}: {
  emp: Employee;
  canEdit: boolean;
  onBack: () => void;
}) {
  const { data, resetEmployeePassword, setSlipEmpId, updateEmployeeWorkConfig } = useApp();
  const loc = data.locations.find((l) => l.id === emp.lokasiId) || data.locations[0];
  const locShifts = getShiftsForLocation(data.shifts, loc);
  const companyDefaultRule = resolveLocationDefaultWorkRule(data.workRules, loc);
  const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
  const isCustomRule = Boolean(emp.workRuleId);
  const defaultShift = data.shifts.find((s) => s.id === emp.defaultShiftId) || locShifts[0] || data.shifts[0];
  const shiftChoices = defaultShift && !locShifts.some((s) => s.id === defaultShift.id) ? [defaultShift, ...locShifts] : locShifts;
  const paySum = getPayrollSummary(data, emp.id);

  // Periode bulan yang dipilih (default aktif periode berjalan agar langsung tampil data)
  const [selectedMonth, setSelectedMonth] = useState<string>(CURRENT_PERIOD);
  const [statusFilter, setStatusFilter] = useState<"all" | "hadir" | "izin_sakit" | "libur" | "alpa">("all");
  const [infoTab, setInfoTab] = useState<"upah" | "profil">("upah");
  const [photoRec, setPhotoRec] = useState<AttendanceRecord | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);

  // Editable salary structure, work rule ("" = Ikuti Default Perusahaan) & default shift
  const [editStructId, setEditStructId] = useState<string>(emp.salaryStructureId || "");
  const [editRuleId, setEditRuleId] = useState<string>(emp.workRuleId || "");
  const [editShiftId, setEditShiftId] = useState<string>(emp.defaultShiftId || defaultShift?.id || "");
  useEffect(() => {
    setEditStructId(emp.salaryStructureId || "");
    setEditRuleId(emp.workRuleId || "");
    setEditShiftId(emp.defaultShiftId || defaultShift?.id || "");
  }, [emp.id, emp.salaryStructureId, emp.workRuleId, emp.defaultShiftId, defaultShift?.id]);
  const workConfigDirty =
    editStructId !== (emp.salaryStructureId || "") ||
    editRuleId !== (emp.workRuleId || "") ||
    editShiftId !== (emp.defaultShiftId || defaultShift?.id || "");
  const activeStructures = (data.salaryStructures || []).filter(
    (s) => s.active && (!s.lokasiId || s.lokasiId === emp.lokasiId)
  );
  const currentStruct =
    activeStructures.find((s) => s.id === emp.salaryStructureId) ||
    activeStructures.find((s) => s.isDefaultForLocation && s.lokasiId === emp.lokasiId) ||
    activeStructures[0];

  // Semua catatan absensi karyawan ini pada bulan terpilih (terbaru di atas)
  const monthRecords = useMemo(() => {
    return data.attendance
      .filter((a) => a.karyawanId === emp.id && a.tanggal.startsWith(selectedMonth))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [data.attendance, emp.id, selectedMonth]);

  // Filter status cepat pada daftar kartu
  const filteredRecords = useMemo(() => {
    return monthRecords.filter((a) => {
      if (statusFilter === "hadir")
        return a.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(a.status);
      if (statusFilter === "izin_sakit") return ["Izin", "Sakit", "Cuti"].includes(a.status);
      if (statusFilter === "libur") return a.status === "Libur";
      if (statusFilter === "alpa") return a.status === "Alpa";
      return true;
    });
  }, [monthRecords, statusFilter]);

  const pg = usePaged(filteredRecords, 10);

  // KPI ringkasan absensi bulan terpilih
  const stats = useMemo(() => {
    let totalJam = 0;
    let totalUpah = 0;
    let totalLemburJam = 0;
    let totalDenda = 0;
    let hariHadir = 0;
    let izin = 0;
    let sakit = 0;
    let cuti = 0;
    let alpa = 0;
    monthRecords.forEach((r) => {
      totalJam += r.durasiJam;
      totalUpah += r.nominalUpah;
      totalLemburJam += r.overtimeHours || 0;
      totalDenda += r.nominalDendaTelat || 0;
      if (r.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(r.status)) hariHadir += 1;
      if (r.status === "Izin") izin += 1;
      if (r.status === "Sakit") sakit += 1;
      if (r.status === "Cuti") cuti += 1;
      if (r.status === "Alpa") alpa += 1;
    });
    return { totalJam, totalUpah, totalLemburJam, totalDenda, hariHadir, izin, sakit, cuti, alpa };
  }, [monthRecords]);

  const initialLetter = (emp.nama.trim()[0] || "K").toUpperCase();

  return (
    <div className="space-y-4">
      {/* HEADER BAR DETAIL KARYAWAN */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
                {emp.nama}
              </h2>
              <StatusBadge status={emp.status} />
            </div>
            <div className="text-xs text-slate-500 tabular truncate mt-0.5">
              NIK {emp.nik} &bull; {loc?.nama || "-"}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPdfOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-brand" /> PDF Absensi
          </button>
          <button
            type="button"
            onClick={() => setSlipEmpId(emp.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" /> Slip Gaji
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => resetEmployeePassword(emp.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Reset PW
            </button>
          )}
        </div>
      </div>

      {/* GRID 2 KOLOM: KIRI RINGKASAN & PILIH BULAN, KANAN KARTU DETAIL ABSENSI HARIAN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* KOLOM KIRI (lg:col-span-4) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Kartu Profil Ringkas + KPI Absensi + Pilih Bulan */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-brand text-white font-bold text-lg flex items-center justify-center shrink-0">
                {initialLetter}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-[15px] text-slate-900 truncate">{emp.nama}</div>
                <div className="text-xs text-slate-500 tabular truncate">{emp.nik}</div>
                <div className="text-xs text-slate-600 inline-flex items-center gap-1 mt-0.5 truncate max-w-full">
                  <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                  <span className="truncate">{loc?.nama || "-"}</span>
                </div>
              </div>
            </div>

            {/* 4 Ringkasan KPI Bulanan (Total Jam, Izin, Sakit, Alpa) */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="text-lg font-bold tabular text-teal-700 leading-tight">{stats.totalJam}</div>
                <div className="text-[11px] text-slate-600 mt-1 inline-flex items-center justify-center gap-1">
                  <Clock className="w-3 h-3 text-teal-700 shrink-0" />
                  <span>Jam</span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="text-lg font-bold tabular text-amber-700 leading-tight">{stats.izin + stats.cuti}</div>
                <div className="text-[11px] text-slate-600 mt-1 inline-flex items-center justify-center gap-1">
                  <FileText className="w-3 h-3 text-amber-700 shrink-0" />
                  <span>Izin</span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="text-lg font-bold tabular text-orange-700 leading-tight">{stats.sakit}</div>
                <div className="text-[11px] text-slate-600 mt-1 inline-flex items-center justify-center gap-1">
                  <HeartPulse className="w-3 h-3 text-orange-700 shrink-0" />
                  <span>Sakit</span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="text-lg font-bold tabular text-red-600 leading-tight">{stats.alpa}</div>
                <div className="text-[11px] text-slate-600 mt-1 inline-flex items-center justify-center gap-1">
                  <XCircle className="w-3 h-3 text-red-600 shrink-0" />
                  <span>Alpa</span>
                </div>
              </div>
            </div>

            {/* Pemilih Periode Bulan */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Pilih Bulan
                </label>
                {selectedMonth !== CURRENT_PERIOD && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(CURRENT_PERIOD)}
                    className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Bulan Aktif
                  </button>
                )}
              </div>

              <div className="compact-controls min-w-0 overflow-hidden">
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    if (e.target.value) setSelectedMonth(e.target.value);
                  }}
                  aria-label="Pilih periode bulan absensi"
                  className="w-full max-w-full min-w-0 border border-slate-300 bg-white tabular"
                />
              </div>

              <div className="rounded-md bg-slate-50 border border-slate-200 p-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Menampilkan</span>
                  <strong className="text-slate-900">{fmtMonthId(selectedMonth)}</strong>
                </div>
                <div className="flex items-center justify-between gap-2 tabular">
                  <span className="text-slate-500">Skema Upah</span>
                  <span className="text-slate-800 font-medium">
                    {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot; {fmtRp(rule.dailyRate)}
                  </span>
                </div>
                {stats.totalLemburJam > 0 && (
                  <div className="flex items-center justify-between gap-2 tabular text-teal-700">
                    <span>Lembur Disetujui</span>
                    <span className="font-semibold">+{stats.totalLemburJam} jam</span>
                  </div>
                )}
                {stats.totalDenda > 0 && (
                  <div className="flex items-center justify-between gap-2 tabular text-red-700">
                    <span>Denda Keterlambatan</span>
                    <span className="font-semibold">- {fmtRp(stats.totalDenda)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 tabular pt-1 border-t border-slate-200/70">
                  <span className="text-slate-600 font-medium">Estimasi Upah Bulan Ini</span>
                  <strong className="text-brand text-[13px]">{fmtRp(stats.totalUpah)}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Kartu Skema Kerja & Shift Default Karyawan (Default Perusahaan + Pengecualian) */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-brand shrink-0" />
                <span>Skema Kerja &amp; Shift</span>
              </div>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                  isCustomRule
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-sky-50 text-sky-800 border-sky-200"
                }`}
              >
                {isCustomRule ? "Pengecualian" : "Default Perusahaan"}
              </span>
            </div>

            {canEdit ? (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Struktur Gaji (Tunjangan &amp; BPJS Otomatis)</label>
                  <Select
                    value={editStructId}
                    onChange={(e) => setEditStructId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                  >
                    <option value="">
                      Ikuti Default Perusahaan{currentStruct ? ` — ${currentStruct.nama}` : ""}
                    </option>
                    {activeStructures.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.nama} ({fmtRp(st.dailyRate)}/hr)
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Skema Kerja &amp; Upah</label>
                  <Select
                    value={editRuleId}
                    onChange={(e) => setEditRuleId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                  >
                    <option value="">
                      Ikuti Default Perusahaan — {companyDefaultRule.nama} ({fmtRp(companyDefaultRule.dailyRate)})
                    </option>
                    {data.workRules.map((wr) => {
                      const eff = resolveWorkRuleForLocation(wr, loc);
                      return (
                        <option key={wr.id} value={wr.id}>
                          Pengecualian: {wr.nama} ({fmtRp(eff.dailyRate)})
                        </option>
                      );
                    })}
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Shift Default (jika tidak ada di Roster)</label>
                  <Select
                    value={editShiftId}
                    onChange={(e) => setEditShiftId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                  >
                    {shiftChoices.map((sh) => (
                      <option key={sh.id} value={sh.id}>
                        {sh.nama} ({sh.jamMasuk}–{sh.jamPulang})
                      </option>
                    ))}
                  </Select>
                </div>
                {workConfigDirty && (
                  <button
                    type="button"
                    onClick={() =>
                      updateEmployeeWorkConfig(emp.id, {
                        salaryStructureId: editStructId,
                        workRuleId: editRuleId,
                        defaultShiftId: editShiftId,
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Simpan Konfigurasi Karyawan
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1 text-xs">
                <div className="font-medium text-slate-900">
                  Struktur: {currentStruct?.nama || "Default Perusahaan"}
                </div>
                <div className="text-slate-700">
                  {rule.nama} ({isCustomRule ? "Pengecualian" : "Default Perusahaan"})
                </div>
                <div className="text-slate-600">
                  Shift Default: {defaultShift ? `${defaultShift.nama} (${defaultShift.jamMasuk}–${defaultShift.jamPulang})` : "-"}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5 leading-relaxed">
              <div>Denda telat: <span className="text-slate-700 font-medium">{formatLatePenaltySummary(rule)}</span></div>
              {rule.overtimeEnabled && (
                <div>Lembur: <span className="text-slate-700 font-medium tabular">{fmtRp(rule.overtimeHourlyRate)}/jam (wajib approval)</span></div>
              )}
            </div>
          </div>

          {/* Kartu Ringkasan Upah & Profil Lengkap Karyawan */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="border-b border-slate-200 flex text-[13px]">
              <button
                type="button"
                onClick={() => setInfoTab("upah")}
                className={`flex-1 py-2.5 px-3 font-medium border-b-2 inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  infoTab === "upah"
                    ? "border-brand text-brand font-semibold"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Wallet className="w-3.5 h-3.5" /> Ringkasan Upah
              </button>
              <button
                type="button"
                onClick={() => setInfoTab("profil")}
                className={`flex-1 py-2.5 px-3 font-medium border-b-2 inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  infoTab === "profil"
                    ? "border-brand text-brand font-semibold"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <User className="w-3.5 h-3.5" /> Profil
              </button>
            </div>

            {infoTab === "upah" ? (
              <div className="p-4 space-y-2 text-[13px]">
                <div className="text-xs text-slate-500 mb-1">Periode Payroll {fmtMonthId(CURRENT_PERIOD)}</div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Hadir / Jam</span>
                  <span className="tabular font-medium text-slate-900">
                    {paySum.hadir} hr ({paySum.totalJam} jam)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Upah Pokok</span>
                  <span className="tabular text-slate-800">{fmtRp(paySum.upahPokok)}</span>
                </div>
                {paySum.upahLembur > 0 && (
                  <div className="flex justify-between gap-2 text-teal-700">
                    <span>Upah Lembur ({paySum.totalJamLembur}j)</span>
                    <span className="tabular font-medium">+ {fmtRp(paySum.upahLembur)}</span>
                  </div>
                )}
                {paySum.dendaTelat > 0 && (
                  <div className="flex justify-between gap-2 text-red-700">
                    <span>Denda Telat ({paySum.totalMenitTelat} mnt)</span>
                    <span className="tabular font-medium">- {fmtRp(paySum.dendaTelat)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Potongan Non-Kasbon</span>
                  <span className="tabular text-slate-800">- {fmtRp(paySum.potNonKasbon)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Potongan Kasbon</span>
                  <span className="tabular text-slate-800">- {fmtRp(paySum.potKasbon)}</span>
                </div>
                <div className="flex justify-between gap-2 font-bold text-[15px] pt-2 border-t border-slate-200 text-slate-900">
                  <span>Gaji Bersih</span>
                  <span className="tabular text-brand">{fmtRp(paySum.gajiBersih)}</span>
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-1.5 text-[13px]">
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">No KK</span>
                  <span className="tabular text-slate-800">{emp.noKk}</span>
                </div>
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">TTL</span>
                  <span className="text-slate-800 text-right">
                    {emp.tempatLahir}, {fmtDateId(emp.tglLahir)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">No HP</span>
                  <span className="tabular text-slate-800">{emp.noHp}</span>
                </div>
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">Rekening</span>
                  <span className="tabular font-medium text-slate-900 text-right">
                    {emp.bank} &bull; {emp.noRek}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">Pendidikan</span>
                  <span className="text-slate-800">{emp.pendidikan}</span>
                </div>
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">Tanggal Join</span>
                  <span className="tabular text-slate-800">{fmtDateId(emp.tglJoin)}</span>
                </div>
                <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                  <span className="text-slate-500">Ibu Kandung</span>
                  <span className="text-slate-800 text-right">{emp.ibuKandung}</span>
                </div>
                <div className="pt-1">
                  <div className="text-slate-500 text-xs">Alamat</div>
                  <div className="mt-0.5 text-slate-800 leading-relaxed">{emp.alamat}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* KOLOM KANAN (lg:col-span-8): DETAIL ABSENSI HARIAN PER PERIODE BULAN */}
        <div className="lg:col-span-8 space-y-3.5">
          {/* Bar Judul & Filter Status Cepat */}
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Calendar className="w-4 h-4 text-brand shrink-0" />
              <div className="min-w-0">
                <h3 className="font-semibold text-sm sm:text-base text-slate-900 truncate">
                  Detail Absensi — {fmtMonthId(selectedMonth)}
                </h3>
                <p className="text-xs text-slate-500 tabular">
                  {filteredRecords.length} dari {monthRecords.length} catatan ditampilkan ({stats.hariHadir} hari hadir)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ["all", "Semua"],
                  ["hadir", "Hadir"],
                  ["izin_sakit", "Izin/Sakit"],
                  ["libur", "Libur"],
                  ["alpa", "Alpa"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-2.5 py-1.5 rounded-md border font-medium cursor-pointer transition ${
                    statusFilter === key
                      ? "bg-brand text-white border-brand"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid Kartu Absensi Harian (2 kolom di tablet/desktop, 1 kolom di HP) */}
          {pg.rows.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-2.5 text-sm text-slate-500">
              <div className="font-medium text-slate-700">
                Belum ada catatan absensi pada periode {fmtMonthId(selectedMonth)}
                {statusFilter !== "all" ? " untuk filter status ini" : ""}.
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {statusFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter("all")}
                    className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Tampilkan Semua Status
                  </button>
                )}
                {selectedMonth !== CURRENT_PERIOD && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth(CURRENT_PERIOD);
                      setStatusFilter("all");
                    }}
                    className="px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    Lihat Periode {fmtMonthId(CURRENT_PERIOD)}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {pg.rows.map((rec) => {
                  const isWorking =
                    rec.durasiJam > 0 || ["Masuk", "Penuh", "Setengah Hari", "Kurang Jam"].includes(rec.status);
                  const hasInPhoto = Boolean(rec.photoIn);
                  const hasOutPhoto = Boolean(rec.photoOut);

                  return (
                    <div
                      key={rec.id}
                      className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 flex flex-col justify-between"
                    >
                      {/* Baris Tanggal + Status + Upah */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[15px] text-slate-900 tabular leading-tight">
                            {fmtDateId(rec.tanggal)}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            {fmtDayNameId(rec.tanggal)}
                            {rec.shiftName ? ` · ${rec.shiftName}` : ""}
                          </div>
                        </div>

                        <div className="shrink-0">
                          <StatusBadge status={rec.status} />
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-bold text-[15px] tabular text-slate-900 leading-tight">
                            {fmtRp(rec.nominalUpah)}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 tabular">
                            {rec.durasiJam > 0 ? `${rec.durasiJam} jam` : "Upah"}
                          </div>
                        </div>
                      </div>

                      {((rec.overtimeHours || 0) > 0 || (rec.lateMinutes || 0) > 0) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular">
                          {(rec.overtimeHours || 0) > 0 && (
                            <span className="text-teal-700 font-medium">
                              Lembur +{rec.overtimeHours}j (+{fmtRp(rec.nominalLembur || 0)})
                            </span>
                          )}
                          {(rec.lateMinutes || 0) > 0 && (
                            <span className="text-red-700 font-medium">
                              Telat {rec.lateMinutes} mnt
                              {(rec.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(rec.nominalDendaTelat || 0)})` : " (Toleransi)"}
                            </span>
                          )}
                        </div>
                      )}

                      {isWorking ? (
                        <div className="space-y-2.5">
                          {/* Kotak Jam Masuk & Jam Pulang */}
                          <div className="grid grid-cols-2 gap-2">
                            <div className="rounded-md bg-slate-50 border border-slate-200/80 px-3 py-2 text-center">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 inline-flex items-center justify-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-teal-600 inline-block" />
                                Masuk
                              </div>
                              <div className="text-sm font-bold tabular text-brand mt-0.5">
                                {rec.jamMasuk && rec.jamMasuk !== "-" ? `${rec.jamMasuk} WIB` : "--:--"}
                              </div>
                            </div>
                            <div className="rounded-md bg-slate-50 border border-slate-200/80 px-3 py-2 text-center">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 inline-flex items-center justify-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-red-600 inline-block" />
                                Pulang
                              </div>
                              <div className="text-sm font-bold tabular text-brand mt-0.5">
                                {rec.jamPulang && rec.jamPulang !== "-" ? `${rec.jamPulang} WIB` : "--:--"}
                              </div>
                            </div>
                          </div>

                          {/* Bukti Foto Masuk & Pulang */}
                          <div className="grid grid-cols-2 gap-2 pt-0.5 text-xs">
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                                <Camera className="w-3 h-3 text-slate-400" /> Foto Masuk
                              </div>
                              {hasInPhoto ? (
                                <button
                                  type="button"
                                  onClick={() => setPhotoRec(rec)}
                                  className="mt-1 inline-flex items-center gap-1.5 px-2 py-1 rounded border border-teal-200 bg-teal-50 text-teal-800 font-medium hover:bg-teal-100 cursor-pointer"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" /> Lihat Foto
                                </button>
                              ) : (
                                <div className="text-slate-400 mt-0.5">Belum ada foto</div>
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 inline-flex items-center gap-1">
                                <Camera className="w-3 h-3 text-slate-400" /> Foto Pulang
                              </div>
                              {hasOutPhoto ? (
                                <button
                                  type="button"
                                  onClick={() => setPhotoRec(rec)}
                                  className="mt-1 inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-brand font-medium hover:bg-slate-100 cursor-pointer"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" /> Lihat Foto
                                </button>
                              ) : (
                                <div className="text-slate-400 mt-0.5">
                                  {rec.status === "Masuk" ? "Belum pulang" : "Belum ada foto"}
                                </div>
                              )}
                            </div>
                          </div>

                          {rec.catatan && (
                            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded px-2.5 py-1.5 leading-relaxed">
                              {rec.catatan}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="pt-1 border-t border-slate-100 space-y-1">
                          <div className="text-xs text-slate-500">
                            Tidak ada foto &mdash; status {rec.status}
                          </div>
                          {rec.catatan && (
                            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded px-2.5 py-1.5">
                              {rec.catatan}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
                <Pager p={pg.pager} compact />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal Foto Selfie & GPS */}
      {photoRec && (
        <AttendancePhotoModal
          record={photoRec}
          empName={emp.nama}
          location={loc}
          onClose={() => setPhotoRec(null)}
        />
      )}

      {/* Modal Cetak / Unduh PDF Riwayat Absensi Bulanan */}
      {pdfOpen && loc && (
        <AttendanceHistoryPdfModal
          emp={emp}
          loc={loc}
          monthYm={selectedMonth}
          records={monthRecords}
          companyName={data.settings.companyName}
          onClose={() => setPdfOpen(false)}
        />
      )}
    </div>
  );
}

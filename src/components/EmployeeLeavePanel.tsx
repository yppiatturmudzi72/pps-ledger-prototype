"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronRight,
  Clock,
  FileCheck2,
  X,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Sparkles,
  CalendarClock,
  ArrowRight,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, addDaysIso, countDaysInclusive, fmtDateId, fmtRp } from "@/lib/seed";
import type { LeaveRequest, LeaveType } from "@/lib/types";
import {
  getShiftsForLocation,
  parseTimeToMinutes,
  resolveEmployeeShiftForDate,
  resolveEmployeeWorkRule,
} from "@/lib/workRules";
import { getAnnualLeaveBalance } from "@/lib/hrPayrollExtras";
import { StatusBadge } from "./ui";
import Select from "./Select";

const LEAVE_TYPES: { value: LeaveType; label: string; desc: string }[] = [
  { value: "Izin (Full)", label: "Izin (Full)", desc: "Tidak masuk seharian penuh" },
  { value: "Izin Terlambat", label: "Izin Terlambat", desc: "Datang melewati jam masuk" },
  { value: "Sakit", label: "Sakit", desc: "Istirahat sakit / surat dokter" },
  { value: "Cuti", label: "Cuti", desc: "Cuti tahunan / keperluan" },
  { value: "Lembur", label: "Lembur", desc: "Jam tambahan (wajib approval)" },
  { value: "Tukar Shift", label: "Tukar Shift", desc: "Ubah jadwal shift kerja" },
];

function addHoursToHHMM(hhmm: string, hours: number): string {
  const base = parseTimeToMinutes(hhmm);
  if (base === null) return "20:00";
  const total = (base + Math.round(hours * 60)) % (24 * 60);
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function getLeaveProgress(status: LeaveRequest["status"]): {
  percent: number;
  step: number;
  barColor: string;
  step3Label: string;
} {
  if (status === "Disetujui") {
    return { percent: 100, step: 3, barColor: "bg-teal-600", step3Label: "Disetujui" };
  }
  if (status === "Ditolak") {
    return { percent: 100, step: 3, barColor: "bg-red-600", step3Label: "Ditolak" };
  }
  if (status === "Dibatalkan") {
    return { percent: 0, step: 0, barColor: "bg-slate-300", step3Label: "Dibatalkan" };
  }
  if (status === "Diproses") {
    return { percent: 66, step: 2, barColor: "bg-brand", step3Label: "Keputusan" };
  }
  return { percent: 33, step: 1, barColor: "bg-amber-500", step3Label: "Keputusan" };
}

export function LeaveRequestModal({
  empId,
  onClose,
}: {
  empId: string;
  onClose: () => void;
}) {
  const { data, submitLeaveRequest } = useApp();
  const emp = data.employees.find((e) => e.id === empId) || data.employees[0];
  const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);

  const [jenis, setJenis] = useState<LeaveType>("Izin (Full)");
  const [tanggalMulai, setTanggalMulai] = useState(TODAY_DATE);
  const [tanggalSelesai, setTanggalSelesai] = useState(TODAY_DATE);
  const [jamDatang, setJamDatang] = useState("09:30");

  const currentShiftInfo = useMemo(
    () => resolveEmployeeShiftForDate(data, emp, tanggalMulai),
    [data, emp, tanggalMulai]
  );

  // Lembur fields
  const [lemburJam, setLemburJam] = useState(2);
  const [lemburMulai, setLemburMulai] = useState(() => currentShiftInfo.shift.jamPulang || "16:00");

  const empLoc = data.locations.find((l) => l.id === emp.lokasiId);
  const availableShifts = useMemo(
    () => getShiftsForLocation(data.shifts, empLoc),
    [data.shifts, empLoc]
  );

  // Tukar Shift fields
  const defaultTargetShift =
    availableShifts.find((s) => s.id !== currentShiftInfo.shift.id)?.id || availableShifts[0]?.id || "";
  const [shiftDimintaId, setShiftDimintaId] = useState<string>(defaultTargetShift);

  const [alasan, setAlasan] = useState("");
  const [lampiran, setLampiran] = useState("");
  const [error, setError] = useState<string | null>(null);

  const isLembur = jenis === "Lembur";
  const isTukarShift = jenis === "Tukar Shift";
  const jumlahHari = isLembur ? 1 : countDaysInclusive(tanggalMulai, tanggalSelesai);
  const lemburSelesai = addHoursToHHMM(lemburMulai, lemburJam);
  const estimasiLembur = Math.round(lemburJam * (rule.overtimeHourlyRate || 0));
  const leaveBalance = useMemo(
    () => getAnnualLeaveBalance(data, emp.id, Number((tanggalMulai || TODAY_DATE).slice(0, 4))),
    [data, emp.id, tanggalMulai]
  );
  const exceedsLeaveQuota = jenis === "Cuti" && jumlahHari > leaveBalance.availableForNewRequest;

  const applyPresetDays = (days: number) => {
    setTanggalSelesai(addDaysIso(tanggalMulai, Math.max(0, days - 1)));
  };

  const handleStartChange = (nextStart: string) => {
    setTanggalMulai(nextStart);
    if (tanggalSelesai < nextStart || isLembur) {
      setTanggalSelesai(nextStart);
    }
  };

  const handleSelectType = (nextType: LeaveType) => {
    setJenis(nextType);
    setError(null);
    if (nextType === "Lembur") {
      setTanggalSelesai(tanggalMulai);
      setLemburMulai(currentShiftInfo.shift.jamPulang || "16:00");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = submitLeaveRequest({
      karyawanId: empId,
      jenis,
      tanggalMulai,
      tanggalSelesai: isLembur ? tanggalMulai : tanggalSelesai,
      jamDatang: jenis === "Izin Terlambat" ? jamDatang : undefined,
      lemburJam: isLembur ? lemburJam : undefined,
      lemburMulai: isLembur ? lemburMulai : undefined,
      lemburSelesai: isLembur ? lemburSelesai : undefined,
      shiftDimintaId: isTukarShift ? shiftDimintaId : undefined,
      alasan,
      lampiran,
    });
    if (!res.ok) {
      setError(res.error || "Gagal mengirim pengajuan.");
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden text-sm"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="font-semibold text-base text-slate-900 truncate">Form Pengajuan Kehadiran</h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">Izin, Sakit, Cuti, Lembur, atau Tukar Shift</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3">
          {error && (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-[13px] text-red-700">{error}</div>
          )}

          {/* Pilihan Jenis Pengajuan (6 Opsi) */}
          <div className="space-y-1.5">
            <label className="block text-[13px] font-semibold text-slate-700">Jenis Pengajuan*</label>
            <div className="grid grid-cols-2 gap-2">
              {LEAVE_TYPES.map((t) => {
                const active = jenis === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => handleSelectType(t.value)}
                    className={`min-w-0 px-2.5 py-2 rounded-md border text-left transition cursor-pointer ${
                      active
                        ? "border-brand bg-brand/5 text-brand"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="font-semibold text-[13px] leading-snug truncate">{t.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-tight truncate">{t.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Info Saldo Cuti Tahunan saat pilih Cuti */}
          {jenis === "Cuti" && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                exceedsLeaveQuota
                  ? "bg-red-50 border-red-200 text-red-800"
                  : "bg-slate-50 border-slate-200 text-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Saldo Cuti Tahunan {leaveBalance.year}</span>
                <span className="font-bold tabular">
                  Tersedia {leaveBalance.availableForNewRequest} hari
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] tabular opacity-90">
                <span>
                  Kuota {leaveBalance.quota} hr &middot; Terpakai {leaveBalance.usedApproved} hr
                  {leaveBalance.pendingDays > 0 ? ` · Menunggu ${leaveBalance.pendingDays} hr` : ""}
                </span>
                <span>Pengajuan ini: {jumlahHari} hr</span>
              </div>
              {exceedsLeaveQuota && (
                <div className="text-[11px] font-semibold text-red-700 pt-0.5">
                  Durasi pengajuan melebihi sisa kuota cuti tahunan Anda ({leaveBalance.availableForNewRequest} hari).
                </div>
              )}
            </div>
          )}

          {/* Pilihan Tanggal */}
          {isLembur ? (
            <div className="space-y-3 p-3 rounded-lg bg-teal-50/50 border border-teal-200/80">
              <div className="grid grid-cols-2 gap-2.5 compact-controls">
                <div className="min-w-0 overflow-hidden">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Lembur*</label>
                  <input
                    type="date"
                    required
                    value={tanggalMulai}
                    onChange={(e) => handleStartChange(e.target.value)}
                    className="w-full max-w-full min-w-0 border border-slate-300 bg-white tabular"
                  />
                </div>
                <div className="min-w-0 overflow-hidden">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mulai Lembur (WIB)*</label>
                  <input
                    type="time"
                    required
                    value={lemburMulai}
                    onChange={(e) => setLemburMulai(e.target.value)}
                    className="w-full max-w-full min-w-0 border border-slate-300 bg-white tabular"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Durasi Lembur*</span>
                  <span className="tabular font-semibold text-teal-800">
                    {lemburMulai} &ndash; {lemburSelesai} WIB ({lemburJam} jam)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setLemburJam(h)}
                      className={`px-3 py-1.5 rounded border text-xs font-semibold tabular cursor-pointer transition ${
                        lemburJam === h
                          ? "border-brand bg-brand text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      +{h} Jam
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-teal-200/70 flex items-center justify-between gap-2 text-xs">
                <span className="text-teal-900/90">
                  Tarif {fmtRp(rule.overtimeHourlyRate)}/jam (wajib disetujui Korlap)
                </span>
                <strong className="tabular text-teal-900 text-[13px] shrink-0">
                  +{fmtRp(estimasiLembur)}
                </strong>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[13px] font-semibold text-slate-700">Durasi &amp; Tanggal*</label>
                <span className="px-2.5 py-0.5 rounded bg-slate-100 text-brand font-semibold tabular text-xs shrink-0">
                  Total {jumlahHari} Hari
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 5].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => applyPresetDays(d)}
                    className={`px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition ${
                      jumlahHari === d
                        ? "border-brand bg-brand text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {d} Hari
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 compact-controls">
                <div className="min-w-0 overflow-hidden">
                  <label className="block text-xs text-slate-500 mb-1">Tanggal Mulai</label>
                  <input
                    type="date"
                    required
                    value={tanggalMulai}
                    onChange={(e) => handleStartChange(e.target.value)}
                    className="w-full max-w-full min-w-0 border border-slate-300 bg-white tabular"
                  />
                </div>
                <div className="min-w-0 overflow-hidden">
                  <label className="block text-xs text-slate-500 mb-1">Tanggal Selesai</label>
                  <input
                    type="date"
                    required
                    min={tanggalMulai}
                    value={tanggalSelesai}
                    onChange={(e) => setTanggalSelesai(e.target.value)}
                    className="w-full max-w-full min-w-0 border border-slate-300 bg-white tabular"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Pilihan Shift Khusus Tukar Shift */}
          {isTukarShift && (
            <div className="p-3 rounded-lg bg-indigo-50/60 border border-indigo-200/80 space-y-2.5">
              <div className="text-xs text-indigo-950 flex items-center justify-between gap-2">
                <span className="text-slate-600">Shift Terjadwal Saat Ini</span>
                <strong className="tabular text-right">
                  {currentShiftInfo.isOff
                    ? "LIBUR"
                    : `${currentShiftInfo.shift.nama} (${currentShiftInfo.shift.jamMasuk}–${currentShiftInfo.shift.jamPulang})`}
                </strong>
              </div>
              <div className="compact-controls">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shift Baru yang Diminta*
                </label>
                <Select
                  value={shiftDimintaId}
                  onChange={(e) => setShiftDimintaId(e.target.value)}
                  className="w-full border border-slate-300 bg-white"
                >
                  {availableShifts.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {sh.nama} ({sh.jamMasuk}–{sh.jamPulang}
                      {sh.crossDay ? " Lintas Hari" : ""})
                    </option>
                  ))}
                  <option value="LIBUR">Tukar Libur (Off)</option>
                </Select>
              </div>
            </div>
          )}

          {/* Jam Kedatangan Khusus Izin Terlambat */}
          {jenis === "Izin Terlambat" && (
            <div className="compact-controls min-w-0 overflow-hidden">
              <label className="block text-[13px] font-semibold text-slate-700 mb-1">Perkiraan Jam Datang (WIB)*</label>
              <input
                type="time"
                required
                value={jamDatang}
                onChange={(e) => setJamDatang(e.target.value)}
                className="w-full max-w-full min-w-0 border border-slate-300 bg-white tabular"
              />
            </div>
          )}

          {/* Alasan */}
          <div>
            <label className="block text-[13px] font-semibold text-slate-700 mb-1">Alasan / Keterangan*</label>
            <textarea
              required
              rows={2}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder={
                isLembur
                  ? "Contoh: Penyelesaian bongkar muat paket kiriman malam atas arahan supervisor..."
                  : isTukarShift
                  ? "Contoh: Ada keperluan keluarga pagi hari, mohon pindah ke Shift Siang..."
                  : `Jelaskan alasan pengajuan ${jenis.toLowerCase()} Anda...`
              }
              className="w-full border border-slate-300 bg-white text-sm"
            />
          </div>

          {/* Lampiran Opsional */}
          {!isLembur && !isTukarShift && (
            <div className="compact-controls">
              <label className="block text-[13px] font-semibold text-slate-700 mb-1">
                Lampiran / No. Surat Dokter (Opsional)
              </label>
              <input
                type="text"
                value={lampiran}
                onChange={(e) => setLampiran(e.target.value)}
                placeholder="Contoh: Surat_Dokter_Klinik_Katapang.pdf"
                className="w-full border border-slate-300 bg-white"
              />
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md border border-slate-300 bg-white text-sm text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover cursor-pointer"
          >
            Kirim Pengajuan
          </button>
        </div>
      </form>
    </div>
  );
}

export function EmployeeLeaveStatusSection({
  empId,
  locName,
}: {
  empId: string;
  locName: string;
}) {
  const { data, cancelLeaveRequest } = useApp();
  const [detailTarget, setDetailTarget] = useState<LeaveRequest | null>(null);

  const myLeaves = (data.leaveRequests || []).filter((r) => r.karyawanId === empId);

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3.5 text-sm">
      <div className="pb-3 border-b border-slate-100">
        <h3 className="font-semibold text-base text-slate-900 tracking-tight flex items-center gap-2">
          <FileCheck2 className="w-[18px] h-[18px] text-brand" />
          Status Pengajuan Izin, Lembur &amp; Shift
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Pantau progres persetujuan pengajuan izin, sakit, cuti, lembur, dan tukar shift Anda.
        </p>
      </div>

      {myLeaves.length === 0 ? (
        <div className="py-6 text-center text-slate-500 space-y-1">
          <div>Belum ada pengajuan kehadiran, lembur, atau tukar shift.</div>
          <div className="text-xs">Gunakan tombol <strong>Pengajuan Izin, Lembur &amp; Shift</strong> di bawah tombol absen selfie untuk membuat pengajuan baru.</div>
        </div>
      ) : (
        <div className="space-y-3">
          {myLeaves.map((req) => {
            const prog = getLeaveProgress(req.status);
            const dateRangeLabel =
              req.jumlahHari > 1
                ? `${fmtDateId(req.tanggalMulai)} – ${fmtDateId(req.tanggalSelesai)}`
                : fmtDateId(req.tanggalMulai);
            const shiftTo = req.shiftDimintaId
              ? data.shifts.find((s) => s.id === req.shiftDimintaId)
              : undefined;

            return (
              <button
                key={req.id}
                type="button"
                onClick={() => setDetailTarget(req)}
                className="w-full text-left p-3.5 sm:p-4 rounded-lg border border-slate-200 hover:border-brand/60 hover:bg-slate-50/70 transition space-y-3 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[15px] text-slate-900">{req.jenis}</span>
                      {req.jenis === "Lembur" ? (
                        <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-semibold text-xs tabular inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> +{req.lemburJam || 1} Jam ({fmtRp(req.estimasiUpahLembur || 0)})
                        </span>
                      ) : req.jenis === "Tukar Shift" ? (
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold text-xs tabular inline-flex items-center gap-1">
                          <CalendarClock className="w-3 h-3" /> {shiftTo ? shiftTo.kode : req.shiftDimintaId || "Shift Baru"}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-xs tabular">
                          {req.jumlahHari} Hari
                        </span>
                      )}
                      {req.jamDatang && (
                        <span className="text-xs text-slate-500 tabular inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {req.jamDatang} WIB
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 tabular mt-1">
                      {dateRangeLabel} &bull; {req.kode}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge status={req.status} />
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </div>

                {/* Progress Bar Status Pengajuan */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-medium text-slate-700">Progres Persetujuan</span>
                    <span className="tabular font-semibold text-slate-800">{prog.percent}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${prog.barColor}`}
                      style={{ width: `${prog.percent}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 text-xs pt-0.5">
                    <span className={prog.step >= 1 ? "font-semibold text-slate-800" : "text-slate-400"}>
                      1. Diajukan
                    </span>
                    <span className={`text-center ${prog.step >= 2 ? "font-semibold text-slate-800" : "text-slate-400"}`}>
                      2. Ditinjau
                    </span>
                    <span
                      className={`text-right ${
                        req.status === "Disetujui"
                          ? "font-semibold text-teal-700"
                          : req.status === "Ditolak"
                            ? "font-semibold text-red-700"
                            : "text-slate-400"
                      }`}
                    >
                      3. {prog.step3Label}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Modal Detail Pengajuan */}
      {detailTarget && (() => {
        const prog = getLeaveProgress(detailTarget.status);
        const dateRange =
          detailTarget.jumlahHari > 1
            ? `${fmtDateId(detailTarget.tanggalMulai)} s/d ${fmtDateId(detailTarget.tanggalSelesai)} (${detailTarget.jumlahHari} hari)`
            : `${fmtDateId(detailTarget.tanggalMulai)} (1 hari)`;
        const shiftFrom = detailTarget.shiftSebelumnyaId
          ? data.shifts.find((s) => s.id === detailTarget.shiftSebelumnyaId)
          : undefined;
        const shiftTo = detailTarget.shiftDimintaId
          ? data.shifts.find((s) => s.id === detailTarget.shiftDimintaId)
          : undefined;

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
            onClick={(e) => e.target === e.currentTarget && setDetailTarget(null)}
          >
            <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden text-sm">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="font-semibold text-base text-slate-900 truncate">Detail Pengajuan</h3>
                  <div className="text-xs text-slate-500 tabular mt-0.5">{detailTarget.kode}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailTarget(null)}
                  aria-label="Tutup"
                  className="p-2 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[15px] text-slate-900">{detailTarget.jenis}</span>
                  <StatusBadge status={detailTarget.status} />
                </div>

                {/* Progress Bar Detail */}
                <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                      {detailTarget.status === "Disetujui" ? (
                        <CheckCircle2 className="w-4 h-4 text-teal-600" />
                      ) : detailTarget.status === "Ditolak" ? (
                        <XCircle className="w-4 h-4 text-red-600" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-brand" />
                      )}
                      Status Tahapan
                    </span>
                    <span className="tabular font-bold text-slate-900">{prog.percent}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div className={`h-full rounded-full ${prog.barColor}`} style={{ width: `${prog.percent}%` }} />
                  </div>
                  <div className="grid grid-cols-3 text-xs text-slate-600">
                    <span className={prog.step >= 1 ? "font-semibold text-slate-900" : ""}>1. Diajukan</span>
                    <span className={`text-center ${prog.step >= 2 ? "font-semibold text-slate-900" : ""}`}>2. Ditinjau</span>
                    <span className="text-right font-semibold">{`3. ${prog.step3Label}`}</span>
                  </div>
                </div>

                {detailTarget.jenis === "Lembur" && (
                  <div className="p-3 rounded-md bg-teal-50 border border-teal-200 text-xs space-y-1">
                    <div className="flex justify-between gap-2">
                      <span className="text-teal-900">Durasi Lembur</span>
                      <strong className="tabular text-teal-950">
                        +{detailTarget.lemburJam || 1} Jam ({detailTarget.lemburMulai}–{detailTarget.lemburSelesai} WIB)
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-teal-900">Estimasi Upah Lembur</span>
                      <strong className="tabular text-teal-950">+{fmtRp(detailTarget.estimasiUpahLembur || 0)}</strong>
                    </div>
                  </div>
                )}

                {detailTarget.jenis === "Tukar Shift" && (
                  <div className="p-3 rounded-md bg-indigo-50 border border-indigo-200 text-xs space-y-1">
                    <div className="text-indigo-900 font-medium">Perubahan Shift</div>
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-indigo-950 tabular">
                      <span>{shiftFrom ? shiftFrom.nama : "Shift Sebelumnya"}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{shiftTo ? `${shiftTo.nama} (${shiftTo.jamMasuk}–${shiftTo.jamPulang})` : detailTarget.shiftDimintaId}</span>
                    </div>
                  </div>
                )}

                <div className="space-y-2 text-[13px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Tanggal</span>
                    <span className="font-medium text-slate-900 tabular text-right">{dateRange}</span>
                  </div>
                  {detailTarget.jamDatang && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Perkiraan Datang</span>
                      <span className="font-medium text-slate-900 tabular">{detailTarget.jamDatang} WIB</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Lokasi Pabrik</span>
                    <span className="font-medium text-slate-900 text-right">{locName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Diajukan Pada</span>
                    <span className="tabular text-slate-700">{detailTarget.createdAt}</span>
                  </div>
                  {detailTarget.updatedAt && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Pembaruan Terakhir</span>
                      <span className="tabular text-slate-700">{detailTarget.updatedAt}</span>
                    </div>
                  )}
                  {detailTarget.lampiran && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Lampiran</span>
                      <span className="text-brand font-medium truncate max-w-[200px]">{detailTarget.lampiran}</span>
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-xs font-semibold text-slate-600">Alasan Pengajuan</div>
                  <p className="text-[13px] text-slate-800 leading-relaxed">{detailTarget.alasan}</p>
                </div>

                {detailTarget.alasanTolak && (
                  <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 space-y-1">
                    <div className="font-semibold text-xs">Alasan Penolakan</div>
                    <p className="text-[13px]">{detailTarget.alasanTolak}</p>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  {detailTarget.status === "Menunggu" && (
                    <button
                      type="button"
                      onClick={() => {
                        cancelLeaveRequest(detailTarget.id);
                        setDetailTarget(null);
                      }}
                      className="flex-1 py-2.5 rounded-md border border-red-200 bg-white text-sm text-red-700 font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      Batalkan
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailTarget(null)}
                    className="flex-1 py-2.5 rounded-md border border-slate-200 bg-white text-sm text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}

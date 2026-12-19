"use client";

import React, { useState } from "react";
import {
  ChevronRight,
  Clock,
  FileCheck2,
  X,
  AlertCircle,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, addDaysIso, countDaysInclusive, fmtDateId } from "@/lib/seed";
import type { LeaveRequest, LeaveType } from "@/lib/types";
import { StatusBadge } from "./ui";

const LEAVE_TYPES: { value: LeaveType; label: string; desc: string }[] = [
  { value: "Izin (Full)", label: "Izin (Full)", desc: "Tidak masuk kerja seharian penuh" },
  { value: "Izin Terlambat", label: "Izin Terlambat", desc: "Datang melewati jam masuk shift" },
  { value: "Sakit", label: "Sakit", desc: "Istirahat sakit / surat dokter" },
  { value: "Cuti", label: "Cuti", desc: "Cuti tahunan atau keperluan khusus" },
];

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
  const { submitLeaveRequest } = useApp();
  const [jenis, setJenis] = useState<LeaveType>("Izin (Full)");
  const [tanggalMulai, setTanggalMulai] = useState(TODAY_DATE);
  const [tanggalSelesai, setTanggalSelesai] = useState(TODAY_DATE);
  const [jamDatang, setJamDatang] = useState("09:30");
  const [alasan, setAlasan] = useState("");
  const [lampiran, setLampiran] = useState("");
  const [error, setError] = useState<string | null>(null);

  const jumlahHari = countDaysInclusive(tanggalMulai, tanggalSelesai);

  const applyPresetDays = (days: number) => {
    setTanggalSelesai(addDaysIso(tanggalMulai, Math.max(0, days - 1)));
  };

  const handleStartChange = (nextStart: string) => {
    setTanggalMulai(nextStart);
    if (tanggalSelesai < nextStart) {
      setTanggalSelesai(nextStart);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = submitLeaveRequest({
      karyawanId: empId,
      jenis,
      tanggalMulai,
      tanggalSelesai,
      jamDatang: jenis === "Izin Terlambat" ? jamDatang : undefined,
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
            <p className="text-xs text-slate-500 mt-0.5 truncate">Izin (Full), Izin Terlambat, Sakit, atau Cuti</p>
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

          {/* Pilihan Jenis Pengajuan */}
          <div className="space-y-1.5">
            <label className="block text-[13px] font-semibold text-slate-700">Jenis Pengajuan*</label>
            <div className="grid grid-cols-2 gap-2">
              {LEAVE_TYPES.map((t) => {
                const active = jenis === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setJenis(t.value)}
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

          {/* Pilihan Rentang Tanggal (Bisa 1 Hari atau Beberapa Hari) */}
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
              placeholder={`Jelaskan alasan pengajuan ${jenis.toLowerCase()} Anda...`}
              className="w-full border border-slate-300 bg-white text-sm"
            />
          </div>

          {/* Lampiran Opsional */}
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
          Status Pengajuan Izin, Sakit &amp; Cuti
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Pantau progres persetujuan pengajuan Anda secara langsung.
        </p>
      </div>

      {myLeaves.length === 0 ? (
        <div className="py-6 text-center text-slate-500 space-y-1">
          <div>Belum ada pengajuan izin, sakit, atau cuti.</div>
          <div className="text-xs">Gunakan tombol <strong>Pengajuan Izin, Sakit &amp; Cuti</strong> di bawah tombol absen selfie untuk membuat pengajuan baru.</div>
        </div>
      ) : (
        <div className="space-y-3">
          {myLeaves.map((req) => {
            const prog = getLeaveProgress(req.status);
            const dateRangeLabel =
              req.jumlahHari > 1
                ? `${fmtDateId(req.tanggalMulai)} – ${fmtDateId(req.tanggalSelesai)}`
                : fmtDateId(req.tanggalMulai);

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
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-xs tabular">
                        {req.jumlahHari} Hari
                      </span>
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

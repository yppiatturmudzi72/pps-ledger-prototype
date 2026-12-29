"use client";

import React from "react";
import { Printer, X, MessageSquare, MapPin, Clock, Camera, Download, FileText, CreditCard } from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, DEFAULT_COMPANY_LOGO, TODAY_DATE, fmtDateId, fmtMonthId, fmtRp, getPayrollSummary, resolveCompanyLogo, terbilang } from "@/lib/seed";
import { resolveEmployeeWorkRule } from "@/lib/workRules";
import type { AttendanceRecord, Employee, LoanRequest, LocationItem } from "@/lib/types";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Aktif: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Hadir: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Penuh: "bg-emerald-50 text-emerald-700 border-emerald-200",
    "Setengah Hari": "bg-sky-50 text-sky-700 border-sky-200",
    "Kurang Jam": "bg-orange-50 text-orange-700 border-orange-200",
    Lembur: "bg-indigo-50 text-indigo-700 border-indigo-200",
    "Tukar Shift": "bg-purple-50 text-purple-700 border-purple-200",
    Masuk: "bg-teal-50 text-teal-700 border-teal-200",
    Dicairkan: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Disetujui: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Diproses: "bg-blue-50 text-blue-700 border-blue-200",
    Cuti: "bg-amber-50 text-amber-800 border-amber-200",
    Menunggu: "bg-amber-50 text-amber-800 border-amber-200",
    "Menunggu ACC": "bg-amber-50 text-amber-800 border-amber-200",
    Izin: "bg-amber-50 text-amber-800 border-amber-200",
    Sakit: "bg-amber-50 text-amber-800 border-amber-200",
    Libur: "bg-slate-100 text-slate-600 border-slate-200",
    Nonaktif: "bg-slate-100 text-slate-600 border-slate-200",
    Dibatalkan: "bg-slate-100 text-slate-600 border-slate-200",
    Draft: "bg-slate-100 text-slate-600 border-slate-200",
    Terkunci: "bg-amber-50 text-amber-800 border-amber-200",
    Dibayar: "bg-emerald-50 text-emerald-700 border-emerald-200",
    "Menunggu Mitra": "bg-amber-50 text-amber-800 border-amber-200",
    "Perlu Revisi": "bg-red-50 text-red-700 border-red-200",
    Resign: "bg-red-50 text-red-700 border-red-200",
    Ditolak: "bg-red-50 text-red-700 border-red-200",
    Alpa: "bg-red-50 text-red-700 border-red-200",
  };
  const isHour = status.trim() !== "" && Number.isInteger(Number(status));
  const cls = map[status] || (isHour ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200");
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${cls}`}>
      {isHour ? `${status} Jam` : status}
    </span>
  );
}

export function CvPdfPreviewModal({
  title,
  fileName,
  dataUrl,
  onClose,
}: {
  title: string;
  fileName?: string;
  dataUrl: string;
  onClose: () => void;
}) {
  const safeName = fileName || "CV_Karyawan.pdf";
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-2.5 sm:p-4 overflow-hidden overscroll-none no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl h-[88dvh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-brand shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold text-sm sm:text-[15px] text-slate-900 truncate">{title}</div>
              <div className="text-[11px] text-slate-500 truncate">{safeName}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={dataUrl}
              download={safeName}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs sm:text-[13px] font-medium hover:bg-brand-hover whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Unduh PDF
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 bg-slate-100 min-h-0 overflow-hidden">
          <object data={dataUrl} type="application/pdf" className="w-full h-full">
            <iframe
              src={dataUrl}
              title={`Pratinjau ${safeName}`}
              className="w-full h-full border-0 bg-white"
            />
            <div className="p-6 text-center text-sm text-slate-600 space-y-3 bg-white h-full flex flex-col items-center justify-center">
              <FileText className="w-10 h-10 text-slate-400" />
              <p className="max-w-sm">
                Browser perangkat ini tidak mendukung pratinjau PDF langsung di dalam halaman. Silakan unduh dokumen untuk membukanya.
              </p>
              <a
                href={dataUrl}
                download={safeName}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover"
              >
                <Download className="w-4 h-4" /> Unduh {safeName}
              </a>
            </div>
          </object>
        </div>
      </div>
    </div>
  );
}

export function KtpPreviewModal({
  title,
  fileName,
  dataUrl,
  mimeType,
  onClose,
}: {
  title: string;
  fileName?: string;
  dataUrl: string;
  mimeType?: string;
  onClose: () => void;
}) {
  const isImage =
    Boolean(mimeType?.startsWith("image/")) ||
    dataUrl.startsWith("data:image/") ||
    /\.(jpe?g|png|webp)(\?|&|$)/i.test(dataUrl);
  const safeName = fileName || (isImage ? "KTP_Karyawan.jpg" : "KTP_Karyawan.pdf");

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-2.5 sm:p-4 overflow-hidden overscroll-none no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl h-[86dvh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CreditCard className="w-4 h-4 text-brand shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold text-sm sm:text-[15px] text-slate-900 truncate">
                {title}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{safeName}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={dataUrl}
              download={safeName}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs sm:text-[13px] font-medium hover:bg-brand-hover whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Unduh KTP
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 bg-slate-100 min-h-0 overflow-auto flex items-center justify-center p-2 sm:p-4">
          {isImage ? (
            <img
              src={dataUrl}
              alt={`Pratinjau KTP ${safeName}`}
              className="max-w-full max-h-full object-contain rounded-lg border border-slate-200 bg-white shadow-sm"
            />
          ) : (
            <object data={dataUrl} type="application/pdf" className="w-full h-full">
              <iframe
                src={dataUrl}
                title={`Pratinjau ${safeName}`}
                className="w-full h-full border-0 bg-white"
              />
              <div className="p-6 text-center text-sm text-slate-600 space-y-3 bg-white h-full flex flex-col items-center justify-center">
                <FileText className="w-10 h-10 text-slate-400" />
                <p className="max-w-sm">
                  Browser perangkat ini tidak mendukung pratinjau PDF langsung di dalam halaman. Silakan unduh dokumen untuk membukanya.
                </p>
                <a
                  href={dataUrl}
                  download={safeName}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover"
                >
                  <Download className="w-4 h-4" /> Unduh {safeName}
                </a>
              </div>
            </object>
          )}
        </div>
      </div>
    </div>
  );
}

export function SlipGajiModal({
  empId: empIdProp,
  periode: periodeProp,
  periodId: periodIdProp,
  lockedOverride,
  statusLabelOverride,
  onClose: onCloseProp,
}: {
  empId?: string;
  periode?: string;
  periodId?: string;
  lockedOverride?: boolean;
  statusLabelOverride?: string;
  onClose?: () => void;
} = {}) {
  const { data, slipEmpId, setSlipEmpId } = useApp();
  const activeEmpId = empIdProp ?? slipEmpId;
  if (!activeEmpId) return null;
  const emp = data.employees.find((e) => e.id === activeEmpId);
  if (!emp) return null;
  const loc = data.locations.find((l) => l.id === emp.lokasiId);
  const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
  const effectivePeriode = periodeProp || CURRENT_PERIOD;
  const sum = getPayrollSummary(data, emp.id, effectivePeriode, periodIdProp);
  const isFinal = lockedOverride !== undefined ? lockedOverride : data.settings.payrollLocked;
  const statusSlip = statusLabelOverride || (isFinal ? "FINAL / RESMI" : "ESTIMASI BERJALAN");
  const displayPeriodTitle = sum.periodLabel && periodIdProp ? sum.periodLabel : fmtMonthId(effectivePeriode);
  const handleClose = () => {
    if (onCloseProp) onCloseProp();
    else setSlipEmpId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 no-print shrink-0">
          <div className="font-semibold text-base text-slate-900 truncate">Slip Gaji — {displayPeriodTitle}</div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white text-[13px] font-medium hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" /> Cetak / PDF
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Tutup"
              className="p-2 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div id="print-slip-area" className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4 text-[13px]">
          <div className="flex items-start justify-between border-b border-slate-200 pb-3.5 gap-2">
            <div className="flex items-center gap-3">
              <img
                src={resolveCompanyLogo(data.settings.companyLogo)}
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_COMPANY_LOGO;
                }}
                alt="Logo"
                className="w-11 h-11 object-contain shrink-0 select-none"
              />
              <div>
                <div className="font-bold text-base text-slate-900">SLIP UPAH &amp; POTONGAN</div>
                <div className="text-xs text-slate-500">{data.settings.companyName}</div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-semibold text-sm text-slate-900">{displayPeriodTitle}</div>
              <span
                className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  isFinal
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {statusSlip}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            <div className="flex justify-between gap-2"><span className="text-slate-500">Nama</span><strong className="text-slate-900 text-right">{emp.nama}</strong></div>
            <div className="flex justify-between gap-2"><span className="text-slate-500">Lokasi</span><strong className="text-slate-900 text-right">{loc?.nama || "-"}</strong></div>
            {emp.jabatan && (
              <div className="flex justify-between gap-2 sm:col-span-2">
                <span className="text-slate-500">Jabatan</span>
                <strong className="text-slate-900 text-right">
                  {emp.jabatan}{emp.isInternalStaff ? " (Staff Internal)" : ""}
                </strong>
              </div>
            )}
            <div className="flex justify-between gap-2"><span className="text-slate-500">NIK</span><span className="tabular text-slate-800">{emp.nik}</span></div>
            <div className="flex justify-between gap-2"><span className="text-slate-500">Rekening</span><span className="tabular text-slate-800">{emp.bank} &bull; {emp.noRek}</span></div>
            <div className="flex justify-between gap-2 sm:col-span-2 pt-1 border-t border-slate-100">
              <span className="text-slate-500">Skema Penggajian</span>
              <span className="font-medium text-slate-800 text-right">
                {sum.isIndividualStaffPackage
                  ? `${sum.structureName || "Paket Gaji Individual"} (Bulanan Tetap)`
                  : `${sum.structureName || rule.nama} (${
                      sum.salaryType === "monthly_fixed"
                        ? "Gaji Bulanan Tetap"
                        : `${rule.wageMode === "block" ? "Gaji Blok" : "Proporsional Per Jam"} • ${rule.standardHours}j`
                    })`}
              </span>
            </div>
            {sum.periodRange && (
              <div className="flex justify-between gap-2 sm:col-span-2 text-xs text-slate-500 tabular">
                <span>Periode Cut-Off</span>
                <span>{sum.periodLabel} ({sum.periodRange})</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="border border-slate-200 rounded-md p-3.5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 pb-1.5 border-b border-slate-200">Penerimaan</div>
              <div className="flex justify-between"><span>Hari Hadir</span><span className="tabular">{sum.hadir} hari</span></div>
              <div className="flex justify-between">
                <span>Total Jam Kerja</span>
                <span className="tabular">
                  {sum.totalJam} jam{sum.totalJamLembur > 0 ? ` (+${sum.totalJamLembur}j lembur)` : ""}
                </span>
              </div>
              {sum.salaryType === "monthly_fixed" ? (
                <div className="flex justify-between">
                  <span>Gaji Pokok Bulanan (Tetap)</span>
                  <span className="tabular font-medium text-slate-900">{fmtRp(sum.monthlyBaseSalary || sum.upahPokok)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between"><span>Tarif Harian ({rule.standardHours}j)</span><span className="tabular">{fmtRp(rule.dailyRate)}</span></div>
                  <div className="flex justify-between"><span>Upah Pokok</span><span className="tabular font-medium text-slate-900">{fmtRp(sum.upahPokok)}</span></div>
                </>
              )}
              {sum.upahLembur > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Upah Lembur ({sum.totalJamLembur}j)</span>
                  <span className="tabular font-medium">+ {fmtRp(sum.upahLembur)}</span>
                </div>
              ) : sum.isAllInOvertime ? (
                <div className="flex justify-between text-slate-500 text-xs">
                  <span>Lembur</span>
                  <span>All-in (termasuk gaji pokok)</span>
                </div>
              ) : null}
              {sum.earningLines?.map((el) => (
                <div key={el.id} className="flex justify-between gap-2 text-emerald-700">
                  <span className="truncate">{el.nama} <span className="text-[11px] text-slate-500">({el.detail})</span></span>
                  <span className="tabular font-medium shrink-0">+ {fmtRp(el.nominal)}</span>
                </div>
              ))}
              {(sum.thrNominal || 0) > 0 && (
                <div className="flex justify-between gap-2 text-teal-700">
                  <span className="truncate">THR Keagamaan</span>
                  <span className="tabular font-medium shrink-0">+ {fmtRp(sum.thrNominal || 0)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold pt-2 border-t border-slate-200">
                <span>Total Gaji Kotor</span><span className="tabular">{fmtRp(sum.gajiKotor)}</span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-md p-3.5 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 pb-1.5 border-b border-slate-200">Potongan</div>
              {sum.dendaTelat === 0 && (sum.potonganAlpa || 0) === 0 && (sum.pph21Nominal || 0) === 0 && sum.pots.length === 0 && (!sum.deductionLines || sum.deductionLines.length === 0) ? (
                <div className="text-slate-500">Tidak ada potongan bulan ini.</div>
              ) : (
                <>
                  {(sum.potonganAlpa || 0) > 0 && (
                    <div className="flex justify-between gap-2 text-red-700">
                      <span className="truncate">Potongan Alpa Prorata ({sum.alpaDays || 0} hari)</span>
                      <span className="tabular shrink-0">- {fmtRp(sum.potonganAlpa || 0)}</span>
                    </div>
                  )}
                  {sum.dendaTelat > 0 && (
                    <div className="flex justify-between gap-2 text-amber-800">
                      <span className="truncate">Denda Keterlambatan ({sum.totalMenitTelat} mnt)</span>
                      <span className="tabular shrink-0">- {fmtRp(sum.dendaTelat)}</span>
                    </div>
                  )}
                  {sum.deductionLines?.map((dl) => (
                    <div key={dl.id} className="flex justify-between gap-2">
                      <span className="truncate">{dl.nama} <span className="text-[11px] text-slate-500">({dl.detail})</span></span>
                      <span className="tabular shrink-0">- {fmtRp(dl.nominal)}</span>
                    </div>
                  ))}
                  {(sum.pph21Nominal || 0) > 0 && (
                    <div className="flex justify-between gap-2">
                      <span className="truncate">
                        PPh 21 TER ({sum.ptkpStatus} &middot; Kat. {sum.pph21Kategori} &middot; {sum.pph21RatePercent}%)
                      </span>
                      <span className="tabular shrink-0">
                        {sum.pph21Method === "company_borne"
                          ? `${fmtRp(sum.pph21Nominal || 0)} (Ditanggung PT)`
                          : `- ${fmtRp(sum.pph21Nominal || 0)}`}
                      </span>
                    </div>
                  )}
                  {sum.pots.map((p) => (
                    <div key={p.id} className="flex justify-between gap-2">
                      <span className="truncate">{p.jenis}{p.isSystemKasbon ? " (Auto)" : ""}</span>
                      <span className="tabular shrink-0">- {fmtRp(p.nominal)}</span>
                    </div>
                  ))}
                </>
              )}
              <div className="flex justify-between font-semibold pt-2 border-t border-slate-200">
                <span>Total Potongan</span><span className="tabular">- {fmtRp(sum.totalPotongan)}</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs uppercase font-semibold text-slate-500">Gaji Bersih Diterima (Take Home Pay)</div>
              <div className="italic text-slate-600 mt-0.5 text-[13px]">{terbilang(sum.gajiBersih)}</div>
            </div>
            <div className="text-xl sm:text-2xl font-bold tabular text-slate-900">{fmtRp(sum.gajiBersih)}</div>
          </div>

          <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500 pt-2.5 border-t border-slate-200 tabular">
            <span>ID Dokumen: SLP-2612-{emp.nik.slice(-6)}</span>
            <span>Dicetak: {TODAY_DATE} WIB &bull; Sistem HRIS &amp; Koperasi</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProofModal({ loan, empName, onClose }: { loan: LoanRequest; empName: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <h3 className="font-semibold text-base text-slate-900 truncate">Bukti Transfer Pencairan</h3>
          <button onClick={onClose} aria-label="Tutup" className="p-2 rounded-md border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50 shrink-0"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4 text-sm">
          <div className="bg-slate-50 border border-dashed border-slate-300 rounded-md p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Resi Transfer Digital</span>
              <StatusBadge status="Dicairkan" />
            </div>
            <div className="text-xl font-bold tabular text-slate-900">{fmtRp(loan.diterima)}</div>
            <div className="pt-2.5 border-t border-slate-200 space-y-1.5 text-[13px]">
              <div className="flex justify-between"><span className="text-slate-500">Penerima</span><strong>{empName}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Rekening</span><span className="tabular">{loan.bank} &bull; {loan.noRek}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Kode Kasbon</span><span className="tabular">{loan.kode}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Waktu Cair</span><span className="tabular">{loan.dicairkanAt || loan.tanggal}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Berkas</span><span className="tabular truncate max-w-[200px]">{loan.buktiTransfer}</span></div>
            </div>
          </div>
          <button onClick={onClose} className="w-full py-2.5 rounded-md border border-slate-200 text-sm font-medium hover:bg-slate-50 cursor-pointer">Tutup</button>
        </div>
      </div>
    </div>
  );
}

export function WhatsAppModal({ loan, empName, phone, onClose }: { loan: LoanRequest; empName: string; phone: string; onClose: () => void }) {
  const intl = phone.replace(/^0/, "62");
  let msg = `Halo ${empName}, informasi pengajuan kasbon Koperasi Karyawan (${loan.kode}) sebesar ${fmtRp(loan.nominal)}: `;
  if (loan.status === "Dicairkan") {
    msg += `TELAH DICAIRKAN ke rekening ${loan.bank} (${loan.noRek}). Bukti transfer tersedia di Portal Karyawan dan potongan otomatis terhitung pada slip gaji bulan ini.`;
  } else if (loan.status === "Diproses") {
    msg += `sedang DIPROSES oleh tim Keuangan dan masuk antrean transfer ke ${loan.bank} (${loan.noRek}).`;
  } else {
    msg += `DITOLAK. Alasan: ${loan.alasanTolak || "-"}. Silakan hubungi Admin Keuangan untuk informasi lebih lanjut.`;
  }
  const url = `https://wa.me/${intl}?text=${encodeURIComponent(msg)}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <h3 className="font-semibold text-base text-slate-900 truncate">Notifikasi WhatsApp Cepat</h3>
          <button onClick={onClose} aria-label="Tutup" className="p-2 rounded-md border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50 shrink-0"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm">
          <div><span className="text-slate-500">Tujuan:</span> <strong>{empName}</strong> (<span className="tabular">{phone}</span>)</div>
          <textarea readOnly rows={5} value={msg} className="w-full p-3 rounded-md border border-slate-200 bg-slate-50 text-slate-800 text-[13px]" />
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="px-3.5 py-2 rounded-md border border-slate-200 text-sm font-medium cursor-pointer">Tutup</button>
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-brand text-white text-sm font-medium hover:bg-brand-hover">
              <MessageSquare className="w-4 h-4" /> Buka WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AttendancePhotoModal({
  record,
  empName,
  location,
  onClose,
}: {
  record: AttendanceRecord;
  empName: string;
  location?: LocationItem;
  onClose: () => void;
}) {
  const isArchived = Boolean(
    !record.photoIn &&
      !record.photoOut &&
      (record.archivedEvidence?.photoIn || record.archivedEvidence?.photoOut)
  );
  const photoIn = record.photoIn || record.archivedEvidence?.photoIn;
  const photoOut = record.photoOut || record.archivedEvidence?.photoOut;
  const jamMasukDisp = isArchived ? record.archivedEvidence?.jamMasuk || "-" : record.jamMasuk;
  const jamPulangDisp = isArchived ? record.archivedEvidence?.jamPulang || "-" : record.jamPulang;
  const latIn = isArchived ? record.archivedEvidence?.latIn : record.latIn;
  const lngIn = isArchived ? record.archivedEvidence?.lngIn : record.lngIn;
  const distanceIn = isArchived ? record.archivedEvidence?.distanceIn : record.distanceIn;
  const latOut = isArchived ? record.archivedEvidence?.latOut : record.latOut;
  const lngOut = isArchived ? record.archivedEvidence?.lngOut : record.lngOut;
  const distanceOut = isArchived ? record.archivedEvidence?.distanceOut : record.distanceOut;
  const hasBothPhotos = Boolean(photoIn && photoOut);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="font-semibold text-sm sm:text-base text-slate-900 truncate leading-tight">
              {isArchived ? "Arsip Bukti Foto & Lokasi Absensi" : "Bukti Foto & Lokasi Absensi"}
            </h3>
            <div className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5 tabular">
              {empName} &bull; {fmtDateId(record.tanggal)}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 sm:p-2 rounded-md border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-2.5 sm:space-y-3 text-[13px]">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="min-w-0">
              <div className="font-semibold text-slate-900 truncate leading-tight">{location?.nama || "-"}</div>
              <div className="text-[11px] text-slate-500 truncate">{location?.alamat || "Lokasi pabrik terdaftar"}</div>
            </div>
            <StatusBadge status={record.status} />
          </div>

          {(record.manualOverride || isArchived) && (
            <div className="px-3 py-2 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
              <div className="font-semibold flex flex-wrap items-center gap-1.5">
                <span>
                  Status Diubah Manual / Dibatalkan oleh {record.manualOverrideBy || "Admin"}
                </span>
                {record.manualOverrideAt && (
                  <span className="font-normal text-amber-700 tabular">({record.manualOverrideAt})</span>
                )}
              </div>
              {record.manualOverrideReason && (
                <div className="text-amber-800">
                  Alasan Admin: <span className="font-medium">{record.manualOverrideReason}</span>
                </div>
              )}
              {isArchived && (
                <div className="text-[11px] text-amber-700">
                  Foto &amp; koordinat di bawah adalah arsip bukti sebelum status diubah
                  {record.archivedEvidence?.status ? ` (status sebelumnya: ${record.archivedEvidence.status})` : ""}.
                </div>
              )}
            </div>
          )}

          <div className={hasBothPhotos ? "grid grid-cols-2 gap-2.5 sm:gap-3" : "grid grid-cols-1 max-w-[280px] mx-auto"}>
            {photoIn && (
              <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-50 min-w-0">
                <div className="px-2.5 py-1.5 border-b border-slate-200 bg-white flex items-center justify-between gap-1 text-[11px] sm:text-xs">
                  <span className="font-semibold text-slate-800 inline-flex items-center gap-1 truncate">
                    <Camera className="w-3.5 h-3.5 text-brand shrink-0" /> Masuk
                  </span>
                  <span className="tabular font-semibold text-teal-700 shrink-0">{jamMasukDisp}</span>
                </div>
                <div className="bg-slate-900 h-32 sm:h-40 md:h-44 flex items-center justify-center overflow-hidden">
                  <img
                    src={photoIn}
                    alt={`Foto absen masuk ${empName}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="px-2.5 py-1.5 space-y-0.5 text-[11px] text-slate-600">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-0.5 text-slate-500 truncate">
                      <MapPin className="w-3 h-3 shrink-0" /> Jarak
                    </span>
                    <strong className="tabular text-slate-900 shrink-0">
                      {distanceIn !== undefined ? `${distanceIn} m` : "-"}
                    </strong>
                  </div>
                  {latIn !== undefined && lngIn !== undefined && (
                    <div className="tabular text-slate-500 truncate" title={`${latIn.toFixed(5)}, ${lngIn.toFixed(5)}`}>
                      {latIn.toFixed(5)}, {lngIn.toFixed(5)}
                    </div>
                  )}
                </div>
              </div>
            )}

            {photoOut && (
              <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-50 min-w-0">
                <div className="px-2.5 py-1.5 border-b border-slate-200 bg-white flex items-center justify-between gap-1 text-[11px] sm:text-xs">
                  <span className="font-semibold text-slate-800 inline-flex items-center gap-1 truncate">
                    <Camera className="w-3.5 h-3.5 text-brand shrink-0" /> Pulang
                  </span>
                  <span className="tabular font-semibold text-brand shrink-0">{jamPulangDisp}</span>
                </div>
                <div className="bg-slate-900 h-32 sm:h-40 md:h-44 flex items-center justify-center overflow-hidden">
                  <img
                    src={photoOut}
                    alt={`Foto absen pulang ${empName}`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="px-2.5 py-1.5 space-y-0.5 text-[11px] text-slate-600">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-0.5 text-slate-500 truncate">
                      <MapPin className="w-3 h-3 shrink-0" /> Jarak
                    </span>
                    <strong className="tabular text-slate-900 shrink-0">
                      {distanceOut !== undefined ? `${distanceOut} m` : "-"}
                    </strong>
                  </div>
                  {latOut !== undefined && lngOut !== undefined && (
                    <div className="tabular text-slate-500 truncate" title={`${latOut.toFixed(5)}, ${lngOut.toFixed(5)}`}>
                      {latOut.toFixed(5)}, {lngOut.toFixed(5)}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="px-3 py-2 rounded-md bg-slate-50 border border-slate-200 space-y-1 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-slate-600">
                <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{record.shiftName ? `${record.shiftName}: ` : "Shift: "}</span>
                <strong className="tabular text-slate-900">{record.jamMasuk} – {record.jamPulang}</strong>
              </span>
              <span className="tabular font-semibold text-slate-900">
                {record.durasiJam > 0
                  ? `${record.durasiJam} Jam • ${fmtRp(record.nominalUpah)}`
                  : record.status === "Masuk"
                    ? "Sedang bekerja"
                    : `${record.status} • ${fmtRp(record.nominalUpah)}`}
              </span>
            </div>
            {((record.overtimeHours || 0) > 0 || (record.lateMinutes || 0) > 0) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] tabular pt-1 border-t border-slate-200/70">
                {(record.overtimeHours || 0) > 0 && (
                  <span className="text-emerald-700 font-medium">
                    Lembur: +{record.overtimeHours}j ({fmtRp(record.nominalLembur || 0)})
                  </span>
                )}
                {(record.lateMinutes || 0) > 0 && (
                  <span className="text-amber-800 font-medium">
                    Telat {record.lateMinutes} mnt
                    {(record.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(record.nominalDendaTelat || 0)})` : " (Toleransi)"}
                  </span>
                )}
              </div>
            )}
          </div>

          {record.catatan && (
            <div className="text-xs text-slate-600 leading-snug">
              <span className="text-slate-500">Catatan:</span> {record.catatan}
            </div>
          )}
          {isArchived && record.archivedEvidence?.catatan && record.archivedEvidence.catatan !== record.catatan && (
            <div className="text-[11px] text-slate-500 leading-snug">
              <span>Catatan awal saat absen foto:</span> {record.archivedEvidence.catatan}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

export function AttendanceHistoryPdfModal({
  emp,
  loc,
  monthYm,
  records,
  companyName,
  onClose,
}: {
  emp: Employee;
  loc: LocationItem;
  monthYm: string;
  records: AttendanceRecord[];
  companyName: string;
  onClose: () => void;
}) {
  const { data } = useApp();
  const rule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);
  const totalHadir = records.filter((r) => r.durasiJam > 0).length;
  const totalJam = records.reduce((s, r) => s + r.durasiJam, 0);
  const totalLemburJam = records.reduce((s, r) => s + (r.overtimeHours || 0), 0);
  const totalDendaTelat = records.reduce((s, r) => s + (r.nominalDendaTelat || 0), 0);
  const totalUpah = records.reduce((s, r) => s + r.nominalUpah, 0);
  const monthLabel = fmtMonthId(monthYm);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 no-print shrink-0">
          <div className="font-semibold text-base text-slate-900 truncate">
            Riwayat Absensi PDF — {monthLabel}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white text-[13px] font-medium hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" /> Cetak / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-2 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div id="print-slip-area" className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4 text-[13px]">
          <div className="flex items-start justify-between border-b border-slate-200 pb-3.5 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={resolveCompanyLogo(data.settings.companyLogo)}
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_COMPANY_LOGO;
                }}
                alt="Logo"
                className="w-10 h-10 sm:w-11 sm:h-11 object-contain shrink-0 select-none"
              />
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-base text-slate-900 leading-tight">REKAP RIWAYAT ABSENSI</div>
                <div className="text-xs text-slate-500 truncate">{companyName}</div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-semibold text-[13px] sm:text-sm text-slate-900">{monthLabel}</div>
              <div className="text-xs text-slate-500 tabular">Dicetak: {TODAY_DATE}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Nama Karyawan</span>
              <strong className="text-slate-900 text-right truncate">{emp.nama}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Lokasi Pabrik</span>
              <strong className="text-slate-900 text-right truncate">{loc.nama}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">NIK</span>
              <span className="tabular text-slate-800">{emp.nik}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Skema Kerja</span>
              <span className="text-slate-800 text-right truncate">
                {rule.nama} ({rule.wageMode === "block" ? "Blok" : "Per Jam"})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="min-w-0 border border-slate-200 rounded-md p-2.5 sm:p-3 bg-slate-50">
              <div className="text-[11px] sm:text-xs text-slate-500 truncate">Hari Hadir</div>
              <div className="text-sm sm:text-base font-bold tabular text-slate-900 mt-0.5 truncate">{totalHadir} hari</div>
            </div>
            <div className="min-w-0 border border-slate-200 rounded-md p-2.5 sm:p-3 bg-slate-50">
              <div className="text-[11px] sm:text-xs text-slate-500 truncate">Total Jam</div>
              <div className="text-sm sm:text-base font-bold tabular text-slate-900 mt-0.5 truncate">
                {totalJam}j{totalLemburJam > 0 ? ` (+${totalLemburJam}j)` : ""}
              </div>
            </div>
            <div className="min-w-0 border border-slate-200 rounded-md p-2.5 sm:p-3 bg-slate-50">
              <div className="text-[11px] sm:text-xs text-slate-500 truncate">Total Upah Net</div>
              <div className="text-sm sm:text-base font-bold tabular text-brand mt-0.5 truncate">{fmtRp(totalUpah)}</div>
              {totalDendaTelat > 0 && (
                <div className="text-[10px] text-amber-800 tabular truncate">Denda -{fmtRp(totalDendaTelat)}</div>
              )}
            </div>
          </div>

          {/* Tampilan kartu khusus HP (agar tidak overflow/geser kiri-kanan) */}
          <div className="sm:hidden print:hidden space-y-2">
            {records.length === 0 ? (
              <div className="py-5 px-3 text-center text-slate-500 border border-slate-200 rounded-md">
                Tidak ada catatan absensi pada periode ini.
              </div>
            ) : (
              records.map((r) => (
                <div key={r.id} className="border border-slate-200 rounded-md p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular font-semibold text-slate-900">{fmtDateId(r.tanggal)}</span>
                    <span className="text-xs font-semibold text-slate-700">
                      {r.status.trim() !== "" && Number.isInteger(Number(r.status)) ? `${r.status} Jam` : r.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600 tabular">
                    <span className="truncate">
                      {r.shiftName ? `${r.shiftName} • ` : ""}
                      {r.durasiJam > 0 ? `${r.jamMasuk}–${r.jamPulang} WIB` : r.status === "Masuk" ? `Masuk ${r.jamMasuk}` : "-"}
                    </span>
                    <strong className="text-slate-900 shrink-0">{fmtRp(r.nominalUpah)}</strong>
                  </div>
                  {((r.overtimeHours || 0) > 0 || (r.lateMinutes || 0) > 0) && (
                    <div className="flex flex-wrap gap-x-2.5 text-[11px] tabular">
                      {(r.overtimeHours || 0) > 0 && (
                        <span className="text-emerald-700">Lembur +{r.overtimeHours}j ({fmtRp(r.nominalLembur || 0)})</span>
                      )}
                      {(r.lateMinutes || 0) > 0 && (
                        <span className="text-amber-800">
                          Telat {r.lateMinutes}m{(r.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(r.nominalDendaTelat || 0)})` : ""}
                        </span>
                      )}
                    </div>
                  )}
                  {r.catatan && <div className="text-xs text-slate-500 break-words">{r.catatan}</div>}
                </div>
              ))
            )}
          </div>

          {/* Tabel penuh untuk Desktop & Cetak PDF */}
          <table className="hidden sm:table print:table w-full text-left border-collapse border border-slate-200 text-[13px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Shift &amp; Jam</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Catatan / Lembur / Telat</th>
                <th className="py-2.5 px-3 text-right">Upah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-5 px-3 text-center text-slate-500">
                    Tidak ada catatan absensi pada periode ini.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3 tabular font-medium text-slate-900 whitespace-nowrap">
                      {fmtDateId(r.tanggal)}
                    </td>
                    <td className="py-2 px-3 tabular text-slate-700 whitespace-nowrap">
                      <div>
                        {r.durasiJam > 0 ? `${r.jamMasuk}–${r.jamPulang}` : r.status === "Masuk" ? `Masuk ${r.jamMasuk}` : "-"}
                      </div>
                      {r.shiftName && <div className="text-[11px] text-slate-500">{r.shiftName}</div>}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      {r.status.trim() !== "" && Number.isInteger(Number(r.status)) ? `${r.status} Jam` : r.status}
                    </td>
                    <td className="py-2 px-3 text-slate-600 text-xs">
                      <div>{r.catatan || "-"}</div>
                      {(r.overtimeHours || 0) > 0 && (
                        <div className="text-emerald-700 tabular">Lembur +{r.overtimeHours}j (+{fmtRp(r.nominalLembur || 0)})</div>
                      )}
                      {(r.lateMinutes || 0) > 0 && (
                        <div className="text-amber-800 tabular">
                          Telat {r.lateMinutes} mnt{(r.nominalDendaTelat || 0) > 0 ? ` (-${fmtRp(r.nominalDendaTelat || 0)})` : ""}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right tabular font-medium text-slate-900 whitespace-nowrap">
                      {fmtRp(r.nominalUpah)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500 pt-2.5 border-t border-slate-200 tabular">
            <span>Dokumen: ABS-{monthYm.replace("-", "")}-{emp.nik.slice(-6)}</span>
            <span>Sistem HRIS &amp; Koperasi &bull; {records.length} catatan</span>
          </div>
        </div>
      </div>
    </div>
  );
}


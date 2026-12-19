"use client";

import React from "react";
import { Printer, X } from "lucide-react";
import { TODAY_DATE, fmtMonthId, fmtRp, terbilang } from "@/lib/seed";
import type { LocationItem, UccCalculationResult, UccConfig, UccDocumentRecord } from "@/lib/types";
import { UCC_CALC_TYPE_LABELS, makeDefaultInvoiceNumber, makeDefaultUccNumber, maskNikForMitra } from "@/lib/ucc";

interface UccDocumentPrintModalProps {
  mode: "ucc" | "invoice";
  companyName: string;
  location: LocationItem;
  config: UccConfig;
  calc: UccCalculationResult;
  record?: UccDocumentRecord;
  isMitraRole: boolean;
  onClose: () => void;
}

export function UccDocumentPrintModal({
  mode,
  companyName,
  location,
  config,
  calc,
  record,
  isMitraRole,
  onClose,
}: UccDocumentPrintModalProps) {
  const showPrice = !isMitraRole || config.showPricingToMitra;
  const nomorUcc = record?.nomorUcc || makeDefaultUccNumber(location.kode, calc.periode);
  const nomorInv = record?.invoiceNumber || makeDefaultInvoiceNumber(location.kode, calc.periode);
  const isApproved = record?.status === "Disetujui";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Top Control Bar (hidden on print) */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 no-print shrink-0">
          <div className="font-semibold text-base text-slate-900 truncate">
            {mode === "ucc" ? `Pratinjau PDF Berita Acara UCC — ${location.nama}` : `Pratinjau PDF Proforma Invoice — ${location.nama}`}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" /> Cetak / Simpan PDF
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

        {/* Printable Document Content */}
        <div
          id="print-slip-area"
          className="p-5 sm:p-7 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-5 text-[13px] text-slate-800"
        >
          {/* Letterhead */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-slate-900">
            <div className="flex items-center gap-3.5">
              <img
                src="./logo-mark.png"
                alt="Logo Perusahaan"
                className="w-12 h-12 object-contain shrink-0 select-none"
              />
              <div>
                <div className="font-bold text-base text-slate-900 tracking-tight">{companyName}</div>
                <div className="text-xs font-semibold text-brand mt-0.5">
                  {mode === "ucc" ? config.documentTitle : config.invoiceTitle}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Periode {fmtMonthId(calc.periode)} &middot; Cut-Off: {config.cutoffLabel}
                </div>
              </div>
            </div>
            <div className="text-right shrink-0 space-y-1">
              <div className="font-bold text-sm text-slate-900 tabular">
                {mode === "ucc" ? nomorUcc : nomorInv}
              </div>
              <div className="text-xs text-slate-600">
                Status:{" "}
                <strong className={isApproved ? "text-teal-700" : "text-amber-700"}>
                  {isApproved ? "FINAL / DISETUJUI MITRA" : record?.status || "DRAFT BERJALAN"}
                </strong>
              </div>
              {mode === "invoice" && (
                <div className="text-[11px] text-slate-500 tabular">Ref. UCC: {nomorUcc}</div>
              )}
            </div>
          </div>

          {/* Parties Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-3 border-b border-slate-200">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {mode === "invoice" ? "Ditagihkan Kepada (Mitra)" : "Pihak Mitra / Lokasi Penempatan"}
              </div>
              <div className="font-bold text-sm text-slate-900">{location.nama}</div>
              <div className="text-xs text-slate-600">{location.alamat}</div>
              <div className="text-xs text-slate-500 tabular">Kode Unit: {location.kode}</div>
            </div>
            <div className="space-y-1 sm:text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Ringkasan Operasional
              </div>
              <div className="text-xs text-slate-700 tabular">
                Personel Aktif: <strong>{calc.headcount} orang</strong> &middot; Hari Efektif:{" "}
                <strong>{calc.totalHariEfektif} hari</strong>
              </div>
              <div className="text-xs text-slate-700 tabular">
                Jam Kerja: <strong>{calc.totalJamKerja} jam</strong> &middot; Lembur Disetujui:{" "}
                <strong>{calc.totalJamLembur} jam</strong>
              </div>
              {record?.approvedAt && (
                <div className="text-xs text-teal-700 tabular">
                  Disetujui oleh {record.approvedBy} ({record.approvedAt})
                </div>
              )}
            </div>
          </div>

          {/* MODE 1: BERITA ACARA UCC — Per-Employee Table + Optional Cost Table */}
          {mode === "ucc" && (
            <>
              <div className="space-y-2">
                <div className="font-semibold text-sm text-slate-900">
                  A. Rekapitulasi Kehadiran &amp; Jam Kerja Personel
                </div>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-slate-300 bg-slate-50 text-slate-700">
                      <th className="py-2 px-2 text-left font-semibold">No</th>
                      <th className="py-2 px-2 text-left font-semibold">Nama Personel</th>
                      <th className="py-2 px-2 text-left font-semibold">NIK</th>
                      <th className="py-2 px-2 text-right font-semibold">Penuh</th>
                      <th className="py-2 px-2 text-right font-semibold">1/2 Hr</th>
                      <th className="py-2 px-2 text-right font-semibold">Efektif</th>
                      <th className="py-2 px-2 text-right font-semibold">Jam</th>
                      <th className="py-2 px-2 text-right font-semibold">Lembur</th>
                      {showPrice && <th className="py-2 px-2 text-right font-semibold">Biaya Langsung</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {calc.lines.map((line, i) => (
                      <tr key={line.karyawanId}>
                        <td className="py-1.5 px-2 tabular text-slate-500">{i + 1}</td>
                        <td className="py-1.5 px-2 font-medium text-slate-900">{line.nama}</td>
                        <td className="py-1.5 px-2 tabular text-slate-600">
                          {isMitraRole ? maskNikForMitra(line.nik) : line.nik}
                        </td>
                        <td className="py-1.5 px-2 text-right tabular">{line.hariPenuh}</td>
                        <td className="py-1.5 px-2 text-right tabular">{line.hariSetengah}</td>
                        <td className="py-1.5 px-2 text-right tabular font-semibold">{line.hariEfektif}</td>
                        <td className="py-1.5 px-2 text-right tabular">{line.totalJamKerja}j</td>
                        <td className="py-1.5 px-2 text-right tabular">{line.totalJamLembur}j</td>
                        {showPrice && (
                          <td className="py-1.5 px-2 text-right tabular font-medium">
                            {fmtRp(line.totalPersonelBilling)}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
                      <td colSpan={3} className="py-2 px-2">
                        Total ({calc.headcount} Personel)
                      </td>
                      <td className="py-2 px-2 text-right tabular">{calc.totalHariPenuh}</td>
                      <td className="py-2 px-2 text-right tabular">{calc.totalHariSetengah}</td>
                      <td className="py-2 px-2 text-right tabular">{calc.totalHariEfektif}</td>
                      <td className="py-2 px-2 text-right tabular">{calc.totalJamKerja}j</td>
                      <td className="py-2 px-2 text-right tabular">{calc.totalJamLembur}j</td>
                      {showPrice && (
                        <td className="py-2 px-2 text-right tabular">{fmtRp(calc.subtotalDirectCost)}</td>
                      )}
                    </tr>
                  </tfoot>
                </table>
              </div>

              {showPrice && (
                <div className="space-y-2">
                  <div className="font-semibold text-sm text-slate-900">
                    B. Ringkasan Unit Cost Calculation (UCC)
                  </div>
                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full border-collapse text-xs">
                      <tbody className="divide-y divide-slate-200">
                        <tr>
                          <td className="py-2 px-3">
                            Upah Dasar Billing ({calc.totalHariEfektif} hari efektif &times; {fmtRp(config.billingDailyRate)})
                          </td>
                          <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.baseBillingTotal)}</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3">
                            Billing Lembur Disetujui ({calc.totalJamLembur} jam &times; {fmtRp(config.billingOvertimeRate)})
                          </td>
                          <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.otBillingTotal)}</td>
                        </tr>
                        {calc.componentSummaries.map((c) => (
                          <tr key={c.id}>
                            <td className="py-2 px-3">
                              {c.nama}{" "}
                              <span className="text-slate-500">
                                ({UCC_CALC_TYPE_LABELS[c.calcType]}:{" "}
                                {c.calcType === "percent_of_base" ? `${c.value}%` : fmtRp(c.value)})
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(c.nominal)}</td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 font-semibold">
                          <td className="py-2 px-3">Subtotal Biaya Langsung</td>
                          <td className="py-2 px-3 text-right tabular">{fmtRp(calc.subtotalDirectCost)}</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3">
                            Management Fee{" "}
                            {calc.managementFeeMode === "percent"
                              ? `(${calc.managementFeeValue}%)`
                              : calc.managementFeeMode === "flat_per_head"
                                ? `(${fmtRp(calc.managementFeeValue)} × ${calc.headcount} org)`
                                : "(0%)"}
                          </td>
                          <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.managementFeeNominal)}</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3">
                            PPN{" "}
                            {calc.ppnMode === "fee_only"
                              ? `${calc.ppnPercent}% atas Management Fee`
                              : calc.ppnMode === "total"
                                ? `${calc.ppnPercent}% atas Total DPP`
                                : "0%"}
                          </td>
                          <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.ppnNominal)}</td>
                        </tr>
                        <tr className="bg-slate-100 font-bold text-slate-900 text-[13px]">
                          <td className="py-2.5 px-3">Total Nilai UCC (Dasar Invoice)</td>
                          <td className="py-2.5 px-3 text-right tabular">{fmtRp(calc.grandTotal)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="text-xs italic text-slate-600">
                    Terbilang: <strong>{terbilang(calc.grandTotal)}</strong>
                  </div>
                </div>
              )}
            </>
          )}

          {/* MODE 2: PROFORMA / DASAR INVOICE */}
          {mode === "invoice" && (
            <div className="space-y-4">
              <table className="w-full border-collapse text-xs border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                    <th className="py-2.5 px-3 text-left font-semibold">No</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Uraian Tagihan</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Volume / Dasar</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Tarif</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Jumlah (Rp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="py-2 px-3 tabular text-slate-500">1</td>
                    <td className="py-2 px-3 font-medium text-slate-900">
                      Jasa Tenaga Kerja — Upah Dasar Harian ({location.nama})
                    </td>
                    <td className="py-2 px-3 text-right tabular">{calc.totalHariEfektif} hari efektif</td>
                    <td className="py-2 px-3 text-right tabular">{fmtRp(config.billingDailyRate)}</td>
                    <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.baseBillingTotal)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 tabular text-slate-500">2</td>
                    <td className="py-2 px-3 font-medium text-slate-900">Jasa Lembur Disetujui</td>
                    <td className="py-2 px-3 text-right tabular">{calc.totalJamLembur} jam</td>
                    <td className="py-2 px-3 text-right tabular">{fmtRp(config.billingOvertimeRate)}</td>
                    <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.otBillingTotal)}</td>
                  </tr>
                  {calc.componentSummaries.map((c, idx) => (
                    <tr key={c.id}>
                      <td className="py-2 px-3 tabular text-slate-500">{idx + 3}</td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900">{c.nama}</div>
                        {c.catatan && <div className="text-[11px] text-slate-500">{c.catatan}</div>}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600">{UCC_CALC_TYPE_LABELS[c.calcType]}</td>
                      <td className="py-2 px-3 text-right tabular">
                        {c.calcType === "percent_of_base" ? `${c.value}%` : fmtRp(c.value)}
                      </td>
                      <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(c.nominal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900">Terbilang</div>
                  <div className="italic text-slate-700 leading-relaxed">{terbilang(calc.grandTotal)}</div>
                  <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
                    Dokumen ini diterbitkan berdasarkan Berita Acara UCC nomor <strong>{nomorUcc}</strong> yang telah diverifikasi bersama.
                  </div>
                </div>

                <div className="border border-slate-200 rounded-md p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal Biaya Langsung</span>
                    <span className="tabular font-medium">{fmtRp(calc.subtotalDirectCost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Management Fee
                      {calc.managementFeeMode === "percent" ? ` (${calc.managementFeeValue}%)` : ""}
                    </span>
                    <span className="tabular font-medium">{fmtRp(calc.managementFeeNominal)}</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 font-semibold">
                    <span>Total DPP</span>
                    <span className="tabular">{fmtRp(calc.dppTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      PPN{" "}
                      {calc.ppnMode === "fee_only"
                        ? `(${calc.ppnPercent}% × Fee)`
                        : calc.ppnMode === "total"
                          ? `(${calc.ppnPercent}% × DPP)`
                          : "(0%)"}
                    </span>
                    <span className="tabular font-medium">{fmtRp(calc.ppnNominal)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-bold text-slate-900">
                    <span>Grand Total Tagihan</span>
                    <span className="tabular">{fmtRp(calc.grandTotal)}</span>
                  </div>
                  {calc.pph23Enabled && calc.pph23Nominal > 0 && (
                    <div className="pt-2 border-t border-dashed border-slate-300 space-y-1 text-[11px] text-slate-600">
                      <div className="flex justify-between">
                        <span>Estimasi Potongan PPh 23 ({calc.pph23Percent}% × Fee)</span>
                        <span className="tabular">- {fmtRp(calc.pph23Nominal)}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-slate-900 text-xs">
                        <span>Net Dibayar Mitra</span>
                        <span className="tabular">{fmtRp(calc.netPayableAfterPph23)}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Signatures Block */}
          <div className="grid grid-cols-2 gap-8 pt-6">
            <div className="text-center space-y-12">
              <div>
                <div className="text-xs text-slate-500">Dibuat &amp; Diajukan oleh,</div>
                <div className="font-semibold text-xs text-slate-900 mt-0.5">{config.signers.vendorTitle}</div>
              </div>
              <div>
                <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                  {config.signers.vendorName}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{companyName}</div>
              </div>
            </div>

            <div className="text-center space-y-12">
              <div>
                <div className="text-xs text-slate-500">Diperiksa &amp; Disetujui oleh,</div>
                <div className="font-semibold text-xs text-slate-900 mt-0.5">{config.signers.mitraTitle}</div>
              </div>
              <div>
                <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                  {record?.approvedBy || config.signers.mitraName}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{location.nama}</div>
              </div>
            </div>
          </div>

          {/* Document Footer */}
          <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 pt-3 border-t border-slate-200 tabular">
            <span>
              Dokumen: {mode === "ucc" ? nomorUcc : nomorInv} &middot; Dicetak: {TODAY_DATE} WIB
            </span>
            <span>{companyName}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

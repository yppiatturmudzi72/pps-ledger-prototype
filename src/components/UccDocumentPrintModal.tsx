"use client";

import React from "react";
import { Printer, X } from "lucide-react";
import { TODAY_DATE, fmtDateId, fmtMonthId, fmtRp, terbilang } from "@/lib/seed";
import type {
  AppSettings,
  LocationItem,
  UccCalculationResult,
  UccConfig,
  UccDocumentRecord,
} from "@/lib/types";
import {
  UCC_CALC_TYPE_LABELS,
  makeDefaultHandoverNumber,
  makeDefaultInvoiceNumber,
  makeDefaultUccNumber,
  maskNikForMitra,
} from "@/lib/ucc";
import { FormalLetterhead, FormalMetaRow } from "./FormalLetterhead";

interface UccDocumentPrintModalProps {
  mode: "ucc" | "invoice" | "handover";
  settings: AppSettings;
  location: LocationItem;
  config: UccConfig;
  calc: UccCalculationResult;
  record?: UccDocumentRecord;
  isMitraRole: boolean;
  onClose: () => void;
}

export function UccDocumentPrintModal({
  mode,
  settings,
  location,
  config,
  calc,
  record,
  isMitraRole,
  onClose,
}: UccDocumentPrintModalProps) {
  const companyName = settings.companyName;
  const companyCity = settings.companyCity?.trim();
  const isPkp = settings.isPkp !== false;
  const showPrice = !isMitraRole || config.showPricingToMitra;
  const finalGrandTotal =
    calc.pph23Enabled && calc.pph23Nominal > 0 ? calc.netPayableAfterPph23 : calc.grandTotal;

  const nomorUcc = record?.nomorUcc || makeDefaultUccNumber(location.kode, calc.periode);
  const nomorInv = record?.invoiceNumber || makeDefaultInvoiceNumber(location.kode, calc.periode);
  const nomorTti = makeDefaultHandoverNumber(location.kode, calc.periode);
  const dateCityLine = companyCity
    ? `${companyCity}, ${fmtDateId(TODAY_DATE)}`
    : fmtDateId(TODAY_DATE);

  // Hitung SLA hanya bila diisi di konfigurasi Mitra (Zero-Clutter SaaS)
  const activeSlaClauses = (config.customSlaClauses || []).filter(
    (cl) => cl.active && (cl.label.trim() || cl.target.trim())
  );
  const hasTargetHeadcount = Boolean(config.slaTargetHeadcount && config.slaTargetHeadcount > 0);
  const hasMinAtt = Boolean(
    config.slaMinAttendancePercent && config.slaMinAttendancePercent > 0
  );
  const hasAnySla = hasTargetHeadcount || hasMinAtt || activeSlaClauses.length > 0;

  const totalScheduledDays = calc.lines.reduce(
    (sum, line) => sum + line.hariHadir + line.hariTidakHadir,
    0
  );
  const actualAttPercent =
    totalScheduledDays > 0
      ? Math.round((calc.totalHariHadir / totalScheduledDays) * 1000) / 10
      : 100;
  const headcountFulfillmentPercent = hasTargetHeadcount
    ? Math.round((calc.headcount / (config.slaTargetHeadcount || 1)) * 1000) / 10
    : 100;

  // Daftar kelengkapan berkas serah terima (otomatis menyesuaikan PKP & Kontrak)
  const handoverChecklist: { doc: string; ref: string; copies: string }[] = [
    {
      doc: "Invoice / Proforma Invoice Asli Bermeterai",
      ref: `No. ${nomorInv}`,
      copies: "1 Asli + 1 Copy",
    },
    {
      doc: "Berita Acara Kehadiran & UCC Tervalidasi",
      ref: `No. ${nomorUcc}${record?.approvedBy ? ` (Disetujui ${record.approvedBy})` : ""}`,
      copies: "1 Set",
    },
    {
      doc: "Lampiran Rekapitulasi Absensi & Lembur Personel",
      ref: `${calc.headcount} personel · ${calc.totalHariEfektif} hari efektif · ${calc.totalJamLembur} jam lembur`,
      copies: "1 Set",
    },
  ];
  if (isPkp && calc.ppnMode !== "none") {
    handoverChecklist.push({
      doc: "Faktur Pajak / e-Faktur PPN",
      ref: `PPN ${calc.ppnPercent}%${showPrice ? ` (${fmtRp(calc.ppnNominal)})` : ""}`,
      copies: "1 Lembar",
    });
  }
  handoverChecklist.push({
    doc: "Salinan Kontrak / PKS / PO Pendukung Penagihan",
    ref: config.contractNumber?.trim()
      ? `Ref. ${config.contractNumber.trim()}`
      : "Sesuai ketentuan penagihan mitra",
    copies: "1 Copy",
  });

  const hasBankInfo = Boolean(settings.invoiceBankAccount?.trim());

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Top Control Bar (hidden on print) */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 no-print shrink-0">
          <div className="font-semibold text-base text-slate-900 truncate">
            {mode === "ucc"
              ? `Pratinjau PDF Berita Acara UCC — ${location.nama}`
              : mode === "invoice"
                ? `Pratinjau PDF Proforma Invoice — ${location.nama}`
                : `Pratinjau Surat Serah Terima Invoice — ${location.nama}`}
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
          className="p-6 sm:p-8 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-5 text-[13px] text-slate-800"
        >
          {/* KOP SURAT RESMI */}
          <FormalLetterhead settings={settings} />

          {/* ================================================================
              MODE 1: BERITA ACARA KEHADIRAN & UCC (FORMAT SURAT RESMI VERTIKAL)
          ================================================================ */}
          {mode === "ucc" && (
            <div className="space-y-5">
              {/* Judul & Nomor Surat di Tengah */}
              <div className="text-center space-y-1 pt-1">
                <h1 className="font-bold text-[15px] text-slate-900 uppercase tracking-wide underline underline-offset-4">
                  {config.documentTitle}
                </h1>
                <div className="text-xs text-slate-700 tabular">Nomor: {nomorUcc}</div>
              </div>

              {/* Metadata Surat Rata Kiri dengan Titik Dua Sejajar */}
              <div className="text-xs">
                <table className="w-full border-collapse">
                  <tbody>
                    <FormalMetaRow
                      label="Perusahaan Mitra"
                      value={
                        <strong>
                          {location.nama} ({location.kode})
                        </strong>
                      }
                    />
                    <FormalMetaRow label="Alamat Penempatan" value={location.alamat || "-"} />
                    {config.contractNumber?.trim() && (
                      <FormalMetaRow
                        label="No. Kontrak / PKS / PO"
                        value={<span className="tabular font-medium">{config.contractNumber.trim()}</span>}
                      />
                    )}
                    <FormalMetaRow
                      label="Periode Penilaian"
                      value={
                        <>
                          <strong>{fmtMonthId(calc.periode)}</strong> ({config.cutoffLabel})
                        </>
                      }
                    />
                    <FormalMetaRow
                      label="Rekap Operasional"
                      value={
                        <span className="tabular">
                          {calc.headcount} personel &middot; {calc.totalHariEfektif} hari efektif &middot;{" "}
                          {calc.totalJamKerja} jam kerja &middot; {calc.totalJamLembur} jam lembur disetujui
                        </span>
                      }
                    />
                    {record?.approvedAt && (
                      <FormalMetaRow
                        label="Verifikasi Mitra"
                        value={
                          <span className="tabular">
                            Disetujui oleh <strong>{record.approvedBy}</strong> ({record.approvedAt})
                          </span>
                        }
                      />
                    )}
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed text-justify">
                Pada periode <strong>{fmtMonthId(calc.periode)}</strong>, bersama ini disampaikan rekapitulasi
                kehadiran, jam kerja, lembur tervalidasi{showPrice ? ", serta perhitungan biaya jasa tenaga kerja (Unit Cost Calculation)" : ""}{" "}
                untuk penempatan personel <strong>{companyName}</strong> di <strong>{location.nama}</strong> dengan
                rincian sebagai berikut:
              </p>

              {/* A. Tabel Kehadiran Personel */}
              <div className="space-y-2">
                <div className="font-semibold text-xs uppercase tracking-wide text-slate-900">
                  A. Rekapitulasi Kehadiran &amp; Jam Kerja Personel
                </div>
                <table className="w-full border-collapse text-xs border border-slate-300">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-100 text-slate-800">
                      <th className="py-2 px-2 text-left font-semibold border-r border-slate-200 w-8">No</th>
                      <th className="py-2 px-2 text-left font-semibold border-r border-slate-200">Nama Personel</th>
                      <th className="py-2 px-2 text-left font-semibold border-r border-slate-200">NIK</th>
                      <th className="py-2 px-2 text-right font-semibold border-r border-slate-200">Penuh</th>
                      <th className="py-2 px-2 text-right font-semibold border-r border-slate-200">1/2 Hr</th>
                      <th className="py-2 px-2 text-right font-semibold border-r border-slate-200">Efektif</th>
                      <th className="py-2 px-2 text-right font-semibold border-r border-slate-200">Jam</th>
                      <th className="py-2 px-2 text-right font-semibold border-r border-slate-200">Lembur</th>
                      {showPrice && (
                        <>
                          <th className="py-2 px-2 text-right font-semibold border-r border-slate-200 whitespace-nowrap">
                            Tarif / Hari
                          </th>
                          <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">Biaya Langsung</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {calc.lines.map((line, i) => (
                      <tr key={line.karyawanId}>
                        <td className="py-1.5 px-2 tabular text-slate-600 border-r border-slate-200">{i + 1}</td>
                        <td className="py-1.5 px-2 font-medium text-slate-900 border-r border-slate-200">{line.nama}</td>
                        <td className="py-1.5 px-2 tabular text-slate-600 border-r border-slate-200">
                          {isMitraRole ? maskNikForMitra(line.nik) : line.nik}
                        </td>
                        <td className="py-1.5 px-2 text-right tabular border-r border-slate-200">{line.hariPenuh}</td>
                        <td className="py-1.5 px-2 text-right tabular border-r border-slate-200">{line.hariSetengah}</td>
                        <td className="py-1.5 px-2 text-right tabular font-semibold border-r border-slate-200">
                          {line.hariEfektif}
                        </td>
                        <td className="py-1.5 px-2 text-right tabular border-r border-slate-200">{line.totalJamKerja}j</td>
                        <td className="py-1.5 px-2 text-right tabular border-r border-slate-200">{line.totalJamLembur}j</td>
                        {showPrice && (
                          <>
                            <td className="py-1.5 px-2 text-right tabular text-slate-700 border-r border-slate-200 whitespace-nowrap">
                              {fmtRp(config.billingDailyRate)}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular font-medium whitespace-nowrap">
                              {fmtRp(line.totalPersonelBilling)}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
                      <td colSpan={3} className="py-2 px-2 border-r border-slate-200">
                        Total ({calc.headcount} Personel)
                      </td>
                      <td className="py-2 px-2 text-right tabular border-r border-slate-200">{calc.totalHariPenuh}</td>
                      <td className="py-2 px-2 text-right tabular border-r border-slate-200">{calc.totalHariSetengah}</td>
                      <td className="py-2 px-2 text-right tabular border-r border-slate-200">{calc.totalHariEfektif}</td>
                      <td className="py-2 px-2 text-right tabular border-r border-slate-200">{calc.totalJamKerja}j</td>
                      <td className="py-2 px-2 text-right tabular border-r border-slate-200">{calc.totalJamLembur}j</td>
                      {showPrice && (
                        <>
                          <td className="py-2 px-2 text-right tabular text-slate-400 border-r border-slate-200">
                            &mdash;
                          </td>
                          <td className="py-2 px-2 text-right tabular whitespace-nowrap">
                            {fmtRp(calc.subtotalDirectCost)}
                          </td>
                        </>
                      )}
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* B. Ringkasan Unit Cost Calculation */}
              {showPrice && (
                <div className="space-y-2">
                  <div className="font-semibold text-xs uppercase tracking-wide text-slate-900">
                    B. Ringkasan Perhitungan Unit Cost Calculation (UCC)
                  </div>
                  <table className="w-full border-collapse text-xs border border-slate-300">
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="py-2 px-3">
                          Upah Dasar Billing ({calc.totalHariEfektif} hari efektif &times; {fmtRp(config.billingDailyRate)})
                        </td>
                        <td className="py-2 px-3 text-right tabular font-medium w-40">{fmtRp(calc.baseBillingTotal)}</td>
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
                      {calc.ppnMode !== "none" && (
                        <tr>
                          <td className="py-2 px-3">
                            PPN{" "}
                            {calc.ppnMode === "fee_only"
                              ? `${calc.ppnPercent}% atas Management Fee`
                              : `${calc.ppnPercent}% atas Total DPP`}
                          </td>
                          <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.ppnNominal)}</td>
                        </tr>
                      )}
                      {calc.pph23Enabled && calc.pph23Nominal > 0 && (
                        <tr>
                          <td className="py-2 px-3">
                            Potongan PPh Pasal 23 ({calc.pph23Percent}% atas Management Fee)
                          </td>
                          <td className="py-2 px-3 text-right tabular font-medium text-red-700">
                            - {fmtRp(calc.pph23Nominal)}
                          </td>
                        </tr>
                      )}
                      <tr className="bg-slate-100 font-bold text-slate-900 text-[13px]">
                        <td className="py-2.5 px-3">Grand Total Tagihan (UCC)</td>
                        <td className="py-2.5 px-3 text-right tabular">{fmtRp(finalGrandTotal)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="text-xs text-slate-700">
                    Terbilang: <em className="font-semibold">{terbilang(finalGrandTotal)}</em>
                  </div>
                </div>
              )}

              {/* C. Evaluasi & Klausul SLA Mitra (OTOMATIS TAMPIL HANYA JIKA DIISI) */}
              {hasAnySla && (
                <div className="space-y-2">
                  <div className="font-semibold text-xs uppercase tracking-wide text-slate-900">
                    {showPrice ? "C." : "B."} Ringkasan Pemenuhan Service Level Agreement (SLA) Mitra
                  </div>
                  <table className="w-full border-collapse text-xs border border-slate-300">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                        <th className="py-2 px-2.5 text-left font-semibold border-r border-slate-200 w-9">No</th>
                        <th className="py-2 px-2.5 text-left font-semibold border-r border-slate-200">
                          Parameter SLA
                        </th>
                        <th className="py-2 px-2.5 text-left font-semibold border-r border-slate-200">
                          Target / Ketentuan Kontrak
                        </th>
                        <th className="py-2 px-2.5 text-left font-semibold">Realisasi / Catatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(() => {
                        let rowNo = 0;
                        const rows: React.ReactNode[] = [];
                        if (hasTargetHeadcount) {
                          rowNo += 1;
                          rows.push(
                            <tr key="sla-hc">
                              <td className="py-2 px-2.5 tabular text-slate-600 border-r border-slate-200">{rowNo}</td>
                              <td className="py-2 px-2.5 font-medium text-slate-900 border-r border-slate-200">
                                Pemenuhan Kuota Personel
                              </td>
                              <td className="py-2 px-2.5 tabular border-r border-slate-200">
                                {config.slaTargetHeadcount} personel aktif
                              </td>
                              <td className="py-2 px-2.5 tabular">
                                Aktual: <strong>{calc.headcount} personel</strong> ({headcountFulfillmentPercent}%{" "}
                                {calc.headcount >= (config.slaTargetHeadcount || 0) ? "— Tercapai" : "— Di bawah kuota"})
                              </td>
                            </tr>
                          );
                        }
                        if (hasMinAtt) {
                          rowNo += 1;
                          rows.push(
                            <tr key="sla-att">
                              <td className="py-2 px-2.5 tabular text-slate-600 border-r border-slate-200">{rowNo}</td>
                              <td className="py-2 px-2.5 font-medium text-slate-900 border-r border-slate-200">
                                Tingkat Kehadiran Personel
                              </td>
                              <td className="py-2 px-2.5 tabular border-r border-slate-200">
                                Minimal {config.slaMinAttendancePercent}%
                              </td>
                              <td className="py-2 px-2.5 tabular">
                                Realisasi: <strong>{actualAttPercent}%</strong> (
                                {actualAttPercent >= (config.slaMinAttendancePercent || 0)
                                  ? "Memenuhi SLA"
                                  : "Perlu Evaluasi"}
                                )
                              </td>
                            </tr>
                          );
                        }
                        activeSlaClauses.forEach((cl) => {
                          rowNo += 1;
                          rows.push(
                            <tr key={cl.id}>
                              <td className="py-2 px-2.5 tabular text-slate-600 border-r border-slate-200">{rowNo}</td>
                              <td className="py-2 px-2.5 font-medium text-slate-900 border-r border-slate-200">
                                {cl.label}
                              </td>
                              <td className="py-2 px-2.5 border-r border-slate-200">{cl.target}</td>
                              <td className="py-2 px-2.5 text-slate-600">Sesuai pemantauan operasional</td>
                            </tr>
                          );
                        });
                        return rows;
                      })()}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-xs text-slate-700 leading-relaxed text-justify">
                Demikian Berita Acara ini dibuat dengan sebenar-benarnya untuk dipergunakan sebagai dasar verifikasi
                bersama dan penerbitan tagihan periode <strong>{fmtMonthId(calc.periode)}</strong>.
              </p>

              {/* Tanda Tangan Berita Acara */}
              <div className="pt-4 space-y-4">
                <div className="text-right text-xs text-slate-700">{dateCityLine}</div>
                <div className="grid grid-cols-2 gap-8">
                  <div className="text-center space-y-14">
                    <div>
                      <div className="text-xs text-slate-600">Dibuat &amp; Diajukan oleh,</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">{config.signers.vendorTitle}</div>
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        {config.signers.vendorName}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{companyName}</div>
                    </div>
                  </div>
                  <div className="text-center space-y-14">
                    <div>
                      <div className="text-xs text-slate-600">Diperiksa &amp; Disetujui oleh,</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">{config.signers.mitraTitle}</div>
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        {record?.approvedBy || config.signers.mitraName}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{location.nama}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              MODE 2: PROFORMA INVOICE (FORMAT FAKTUR 2 KOLOM BERSIH)
          ================================================================ */}
          {mode === "invoice" && (
            <div className="space-y-5">
              {/* Judul Faktur */}
              <div className="text-center space-y-0.5 pt-1">
                <h1 className="font-bold text-[15px] text-slate-900 uppercase tracking-wide underline underline-offset-4">
                  {config.invoiceTitle}
                </h1>
              </div>

              {/* 2 Kolom Billing Header — Kiri: Ditagihkan Kepada, Kanan: Detail Faktur Rata Kiri Sejajar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-3.5 border-b border-slate-300 text-xs">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Ditagihkan Kepada (Mitra):
                  </div>
                  <div className="font-bold text-sm text-slate-900">{location.nama}</div>
                  {location.alamat && <div className="text-slate-700 leading-snug">{location.alamat}</div>}
                  <div className="text-slate-600 tabular">Kode Unit: {location.kode}</div>
                  {config.mitraNpwp?.trim() && (
                    <div className="text-slate-700 tabular">NPWP Mitra: {config.mitraNpwp.trim()}</div>
                  )}
                </div>

                <div>
                  <table className="w-full border-collapse">
                    <tbody>
                      <FormalMetaRow
                        label="Nomor Invoice"
                        labelWidthClass="w-32"
                        value={<strong className="tabular">{nomorInv}</strong>}
                      />
                      <FormalMetaRow
                        label="Tanggal Terbit"
                        labelWidthClass="w-32"
                        value={<span className="tabular">{fmtDateId(TODAY_DATE)}</span>}
                      />
                      <FormalMetaRow
                        label="Ref. BA UCC"
                        labelWidthClass="w-32"
                        value={<span className="tabular">{nomorUcc}</span>}
                      />
                      {config.contractNumber?.trim() && (
                        <FormalMetaRow
                          label="No. Kontrak / PO"
                          labelWidthClass="w-32"
                          value={<span className="tabular">{config.contractNumber.trim()}</span>}
                        />
                      )}
                      <FormalMetaRow
                        label="Periode Jasa"
                        labelWidthClass="w-32"
                        value={
                          <span>
                            {fmtMonthId(calc.periode)} ({config.cutoffLabel})
                          </span>
                        }
                      />
                      {config.topDays && config.topDays > 0 ? (
                        <FormalMetaRow
                          label="Jatuh Tempo (TOP)"
                          labelWidthClass="w-32"
                          value={<span className="tabular">{config.topDays} hari kalender sejak berkas diterima</span>}
                        />
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tabel Rincian Tagihan */}
              <table className="w-full border-collapse text-xs border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-200 w-10">No</th>
                    <th className="py-2.5 px-3 text-left font-semibold border-r border-slate-200">Uraian Tagihan</th>
                    <th className="py-2.5 px-3 text-right font-semibold border-r border-slate-200">Volume / Dasar</th>
                    <th className="py-2.5 px-3 text-right font-semibold border-r border-slate-200">Tarif</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Jumlah (Rp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="py-2 px-3 tabular text-slate-600 border-r border-slate-200">1</td>
                    <td className="py-2 px-3 font-medium text-slate-900 border-r border-slate-200">
                      Jasa Tenaga Kerja — Upah Dasar Harian ({location.nama})
                    </td>
                    <td className="py-2 px-3 text-right tabular border-r border-slate-200">
                      {calc.totalHariEfektif} hari efektif
                    </td>
                    <td className="py-2 px-3 text-right tabular border-r border-slate-200">
                      {fmtRp(config.billingDailyRate)}
                    </td>
                    <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.baseBillingTotal)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 tabular text-slate-600 border-r border-slate-200">2</td>
                    <td className="py-2 px-3 font-medium text-slate-900 border-r border-slate-200">
                      Jasa Lembur Disetujui
                    </td>
                    <td className="py-2 px-3 text-right tabular border-r border-slate-200">{calc.totalJamLembur} jam</td>
                    <td className="py-2 px-3 text-right tabular border-r border-slate-200">
                      {fmtRp(config.billingOvertimeRate)}
                    </td>
                    <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(calc.otBillingTotal)}</td>
                  </tr>
                  {calc.componentSummaries.map((c, idx) => (
                    <tr key={c.id}>
                      <td className="py-2 px-3 tabular text-slate-600 border-r border-slate-200">{idx + 3}</td>
                      <td className="py-2 px-3 border-r border-slate-200">
                        <div className="font-medium text-slate-900">{c.nama}</div>
                        {c.catatan && <div className="text-[11px] text-slate-500">{c.catatan}</div>}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600 border-r border-slate-200">
                        {UCC_CALC_TYPE_LABELS[c.calcType]}
                      </td>
                      <td className="py-2 px-3 text-right tabular border-r border-slate-200">
                        {c.calcType === "percent_of_base" ? `${c.value}%` : fmtRp(c.value)}
                      </td>
                      <td className="py-2 px-3 text-right tabular font-medium">{fmtRp(c.nominal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Terbilang + Rekening Pembayaran & Ringkasan Nominal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-3 text-xs">
                  <div className="p-3.5 rounded border border-slate-300 bg-slate-50/70 space-y-1">
                    <div className="font-semibold text-slate-900">Terbilang:</div>
                    <div className="italic text-slate-800 leading-relaxed">{terbilang(finalGrandTotal)}</div>
                  </div>

                  {hasBankInfo && (
                    <div className="p-3.5 rounded border border-slate-300 space-y-1">
                      <div className="font-semibold text-slate-900">Pembayaran mohon ditransfer ke:</div>
                      <table className="w-full border-collapse">
                        <tbody>
                          {settings.invoiceBankName?.trim() && (
                            <FormalMetaRow
                              label="Bank"
                              labelWidthClass="w-24"
                              value={settings.invoiceBankName.trim()}
                            />
                          )}
                          <FormalMetaRow
                            label="No. Rekening"
                            labelWidthClass="w-24"
                            value={<strong className="tabular">{settings.invoiceBankAccount?.trim()}</strong>}
                          />
                          <FormalMetaRow
                            label="Atas Nama"
                            labelWidthClass="w-24"
                            value={<strong>{settings.invoiceBankHolder?.trim() || companyName}</strong>}
                          />
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="border border-slate-300 rounded p-3.5 space-y-2 text-xs">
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
                  {calc.ppnMode !== "none" && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        PPN{" "}
                        {calc.ppnMode === "fee_only"
                          ? `(${calc.ppnPercent}% × Fee)`
                          : `(${calc.ppnPercent}% × DPP)`}
                      </span>
                      <span className="tabular font-medium">{fmtRp(calc.ppnNominal)}</span>
                    </div>
                  )}
                  {calc.pph23Enabled && calc.pph23Nominal > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        Potongan PPh Pasal 23 ({calc.pph23Percent}% × Fee)
                      </span>
                      <span className="tabular font-medium text-red-700">- {fmtRp(calc.pph23Nominal)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-bold text-slate-900">
                    <span>Grand Total Tagihan</span>
                    <span className="tabular">{fmtRp(finalGrandTotal)}</span>
                  </div>
                </div>
              </div>

              {/* Tanda Tangan Invoice */}
              <div className="pt-4 flex justify-end">
                <div className="text-center w-64 space-y-14">
                  <div>
                    <div className="text-xs text-slate-700">{dateCityLine}</div>
                    <div className="text-xs text-slate-600 mt-1">Hormat kami,</div>
                    <div className="font-semibold text-xs text-slate-900 mt-0.5">{companyName}</div>
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                      {record?.invoiceIssuedBy || config.signers.vendorName}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">Finance &amp; Billing</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              MODE 3: SURAT TANDA TERIMA & SERAH TERIMA DOKUMEN TAGIHAN
              (FORMAT SURAT RESMI INDONESIA — VERTIKAL, RATA KIRI SEJAJAR, TANPA BADGE STATUS)
          ================================================================ */}
          {mode === "handover" && (
            <div className="space-y-5">
              {/* Judul & Nomor Surat di Tengah */}
              <div className="text-center space-y-1 pt-1">
                <h1 className="font-bold text-[15px] text-slate-900 uppercase tracking-wide underline underline-offset-4">
                  SURAT TANDA TERIMA &amp; SERAH TERIMA DOKUMEN TAGIHAN
                </h1>
                <div className="text-xs text-slate-700 tabular">Nomor: {nomorTti}</div>
              </div>

              {/* Metadata Surat Resmi Rata Kiri (Titik Dua Sejajar — Tidak Dipecah Kiri-Kanan) */}
              <div className="text-xs">
                <table className="w-full border-collapse">
                  <tbody>
                    <FormalMetaRow
                      label="Kepada Yth."
                      value={
                        <>
                          Bagian Keuangan / Accounts Payable (AP) — <strong>{location.nama}</strong>
                        </>
                      }
                    />
                    <FormalMetaRow label="Alamat Mitra" value={location.alamat || "-"} />
                    {config.contractNumber?.trim() && (
                      <FormalMetaRow
                        label="No. Kontrak / PKS / PO"
                        value={<span className="tabular font-medium">{config.contractNumber.trim()}</span>}
                      />
                    )}
                    <FormalMetaRow
                      label="Nomor Invoice"
                      value={<strong className="tabular">{nomorInv}</strong>}
                    />
                    <FormalMetaRow
                      label="Nomor Berita Acara UCC"
                      value={<span className="tabular font-medium">{nomorUcc}</span>}
                    />
                    <FormalMetaRow
                      label="Periode Penagihan"
                      value={
                        <>
                          <strong>{fmtMonthId(calc.periode)}</strong> ({config.cutoffLabel})
                        </>
                      }
                    />
                    {showPrice && (
                      <FormalMetaRow
                        label="Nilai Tagihan"
                        value={
                          <div>
                            <strong className="tabular text-[13px]">{fmtRp(finalGrandTotal)}</strong>
                            {calc.pph23Enabled && calc.pph23Nominal > 0 && (
                              <span className="text-slate-600 tabular">
                                {" "}
                                (Grand Total setelah potongan PPh 23 {calc.pph23Percent}%)
                              </span>
                            )}
                            <div className="text-[11px] italic text-slate-600 mt-0.5">
                              Terbilang: {terbilang(finalGrandTotal)}
                            </div>
                          </div>
                        }
                      />
                    )}
                    <FormalMetaRow
                      label="Termin Pembayaran (TOP)"
                      value={
                        config.topDays && config.topDays > 0
                          ? `${config.topDays} hari kalender sejak berkas diterima lengkap`
                          : "Sesuai Perjanjian Kerja Sama (PKS)"
                      }
                    />
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed text-justify">
                Dengan hormat, bersama surat ini <strong>{companyName}</strong> menyerahkan kelengkapan berkas
                penagihan jasa tenaga kerja periode <strong>{fmtMonthId(calc.periode)}</strong> untuk penempatan{" "}
                <strong>{location.nama}</strong> dengan rincian dokumen sebagai berikut:
              </p>

              {/* Tabel Checklist Kelengkapan Berkas */}
              <div className="space-y-2">
                <div className="font-semibold text-xs uppercase tracking-wide text-slate-900">
                  Daftar Kelengkapan Berkas yang Diserahkan
                </div>
                <table className="w-full border-collapse text-xs border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                      <th className="py-2 px-2.5 text-left font-semibold border-r border-slate-200 w-9">No</th>
                      <th className="py-2 px-2.5 text-left font-semibold border-r border-slate-200">Nama Dokumen</th>
                      <th className="py-2 px-2.5 text-left font-semibold border-r border-slate-200">
                        Referensi / Keterangan
                      </th>
                      <th className="py-2 px-2.5 text-center font-semibold border-r border-slate-200 w-24">
                        Rangkap
                      </th>
                      <th className="py-2 px-2.5 text-center font-semibold w-16">Cek</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {handoverChecklist.map((item, idx) => (
                      <tr key={item.doc}>
                        <td className="py-2 px-2.5 tabular text-slate-600 border-r border-slate-200">{idx + 1}</td>
                        <td className="py-2 px-2.5 font-medium text-slate-900 border-r border-slate-200">
                          {item.doc}
                        </td>
                        <td className="py-2 px-2.5 tabular text-slate-700 border-r border-slate-200">{item.ref}</td>
                        <td className="py-2 px-2.5 text-center text-slate-700 border-r border-slate-200">
                          {item.copies}
                        </td>
                        <td className="py-2 px-2.5 text-center font-semibold text-slate-800">[ &nbsp; ]</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-3 rounded border border-slate-300 bg-slate-50/70 text-[11px] text-slate-700 leading-relaxed text-justify">
                <strong>Catatan Jatuh Tempo (TOP):</strong> Tanggal penerimaan, tanda tangan, serta stempel resmi
                bagian Keuangan / AP Mitra pada surat tanda terima ini menjadi bukti sah kelengkapan berkas dan dasar
                dimulainya perhitungan jatuh tempo pembayaran{" "}
                {config.topDays && config.topDays > 0
                  ? `(${config.topDays} hari kalender)`
                  : "sesuai perjanjian kerja sama"}
                .
              </div>

              {/* Tanda Tangan Serah Terima */}
              <div className="pt-4 space-y-4">
                <div className="text-right text-xs text-slate-700">{dateCityLine}</div>
                <div className="grid grid-cols-2 gap-8">
                  <div className="text-center space-y-14">
                    <div>
                      <div className="text-xs text-slate-600">Diserahkan oleh (Vendor),</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">Finance / Admin Penagihan</div>
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        {record?.invoiceIssuedBy || config.signers.vendorName}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{companyName}</div>
                    </div>
                  </div>

                  <div className="text-center space-y-14">
                    <div>
                      <div className="text-xs text-slate-600">Diterima Lengkap oleh (Mitra),</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">
                        Keuangan / AP — {location.nama}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Tanggal Terima: _____ / _____ / 20____
                      </div>
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Nama Jelas, Jabatan &amp; Stempel Perusahaan
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Document Footer */}
          <div className="flex flex-wrap justify-between gap-2 text-[10px] text-slate-500 pt-3 border-t border-slate-200 tabular">
            <span>
              Dokumen: {mode === "ucc" ? nomorUcc : mode === "invoice" ? nomorInv : nomorTti} &middot; Dicetak:{" "}
              {fmtDateId(TODAY_DATE)}
            </span>
            <span>{companyName}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

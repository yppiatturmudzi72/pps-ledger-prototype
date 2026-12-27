"use client";

import React from "react";
import { Printer, X } from "lucide-react";
import { FormalLetterhead } from "./FormalLetterhead";
import { fmtDateId, fmtMonthId, fmtRp, TODAY_DATE } from "@/lib/seed";
import type { AppSettings } from "@/lib/types";
import type { FinancialStatements } from "@/lib/finance";

export function FinancePrintModal({
  open,
  onClose,
  settings,
  statements,
  preparedBy,
}: {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  statements: FinancialStatements;
  preparedBy: string;
}) {
  if (!open) return null;
  const s = statements;
  const periodLabel = fmtMonthId(s.periode);

  const lineRow = (label: string, value: number, opts?: { indent?: boolean; bold?: boolean; negative?: boolean; topBorder?: boolean }) => (
    <tr className={opts?.topBorder ? "border-t border-slate-300" : ""}>
      <td className={`py-1.5 ${opts?.indent ? "pl-5 text-slate-700" : "text-slate-900"} ${opts?.bold ? "font-bold" : ""}`}>
        {label}
      </td>
      <td className={`py-1.5 text-right tabular whitespace-nowrap ${opts?.bold ? "font-bold text-slate-900" : opts?.negative ? "text-red-700" : "text-slate-800"}`}>
        {opts?.negative && value > 0 ? `(${fmtRp(value)})` : fmtRp(value)}
      </td>
    </tr>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 no-print shrink-0">
          <div>
            <h3 className="font-semibold text-sm text-slate-900">Cetak Laporan Keuangan — {periodLabel}</h3>
            <p className="text-[11px] text-slate-500">Laba Rugi, Arus Kas &amp; Neraca Sederhana ber-kop surat resmi.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak / PDF
            </button>
            <button
              type="button"
              aria-label="Tutup"
              onClick={onClose}
              className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div id="print-slip-area" className="p-5 sm:p-8 overflow-y-auto space-y-5 text-xs text-slate-800 print-sheet">
          <FormalLetterhead settings={settings} />

          <div className="text-center space-y-0.5">
            <div className="text-base font-bold text-slate-900 uppercase tracking-wide">
              Laporan Keuangan Ringkas
            </div>
            <div className="text-xs text-slate-600">Periode: {periodLabel}</div>
          </div>

          <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 break-inside-avoid">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
              <div className="bg-white border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500">Total Pendapatan</div>
                <div className="font-bold text-slate-900 tabular text-[13px] mt-0.5">{fmtRp(s.totalRevenue)}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500">Total Biaya (HPP+OPEX)</div>
                <div className="font-bold text-slate-900 tabular text-[13px] mt-0.5">{fmtRp(s.totalCogs + s.totalOpex)}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500">Laba / (Rugi) Bersih</div>
                <div className={`font-bold tabular text-[13px] mt-0.5 ${s.netProfit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {fmtRp(s.netProfit)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-md p-2.5">
                <div className="text-slate-500">Kas &amp; Bank</div>
                <div className="font-bold text-brand tabular text-[13px] mt-0.5">{fmtRp(s.balanceCashTotal)}</div>
              </div>
            </div>
            {(() => {
              const totalCost = s.totalCogs + s.totalOpex;
              const mx = Math.max(s.totalRevenue, totalCost, Math.abs(s.netProfit), 1);
              const barRows = [
                { label: "Pendapatan", pct: (s.totalRevenue / mx) * 100, color: "#0f2942", right: fmtRp(s.totalRevenue), rightCls: "text-slate-800" },
                { label: "Total Biaya", pct: (totalCost / mx) * 100, color: "#f59e0b", right: fmtRp(totalCost), rightCls: "text-slate-800" },
                {
                  label: "Laba Bersih",
                  pct: (Math.abs(s.netProfit) / mx) * 100,
                  color: s.netProfit >= 0 ? "#059669" : "#dc2626",
                  right: `${s.netMarginPct.toFixed(1)}%`,
                  rightCls: s.netProfit >= 0 ? "text-emerald-700" : "text-red-700",
                },
              ];
              return (
                <div className="space-y-1.5 text-[10px]">
                  {barRows.map((b) => (
                    <div key={b.label} className="flex items-center gap-2">
                      <span className="w-20 text-slate-600 font-medium shrink-0">{b.label}</span>
                      <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="flex-1 h-2 rounded-full overflow-hidden">
                        <rect x="0" y="0" width="100" height="4" fill="#e2e8f0" />
                        <rect x="0" y="0" width={Math.max(1.5, Math.min(100, b.pct))} height="4" fill={b.color} />
                      </svg>
                      <span className={`w-24 text-right tabular font-semibold ${b.rightCls}`}>{b.right}</span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>

          <section className="space-y-1.5 break-inside-avoid">
            <h4 className="font-bold text-[13px] text-brand border-b border-slate-300 pb-1">
              1. Laporan Laba Rugi (Akrual)
            </h4>
            <table className="w-full">
              <tbody>
                {s.revenueUccDpp > 0 && lineRow("Pendapatan Jasa / Invoice Mitra (DPP)", s.revenueUccDpp, { indent: true })}
                {s.revenueDirect > 0 && lineRow("Penjualan / Pendapatan Usaha", s.revenueDirect, { indent: true })}
                {s.revenueLoanAdmin > 0 && lineRow("Pendapatan Admin Koperasi", s.revenueLoanAdmin, { indent: true })}
                {s.revenueLoanInterest > 0 && lineRow("Pendapatan Bunga / Jasa Koperasi", s.revenueLoanInterest, { indent: true })}
                {s.revenueRecovery > 0 && lineRow("Pemulihan Biaya (Seragam / Admin Bank)", s.revenueRecovery, { indent: true })}
                {s.revenueOther > 0 && lineRow("Pendapatan Lain-lain", s.revenueOther, { indent: true })}
                {lineRow("Total Pendapatan", s.totalRevenue, { bold: true, topBorder: true })}
                {lineRow("HPP — Gaji Karyawan Mitra / Lapangan", s.cogsMitraSalary, { indent: true, negative: true })}
                {s.cogsSiteExpenses > 0 && lineRow("HPP — Biaya Operasional & APD Site", s.cogsSiteExpenses, { indent: true, negative: true })}
                {lineRow("Laba Kotor", s.grossProfit, { bold: true, topBorder: true })}
                {lineRow("OPEX — Gaji Staff Internal", s.opexInternalSalary, { indent: true, negative: true })}
                {s.opexOffice > 0 && lineRow("OPEX — Biaya Operasional Kantor", s.opexOffice, { indent: true, negative: true })}
                {s.opexBankFee > 0 && lineRow("OPEX — Biaya Admin & Transfer Bank", s.opexBankFee, { indent: true, negative: true })}
                {s.opexInterest > 0 && lineRow("OPEX — Beban Bunga Pinjaman / Leasing", s.opexInterest, { indent: true, negative: true })}
                {s.opexDepreciation > 0 && lineRow("OPEX — Penyusutan Aset Tetap", s.opexDepreciation, { indent: true, negative: true })}
                {lineRow("Laba / (Rugi) Bersih", s.netProfit, { bold: true, topBorder: true })}
              </tbody>
            </table>
          </section>

          <section className="space-y-1.5 break-inside-avoid">
            <h4 className="font-bold text-[13px] text-brand border-b border-slate-300 pb-1">
              2. Laporan Arus Kas (Cash Flow Riil)
            </h4>
            <table className="w-full">
              <tbody>
                {lineRow("Arus Kas Bersih Operasional", s.cashFlowOperating, { indent: true })}
                {lineRow("Arus Kas Investasi (Aset Tetap)", s.cashFlowInvesting, { indent: true })}
                {lineRow("Arus Kas Pendanaan (Modal / Prive / Pokok Hutang)", s.cashFlowFinancing, { indent: true })}
                {lineRow("Perubahan Kas Bersih Periode Ini", s.netCashFlow, { bold: true, topBorder: true })}
              </tbody>
            </table>
          </section>

          <section className="space-y-1.5 break-inside-avoid">
            <h4 className="font-bold text-[13px] text-brand border-b border-slate-300 pb-1">
              3. Ringkasan Posisi Keuangan (Neraca Sederhana)
            </h4>
            <table className="w-full">
              <tbody>
                {lineRow("Kas & Saldo Bank", s.balanceCashTotal, { indent: true })}
                {s.balanceArOutstanding > 0 && lineRow("Piutang Invoice Mitra (AR)", s.balanceArOutstanding, { indent: true })}
                {s.balanceKasbonReceivable > 0 && lineRow("Piutang Kasbon Karyawan", s.balanceKasbonReceivable, { indent: true })}
                {s.balancePph23Asset > 0 && lineRow("PPh 23 Dibayar di Muka", s.balancePph23Asset, { indent: true })}
                {s.balanceFixedAssetBookValue > 0 && lineRow("Nilai Buku Aset Tetap", s.balanceFixedAssetBookValue, { indent: true })}
                {lineRow("Total Aset", s.totalAssets, { bold: true, topBorder: true })}
                {lineRow("Hutang Gaji (Terkunci Belum Bayar)", s.balancePayrollPayable, { indent: true })}
                {s.balanceAccountsPayable > 0 && lineRow("Hutang Usaha (Biaya Disetujui)", s.balanceAccountsPayable, { indent: true })}
                {lineRow("Kewajiban Setor BPJS", s.balanceBpjsPayable, { indent: true })}
                {lineRow("PPN Keluaran Neto (Kumulatif)", s.balancePpnPayable, { indent: true })}
                {s.balanceOtherLiabilities > 0 && lineRow("Hutang Usaha & Pinjaman / Leasing", s.balanceOtherLiabilities, { indent: true })}
                {lineRow("Total Kewajiban", s.totalLiabilities, { bold: true, topBorder: true })}
                {lineRow("Modal & Saldo Awal", s.balanceEquityPaidIn, { indent: true })}
                {s.balanceEquityDrawings > 0 && lineRow("Prive / Penarikan Pemilik", s.balanceEquityDrawings, { indent: true, negative: true })}
                {lineRow("Laba Ditahan & Periode Berjalan", s.balanceRetainedEarnings, { indent: true })}
                {lineRow("Total Ekuitas", s.balanceEquityNet, { bold: true, topBorder: true })}
              </tbody>
            </table>
          </section>

          {(() => {
            const totalCost = s.totalCogs + s.totalOpex;
            const costRatio = s.totalRevenue > 0 ? (totalCost / s.totalRevenue) * 100 : 0;
            const cashCoverRatio = s.totalLiabilities > 0 ? s.balanceCashTotal / s.totalLiabilities : 99;
            const evalItems: { tone: string; title: string; body: string }[] = [];

            if (s.netProfit >= 0) {
              evalItems.push({
                tone: "border-emerald-300 border-l-emerald-600 bg-emerald-50/70",
                title: "Kinerja Laba Positif",
                body: `Periode ${periodLabel} mencatat laba bersih ${fmtRp(s.netProfit)} dengan margin bersih ${s.netMarginPct.toFixed(1)}%.`,
              });
            } else {
              evalItems.push({
                tone: "border-red-300 border-l-red-600 bg-red-50/70",
                title: "Perlu Evaluasi Defisit",
                body: `Periode ${periodLabel} mencatat rugi bersih ${fmtRp(s.netProfit)}. Total biaya melebihi pendapatan sebesar ${fmtRp(Math.abs(s.netProfit))}.`,
              });
            }

            if (s.netCashFlow >= 0) {
              evalItems.push({
                tone: "border-emerald-300 border-l-emerald-600 bg-emerald-50/70",
                title: "Arus Kas Sehat",
                body: `Kas bertambah bersih ${fmtRp(s.netCashFlow)} bulan ini (arus kas operasional ${fmtRp(s.cashFlowOperating)}).`,
              });
            } else {
              evalItems.push({
                tone: "border-amber-300 border-l-amber-600 bg-amber-50/70",
                title: "Tekanan Arus Kas Keluar",
                body: `Kas bersih turun ${fmtRp(Math.abs(s.netCashFlow))}. Pastikan penagihan piutang mitra (${fmtRp(s.balanceArOutstanding)}) dipercepat.`,
              });
            }

            if (s.bpjsOutstanding > 0 || s.ppnNetPayable > 0) {
              evalItems.push({
                tone: "border-amber-300 border-l-amber-600 bg-amber-50/70",
                title: "Kewajiban Pajak & BPJS Menunggu Setor",
                body: `Sisa PPN Neto belum disetor: ${fmtRp(s.ppnNetPayable)} dan sisa kewajiban BPJS: ${fmtRp(s.bpjsOutstanding)}.`,
              });
            } else {
              evalItems.push({
                tone: "border-slate-300 border-l-brand bg-slate-50",
                title: "Kewajiban Pajak & BPJS Terkendali",
                body: "Tidak ada tunggakan PPN kurang bayar maupun iuran BPJS pada periode ini.",
              });
            }

            if (s.totalLiabilities > 0) {
              evalItems.push({
                tone:
                  cashCoverRatio >= 1
                    ? "border-emerald-300 border-l-emerald-600 bg-emerald-50/70"
                    : "border-amber-300 border-l-amber-600 bg-amber-50/70",
                title: `Rasio Likuiditas Kas: ${cashCoverRatio >= 90 ? "Sangat Tinggi" : `${cashCoverRatio.toFixed(2)}x`}`,
                body: `Total kas & bank (${fmtRp(s.balanceCashTotal)}) dibandingkan total kewajiban (${fmtRp(s.totalLiabilities)}).`,
              });
            }

            return (
              <section className="space-y-2.5 break-inside-avoid">
                <h4 className="font-bold text-[13px] text-brand border-b border-slate-300 pb-1">
                  4. Ringkasan Evaluasi Kinerja Keuangan
                </h4>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                    <div className="text-slate-500">Margin Kotor</div>
                    <div className="font-bold tabular text-[13px] text-slate-900 mt-0.5">
                      {s.grossMarginPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                    <div className="text-slate-500">Margin Bersih</div>
                    <div className={`font-bold tabular text-[13px] mt-0.5 ${s.netMarginPct >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {s.netMarginPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                    <div className="text-slate-500">Rasio Biaya / Pendapatan</div>
                    <div className="font-bold tabular text-[13px] text-slate-900 mt-0.5">
                      {costRatio.toFixed(1)}%
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {evalItems.map((it) => (
                    <div
                      key={it.title}
                      className={`rounded-md border border-l-4 px-3 py-2 text-[11px] leading-snug ${it.tone}`}
                    >
                      <div className="font-bold text-slate-900">{it.title}</div>
                      <div className="text-slate-700 mt-0.5">{it.body}</div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}

          <div className="pt-5 grid grid-cols-2 gap-8 text-center text-xs break-inside-avoid">
            <div className="space-y-12">
              <div>Disusun Oleh,</div>
              <div>
                <div className="font-semibold text-slate-900 underline">{preparedBy}</div>
                <div className="text-slate-500">Bagian Keuangan</div>
              </div>
            </div>
            <div className="space-y-12">
              <div>
                {settings.companyCity || "Bandung"}, {fmtDateId(TODAY_DATE)}
                <br />
                Mengetahui,
              </div>
              <div>
                <div className="font-semibold text-slate-900 underline">Pimpinan / Direktur</div>
                <div className="text-slate-500">{settings.companyName}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useState } from "react";
import { Download, FileSignature, FileText, MessageSquare, Plus, Printer, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, fmtDateId, fmtMonthId, fmtRp, getPayrollSummary } from "@/lib/seed";
import { downloadExcel } from "@/lib/excel";
import type { LoanRequest } from "@/lib/types";
import { ProofModal, StatusBadge, WhatsAppModal } from "./ui";
import { KasbonDocumentPrintModal, type KasbonDocMode } from "./KasbonDocumentPrintModal";
import { NumericInput } from "./NumericInput";
import { buildLoanInstallmentSchedule } from "@/lib/hrPayrollExtras";
import { BottomSheet } from "./BottomSheet";

export function KoperasiView({ initialStatus, initialLokasi }: { initialStatus?: string; initialLokasi?: string }) {
  const { data, processLoan, disburseLoan, rejectLoan, createLoan, showToast } = useApp();
  const locked = data.settings.payrollLocked;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatus || "");
  const [bankFilter, setBankFilter] = useState("");
  const [locFilter, setLocFilter] = useState(initialLokasi || "");

  const [disburseLoanObj, setDisburseLoanObj] = useState<LoanRequest | null>(null);
  const [proofFileName, setProofFileName] = useState("");
  const [rejectLoanObj, setRejectLoanObj] = useState<LoanRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [viewProof, setViewProof] = useState<LoanRequest | null>(null);
  const [waLoan, setWaLoan] = useState<LoanRequest | null>(null);
  const [docModal, setDocModal] = useState<{ loan: LoanRequest; mode: KasbonDocMode } | null>(null);
  const maxLoanTenor = Math.max(1, Math.min(6, data.settings.maxLoanTenorMonths ?? 3));
  const [showManual, setShowManual] = useState(false);
  const [manualEmpId, setManualEmpId] = useState(data.employees[0]?.id || "emp-1");
  const [manualNom, setManualNom] = useState(200000);
  const [manualTenor, setManualTenor] = useState<number>(1);
  const [manualNote, setManualNote] = useState("");
  const [manualErr, setManualErr] = useState<string | null>(null);

  useEffect(() => {
    if (initialStatus !== undefined) setStatusFilter(initialStatus);
  }, [initialStatus]);
  useEffect(() => {
    if (initialLokasi !== undefined) setLocFilter(initialLokasi);
  }, [initialLokasi]);

  const q = search.toLowerCase();
  const filtered = data.loans.filter((l) => {
    const emp = data.employees.find((e) => e.id === l.karyawanId);
    if (statusFilter && l.status !== statusFilter) return false;
    if (bankFilter && l.bank !== bankFilter) return false;
    if (locFilter && emp && emp.lokasiId !== locFilter) return false;
    if (q && emp && !(emp.nama.toLowerCase().includes(q) || emp.nik.includes(q) || l.kode.toLowerCase().includes(q))) return false;
    return true;
  });

  const sumMenunggu = data.loans.filter((l) => l.status === "Menunggu").reduce((s, l) => s + l.nominal, 0);
  const sumDiproses = data.loans.filter((l) => l.status === "Diproses").reduce((s, l) => s + l.nominal, 0);
  const sumCair = data.loans.filter((l) => l.status === "Dicairkan").reduce((s, l) => s + l.nominal, 0);

  const manualSum = getPayrollSummary(data, manualEmpId);

  const pg = usePaged(filtered);

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4"><div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Menunggu</div><div className="text-sm sm:text-xl lg:text-2xl font-bold tabular text-slate-900 mt-0.5 truncate">{fmtRp(sumMenunggu)}</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4"><div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Diproses</div><div className="text-sm sm:text-xl lg:text-2xl font-bold tabular text-slate-900 mt-0.5 truncate">{fmtRp(sumDiproses)}</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3 sm:p-4"><div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Dicairkan</div><div className="text-sm sm:text-xl lg:text-2xl font-bold tabular text-slate-900 mt-0.5 truncate">{fmtRp(sumCair)}</div></div>
      </div>

      {/* Filters & Actions */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-[13px]">
        <div className="grid grid-cols-2 lg:flex lg:flex-wrap items-center gap-2 flex-1">
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, NIK, kode..." className="col-span-2 lg:w-52 px-3 py-2 rounded-md border border-slate-300" />
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="lg:w-40 px-3 py-2 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Status</option>
            {["Menunggu", "Diproses", "Dicairkan", "Ditolak", "Dibatalkan"].map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Select value={bankFilter} onChange={(e) => setBankFilter(e.target.value)} className="lg:w-44 px-3 py-2 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Bank ({data.banks.length})</option>
            {data.banks.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
          <Select value={locFilter} onChange={(e) => setLocFilter(e.target.value)} className="col-span-2 lg:col-span-1 lg:w-48 px-3 py-2 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Lokasi</option>
            {data.locations.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
          </Select>
        </div>

        <div className="grid grid-cols-2 lg:flex items-center gap-2 shrink-0">
          <button
            onClick={async () => {
              try {
                const sorted = [...filtered].sort((a, b) => a.bank.localeCompare(b.bank));
                await downloadExcel({
                  filename: `daftar_transfer_kasbon_${CURRENT_PERIOD}.xlsx`,
                  sheetName: "Transfer Kasbon",
                  title: `Daftar Transfer Kasbon — ${CURRENT_PERIOD}`,
                  subtitle: `${data.settings.companyName} • Diekspor pada ${fmtDateId(new Date().toISOString().slice(0, 10))}`,
                  columns: [
                    { header: "Bank", kind: "text" },
                    { header: "No Rekening", kind: "text" },
                    { header: "Nama", kind: "text" },
                    { header: "Nominal", kind: "currency" },
                    { header: "Kode", kind: "text" },
                    { header: "Status", kind: "text", align: "center" },
                    { header: "Tanggal", kind: "date" },
                  ],
                  rows: sorted.map((l) => [
                    l.bank,
                    l.noRek,
                    data.employees.find((e) => e.id === l.karyawanId)?.nama || "",
                    l.diterima,
                    l.kode,
                    l.status,
                    l.tanggal,
                  ]),
                });
                showToast("Daftar transfer kasbon Excel (.xlsx) berhasil diunduh.");
              } catch {
                showToast("Gagal membuat file Excel. Coba ulangi.");
              }
            }}
            className="btn-field gap-1.5 px-3.5 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" /> Export Excel
          </button>
          <button
            disabled={locked}
            onClick={() => { setManualErr(null); setShowManual(true); }}
            className="btn-field gap-1.5 px-3.5 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Catat Manual
          </button>
        </div>
      </div>

      {/* Cards (< xl so 6-column table never overflows horizontally) */}
      <div className="xl:hidden space-y-2.5 text-sm">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">Tidak ada kasbon sesuai filter.</div>
        ) : (
          pg.rows.map((l) => {
            const emp = data.employees.find((e) => e.id === l.karyawanId);
            const loc = data.locations.find((x) => x.id === emp?.lokasiId);
            return (
              <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[15px] text-slate-900 truncate">{emp?.nama || "-"}</div>
                    <div className="text-xs text-slate-500 tabular mt-0.5">{l.kode} &bull; {fmtDateId(l.tanggal)}</div>
                  </div>
                  <StatusBadge status={l.status} />
                </div>
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-[13px]">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800">{l.bank} &bull; <span className="tabular">{l.noRek}</span></div>
                    <div className="text-xs text-slate-500 truncate">{loc?.nama}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[15px] font-bold tabular text-slate-900">{fmtRp(l.nominal)}</div>
                    {(l.bungaNominal || 0) > 0 && (
                      <div className="text-[11px] text-slate-500 tabular">
                        Bunga {l.bungaPercent || 0}% ({fmtRp(l.bungaNominal || 0)}) &bull; Potong {fmtRp(l.totalPotong ?? (l.nominal + (l.bungaNominal || 0)))}
                      </div>
                    )}
                    {(l.tenorMonths || 1) > 1 && (
                      <div className="text-[11px] font-semibold text-brand tabular">
                        Cicilan {l.tenorMonths} bln &middot; {fmtRp(l.installmentPerMonth || 0)}/bln
                      </div>
                    )}
                    {l.buktiTransfer && (
                      <button onClick={() => setViewProof(l)} className="underline text-xs text-slate-500 hover:text-brand cursor-pointer">Bukti TF</button>
                    )}
                  </div>
                </div>
                {l.alasanTolak && <div className="text-[13px] text-red-700">Alasan: {l.alasanTolak}</div>}
                <div className="flex flex-wrap gap-2 pt-1 text-[13px]">
                  {l.status === "Menunggu" && !locked && (
                    <>
                      <button onClick={() => processLoan(l.id)} className="flex-1 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer">Proses (ACC)</button>
                      <button onClick={() => setRejectLoanObj(l)} className="px-3.5 py-2 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer">Tolak</button>
                    </>
                  )}
                  {l.status === "Diproses" && !locked && (
                    <>
                      <button onClick={() => { setProofFileName(""); setDisburseLoanObj(l); }} className="flex-1 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer">Cairkan &amp; Potong</button>
                      <button onClick={() => setRejectLoanObj(l)} className="px-3.5 py-2 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer">Tolak</button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setDocModal({ loan: l, mode: "pengajuan" })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" /> Surat Pengajuan
                  </button>
                  {(l.status === "Diproses" || l.status === "Dicairkan") && (
                    <button
                      type="button"
                      onClick={() => setDocModal({ loan: l, mode: "perjanjian" })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-brand/40 bg-brand/5 text-brand font-semibold hover:bg-brand/10 cursor-pointer"
                    >
                      <FileSignature className="w-3.5 h-3.5" /> Surat Perjanjian
                    </button>
                  )}
                  {["Diproses", "Dicairkan", "Ditolak"].includes(l.status) && (
                    <button onClick={() => setWaLoan(l)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer">
                      <MessageSquare className="w-3.5 h-3.5" /> WA
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (>= xl, zero horizontal scroll) */}
      <div className="hidden xl:block bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 text-left">
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Kode &amp; Tanggal</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Karyawan &amp; Lokasi</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Rekening Tujuan</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Nominal</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Status</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {pg.rows.map((l) => {
              const emp = data.employees.find((e) => e.id === l.karyawanId);
              const loc = data.locations.find((x) => x.id === emp?.lokasiId);
              return (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap">
                    <div className="font-semibold tabular text-slate-900">{l.kode}</div>
                    <div className="text-xs text-slate-500 tabular">{fmtDateId(l.tanggal)}</div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className="font-semibold text-slate-900">{emp?.nama || "-"}</div>
                    <div className="text-xs text-slate-500">{loc?.nama}</div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap">
                    <div className="font-medium text-slate-900">{l.bank}</div>
                    <div className="text-xs text-slate-500 tabular">{l.noRek}</div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">
                    <div className="font-bold text-slate-900">{fmtRp(l.nominal)}</div>
                    {(l.bungaNominal || 0) > 0 && (
                      <div className="text-[11px] text-slate-500">
                        + Bunga {fmtRp(l.bungaNominal || 0)} &rarr; Potong {fmtRp(l.totalPotong ?? (l.nominal + (l.bungaNominal || 0)))}
                      </div>
                    )}
                    {(l.tenorMonths || 1) > 1 && (
                      <div className="text-[11px] font-semibold text-brand">
                        Cicilan {l.tenorMonths} bln &middot; {fmtRp(l.installmentPerMonth || 0)}/bln
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap">
                    <StatusBadge status={l.status} />
                    {l.buktiTransfer && (
                      <div><button onClick={() => setViewProof(l)} className="underline text-xs text-slate-500 hover:text-brand mt-0.5 cursor-pointer">Bukti TF</button></div>
                    )}
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {l.status === "Menunggu" && !locked && (
                        <>
                          <button onClick={() => processLoan(l.id)} className="px-2.5 py-1 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer">Proses (ACC)</button>
                          <button onClick={() => setRejectLoanObj(l)} className="px-2.5 py-1 rounded-md border border-red-200 text-xs text-red-700 font-medium hover:bg-red-50 cursor-pointer">Tolak</button>
                        </>
                      )}
                      {l.status === "Diproses" && !locked && (
                        <>
                          <button onClick={() => { setProofFileName(""); setDisburseLoanObj(l); }} className="px-2.5 py-1 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer">Cairkan</button>
                          <button onClick={() => setRejectLoanObj(l)} className="px-2.5 py-1 rounded-md border border-red-200 text-xs text-red-700 font-medium hover:bg-red-50 cursor-pointer">Tolak</button>
                        </>
                      )}
                      <button
                        type="button"
                        title="Cetak Surat Pengajuan Kasbon (Arsip)"
                        onClick={() => setDocModal({ loan: l, mode: "pengajuan" })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" /> Pengajuan
                      </button>
                      {(l.status === "Diproses" || l.status === "Dicairkan") && (
                        <button
                          type="button"
                          title="Cetak Surat Perjanjian Pinjaman (Setelah ACC)"
                          onClick={() => setDocModal({ loan: l, mode: "perjanjian" })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-brand/40 bg-brand/5 text-xs font-semibold text-brand hover:bg-brand/10 cursor-pointer"
                        >
                          <FileSignature className="w-3.5 h-3.5" /> Perjanjian
                        </button>
                      )}
                      {["Diproses", "Dicairkan", "Ditolak"].includes(l.status) && (
                        <button onClick={() => setWaLoan(l)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium hover:bg-slate-100 cursor-pointer">
                          <MessageSquare className="w-3.5 h-3.5" /> WA
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Pager p={pg.pager} />

      {/* Disburse Modal */}
      {disburseLoanObj && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setDisburseLoanObj(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              disburseLoan(disburseLoanObj.id, proofFileName);
              setDisburseLoanObj(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-slate-900">Cairkan {disburseLoanObj.kode}</h3>
              <button type="button" onClick={() => setDisburseLoanObj(null)} aria-label="Tutup" className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-1.5 text-[13px]">
              <div className="flex justify-between gap-2"><span className="text-slate-500">Penerima</span><strong className="text-slate-900 text-right">{data.employees.find((e) => e.id === disburseLoanObj.karyawanId)?.nama}</strong></div>
              <div className="flex justify-between gap-2"><span className="text-slate-500">Rekening</span><span className="tabular text-slate-800">{disburseLoanObj.bank} &bull; {disburseLoanObj.noRek}</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-500">Pokok Pinjaman</span><span className="tabular text-slate-800">{fmtRp(disburseLoanObj.nominal)}</span></div>
              {disburseLoanObj.biayaAdmin > 0 && (
                <div className="flex justify-between gap-2"><span className="text-slate-500">Admin (Potong di Awal)</span><span className="tabular text-slate-800">- {fmtRp(disburseLoanObj.biayaAdmin)}</span></div>
              )}
              <div className="flex justify-between gap-2 pt-1 border-t border-slate-200/70"><span className="text-slate-500">Uang Ditransfer</span><strong className="tabular text-base text-emerald-700">{fmtRp(disburseLoanObj.diterima)}</strong></div>
              {(disburseLoanObj.bungaNominal || 0) > 0 && (
                <div className="flex justify-between gap-2 text-xs text-slate-600"><span>Bunga Koperasi ({disburseLoanObj.bungaPercent || 0}%)</span><span className="tabular">+ {fmtRp(disburseLoanObj.bungaNominal || 0)}</span></div>
              )}
              <div className="flex justify-between gap-2 text-xs font-semibold text-slate-800"><span>Total Potong Payroll</span><span className="tabular">{fmtRp(disburseLoanObj.totalPotong ?? (disburseLoanObj.nominal + (disburseLoanObj.bungaNominal || 0)))}</span></div>
              {(disburseLoanObj.tenorMonths || 1) > 1 && (
                <div className="pt-1.5 border-t border-slate-200/70 space-y-1 text-xs">
                  <div className="font-semibold text-brand">
                    Skema Cicilan {disburseLoanObj.tenorMonths} Bulan ({fmtRp(disburseLoanObj.installmentPerMonth || 0)}/bln)
                  </div>
                  {(disburseLoanObj.installmentSchedule || []).map((inst) => (
                    <div key={inst.ke} className="flex justify-between text-slate-600 tabular">
                      <span>Cicilan {inst.ke}/{disburseLoanObj.tenorMonths} &middot; {fmtMonthId(inst.periode)}</span>
                      <span className="font-medium text-slate-800">{fmtRp(inst.nominal)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Unggah Bukti Transfer (Opsional di Demo)</label>
              <input type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => setProofFileName(e.target.files?.[0]?.name || "")} className="w-full px-2.5 py-2 rounded-md border border-slate-300 text-[13px]" />
            </div>
            <div className="text-xs text-slate-500 leading-relaxed">
              {(disburseLoanObj.tenorMonths || 1) > 1 ? (
                <>
                  Auto-sync: otomatis menjadwalkan <strong className="text-slate-700">{disburseLoanObj.tenorMonths} cicilan Kasbon Koperasi</strong> mulai payroll {fmtMonthId(disburseLoanObj.periode || CURRENT_PERIOD)}.
                </>
              ) : (
                <>
                  Auto-sync: otomatis menambahkan potongan <strong className="text-slate-700">Kasbon Koperasi ({fmtRp(disburseLoanObj.totalPotong ?? (disburseLoanObj.nominal + (disburseLoanObj.bungaNominal || 0)))})</strong> di payroll {fmtMonthId(disburseLoanObj.periode || CURRENT_PERIOD)}.
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDocModal({ loan: disburseLoanObj, mode: "perjanjian" })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-brand/40 bg-brand/5 text-brand text-xs font-semibold hover:bg-brand/10 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Perjanjian
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setDisburseLoanObj(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer">Konfirmasi Cairkan</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Reject Modal */}
      {rejectLoanObj && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setRejectLoanObj(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rejectReason.trim()) return;
              rejectLoan(rejectLoanObj.id, rejectReason.trim());
              setRejectReason("");
              setRejectLoanObj(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm"
          >
            <div className="font-semibold text-base text-slate-900">Tolak {rejectLoanObj.kode}</div>
            <textarea required rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Alasan penolakan..." className="w-full p-3 rounded-md border border-slate-300" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectLoanObj(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700 cursor-pointer">Tolak</button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Admin Loan Drawer / Bottom Sheet (seragam dengan Tambah Sanggahan) */}
      <BottomSheet
        open={showManual}
        onClose={() => setShowManual(false)}
        title={
          <>
            <Plus className="w-4 h-4 text-brand shrink-0" />
            <span>Catat Kasbon Manual</span>
          </>
        }
        subtitle={`Periode ${fmtMonthId(CURRENT_PERIOD)} · Input langsung admin`}
        footer={
          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="btn-field px-4 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="manual-kasbon-sheet-form"
              className="btn-field px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
            >
              Simpan Kasbon
            </button>
          </div>
        }
      >
        <form
          id="manual-kasbon-sheet-form"
          onSubmit={(e) => {
            e.preventDefault();
            const res = createLoan(manualEmpId, manualNom, manualNote, true, manualTenor);
            if (!res.ok) setManualErr(res.error || "Gagal");
            else {
              setManualErr(null);
              setManualNote("");
              setManualTenor(1);
              setShowManual(false);
            }
          }}
          className="space-y-3 text-sm"
        >
          {manualErr && (
            <div className="p-2 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs">
              {manualErr}
            </div>
          )}
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">Karyawan</label>
            <Select
              value={manualEmpId}
              onChange={(e) => setManualEmpId(e.target.value)}
              className="w-full px-2.5 rounded-md border border-slate-300 bg-white text-xs sm:text-[13px]"
            >
              {data.employees
                .filter((e) => e.status === "Aktif")
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nama}
                  </option>
                ))}
            </Select>
            <div className="text-[11px] text-slate-500 tabular mt-1">
              Basis ({manualSum.limitBasis === "net_before_kasbon" ? "Gaji Bersih" : "Gaji Kotor"}):{" "}
              {fmtRp(manualSum.basisGajiLimit)} &middot; Sisa limit:{" "}
              <strong className="text-slate-900">{fmtRp(manualSum.sisaLimit)}</strong>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">
              Nominal Pinjaman*
            </label>
            <NumericInput
              value={manualNom ? String(manualNom) : ""}
              onValueChange={(digits) => setManualNom(digits ? Number(digits) : 0)}
              maxLength={8}
              formatThousands
              prefix="Rp"
              required
              placeholder="200.000"
              className="w-full px-2.5 rounded-md border border-slate-300"
            />
            {manualNom > 0 &&
              (() => {
                const bp = Math.max(0, Number(data.settings.loanInterestPercent) || 0);
                const bn = Math.round((manualNom * bp) / 100);
                const totPot = manualNom + bn;
                const sc = buildLoanInstallmentSchedule(CURRENT_PERIOD, totPot, manualTenor);
                return (
                  <div className="text-[11px] text-slate-500 tabular mt-1">
                    Transfer:{" "}
                    <strong className="text-slate-800">
                      {fmtRp(Math.max(0, manualNom - data.settings.flatAdminFee))}
                    </strong>
                    {bp > 0 ? (
                      <>
                        {" "}
                        &middot; Bunga {bp}%: <strong className="text-slate-800">{fmtRp(bn)}</strong>
                      </>
                    ) : null}{" "}
                    &middot; Potong:{" "}
                    <strong className="text-brand">
                      {sc.tenor > 1 ? `${fmtRp(sc.installmentPerMonth)}/bln × ${sc.tenor}` : fmtRp(totPot)}
                    </strong>
                  </div>
                );
              })()}
          </div>
          {maxLoanTenor > 1 && (
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Tenor Cicilan Payroll
              </label>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: maxLoanTenor }, (_, idx) => idx + 1).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setManualTenor(t)}
                    className={`px-2.5 py-1.5 rounded-md border text-[11px] font-semibold tabular cursor-pointer transition ${
                      manualTenor === t
                        ? "border-brand bg-brand text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {t === 1 ? "1 Bln (Lunas)" : `${t} Bln`}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">Catatan</label>
            <input
              type="text"
              required
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Alasan input manual..."
              className="w-full px-2.5 rounded-md border border-slate-300 text-xs sm:text-[13px]"
            />
          </div>
        </form>
      </BottomSheet>

      {viewProof && (
        <ProofModal loan={viewProof} empName={data.employees.find((e) => e.id === viewProof.karyawanId)?.nama || "-"} onClose={() => setViewProof(null)} />
      )}
      {waLoan && (
        <WhatsAppModal
          loan={waLoan}
          empName={data.employees.find((e) => e.id === waLoan.karyawanId)?.nama || "-"}
          phone={data.employees.find((e) => e.id === waLoan.karyawanId)?.noHp || ""}
          onClose={() => setWaLoan(null)}
        />
      )}
      {docModal && (() => {
        const emp = data.employees.find((e) => e.id === docModal.loan.karyawanId);
        if (!emp) return null;
        const loc = data.locations.find((x) => x.id === emp.lokasiId);
        return (
          <KasbonDocumentPrintModal
            mode={docModal.mode}
            loan={docModal.loan}
            employee={emp}
            location={loc}
            settings={data.settings}
            onClose={() => setDocModal(null)}
          />
        );
      })()}
    </div>
  );
}

"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useState } from "react";
import { Download, MessageSquare, Plus, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, downloadCsv, fmtDateId, fmtRp, getPayrollSummary } from "@/lib/seed";
import type { LoanRequest } from "@/lib/types";
import { ProofModal, StatusBadge, WhatsAppModal } from "./ui";
import { NumericInput } from "./NumericInput";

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
  const [showManual, setShowManual] = useState(false);
  const [manualEmpId, setManualEmpId] = useState(data.employees[0]?.id || "emp-1");
  const [manualNom, setManualNom] = useState(200000);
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
      <div className="grid grid-cols-3 gap-2 sm:gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg p-3"><div className="text-xs text-slate-500 uppercase">Menunggu</div><div className="text-sm sm:text-xl font-bold tabular mt-0.5 truncate">{fmtRp(sumMenunggu)}</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><div className="text-xs text-slate-500 uppercase">Diproses</div><div className="text-sm sm:text-xl font-bold tabular mt-0.5 truncate">{fmtRp(sumDiproses)}</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3"><div className="text-xs text-slate-500 uppercase">Dicairkan</div><div className="text-sm sm:text-xl font-bold tabular mt-0.5 truncate">{fmtRp(sumCair)}</div></div>
      </div>

      {/* Filters & Actions */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs">
        <div className="grid grid-cols-2 lg:flex lg:flex-wrap items-center gap-2">
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, NIK, kode..." className="col-span-2 lg:w-56 px-3 py-2 rounded-md border border-slate-300" />
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="lg:w-56 px-2.5 py-2 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Status</option>
            {["Menunggu", "Diproses", "Dicairkan", "Ditolak", "Dibatalkan"].map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Select value={bankFilter} onChange={(e) => setBankFilter(e.target.value)} className="lg:w-56 px-2.5 py-2 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Bank ({data.banks.length})</option>
            {data.banks.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
          <Select value={locFilter} onChange={(e) => setLocFilter(e.target.value)} className="col-span-2 lg:col-span-1 lg:w-56 px-2.5 py-2 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Lokasi</option>
            {data.locations.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
          </Select>
        </div>

        <div className="grid grid-cols-2 lg:flex items-center gap-2">
          <button
            onClick={() => {
              const sorted = [...filtered].sort((a, b) => a.bank.localeCompare(b.bank));
              downloadCsv(
                `daftar_transfer_kasbon_${CURRENT_PERIOD}.csv`,
                ["Bank", "No Rekening", "Nama", "Nominal", "Kode", "Status", "Tanggal"],
                sorted.map((l) => [l.bank, l.noRek, data.employees.find((e) => e.id === l.karyawanId)?.nama || "", l.diterima, l.kode, l.status, l.tanggal])
              );
              showToast("Daftar transfer kasbon per bank diunduh.");
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Bank
          </button>
          <button
            disabled={locked}
            onClick={() => { setManualErr(null); setShowManual(true); }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white font-medium disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Catat Manual
          </button>
        </div>
      </div>

      {/* Cards (Mobile) */}
      <div className="lg:hidden space-y-2.5 text-xs">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">Tidak ada kasbon sesuai filter.</div>
        ) : (
          pg.rows.map((l) => {
            const emp = data.employees.find((e) => e.id === l.karyawanId);
            const loc = data.locations.find((x) => x.id === emp?.lokasiId);
            return (
              <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{emp?.nama || "-"}</div>
                    <div className="text-slate-500 tabular">{l.kode} &bull; {fmtDateId(l.tanggal)}</div>
                  </div>
                  <StatusBadge status={l.status} />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <div>
                    <div className="font-medium text-slate-800">{l.bank} &bull; <span className="tabular">{l.noRek}</span></div>
                    <div className="text-slate-500">{loc?.nama}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold tabular text-slate-900">{fmtRp(l.nominal)}</div>
                    {l.buktiTransfer && (
                      <button onClick={() => setViewProof(l)} className="underline text-xs text-slate-500 cursor-pointer">Bukti TF</button>
                    )}
                  </div>
                </div>
                {l.alasanTolak && <div className="text-red-700">Alasan: {l.alasanTolak}</div>}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {l.status === "Menunggu" && !locked && (
                    <>
                      <button onClick={() => processLoan(l.id)} className="flex-1 py-1.5 rounded-md bg-brand text-white font-medium cursor-pointer">Proses</button>
                      <button onClick={() => setRejectLoanObj(l)} className="px-3 py-1.5 rounded-md border border-red-200 text-red-700 font-medium cursor-pointer">Tolak</button>
                    </>
                  )}
                  {l.status === "Diproses" && !locked && (
                    <>
                      <button onClick={() => { setProofFileName(""); setDisburseLoanObj(l); }} className="flex-1 py-1.5 rounded-md bg-brand text-white font-medium cursor-pointer">Cairkan &amp; Potong</button>
                      <button onClick={() => setRejectLoanObj(l)} className="px-3 py-1.5 rounded-md border border-red-200 text-red-700 font-medium cursor-pointer">Tolak</button>
                    </>
                  )}
                  {["Diproses", "Dicairkan", "Ditolak"].includes(l.status) && (
                    <button onClick={() => setWaLoan(l)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 font-medium cursor-pointer">
                      <MessageSquare className="w-3.5 h-3.5" /> WA
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden lg:block bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-left">
              <th scope="col" className="py-2.5 px-3.5 font-semibold">Kode &amp; Tanggal</th>
              <th scope="col" className="py-2.5 px-3.5 font-semibold">Karyawan &amp; Lokasi</th>
              <th scope="col" className="py-2.5 px-3.5 font-semibold">Rekening Tujuan</th>
              <th scope="col" className="py-2.5 px-3.5 font-semibold text-right">Nominal</th>
              <th scope="col" className="py-2.5 px-3.5 font-semibold">Status</th>
              <th scope="col" className="py-2.5 px-3.5 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {pg.rows.map((l) => {
              const emp = data.employees.find((e) => e.id === l.karyawanId);
              const loc = data.locations.find((x) => x.id === emp?.lokasiId);
              return (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3.5"><div className="font-semibold tabular">{l.kode}</div><div className="text-slate-500 tabular">{fmtDateId(l.tanggal)}</div></td>
                  <td className="py-2.5 px-3.5"><div className="font-semibold">{emp?.nama || "-"}</div><div className="text-slate-500">{loc?.nama}</div></td>
                  <td className="py-2.5 px-3.5"><div className="font-medium">{l.bank}</div><div className="text-slate-500 tabular">{l.noRek}</div></td>
                  <td className="py-2.5 px-3.5 text-right font-bold tabular">{fmtRp(l.nominal)}</td>
                  <td className="py-2.5 px-3.5">
                    <StatusBadge status={l.status} />
                    {l.buktiTransfer && (
                      <div><button onClick={() => setViewProof(l)} className="underline text-xs text-slate-500 mt-0.5 cursor-pointer">Bukti TF</button></div>
                    )}
                  </td>
                  <td className="py-2.5 px-3.5 text-right space-x-1.5 whitespace-nowrap">
                    {l.status === "Menunggu" && !locked && (
                      <>
                        <button onClick={() => processLoan(l.id)} className="px-2.5 py-1 rounded bg-brand text-white font-medium cursor-pointer">Proses</button>
                        <button onClick={() => setRejectLoanObj(l)} className="px-2.5 py-1 rounded border border-red-200 text-red-700 cursor-pointer">Tolak</button>
                      </>
                    )}
                    {l.status === "Diproses" && !locked && (
                      <>
                        <button onClick={() => { setProofFileName(""); setDisburseLoanObj(l); }} className="px-2.5 py-1 rounded bg-brand text-white font-medium cursor-pointer">Cairkan</button>
                        <button onClick={() => setRejectLoanObj(l)} className="px-2.5 py-1 rounded border border-red-200 text-red-700 cursor-pointer">Tolak</button>
                      </>
                    )}
                    {["Diproses", "Dicairkan", "Ditolak"].includes(l.status) && (
                      <button onClick={() => setWaLoan(l)} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer">
                        <MessageSquare className="w-3 h-3" /> WA
                      </button>
                    )}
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
            className="bg-white border border-slate-200 rounded-lg w-full max-w-sm p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">Cairkan {disburseLoanObj.kode}</h3>
              <button type="button" onClick={() => setDisburseLoanObj(null)} aria-label="Tutup" className="p-2.5 -m-1 rounded border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3 rounded bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex justify-between"><span className="text-slate-500">Penerima</span><strong>{data.employees.find((e) => e.id === disburseLoanObj.karyawanId)?.nama}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Rekening</span><span className="tabular">{disburseLoanObj.bank} &bull; {disburseLoanObj.noRek}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Transfer</span><strong className="tabular text-sm">{fmtRp(disburseLoanObj.diterima)}</strong></div>
            </div>
            <div>
              <label className="block font-medium mb-1">Unggah Bukti Transfer (Opsional di Demo)</label>
              <input type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => setProofFileName(e.target.files?.[0]?.name || "")} className="w-full px-2 py-1.5 rounded border border-slate-300" />
            </div>
            <div className="text-slate-500">Auto-sync: otomatis menambahkan potongan <strong>Kasbon Koperasi</strong> di payroll Desember 2026.</div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDisburseLoanObj(null)} className="px-3 py-1.5 rounded border border-slate-200 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-brand text-white font-medium cursor-pointer">Konfirmasi Cairkan</button>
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
            className="bg-white border border-slate-200 rounded-lg w-full max-w-sm p-4 space-y-3 text-xs"
          >
            <div className="font-semibold text-sm">Tolak {rejectLoanObj.kode}</div>
            <textarea required rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Alasan penolakan..." className="w-full p-2.5 rounded border border-slate-300" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectLoanObj(null)} className="px-3 py-1.5 rounded border border-slate-200 cursor-pointer">Batal</button>
              <button type="submit" className="px-3 py-1.5 rounded bg-red-600 text-white font-medium cursor-pointer">Tolak</button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Admin Loan Modal */}
      {showManual && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setShowManual(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = createLoan(manualEmpId, manualNom, manualNote, true);
              if (!res.ok) setManualErr(res.error || "Gagal");
              else { setManualNote(""); setShowManual(false); }
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-sm p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">Catat Kasbon Manual</h3>
              <button type="button" onClick={() => setShowManual(false)} aria-label="Tutup" className="p-2.5 -m-1 rounded border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            {manualErr && <div className="p-2 rounded bg-red-50 border border-red-200 text-red-700">{manualErr}</div>}
            <div>
              <label className="block font-medium mb-1">Karyawan</label>
              <Select value={manualEmpId} onChange={(e) => setManualEmpId(e.target.value)} className="w-full px-2.5 py-2 rounded border border-slate-300 bg-white">
                {data.employees.filter((e) => e.status === "Aktif").map((e) => <option key={e.id} value={e.id}>{e.nama}</option>)}
              </Select>
              <div className="text-slate-500 tabular mt-1">Gaji berjalan: {fmtRp(manualSum.gajiKotor)} &bull; Sisa limit: <strong>{fmtRp(manualSum.sisaLimit)}</strong></div>
            </div>
            <div>
              <label className="block font-medium mb-1">Nominal Pinjaman*</label>
              <NumericInput
                value={manualNom ? String(manualNom) : ""}
                onValueChange={(digits) => setManualNom(digits ? Number(digits) : 0)}
                maxLength={8}
                formatThousands
                prefix="Rp"
                required
                placeholder="200.000"
                className="w-full px-2.5 py-2 rounded border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Catatan</label>
              <input type="text" required value={manualNote} onChange={(e) => setManualNote(e.target.value)} placeholder="Alasan input manual..." className="w-full px-2.5 py-2 rounded border border-slate-300" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowManual(false)} className="px-3 py-1.5 rounded border border-slate-200 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-brand text-white font-medium cursor-pointer">Simpan</button>
            </div>
          </form>
        </div>
      )}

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
    </div>
  );
}

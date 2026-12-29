"use client";

import React, { useState } from "react";
import { Building2, CalendarClock, CreditCard, Plus, Trash2, X } from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, TODAY_DATE, fmtDateId, fmtRp } from "@/lib/seed";
import {
  computeAssetDepreciation,
  getLiabilityRemaining,
  resolveFinanceAccounts,
  resolveFinanceCategories,
} from "@/lib/finance";
import type { FinanceLiability, FixedAsset, FixedAssetCategory, RecurringExpense } from "@/lib/types";
import Select from "./Select";
import { NumericInput } from "./NumericInput";
import Pager, { usePaged } from "./Pager";

const ASSET_CATEGORIES: FixedAssetCategory[] = [
  "Kendaraan",
  "Elektronik & IT",
  "Furnitur",
  "Mesin & Peralatan",
  "Inventaris Seragam",
];

export function FinanceAssetsPanel({ month, locked }: { month: string; locked: boolean }) {
  const { data, saveFixedAsset, deleteFixedAsset } = useApp();
  const assets = data.fixedAssets || [];
  const pgAssets = usePaged(assets, 8);
  const accounts = resolveFinanceAccounts(data);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FixedAsset | null>(null);
  const [kode, setKode] = useState("");
  const [nama, setNama] = useState("");
  const [category, setCategory] = useState<FixedAssetCategory>("Elektronik & IT");
  const [purchaseDate, setPurchaseDate] = useState(TODAY_DATE);
  const [purchaseCost, setPurchaseCost] = useState("");
  const [residualValue, setResidualValue] = useState("0");
  const [usefulLifeYears, setUsefulLifeYears] = useState("4");
  const [lokasiId, setLokasiId] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id || "");
  const [recordCashOut, setRecordCashOut] = useState(true);
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const openNew = () => {
    setEditing(null);
    setKode(`AST-${String(assets.length + 1).padStart(3, "0")}`);
    setNama("");
    setCategory("Elektronik & IT");
    setPurchaseDate(TODAY_DATE);
    setPurchaseCost("");
    setResidualValue("0");
    setUsefulLifeYears("4");
    setLokasiId(data.locations[0]?.id || "");
    setAccountId(accounts[0]?.id || "");
    setRecordCashOut(true);
    setNotes("");
    setErr(null);
    setModalOpen(true);
  };

  const openEdit = (a: FixedAsset) => {
    setEditing(a);
    setKode(a.kode);
    setNama(a.nama);
    setCategory(a.category);
    setPurchaseDate(a.purchaseDate);
    setPurchaseCost(String(a.purchaseCost));
    setResidualValue(String(a.residualValue));
    const yrs = a.usefulLifeMonths / 12;
    setUsefulLifeYears(Number.isInteger(yrs) ? String(yrs) : String(Number(yrs.toFixed(1))));
    setLokasiId(a.lokasiId || "");
    setAccountId(a.accountId || accounts[0]?.id || "");
    setRecordCashOut(Boolean(a.recordPurchaseCashOut));
    setNotes(a.notes || "");
    setErr(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const lifeMonths = Math.max(1, Math.round((Number(usefulLifeYears) || 1) * 12));
    const res = saveFixedAsset({
      id: editing?.id,
      kode,
      nama,
      category,
      purchaseDate,
      purchaseCost: Number(purchaseCost || 0),
      residualValue: Number(residualValue || 0),
      usefulLifeMonths: lifeMonths,
      lokasiId: lokasiId || undefined,
      accountId: !editing && recordCashOut ? accountId : editing?.accountId,
      recordPurchaseCashOut: !editing ? recordCashOut : editing?.recordPurchaseCashOut,
      active: true,
      notes: notes.trim() || undefined,
    });
    if (!res.ok) {
      setErr(res.error || "Gagal menyimpan aset.");
      return;
    }
    setModalOpen(false);
  };

  const totalBook = assets.reduce((s, a) => s + computeAssetDepreciation(a, month).bookValue, 0);
  const totalMonthlyDep = assets.reduce((s, a) => s + computeAssetDepreciation(a, month).monthlyDep, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-sm text-slate-900">Aset Tetap &amp; Penyusutan Otomatis</h3>
          <p className="text-xs text-slate-500 tabular mt-0.5">
            Total nilai buku: <strong className="text-slate-900">{fmtRp(totalBook)}</strong> &middot; Penyusutan {month}: <strong className="text-slate-900">{fmtRp(totalMonthlyDep)}/bln</strong>
          </p>
        </div>
        <button
          type="button"
          disabled={locked}
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah Aset
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {assets.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Belum ada aset tetap terdaftar.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {pgAssets.rows.map((a) => {
                const dep = computeAssetDepreciation(a, month);
                const locName = data.locations.find((l) => l.id === a.lokasiId)?.nama || "Kantor";
                return (
                  <div key={a.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 truncate">{a.nama}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {a.kode} &middot; {a.category} &middot; {locName}
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded tabular shrink-0">
                        {dep.monthsElapsed}/{a.usefulLifeMonths} bln
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 rounded-md bg-slate-50 border border-slate-100 p-2.5 text-[11px]">
                      <div>
                        <div className="text-slate-500">Perolehan</div>
                        <div className="font-semibold text-slate-800 tabular mt-0.5">{fmtRp(a.purchaseCost)}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Susut / Bln</div>
                        <div className="font-semibold text-amber-800 tabular mt-0.5">{fmtRp(dep.monthlyDep)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-slate-500">Nilai Buku</div>
                        <div className="font-bold text-slate-900 tabular mt-0.5">{fmtRp(dep.bookValue)}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[11px] text-slate-500 tabular">Beli: {fmtDateId(a.purchaseDate)}</span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => openEdit(a)}
                          className="px-2.5 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => deleteFixedAsset(a.id)}
                          aria-label={`Hapus ${a.nama}`}
                          className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop / Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Aset</th>
                    <th className="px-4 py-2.5 whitespace-nowrap">Tgl Beli</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Harga Perolehan</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Susut / Bln</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Nilai Buku</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pgAssets.rows.map((a) => {
                    const dep = computeAssetDepreciation(a, month);
                    const locName = data.locations.find((l) => l.id === a.lokasiId)?.nama || "Kantor";
                    return (
                      <tr key={a.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{a.nama}</div>
                          <div className="text-[11px] text-slate-500">
                            {a.kode} &middot; {a.category} &middot; {locName} &middot; {dep.monthsElapsed}/{a.usefulLifeMonths} bln
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 tabular whitespace-nowrap">
                          {fmtDateId(a.purchaseDate)}
                        </td>
                        <td className="px-4 py-3 text-right tabular whitespace-nowrap text-slate-700">
                          {fmtRp(a.purchaseCost)}
                        </td>
                        <td className="px-4 py-3 text-right tabular whitespace-nowrap text-amber-800">
                          {fmtRp(dep.monthlyDep)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular whitespace-nowrap text-slate-900">
                          {fmtRp(dep.bookValue)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => openEdit(a)}
                              className="px-2.5 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => deleteFixedAsset(a.id)}
                              aria-label={`Hapus ${a.nama}`}
                              className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <Pager p={pgAssets.pager} />

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3"
          onClick={(e) => e.target === e.currentTarget && setModalOpen(false)}
        >
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 space-y-3.5 text-sm shadow-xl"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Building2 className="w-4 h-4 text-brand" />
                {editing ? "Edit Aset Tetap" : "Tambah Aset Tetap"}
              </div>
              <button type="button" aria-label="Tutup" onClick={() => setModalOpen(false)} className="p-1 rounded border border-slate-200 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {err && <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">{err}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kode Aset</label>
                <input value={kode} onChange={(e) => setKode(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama Aset*</label>
                <input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Contoh: Laptop Finance / Motor Korlap" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kategori</label>
                <Select value={category} onChange={(e) => setCategory(e.target.value as FixedAssetCategory)} className="w-full border border-slate-300 text-xs">
                  {ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Beli</label>
                <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs tabular" required />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Harga Perolehan*</label>
                <NumericInput value={purchaseCost} onValueChange={setPurchaseCost} formatThousands prefix="Rp" placeholder="12.000.000" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nilai Sisa (Opsional)</label>
                <NumericInput value={residualValue} onValueChange={setResidualValue} formatThousands prefix="Rp" placeholder="0" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" />
                <div className="text-[10px] text-slate-400 mt-0.5">Kosongkan / Rp 0 jika habis disusutkan</div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Umur Ekonomis (Tahun)</label>
                <input
                  type="number"
                  min={0.5}
                  max={50}
                  step={0.5}
                  value={usefulLifeYears}
                  onChange={(e) => setUsefulLifeYears(e.target.value)}
                  placeholder="4"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs tabular"
                  required
                />
                <div className="text-[10px] text-slate-500 mt-0.5 tabular">
                  = {Math.max(1, Math.round((Number(usefulLifeYears) || 1) * 12))} bulan (garis lurus)
                </div>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Penempatan Lokasi</label>
              <Select value={lokasiId} onChange={(e) => setLokasiId(e.target.value)} className="w-full border border-slate-300 text-xs">
                <option value="">Kantor Pusat / Umum</option>
                {data.locations.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
              </Select>
            </div>
            {!editing && (
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={recordCashOut} onChange={(e) => setRecordCashOut(e.target.checked)} className="mt-0.5 accent-[#0F2D52]" />
                  <span>Catat pembelian ini sebagai <strong>Arus Kas Keluar (Investasi)</strong> dari rekening. (Hapus centang jika ini aset lama sebelum memakai aplikasi.)</span>
                </label>
                {recordCashOut && (
                  <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full border border-slate-300 text-xs bg-white">
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                  </Select>
                )}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Catatan</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Nomor seri / keterangan tambahan..." className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3.5 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer">Simpan Aset</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function FinanceLiabilitiesPanel({ locked }: { locked: boolean }) {
  const { data, saveFinanceLiability, recordLiabilityPayment, deleteFinanceLiability } = useApp();
  const list = data.financeLiabilities || [];
  const accounts = resolveFinanceAccounts(data);
  const [formOpen, setFormOpen] = useState(false);
  const [nama, setNama] = useState("");
  const [creditor, setCreditor] = useState("");
  const [kind, setKind] = useState<FinanceLiability["kind"]>("Pinjaman Bank");
  const [principalTotal, setPrincipalTotal] = useState("");
  const [monthlyInstallment, setMonthlyInstallment] = useState("");
  const [startDate, setStartDate] = useState(TODAY_DATE);
  const [dueDate, setDueDate] = useState("");
  const [payTarget, setPayTarget] = useState<FinanceLiability | null>(null);
  const [payDate, setPayDate] = useState(TODAY_DATE);
  const [payAccId, setPayAccId] = useState(accounts[0]?.id || "");
  const [payPrin, setPayPrin] = useState("");
  const [payInt, setPayInt] = useState("0");
  const [payNotes, setPayNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const res = saveFinanceLiability({
      kode: "",
      nama,
      creditor: creditor.trim() || "-",
      kind,
      startDate,
      dueDate: dueDate || undefined,
      principalTotal: Number(principalTotal || 0),
      monthlyInstallment: monthlyInstallment ? Number(monthlyInstallment) : undefined,
      active: true,
    });
    if (!res.ok) {
      setErr(res.error || "Gagal menyimpan hutang.");
      return;
    }
    setFormOpen(false);
    setNama("");
    setCreditor("");
    setPrincipalTotal("");
    setMonthlyInstallment("");
  };

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setErr(null);
    const res = recordLiabilityPayment(payTarget.id, {
      tanggal: payDate,
      accountId: payAccId,
      principalNominal: Number(payPrin || 0),
      interestNominal: Number(payInt || 0),
      notes: payNotes,
    });
    if (!res.ok) {
      setErr(res.error || "Gagal mencatat cicilan.");
      return;
    }
    setPayTarget(null);
    setPayPrin("");
    setPayInt("0");
    setPayNotes("");
  };

  const totalRemaining = list.reduce((s, l) => s + getLiabilityRemaining(l).remainingPrincipal, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-sm text-slate-900">Hutang Usaha, Pinjaman &amp; Cicilan Leasing</h3>
          <p className="text-xs text-slate-500 tabular mt-0.5">
            Sisa pokok hutang aktif: <strong className="text-slate-900">{fmtRp(totalRemaining)}</strong> (pembayaran pokok &amp; bunga dipisah otomatis).
          </p>
        </div>
        <button
          type="button"
          disabled={locked}
          onClick={() => { setErr(null); setFormOpen(true); }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah Hutang / Leasing
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
        {list.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">Belum ada hutang usaha atau cicilan tercatat.</div>
        ) : (
          list.map((l) => {
            const rem = getLiabilityRemaining(l);
            return (
              <div key={l.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900">{l.nama}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {l.kode} &middot; {l.kind} &middot; {l.creditor}
                    {l.dueDate ? ` · Jatuh tempo ${fmtDateId(l.dueDate)}` : ""}
                  </div>
                  <div className="text-xs text-slate-600 tabular mt-1">
                    Pokok {fmtRp(l.principalTotal)} &middot; Terbayar {fmtRp(rem.paidPrincipal)} &middot;{" "}
                    <strong className={rem.remainingPrincipal > 0 ? "text-amber-800" : "text-emerald-700"}>
                      Sisa {fmtRp(rem.remainingPrincipal)}
                    </strong>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {rem.remainingPrincipal > 0 && (
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        setErr(null);
                        setPayTarget(l);
                        setPayDate(TODAY_DATE);
                        setPayAccId(accounts[0]?.id || "");
                        setPayPrin(String(Math.min(rem.remainingPrincipal, l.monthlyInstallment || rem.remainingPrincipal)));
                        setPayInt("0");
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer disabled:opacity-50"
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Bayar Cicilan
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => deleteFinanceLiability(l.id)}
                    aria-label={`Hapus ${l.nama}`}
                    className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3" onClick={(e) => e.target === e.currentTarget && setFormOpen(false)}>
          <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3 text-sm shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 font-semibold text-slate-900">
              <span>Tambah Hutang / Pinjaman / Leasing</span>
              <button type="button" aria-label="Tutup" onClick={() => setFormOpen(false)} className="p-1 rounded border border-slate-200 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {err && <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">{err}</div>}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nama Kewajiban*</label>
              <input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Contoh: Leasing Mobil Box" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jenis</label>
                <Select value={kind} onChange={(e) => setKind(e.target.value as FinanceLiability["kind"])} className="w-full border border-slate-300 text-xs">
                  <option value="Hutang Usaha">Hutang Usaha</option>
                  <option value="Pinjaman Bank">Pinjaman Bank</option>
                  <option value="Leasing Kendaraan">Leasing Kendaraan</option>
                  <option value="Lainnya">Lainnya</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kreditur / Vendor</label>
                <input value={creditor} onChange={(e) => setCreditor(e.target.value)} placeholder="Nama bank / vendor" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Pokok Hutang*</label>
                <NumericInput value={principalTotal} onValueChange={setPrincipalTotal} formatThousands prefix="Rp" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Angsuran / Bln</label>
                <NumericInput value={monthlyInstallment} onValueChange={setMonthlyInstallment} formatThousands prefix="Rp" placeholder="Opsional" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tgl Mulai</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs tabular" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jatuh Tempo Akhir</label>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs tabular" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFormOpen(false)} className="px-3.5 py-2 rounded-md border border-slate-200 text-xs cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold cursor-pointer">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {payTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3" onClick={(e) => e.target === e.currentTarget && setPayTarget(null)}>
          <form onSubmit={handlePay} className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3 text-sm shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 font-semibold text-slate-900">
              <span>Bayar Cicilan: {payTarget.nama}</span>
              <button type="button" aria-label="Tutup" onClick={() => setPayTarget(null)} className="p-1 rounded border border-slate-200 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {err && <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">{err}</div>}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal Bayar</label>
                <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs tabular" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Dari Rekening</label>
                <Select value={payAccId} onChange={(e) => setPayAccId(e.target.value)} className="w-full border border-slate-300 text-xs">
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Cicilan Pokok</label>
                <NumericInput value={payPrin} onValueChange={setPayPrin} formatThousands prefix="Rp" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Bunga / Admin (Beban)</label>
                <NumericInput value={payInt} onValueChange={setPayInt} formatThousands prefix="Rp" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Catatan</label>
              <input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="Angsuran ke-..." className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayTarget(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-xs cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold cursor-pointer">Catat Pembayaran</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function FinanceRecurringPanel({ month, locked }: { month: string; locked: boolean }) {
  const { data, saveRecurringExpense, deleteRecurringExpense, generateRecurringExpenseTx } = useApp();
  const list = data.recurringExpenses || [];
  const accounts = resolveFinanceAccounts(data);
  const cats = resolveFinanceCategories(data).filter((c) => c.group === "opex" || c.group === "cogs");
  const [open, setOpen] = useState(false);
  const [nama, setNama] = useState("");
  const [catId, setCatId] = useState(cats[0]?.id || "cat-opex-sewa");
  const [accId, setAccId] = useState(accounts[0]?.id || "");
  const [nominal, setNominal] = useState("");
  const [dueDay, setDueDay] = useState("5");
  const [counterparty, setCounterparty] = useState("");

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveRecurringExpense({
      nama,
      categoryId: catId,
      accountId: accId,
      lokasiId: data.locations[0]?.id || undefined,
      nominal: Number(nominal || 0),
      dueDay: Number(dueDay || 1),
      counterparty: counterparty.trim() || undefined,
      active: true,
    });
    if (res.ok) {
      setOpen(false);
      setNama("");
      setNominal("");
      setCounterparty("");
    }
  };

  const txs = data.financeTransactions || [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-sm text-slate-900">Tagihan Operasional Rutin Bulanan</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Template biaya bulanan tetap — klik 1× untuk langsung mencatat pembayaran periode {month || CURRENT_PERIOD}.
          </p>
        </div>
        <button
          type="button"
          disabled={locked}
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Tambah Template Rutin
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
        {list.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">Belum ada template biaya rutin.</div>
        ) : (
          list.map((r: RecurringExpense) => {
            const paidThisMonth = txs.some((t) => t.sourceType === "recurring" && t.sourceId === `${r.id}:${month}`);
            const accName = accounts.find((a) => a.id === r.accountId)?.nama || "-";
            return (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900">{r.nama}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Jatuh tempo tgl {r.dueDay} &middot; {accName}
                    {r.counterparty ? ` · ${r.counterparty}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="font-bold text-sm text-slate-900 tabular">{fmtRp(r.nominal)}</div>
                  {paidThisMonth ? (
                    <span className="text-xs font-semibold text-emerald-700">Sudah Dicatat</span>
                  ) : (
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => generateRecurringExpenseTx(r.id, month)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-brand text-brand text-xs font-semibold hover:bg-brand/5 cursor-pointer disabled:opacity-50"
                    >
                      <CalendarClock className="w-3.5 h-3.5" /> Catat &amp; Bayar
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => deleteRecurringExpense(r.id)}
                    aria-label={`Hapus ${r.nama}`}
                    className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3 text-sm shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 font-semibold text-slate-900">
              <span>Template Biaya Rutin Bulanan</span>
              <button type="button" aria-label="Tutup" onClick={() => setOpen(false)} className="p-1 rounded border border-slate-200 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nama Biaya*</label>
              <input value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Contoh: Listrik PLN Kantor" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Kategori</label>
                <Select value={catId} onChange={(e) => setCatId(e.target.value)} className="w-full border border-slate-300 text-xs">
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Rekening</label>
                <Select value={accId} onChange={(e) => setAccId(e.target.value)} className="w-full border border-slate-300 text-xs">
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.nama}</option>)}
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nominal / Bulan*</label>
                <NumericInput value={nominal} onValueChange={setNominal} formatThousands prefix="Rp" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tgl Jatuh Tempo</label>
                <NumericInput value={dueDay} onValueChange={setDueDay} maxLength={2} placeholder="5" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" required />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Penerima / Vendor</label>
              <input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="Opsional" className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="px-3.5 py-2 rounded-md border border-slate-200 text-xs cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold cursor-pointer">Simpan Template</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

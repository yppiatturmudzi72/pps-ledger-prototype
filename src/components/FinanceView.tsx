"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Eye,
  FileSpreadsheet,
  Lock,
  Pencil,
  Plus,
  Receipt,
  Scale,
  Search,
  Tags,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { MonthPicker } from "./DateRangePicker";
import { CURRENT_PERIOD, TODAY_DATE, fmtDateId, fmtMonthId, fmtRp } from "@/lib/seed";
import { readReceiptFileAsDataUrl } from "@/lib/imageUtils";
import {
  buildUnifiedLedger,
  computeAccountBalances,
  computeArItems,
  computeFinancialStatements,
  computeMonthlyTrend,
  FINANCE_CATEGORY_GROUP_LABELS,
  isFinanceMonthLocked,
  resolveFinanceAccounts,
  resolveFinanceCategories,
  resolveFinanceSettings,
  type ArInvoiceItem,
  type UnifiedLedgerRow,
} from "@/lib/finance";
import type {
  FinanceAccount,
  FinanceAccountType,
  FinanceCategory,
  FinanceCategoryGroup,
  FinanceTransaction,
  FinanceTxKind,
  FinanceTxSourceType,
  FinanceTxStatus,
} from "@/lib/types";
import Select from "./Select";
import { NumericInput } from "./NumericInput";
import Pager, { usePaged } from "./Pager";
import { FinanceAssetsPanel, FinanceLiabilitiesPanel, FinanceRecurringPanel } from "./FinanceAssetsTab";
import { FinanceReportsTab } from "./FinanceReportsTab";

type FinanceTab = "ringkasan" | "kas" | "pemasukan" | "operasional" | "laporan";
type OpsSubTab = "pengeluaran" | "kewajiban" | "rutin" | "aset" | "hutang";

function normalizeInitialTab(tab?: string): FinanceTab {
  if (tab === "kas" || tab === "pemasukan" || tab === "operasional" || tab === "laporan") return tab;
  return "ringkasan";
}

function txStatusTextClass(status: string): string {
  if (status === "Dibayar") return "text-emerald-700";
  if (status === "Disetujui") return "text-sky-700";
  if (status === "Menunggu Approval") return "text-amber-700";
  if (status === "Ditolak") return "text-red-700";
  return "text-slate-600";
}

function fmtShortRp(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}jt`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
  return `${sign}${Math.round(abs)}`;
}

export function FinanceView({ initialTab }: { initialTab?: string }) {
  const { data } = useApp();
  const isKorlap = data.session?.role === "korlap";

  if (isKorlap) {
    return <KorlapReimbursementView />;
  }
  return <FullFinanceWorkspace initialTab={initialTab} />;
}

/* =========================================================================
   MODE KORLAP: HANYA REIMBURSEMENT LOKASI TUGAS (TANPA DATA LABA/KAS/GAJI)
   ========================================================================= */
function KorlapReimbursementView() {
  const { data, saveFinanceTransaction, deleteFinanceTransaction } = useApp();
  const categories = resolveFinanceCategories(data).filter(
    (c) => c.active && (c.group === "cogs" || c.group === "opex") && !c.isSystem
  );
  const accounts = resolveFinanceAccounts(data);
  const finSettings = resolveFinanceSettings(data);
  const scopedIds = data.session?.lokasiIds || [];
  const scopedLocations =
    scopedIds.length > 0
      ? data.locations.filter((l) => l.active && scopedIds.includes(l.id))
      : data.locations.filter((l) => l.active);

  const [tanggal, setTanggal] = useState(TODAY_DATE);
  const [lokasiId, setLokasiId] = useState(scopedLocations[0]?.id || "");
  const [categoryId, setCategoryId] = useState(categories[0]?.id || "cat-cogs-ops");
  const [nominal, setNominal] = useState("");
  const [description, setDescription] = useState("");
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>();
  const [receiptName, setReceiptName] = useState<string | undefined>();
  const [previewUrl, setPreviewUrl] = useState<{ url: string; name?: string } | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const myClaims = useMemo(() => {
    const me = data.session?.name || "";
    return (data.financeTransactions || [])
      .filter((t) => t.sourceType === "reimbursement" && (t.createdBy === me || (t.lokasiId && scopedIds.includes(t.lokasiId))))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [data.financeTransactions, data.session?.name, scopedIds]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await readReceiptFileAsDataUrl(file);
      setReceiptDataUrl(processed.dataUrl);
      setReceiptName(processed.fileName);
      setNotice(null);
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Gagal memproses lampiran nota." });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nom = Number(nominal) || 0;
    if (nom <= 0 || !description.trim()) {
      setNotice({ kind: "err", text: "Lengkapi nominal dan keterangan biaya lapangan." });
      return;
    }
    const res = saveFinanceTransaction({
      tanggal,
      periode: tanggal.slice(0, 7),
      kind: "out",
      accountId: finSettings.defaultOperatingAccountId || accounts[0]?.id || "",
      categoryId,
      lokasiId: lokasiId || undefined,
      nominal: nom,
      description: description.trim(),
      counterparty: data.session?.name || "Korlap",
      sourceType: "reimbursement",
      attachmentDataUrl: receiptDataUrl,
      attachmentName: receiptName,
    });
    if (!res.ok) {
      setNotice({ kind: "err", text: res.error || "Gagal mengajukan reimbursement." });
      return;
    }
    setNominal("");
    setDescription("");
    setReceiptDataUrl(undefined);
    setReceiptName(undefined);
    if (fileRef.current) fileRef.current.value = "";
    setNotice({
      kind: "ok",
      text: `Pengajuan reimbursement terkirim (${res.status || "Menunggu Approval"}).`,
    });
  };

  const locMap = new Map(data.locations.map((l) => [l.id, l.nama]));
  const catMap = new Map(resolveFinanceCategories(data).map((c) => [c.id, c.nama]));

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-base font-semibold text-slate-900">Pengajuan Reimbursement Lapangan</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Ajukan klaim biaya operasional lokasi tugas Anda lengkap dengan foto nota atau struk.
        </p>
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center gap-2 ${
            notice.kind === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tanggal Nota</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Lokasi / Site</label>
            <Select
              value={lokasiId}
              onChange={(e) => setLokasiId(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-300 text-xs"
            >
              {scopedLocations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nama}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Kategori Biaya</label>
            <Select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-300 text-xs"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Nominal (Rp)</label>
            <NumericInput
              value={nominal}
              onValueChange={setNominal}
              placeholder="0"
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Keterangan / Keperluan</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: BBM koordinasi lembur & konsumsi shift malam"
              className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Foto Nota / PDF (Maks 1,5 MB)</label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFile}
              className="w-full h-9 text-xs file:mr-2 file:h-9 file:px-3 file:rounded-md file:border-0 file:bg-slate-100 file:text-slate-700 file:text-xs file:font-medium hover:file:bg-slate-200 cursor-pointer"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="h-9 px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Ajukan Klaim
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Riwayat Klaim Anda</h3>
        </div>
        {myClaims.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">Belum ada pengajuan reimbursement.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                  <th className="py-2 px-3">Tanggal</th>
                  <th className="py-2 px-3">Lokasi &amp; Kategori</th>
                  <th className="py-2 px-3">Keterangan</th>
                  <th className="py-2 px-3 text-right">Nominal</th>
                  <th className="py-2 px-3 text-center">Status</th>
                  <th className="py-2 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {myClaims.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 whitespace-nowrap tabular">{fmtDateId(c.tanggal)}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-800">{(c.lokasiId && locMap.get(c.lokasiId)) || "-"}</div>
                      <div className="text-[11px] text-slate-500">{catMap.get(c.categoryId) || "-"}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-slate-800">{c.description}</div>
                      {c.rejectReason && (
                        <div className="text-[11px] text-red-600 mt-0.5">Alasan tolak: {c.rejectReason}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular font-medium whitespace-nowrap">
                      {fmtRp(c.nominal)}
                    </td>
                    <td className={`py-2.5 px-3 text-center font-semibold whitespace-nowrap ${txStatusTextClass(c.status)}`}>
                      {c.status}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {c.attachmentDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewUrl({ url: c.attachmentDataUrl!, name: c.attachmentName })}
                            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="Lihat Nota"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {c.status === "Menunggu Approval" && (
                          <button
                            type="button"
                            onClick={() => deleteFinanceTransaction(c.id)}
                            className="p-1.5 rounded border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Batalkan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewUrl && (
        <ReceiptPreviewModal
          url={previewUrl.url}
          name={previewUrl.name}
          onClose={() => setPreviewUrl(null)}
        />
      )}
    </div>
  );
}

/* =========================================================================
   WORKSPACE KEUANGAN LENGKAP (5 TAB)
   ========================================================================= */
function FullFinanceWorkspace({ initialTab }: { initialTab?: string }) {
  const {
    data,
    saveFinanceAccount,
    deleteFinanceAccount,
    saveFinanceCategory,
    deleteFinanceCategory,
    saveFinanceTransaction,
    approveFinanceTransaction,
    rejectFinanceTransaction,
    markFinanceTransactionPaid,
    deleteFinanceTransaction,
    recordInvoicePayment,
    deleteInvoicePayment,
    reconcileFinanceAccount,
    settlePayrollObligation,
    settleBpjsObligation,
    settlePpnObligation,
  } = useApp();

  const businessMode = data.settings.businessMode || "hybrid";
  const outsourcingEnabled = businessMode !== "direct";
  const accounts = resolveFinanceAccounts(data);
  const categories = resolveFinanceCategories(data);
  const finSettings = resolveFinanceSettings(data);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const locMap = useMemo(() => new Map(data.locations.map((l) => [l.id, l.nama])), [data.locations]);

  const [tab, setTab] = useState<FinanceTab>(() => normalizeInitialTab(initialTab));
  const [opsSubTab, setOpsSubTab] = useState<OpsSubTab>("pengeluaran");
  const [month, setMonth] = useState(CURRENT_PERIOD);
  const locked = isFinanceMonthLocked(data, month);

  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const flash = (kind: "ok" | "err", text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 4500);
  };

  // Core computed accounting views
  const st = useMemo(() => computeFinancialStatements(data, month), [data, month]);
  const accountBalances = useMemo(() => computeAccountBalances(data), [data]);
  const arItems = useMemo(() => computeArItems(data, TODAY_DATE), [data]);
  const allLedger = useMemo(() => buildUnifiedLedger(data), [data]);
  const trend = useMemo(() => computeMonthlyTrend(data, month, 6), [data, month]);

  const pendingApprovals = useMemo(
    () => (data.financeTransactions || []).filter((t) => t.status === "Menunggu Approval"),
    [data.financeTransactions]
  );
  const overdueAr = useMemo(
    () => arItems.filter((a) => a.status !== "Lunas" && a.overdueDays > 0),
    [arItems]
  );

  // Filters for Kas & Rekening ledger
  const [ledgerAccountFilter, setLedgerAccountFilter] = useState("all");
  const [ledgerDirFilter, setLedgerDirFilter] = useState("all");
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [ledgerMonthOnly, setLedgerMonthOnly] = useState(true);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return allLedger.filter((r) => {
      if (ledgerMonthOnly && r.periode !== month) return false;
      if (ledgerAccountFilter !== "all" && r.accountId !== ledgerAccountFilter && r.toAccountId !== ledgerAccountFilter) {
        return false;
      }
      if (ledgerDirFilter !== "all" && r.direction !== ledgerDirFilter) return false;
      if (q) {
        const hay = `${r.kode} ${r.counterparty} ${r.description} ${r.categoryLabel} ${r.sourceLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allLedger, ledgerMonthOnly, month, ledgerAccountFilter, ledgerDirFilter, ledgerSearch]);
  const pagedLedger = usePaged(filteredLedger, 12);

  // Filters for Pengeluaran list
  const [expStatusFilter, setExpStatusFilter] = useState("all");
  const monthOutTxs = useMemo(() => {
    return (data.financeTransactions || [])
      .filter((t) => t.kind === "out" && (expStatusFilter === "Menunggu Approval" ? true : t.periode === month))
      .filter((t) => (expStatusFilter === "all" ? true : t.status === expStatusFilter))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [data.financeTransactions, month, expStatusFilter]);
  const pagedExp = usePaged(monthOutTxs, 10);

  const nonInvoiceIncomes = useMemo(() => {
    return (data.financeTransactions || [])
      .filter((t) => t.kind === "in" && t.periode === month)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [data.financeTransactions, month]);

  // Modals state
  const [txModalMode, setTxModalMode] = useState<FinanceTxKind | "reimbursement" | null>(null);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [coaModalOpen, setCoaModalOpen] = useState(false);
  const [accModal, setAccModal] = useState<FinanceAccount | "new" | null>(null);
  const [reconcileAcc, setReconcileAcc] = useState<{ acc: FinanceAccount; current: number } | null>(null);
  const [payArModal, setPayArModal] = useState<ArInvoiceItem | null>(null);
  const [rejectTxId, setRejectTxId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<{ kind: "tx" | "acc" | "invpay"; id: string; label: string } | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<{ url: string; name?: string } | null>(null);

  const openNewTx = (mode: FinanceTxKind | "reimbursement" = "out") => {
    setEditingTx(null);
    setTxModalMode(mode);
  };

  const openEditTx = (tx: FinanceTransaction) => {
    setEditingTx(tx);
    setTxModalMode(tx.sourceType === "reimbursement" ? "reimbursement" : tx.kind);
  };

  // Quick obligations state
  const [paySettleAccId, setPaySettleAccId] = useState(finSettings.defaultPayrollAccountId || accounts[0]?.id || "");
  const [paySettleDate, setPaySettleDate] = useState(TODAY_DATE);
  const [bpjsSettleAccId, setBpjsSettleAccId] = useState(finSettings.defaultPayrollAccountId || accounts[0]?.id || "");
  const [bpjsSettleDate, setBpjsSettleDate] = useState(TODAY_DATE);
  const [ppnSettleAccId, setPpnSettleAccId] = useState(finSettings.defaultOperatingAccountId || accounts[0]?.id || "");
  const [ppnSettleDate, setPpnSettleDate] = useState(TODAY_DATE);

  const hasReconciledThisMonth = useMemo(
    () => (data.financeTransactions || []).some((t) => t.sourceType === "reconciliation" && t.periode === month),
    [data.financeTransactions, month]
  );

  const agingTotals = useMemo(() => {
    const out = { belum: 0, d30: 0, d60: 0, gt60: 0 };
    arItems.forEach((a) => {
      if (a.status === "Lunas") return;
      if (a.agingBucket === "Belum Jatuh Tempo") out.belum += a.remaining;
      else if (a.agingBucket === "1-30 Hari") out.d30 += a.remaining;
      else if (a.agingBucket === "31-60 Hari") out.d60 += a.remaining;
      else if (a.agingBucket === ">60 Hari") out.gt60 += a.remaining;
    });
    return out;
  }, [arItems]);

  const totalPendingObligations = st.payrollBreakdown.unpaidLockedAmount + st.bpjsOutstanding + st.ppnNetPayable;

  const confirmDeleteAction = () => {
    if (!deleteConfirm) return;
    let res: { ok: boolean; error?: string };
    if (deleteConfirm.kind === "tx") res = deleteFinanceTransaction(deleteConfirm.id);
    else if (deleteConfirm.kind === "acc") res = deleteFinanceAccount(deleteConfirm.id);
    else res = deleteInvoicePayment(deleteConfirm.id);
    setDeleteConfirm(null);
    if (!res.ok) flash("err", res.error || "Gagal menghapus data.");
    else flash("ok", "Data berhasil dihapus.");
  };

  const tabs: { id: FinanceTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "ringkasan", label: "Ringkasan", icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: "kas", label: "Kas & Rekening", icon: <Wallet className="w-3.5 h-3.5" /> },
    {
      id: "pemasukan",
      label: outsourcingEnabled ? "Pemasukan & Piutang" : "Pemasukan",
      icon: <ArrowDownLeft className="w-3.5 h-3.5" />,
      badge: outsourcingEnabled && overdueAr.length > 0 ? overdueAr.length : undefined,
    },
    {
      id: "operasional",
      label: "Operasional & Kewajiban",
      icon: <Receipt className="w-3.5 h-3.5" />,
      badge: pendingApprovals.length > 0 ? pendingApprovals.length : undefined,
    },
    { id: "laporan", label: "Laporan & Tutup Buku", icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  ];

  const maxTrendVal = Math.max(
    1,
    ...trend.map((t) => Math.max(t.revenue, t.expenses))
  );

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">Keuangan &amp; Akuntansi</h2>
              {locked && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded whitespace-nowrap">
                  <Lock className="w-3 h-3" /> Terkunci
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Terintegrasi otomatis dengan Invoice Mitra, Payroll, BPJS, Potongan &amp; Koperasi Kasbon.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-[1fr_auto] sm:flex sm:items-center gap-2 shrink-0">
          <div className="w-full sm:w-44 min-w-0">
            <MonthPicker
              value={month}
              onChange={(ym) => {
                if (ym) setMonth(ym);
              }}
              ariaLabel="Pilih periode bulan"
              title="Pilih Periode Bulan"
              align="right"
              heightClass="h-[42px] sm:h-10"
            />
          </div>
          <button
            type="button"
            disabled={locked}
            onClick={() => openNewTx("out")}
            className="btn-field gap-1.5 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Catat Transaksi
          </button>
        </div>
      </div>

      {/* Navigation Tabs (gaya segmented tanpa ikon, seragam UCC) */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                active
                  ? "bg-white text-brand font-semibold shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 tabular">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs sm:text-[13px] flex items-center gap-2 ${
            notice.kind === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* ==================== TAB 1: RINGKASAN ==================== */}
      {tab === "ringkasan" && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            <KpiCard
              label="Saldo Kas & Bank"
              value={fmtRp(st.balanceCashTotal)}
              sub={`Posisi akhir ${fmtMonthId(month)} • ${accounts.length} rekening`}
              tone="default"
            />
            <KpiCard
              label={`Pendapatan (${fmtMonthId(month)})`}
              value={fmtRp(st.totalRevenue)}
              sub={
                outsourcingEnabled
                  ? `Invoice DPP (sebelum PPN) ${fmtShortRp(st.revenueUccDpp)} • Lainnya ${fmtShortRp(st.totalRevenue - st.revenueUccDpp)}`
                  : "Akrual usaha, admin & bunga koperasi"
              }
              tone="default"
            />
            <KpiCard
              label={`Beban & Gaji (${fmtMonthId(month)})`}
              value={fmtRp(st.totalCogs + st.totalOpex)}
              sub={`HPP (langsung proyek) ${fmtShortRp(st.totalCogs)} • OPEX (kantor) ${fmtShortRp(st.totalOpex)}`}
              tone="default"
            />
            <KpiCard
              label="Laba / Rugi Bersih"
              value={fmtRp(st.netProfit)}
              sub={`Margin bersih ${st.netMarginPct.toFixed(1)}% (basis akrual)`}
              tone={st.netProfit >= 0 ? "positive" : "negative"}
            />
            {outsourcingEnabled ? (
              <KpiCard
                label="Piutang Invoice Mitra (AR)"
                value={fmtRp(st.balanceArOutstanding)}
                sub={`Belum lunas per akhir ${fmtMonthId(month)} (${overdueAr.length} jatuh tempo)`}
                tone={overdueAr.length > 0 ? "warning" : "default"}
              />
            ) : (
              <KpiCard
                label="Piutang Kasbon Karyawan"
                value={fmtRp(st.balanceKasbonReceivable)}
                sub="Sisa pokok kasbon dicairkan (tanpa bunga/admin)"
                tone="default"
              />
            )}
            <KpiCard
              label="Kewajiban Menunggu Bayar"
              value={fmtRp(totalPendingObligations)}
              sub={`Gaji ${fmtShortRp(st.payrollBreakdown.unpaidLockedAmount)} • BPJS ${fmtShortRp(st.bpjsOutstanding)} • PPN ${fmtShortRp(st.ppnNetPayable)}`}
              tone={totalPendingObligations > 0 ? "warning" : "default"}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            {/* 6-Month Chart */}
            <div className="xl:col-span-2 bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Tren Pendapatan vs Beban (6 Bulan)</h3>
                  <p className="text-xs text-slate-500">Perbandingan akrual bulanan hingga {fmtMonthId(month)}.</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-brand inline-block" /> Pendapatan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" /> Beban &amp; Gaji
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-6 gap-2 sm:gap-4 pt-4 items-end h-48 border-b border-slate-200">
                {trend.map((item) => {
                  const revH = Math.max(item.revenue > 0 ? 4 : 0, Math.round((item.revenue / maxTrendVal) * 140));
                  const expH = Math.max(item.expenses > 0 ? 4 : 0, Math.round((item.expenses / maxTrendVal) * 140));
                  const [yy, mm] = item.periode.split("-");
                  const shortLabel = new Date(Number(yy), Number(mm) - 1, 1).toLocaleDateString("id-ID", {
                    month: "short",
                  });
                  return (
                    <div key={item.periode} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <div className="flex items-end justify-center gap-1 w-full">
                        <div
                          title={`Pendapatan ${fmtMonthId(item.periode)}: ${fmtRp(item.revenue)}`}
                          style={{ height: `${revH}px` }}
                          className="w-3 sm:w-5 bg-brand rounded-t-xs transition-all"
                        />
                        <div
                          title={`Beban ${fmtMonthId(item.periode)}: ${fmtRp(item.expenses)}`}
                          style={{ height: `${expH}px` }}
                          className="w-3 sm:w-5 bg-slate-300 rounded-t-xs transition-all"
                        />
                      </div>
                      <span
                        className={`text-[11px] pb-1.5 whitespace-nowrap ${
                          item.periode === month ? "font-bold text-brand" : "text-slate-500"
                        }`}
                      >
                        {shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                <div>
                  <span className="text-slate-500">Arus Kas Operasi: </span>
                  <span className={`font-semibold tabular ${st.cashFlowOperating >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {fmtShortRp(st.cashFlowOperating)}
                  </span>
                </div>
                <div className="text-center">
                  <span className="text-slate-500">Penyusutan Aset: </span>
                  <span className="font-semibold tabular text-slate-800">{fmtShortRp(st.opexDepreciation)}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Laba Kotor: </span>
                  <span className="font-semibold tabular text-slate-800">{st.grossMarginPct.toFixed(1)}%</span>
                </div>
              </div>
            </div>

            {/* Actionable 5-Step Monthly Closing Checklist */}
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              {(() => {
                const steps = [
                  {
                    step: 1,
                    title: outsourcingEnabled ? "Cek Piutang Usaha (AR)" : "Cek Pemasukan Bulan Ini",
                    detail: outsourcingEnabled
                      ? overdueAr.length > 0
                        ? `${overdueAr.length} invoice melewati jatuh tempo`
                        : "Semua piutang mitra lancar"
                      : `${nonInvoiceIncomes.length} pemasukan tercatat`,
                    done: outsourcingEnabled ? overdueAr.length === 0 : nonInvoiceIncomes.length > 0,
                    onClick: () => setTab("pemasukan"),
                  },
                  {
                    step: 2,
                    title: "Approval Pengeluaran & Klaim",
                    detail:
                      pendingApprovals.length > 0
                        ? `${pendingApprovals.length} pengajuan menunggu persetujuan`
                        : "Semua pengeluaran sudah diproses",
                    done: pendingApprovals.length === 0,
                    onClick: () => {
                      setOpsSubTab("pengeluaran");
                      setExpStatusFilter(pendingApprovals.length > 0 ? "Menunggu Approval" : "all");
                      setTab("operasional");
                    },
                  },
                  {
                    step: 3,
                    title: "Lunasi Gaji, BPJS & PPN",
                    detail:
                      totalPendingObligations > 0
                        ? `${fmtRp(totalPendingObligations)} kewajiban belum dibayar`
                        : "Gaji, BPJS & PPN periode ini bersih",
                    done: totalPendingObligations === 0,
                    onClick: () => {
                      setOpsSubTab("kewajiban");
                      setTab("operasional");
                    },
                  },
                  {
                    step: 4,
                    title: "Rekonsiliasi Rekening Bank",
                    detail: hasReconciledThisMonth
                      ? "Penyesuaian saldo bulan ini tercatat"
                      : "Cocokkan saldo sistem vs rekening koran",
                    done: hasReconciledThisMonth,
                    onClick: () => setTab("kas"),
                  },
                  {
                    step: 5,
                    title: "Review Laporan & Tutup Buku",
                    detail: locked
                      ? `Periode ${fmtMonthId(month)} sudah dikunci`
                      : "Cek Laba Rugi, Neraca & kunci periode",
                    done: locked,
                    onClick: () => setTab("laporan"),
                  },
                ];
                const doneCount = steps.filter((s) => s.done).length;
                return (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">Checklist Tutup Buku</h3>
                        <p className="text-xs text-slate-500">5 langkah rutin bulanan sebelum kunci laporan.</p>
                      </div>
                      <span className="text-[11px] font-semibold tabular px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
                        {doneCount}/5 selesai
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {steps.map((s) => (
                        <ClosingChecklistItem
                          key={s.step}
                          step={s.step}
                          title={s.title}
                          detail={s.detail}
                          done={s.done}
                          onClick={s.onClick}
                        />
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Margin per Mitra / Lokasi */}
          {outsourcingEnabled && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Margin Kotor per Lokasi / Mitra</h3>
                  <p className="text-xs text-slate-500">
                    Pendapatan DPP dikurangi beban gaji lapangan dan biaya langsung site periode {fmtMonthId(month)}.
                  </p>
                </div>
              </div>
              {st.siteMargins.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada pendapatan atau biaya site tercatat pada periode ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                        <th className="py-2 px-3">Mitra / Site</th>
                        <th className="py-2 px-3 text-center">Personel</th>
                        <th className="py-2 px-3 text-right">Pendapatan DPP</th>
                        <th className="py-2 px-3 text-right">Beban Gaji</th>
                        <th className="py-2 px-3 text-right">Biaya Site</th>
                        <th className="py-2 px-3 text-right">Margin Kotor</th>
                        <th className="py-2 px-3 text-right">%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {st.siteMargins.map((row) => (
                        <tr key={row.lokasiId} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-medium text-slate-900">{row.lokasiNama}</td>
                          <td className="py-2.5 px-3 text-center tabular text-slate-600">{row.headcount}</td>
                          <td className="py-2.5 px-3 text-right tabular">{fmtRp(row.revenueDpp)}</td>
                          <td className="py-2.5 px-3 text-right tabular text-slate-700">{fmtRp(row.salaryExpense)}</td>
                          <td className="py-2.5 px-3 text-right tabular text-slate-700">{fmtRp(row.directExpense)}</td>
                          <td
                            className={`py-2.5 px-3 text-right tabular font-semibold ${
                              row.grossMargin >= 0 ? "text-emerald-700" : "text-red-700"
                            }`}
                          >
                            {fmtRp(row.grossMargin)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular text-slate-600">
                            {row.revenueDpp > 0 ? `${row.marginPct.toFixed(1)}%` : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: KAS & REKENING ==================== */}
      {tab === "kas" && (
        <div className="space-y-4">
          {/* Utility Actions Bar (Consolidated — create uses single header CTA) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Rekening Bank &amp; Kas Perusahaan</h3>
              <p className="text-xs text-slate-500">
                Gunakan <strong>Rekonsiliasi</strong> untuk mencocokkan saldo sistem dengan rekening koran atau hitung fisik kas.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                disabled={locked}
                onClick={() => openNewTx("transfer")}
                className="inline-flex items-center justify-center gap-1.5 h-9 w-full sm:w-auto px-3 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" /> Transfer / Modal
              </button>
              <button
                type="button"
                onClick={() => setCoaModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 h-9 w-full sm:w-auto px-3 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Tags className="w-3.5 h-3.5 shrink-0" /> Kelola Kategori (COA)
              </button>
              <button
                type="button"
                onClick={() => setAccModal("new")}
                className="inline-flex items-center justify-center gap-1.5 h-9 w-full sm:w-auto px-3 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" /> Tambah Rekening
              </button>
            </div>
          </div>

          {/* Account Balance Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {accountBalances.map((b) => (
              <div key={b.account.id} className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      {b.account.kode} • {b.account.type === "bank" ? "Bank" : b.account.type === "cash" ? "Kas Tunai" : "E-Wallet"}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">{b.account.nama}</div>
                    {b.account.accountNumber && (
                      <div className="text-[11px] text-slate-500 tabular truncate">{b.account.accountNumber}</div>
                    )}
                  </div>
                  <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
                <div>
                  <div className="text-lg font-bold tabular text-slate-900">{fmtRp(b.currentBalance)}</div>
                  <div className="text-[11px] text-slate-500 tabular mt-0.5">
                    Masuk {fmtShortRp(b.inflow)} • Keluar {fmtShortRp(b.outflow)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => setReconcileAcc({ acc: b.account, current: b.currentBalance })}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline cursor-pointer disabled:opacity-40"
                  >
                    <Scale className="w-3.5 h-3.5" /> Rekonsiliasi
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAccModal(b.account)}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Edit
                    </button>
                    {accounts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm({ kind: "acc", id: b.account.id, label: b.account.nama })}
                        className="text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Unified Ledger Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Buku Mutasi Kas &amp; Bank Terpadu</h3>
                <p className="text-xs text-slate-500">
                  Mencakup transaksi manual, transfer, pelunasan AR, pencairan kasbon &amp; cicilan hutang.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Cari uraian / kode..."
                    className="h-8 pl-8 pr-2.5 w-44 rounded-md border border-slate-300 text-xs"
                  />
                </div>
                <Select
                  value={ledgerAccountFilter}
                  onChange={(e) => setLedgerAccountFilter(e.target.value)}
                  className="h-8 w-40 rounded-md border border-slate-300 text-xs"
                >
                  <option value="all">Semua Rekening</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nama}
                    </option>
                  ))}
                </Select>
                <Select
                  value={ledgerDirFilter}
                  onChange={(e) => setLedgerDirFilter(e.target.value)}
                  className="h-8 w-28 rounded-md border border-slate-300 text-xs"
                >
                  <option value="all">Semua Arah</option>
                  <option value="in">Masuk</option>
                  <option value="out">Keluar</option>
                  <option value="transfer">Transfer</option>
                </Select>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={ledgerMonthOnly}
                    onChange={(e) => setLedgerMonthOnly(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Bulan {fmtMonthId(month)}
                </label>
              </div>
            </div>
            {pagedLedger.rows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">Tidak ada mutasi kas yang cocok dengan filter.</div>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                  {pagedLedger.rows.map((row: UnifiedLedgerRow) => {
                    const accName = accMap.get(row.accountId)?.nama || row.accountId;
                    const toName = row.toAccountId ? accMap.get(row.toAccountId)?.nama || row.toAccountId : null;
                    return (
                      <div key={row.id} className="p-3.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{row.categoryLabel}</div>
                            <div className="text-[11px] text-slate-500 tabular">
                              {fmtDateId(row.tanggal)} • {row.kode}
                            </div>
                          </div>
                          <div
                            className={`font-bold tabular whitespace-nowrap ${
                              row.direction === "in"
                                ? "text-emerald-700"
                                : row.direction === "out"
                                  ? "text-red-700"
                                  : "text-slate-700"
                            }`}
                          >
                            {row.direction === "in" ? "+" : row.direction === "out" ? "-" : ""}
                            {fmtRp(row.nominal)}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {row.counterparty !== "-" ? `${row.counterparty} • ` : ""}
                          {row.description}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="text-[11px] text-slate-500 truncate">
                            {accName}
                            {toName ? ` → ${toName}` : ""} •{" "}
                            <span className={`font-medium ${txStatusTextClass(row.status)}`}>{row.status}</span>
                          </div>
                          {row.rawTx && !row.isAutoSynced && !locked ? (
                            <div className="inline-flex items-center gap-1 shrink-0">
                              {row.rawTx.attachmentDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewReceipt({ url: row.rawTx!.attachmentDataUrl!, name: row.rawTx!.attachmentName })
                                  }
                                  className="p-1.5 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                  title="Lihat Nota"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {row.rawTx.status === "Disetujui" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = markFinanceTransactionPaid(row.rawTx!.id);
                                    if (!res.ok) flash("err", res.error || "Gagal menandai lunas.");
                                    else flash("ok", "Transaksi ditandai sudah dibayar.");
                                  }}
                                  className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  Bayar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditTx(row.rawTx!)}
                                className="p-1.5 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirm({ kind: "tx", id: row.rawTx!.id, label: row.description })}
                                className="p-1.5 rounded border border-slate-200 text-red-600 cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400">{row.sourceLabel}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                        <th className="py-2 px-3">Tanggal</th>
                        <th className="py-2 px-3">Rekening</th>
                        <th className="py-2 px-3">Kategori &amp; Keterangan</th>
                        <th className="py-2 px-3">Sumber</th>
                        <th className="py-2 px-3 text-right">Nominal</th>
                        <th className="py-2 px-3 text-center">Status</th>
                        <th className="py-2 px-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {pagedLedger.rows.map((row: UnifiedLedgerRow) => {
                        const accName = accMap.get(row.accountId)?.nama || row.accountId;
                        const toName = row.toAccountId ? accMap.get(row.toAccountId)?.nama || row.toAccountId : null;
                        return (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 whitespace-nowrap tabular">
                              <div className="text-slate-800">{fmtDateId(row.tanggal)}</div>
                              <div className="text-[10px] text-slate-400">{row.kode}</div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-medium text-slate-800">{accName}</div>
                              {toName && <div className="text-[11px] text-slate-500">→ {toName}</div>}
                            </td>
                            <td className="py-2.5 px-3 max-w-xs">
                              <div className="font-medium text-slate-800 truncate">{row.categoryLabel}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {row.counterparty !== "-" ? `${row.counterparty} • ` : ""}
                                {row.description}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-500">
                              {row.sourceLabel}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right tabular font-semibold whitespace-nowrap ${
                                row.direction === "in"
                                  ? "text-emerald-700"
                                  : row.direction === "out"
                                    ? "text-red-700"
                                    : "text-slate-700"
                              }`}
                            >
                              {row.direction === "in" ? "+" : row.direction === "out" ? "-" : ""}
                              {fmtRp(row.nominal)}
                            </td>
                            <td className={`py-2.5 px-3 text-center whitespace-nowrap font-medium ${txStatusTextClass(row.status)}`}>
                              {row.status}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              {row.rawTx && !row.isAutoSynced && !locked ? (
                                <div className="inline-flex items-center gap-1">
                                  {row.rawTx.attachmentDataUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewReceipt({ url: row.rawTx!.attachmentDataUrl!, name: row.rawTx!.attachmentName })
                                      }
                                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                      title="Lihat Nota"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {row.rawTx.status === "Disetujui" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const res = markFinanceTransactionPaid(row.rawTx!.id);
                                        if (!res.ok) flash("err", res.error || "Gagal menandai lunas.");
                                        else flash("ok", "Transaksi ditandai sudah dibayar.");
                                      }}
                                      className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer"
                                    >
                                      Bayar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openEditTx(row.rawTx!)}
                                    className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                    title="Edit Transaksi"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteConfirm({ kind: "tx", id: row.rawTx!.id, label: row.description })
                                    }
                                    className="p-1.5 rounded border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                    title="Hapus"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">Sync</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <div className="px-3.5 py-2.5 border-t border-slate-200">
              <Pager p={pagedLedger.pager} compact />
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: PEMASUKAN & PIUTANG ==================== */}
      {tab === "pemasukan" && (
        <div className="space-y-4">
          {outsourcingEnabled && (
            <>
              {/* Aging AR Summary */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <KpiCard label="Belum Jatuh Tempo" value={fmtRp(agingTotals.belum)} sub="Piutang lancar" />
                <KpiCard label="Overdue 1–30 Hari" value={fmtRp(agingTotals.d30)} sub="Segera follow-up" tone={agingTotals.d30 > 0 ? "warning" : "default"} />
                <KpiCard label="Overdue 31–60 Hari" value={fmtRp(agingTotals.d60)} sub="Perlu eskalasi" tone={agingTotals.d60 > 0 ? "warning" : "default"} />
                <KpiCard label="Overdue >60 Hari" value={fmtRp(agingTotals.gt60)} sub="Prioritas penagihan" tone={agingTotals.gt60 > 0 ? "negative" : "default"} />
              </div>

              {/* Invoice AR List */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Piutang Invoice Mitra (AR)</h3>
                    <p className="text-xs text-slate-500">
                      Ditarik otomatis dari Invoice UCC terbit. Mendukung cicilan &amp; pencatatan bukti potong PPh 23.
                    </p>
                  </div>
                </div>
                {arItems.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Belum ada invoice mitra yang diterbitkan dari menu UCC.
                  </div>
                ) : (
                  <>
                    {/* Mobile AR Cards */}
                    <div className="md:hidden divide-y divide-slate-100">
                      {arItems.map((ar) => (
                        <div key={ar.uccRecordId} className="p-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{ar.invoiceNumber}</div>
                              <div className="text-[11px] text-slate-500">
                                {ar.lokasiNama} • {fmtMonthId(ar.periode)}
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-semibold whitespace-nowrap ${
                                ar.status === "Lunas"
                                  ? "text-emerald-700"
                                  : ar.overdueDays > 30
                                    ? "text-red-700"
                                    : ar.overdueDays > 0
                                      ? "text-amber-700"
                                      : "text-slate-600"
                              }`}
                            >
                              {ar.status === "Lunas" ? "Lunas" : ar.agingBucket}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded p-2 tabular">
                            <div>
                              <div className="text-slate-400">Tagihan</div>
                              <div className="font-semibold text-slate-800">{fmtShortRp(ar.grandTotal)}</div>
                            </div>
                            <div>
                              <div className="text-slate-400">Diterima</div>
                              <div className="font-semibold text-emerald-700">{fmtShortRp(ar.paidKasTotal)}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-slate-400">Sisa</div>
                              <div className="font-bold text-slate-900">{fmtShortRp(ar.remaining)}</div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[11px] text-slate-500 tabular">
                              Jatuh tempo {fmtDateId(ar.dueDate)} (TOP {ar.topDays}h)
                            </div>
                            {ar.status !== "Lunas" && (
                              <button
                                type="button"
                                disabled={locked}
                                onClick={() => setPayArModal(ar)}
                                className="px-2.5 py-1.5 rounded-md bg-brand text-white text-[11px] font-semibold hover:bg-brand-hover cursor-pointer disabled:opacity-40"
                              >
                                Catat Bayar
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop AR Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                            <th className="py-2 px-3">Invoice &amp; Mitra</th>
                            <th className="py-2 px-3">Jatuh Tempo</th>
                            <th className="py-2 px-3 text-right">Total Tagihan</th>
                            <th className="py-2 px-3 text-right">Diterima (Kas/PPh23)</th>
                            <th className="py-2 px-3 text-right">Sisa Piutang</th>
                            <th className="py-2 px-3 text-center">Status / Aging</th>
                            <th className="py-2 px-3 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {arItems.map((ar) => (
                            <React.Fragment key={ar.uccRecordId}>
                              <tr className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold text-slate-900">{ar.invoiceNumber}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {ar.lokasiNama} • {fmtMonthId(ar.periode)}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap tabular">
                                  <div>{fmtDateId(ar.dueDate)}</div>
                                  <div className="text-[11px] text-slate-400">TOP {ar.topDays} hari</div>
                                </td>
                                <td className="py-2.5 px-3 text-right tabular whitespace-nowrap">
                                  <div className="font-medium text-slate-900">{fmtRp(ar.grandTotal)}</div>
                                  {ar.expectedPph23 > 0 && (
                                    <div className="text-[10px] text-slate-500">Est. PPh23 {fmtRp(ar.expectedPph23)}</div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right tabular whitespace-nowrap">
                                  <div className="text-emerald-700 font-medium">{fmtRp(ar.paidKasTotal)}</div>
                                  {ar.paidPph23Total > 0 && (
                                    <div className="text-[10px] text-slate-500">PPh23 {fmtRp(ar.paidPph23Total)}</div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right tabular font-semibold text-slate-900 whitespace-nowrap">
                                  {fmtRp(ar.remaining)}
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <span
                                    className={`font-semibold ${
                                      ar.status === "Lunas"
                                        ? "text-emerald-700"
                                        : ar.overdueDays > 30
                                          ? "text-red-700"
                                          : ar.overdueDays > 0
                                            ? "text-amber-700"
                                            : "text-slate-600"
                                    }`}
                                  >
                                    {ar.status === "Lunas" ? "Lunas" : ar.agingBucket}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                  {ar.status !== "Lunas" && (
                                    <button
                                      type="button"
                                      disabled={locked}
                                      onClick={() => setPayArModal(ar)}
                                      className="px-2.5 py-1.5 rounded-md bg-brand text-white text-[11px] font-semibold hover:bg-brand-hover cursor-pointer disabled:opacity-40"
                                    >
                                      Catat Bayar
                                    </button>
                                  )}
                                </td>
                              </tr>
                              {ar.payments.length > 0 && (
                                <tr className="bg-slate-50/50">
                                  <td colSpan={7} className="px-4 py-2">
                                    <div className="space-y-1 text-[11px] text-slate-600">
                                      {ar.payments.map((p) => (
                                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                                          <span>
                                            • {fmtDateId(p.tanggalBayar)} — Kas{" "}
                                            <strong className="tabular text-slate-800">{fmtRp(p.nominalKas)}</strong>
                                            {p.pph23Nominal > 0 && (
                                              <> + PPh 23 <strong className="tabular">{fmtRp(p.pph23Nominal)}</strong></>
                                            )}
                                            {p.buktiPotongNo && <> (Bupot: {p.buktiPotongNo})</>}
                                            {p.bankFeeOrAdjustment > 0 && (
                                              <> + Fee Bank <strong className="tabular">{fmtRp(p.bankFeeOrAdjustment)}</strong></>
                                            )}
                                            {" "}ke {accMap.get(p.accountId)?.nama || p.accountId}
                                          </span>
                                          {!locked && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setDeleteConfirm({
                                                  kind: "invpay",
                                                  id: p.id,
                                                  label: `pembayaran ${ar.invoiceNumber} (${fmtRp(p.nominalKas)})`,
                                                })
                                              }
                                              className="text-red-600 hover:underline cursor-pointer"
                                            >
                                              Batalkan
                                            </button>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {/* Non-Invoice Income */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Pemasukan Non-Invoice ({fmtMonthId(month)})
                </h3>
                <p className="text-xs text-slate-500">
                  Penjualan langsung, bunga bank, atau pendapatan lain di luar Invoice UCC. Catat baru melalui tombol <strong>+ Catat Transaksi</strong> di atas.
                </p>
              </div>
            </div>
            {nonInvoiceIncomes.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada pemasukan non-invoice pada periode {fmtMonthId(month)}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                      <th className="py-2 px-3">Tanggal</th>
                      <th className="py-2 px-3">Kategori</th>
                      <th className="py-2 px-3">Keterangan</th>
                      <th className="py-2 px-3 text-right">Nominal</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {nonInvoiceIncomes.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2.5 px-3 whitespace-nowrap tabular">{fmtDateId(tx.tanggal)}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{catMap.get(tx.categoryId)?.nama || "-"}</td>
                        <td className="py-2.5 px-3 text-slate-600">{tx.description}</td>
                        <td className="py-2.5 px-3 text-right tabular font-semibold text-emerald-700 whitespace-nowrap">
                          {fmtRp(tx.nominal + (tx.ppnNominal || 0))}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {!locked && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditTx(tx)}
                                className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                title="Edit Transaksi"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirm({ kind: "tx", id: tx.id, label: tx.description })}
                                className="p-1.5 rounded border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: OPERASIONAL & KEWAJIBAN ==================== */}
      {tab === "operasional" && (
        <div className="space-y-4">
          {/* Sub-navigation (gaya segmented seragam UCC) */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full overflow-x-auto">
            {(
              [
                ["pengeluaran", `Pengeluaran & Approval${pendingApprovals.length ? ` (${pendingApprovals.length})` : ""}`],
                ["kewajiban", "Kewajiban Otomatis"],
                ["rutin", "Biaya Rutin"],
                ["aset", "Aset & Penyusutan"],
                ["hutang", "Hutang & Cicilan"],
              ] as [OpsSubTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setOpsSubTab(id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition ${
                  opsSubTab === id
                    ? "bg-white text-brand font-semibold shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {opsSubTab === "pengeluaran" && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="p-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Pengeluaran &amp; Reimbursement</h3>
                  <p className="text-xs text-slate-500">
                    Auto-approve ≤ {fmtRp(finSettings.autoApproveLimit)}. Pengeluaran berstatus <strong>Disetujui</strong> sudah masuk Laba Rugi (Akrual) &amp; Hutang Usaha.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={expStatusFilter}
                    onChange={(e) => setExpStatusFilter(e.target.value)}
                    className="h-8 w-44 rounded-md border border-slate-300 text-xs"
                  >
                    <option value="all">Semua Status</option>
                    <option value="Menunggu Approval">Menunggu Approval</option>
                    <option value="Disetujui">Disetujui (Belum Bayar)</option>
                    <option value="Dibayar">Dibayar</option>
                    <option value="Ditolak">Ditolak</option>
                  </Select>
                </div>
              </div>
              {pagedExp.rows.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">Tidak ada pengeluaran untuk filter ini.</div>
              ) : (
                <>
                  {/* Mobile Expense Cards */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {pagedExp.rows.map((tx) => {
                      const isSystem =
                        tx.sourceType === "payroll_settlement" ||
                        tx.sourceType === "bpjs_settlement" ||
                        tx.sourceType === "tax_settlement" ||
                        tx.sourceType === "asset_purchase" ||
                        tx.sourceType === "reconciliation";
                      return (
                        <div key={tx.id} className="p-3.5 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{catMap.get(tx.categoryId)?.nama || "-"}</div>
                              <div className="text-[11px] text-slate-500 tabular">
                                {fmtDateId(tx.tanggal)} • {(tx.lokasiId && locMap.get(tx.lokasiId)) || "Kantor Pusat"}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-bold tabular text-slate-900">{fmtRp(tx.nominal + (tx.ppnNominal || 0))}</div>
                              <div className={`text-[11px] font-semibold ${txStatusTextClass(tx.status)}`}>{tx.status}</div>
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {tx.description}
                            {tx.counterparty ? ` • ${tx.counterparty}` : ""}
                          </div>
                          <div className="flex items-center justify-end gap-1 pt-1">
                            {tx.attachmentDataUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewReceipt({ url: tx.attachmentDataUrl!, name: tx.attachmentName })}
                                className="p-1.5 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                title="Lihat Nota"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!locked && tx.status === "Menunggu Approval" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = approveFinanceTransaction(tx.id);
                                    if (!res.ok) flash("err", res.error || "Gagal menyetujui.");
                                    else flash("ok", "Pengeluaran disetujui.");
                                  }}
                                  className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  Setujui
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectTxId(tx.id);
                                    setRejectReason("");
                                  }}
                                  className="px-2 py-1 rounded border border-red-200 bg-red-50 text-red-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  Tolak
                                </button>
                              </>
                            )}
                            {!locked && tx.status === "Disetujui" && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = markFinanceTransactionPaid(tx.id);
                                  if (!res.ok) flash("err", res.error || "Gagal menandai lunas.");
                                  else flash("ok", "Transaksi tercatat dibayar.");
                                }}
                                className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                              >
                                Bayar
                              </button>
                            )}
                            {!locked && !isSystem && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditTx(tx)}
                                  className="p-1.5 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                  title="Edit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirm({ kind: "tx", id: tx.id, label: tx.description })}
                                  className="p-1.5 rounded border border-slate-200 text-red-600 cursor-pointer"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Expense Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200">
                          <th className="py-2 px-3">Tanggal</th>
                          <th className="py-2 px-3">Kategori &amp; Site</th>
                          <th className="py-2 px-3">Uraian &amp; Pemohon</th>
                          <th className="py-2 px-3 text-right">Nominal</th>
                          <th className="py-2 px-3 text-center">Status</th>
                          <th className="py-2 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {pagedExp.rows.map((tx) => {
                          const isSystem =
                            tx.sourceType === "payroll_settlement" ||
                            tx.sourceType === "bpjs_settlement" ||
                            tx.sourceType === "tax_settlement" ||
                            tx.sourceType === "asset_purchase" ||
                            tx.sourceType === "reconciliation";
                          return (
                            <tr key={tx.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 whitespace-nowrap tabular">
                                <div>{fmtDateId(tx.tanggal)}</div>
                                <div className="text-[10px] text-slate-400">{tx.kode}</div>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-medium text-slate-800">{catMap.get(tx.categoryId)?.nama || "-"}</div>
                                <div className="text-[11px] text-slate-500">
                                  {(tx.lokasiId && locMap.get(tx.lokasiId)) || "Kantor Pusat / Umum"}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 max-w-xs">
                                <div className="text-slate-800 truncate">{tx.description}</div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {tx.counterparty || tx.createdBy}
                                  {tx.rejectReason ? ` • Ditolak: ${tx.rejectReason}` : ""}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right tabular font-semibold text-slate-900 whitespace-nowrap">
                                {fmtRp(tx.nominal + (tx.ppnNominal || 0))}
                                {tx.ppnNominal ? (
                                  <div className="text-[10px] font-normal text-slate-500">PPN {fmtRp(tx.ppnNominal)}</div>
                                ) : null}
                              </td>
                              <td className={`py-2.5 px-3 text-center whitespace-nowrap font-semibold ${txStatusTextClass(tx.status)}`}>
                                {tx.status}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  {tx.attachmentDataUrl && (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewReceipt({ url: tx.attachmentDataUrl!, name: tx.attachmentName })}
                                      className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                      title="Lihat Nota"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {!locked && tx.status === "Menunggu Approval" && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const res = approveFinanceTransaction(tx.id);
                                          if (!res.ok) flash("err", res.error || "Gagal menyetujui.");
                                          else flash("ok", "Pengeluaran disetujui.");
                                        }}
                                        className="p-1.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                                        title="Setujui"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRejectTxId(tx.id);
                                          setRejectReason("");
                                        }}
                                        className="p-1.5 rounded border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                                        title="Tolak"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                  {!locked && tx.status === "Disetujui" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const res = markFinanceTransactionPaid(tx.id);
                                        if (!res.ok) flash("err", res.error || "Gagal menandai lunas.");
                                        else flash("ok", "Transaksi tercatat dibayar.");
                                      }}
                                      className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer"
                                    >
                                      Bayar
                                    </button>
                                  )}
                                  {!locked && !isSystem && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openEditTx(tx)}
                                        className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                                        title="Edit Transaksi"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeleteConfirm({ kind: "tx", id: tx.id, label: tx.description })}
                                        className="p-1.5 rounded border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                        title="Hapus"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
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
              <div className="px-3.5 py-2.5 border-t border-slate-200">
                <Pager p={pagedExp.pager} compact />
              </div>
            </div>
          )}

          {opsSubTab === "kewajiban" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Hutang Gaji */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Hutang Gaji (Payroll)
                  </div>
                  <div className="text-xl font-bold tabular text-slate-900">
                    {fmtRp(st.payrollBreakdown.unpaidLockedAmount)}
                  </div>
                  <p className="text-xs text-slate-500">
                    {st.payrollBreakdown.unpaidLockedAmount > 0
                      ? `${st.payrollBreakdown.lockedPeriodCount} periode payroll terkunci siap ditransfer.`
                      : "Tidak ada payroll terkunci yang menunggu pembayaran."}
                  </p>
                  <div className="text-[11px] text-slate-500 pt-1 tabular space-y-0.5">
                    <div>Beban Mitra (HPP): {fmtRp(st.payrollBreakdown.mitraSalaryExpense)}</div>
                    <div>Beban Staff Internal (OPEX): {fmtRp(st.payrollBreakdown.internalSalaryExpense)}</div>
                    <div>Offset Kasbon (Piutang): {fmtRp(st.payrollBreakdown.kasbonOffsetTotal)}</div>
                  </div>
                </div>
                {st.payrollBreakdown.unpaidLockedAmount > 0 && !locked && (
                  <div className="space-y-2 pt-3 border-t border-slate-100">
                    <Select
                      value={paySettleAccId}
                      onChange={(e) => setPaySettleAccId(e.target.value)}
                      className="w-full rounded-md border border-slate-300 text-xs"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nama}
                        </option>
                      ))}
                    </Select>
                    <input
                      type="date"
                      value={paySettleDate}
                      onChange={(e) => setPaySettleDate(e.target.value)}
                      className="w-full px-2.5 rounded-md border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = settlePayrollObligation(
                          month,
                          paySettleAccId,
                          paySettleDate,
                          st.payrollBreakdown.unpaidLockedAmount,
                          st.payrollBreakdown.unpaidLockedPeriodIds
                        );
                        if (!res.ok) flash("err", res.error || "Gagal membayar payroll.");
                        else flash("ok", "Pembayaran gaji bersih tercatat & status payroll diperbarui.");
                      }}
                      className="btn-field w-full rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                    >
                      Tandai Payroll Dibayar
                    </button>
                  </div>
                )}
              </div>

              {/* Titipan BPJS */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Titipan Iuran BPJS
                  </div>
                  <div className="text-xl font-bold tabular text-slate-900">{fmtRp(st.bpjsOutstanding)}</div>
                  <p className="text-xs text-slate-500">
                    Potongan BPJS dari struktur gaji &amp; kebijakan staff tidak dihitung sebagai pendapatan.
                  </p>
                  <div className="text-[11px] text-slate-500 pt-1 tabular space-y-0.5">
                    <div>Total Terpotong: {fmtRp(st.bpjsWithheld)}</div>
                    <div>Sudah Disetor: {fmtRp(st.bpjsPaid)}</div>
                  </div>
                </div>
                {st.bpjsOutstanding > 0 && !locked && (
                  <div className="space-y-2 pt-3 border-t border-slate-100">
                    <Select
                      value={bpjsSettleAccId}
                      onChange={(e) => setBpjsSettleAccId(e.target.value)}
                      className="w-full rounded-md border border-slate-300 text-xs"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nama}
                        </option>
                      ))}
                    </Select>
                    <input
                      type="date"
                      value={bpjsSettleDate}
                      onChange={(e) => setBpjsSettleDate(e.target.value)}
                      className="w-full px-2.5 rounded-md border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = settleBpjsObligation(
                          month,
                          bpjsSettleAccId,
                          bpjsSettleDate,
                          st.bpjsOutstanding,
                          `Setoran iuran BPJS ${fmtMonthId(month)}`
                        );
                        if (!res.ok) flash("err", res.error || "Gagal mencatat setor BPJS.");
                        else flash("ok", "Setoran iuran BPJS berhasil dicatat.");
                      }}
                      className="btn-field w-full rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                    >
                      Catat Setoran BPJS
                    </button>
                  </div>
                )}
              </div>

              {/* Estimasi PPN Neto + 1-Click Setor PPN */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    PPN Kurang Bayar Neto
                  </div>
                  <div className="text-xl font-bold tabular text-slate-900">{fmtRp(st.ppnNetPayable)}</div>
                  <p className="text-xs text-slate-500">
                    PPN Keluaran dikurangi PPN Masukan dan setoran PPN periode berjalan.
                  </p>
                  <div className="text-[11px] text-slate-500 pt-1 tabular space-y-0.5">
                    <div>PPN Keluaran: {fmtRp(st.ppnOutput)}</div>
                    <div>PPN Masukan: {fmtRp(st.ppnInput)}</div>
                    <div>PPN Sudah Disetor: {fmtRp(st.ppnPaid)}</div>
                    <div>Kredit PPh 23: {fmtRp(st.pph23Prepaid)}</div>
                  </div>
                </div>
                {st.ppnNetPayable > 0 && !locked && (
                  <div className="space-y-2 pt-3 border-t border-slate-100">
                    <Select
                      value={ppnSettleAccId}
                      onChange={(e) => setPpnSettleAccId(e.target.value)}
                      className="w-full rounded-md border border-slate-300 text-xs"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nama}
                        </option>
                      ))}
                    </Select>
                    <input
                      type="date"
                      value={ppnSettleDate}
                      onChange={(e) => setPpnSettleDate(e.target.value)}
                      className="w-full px-2.5 rounded-md border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = settlePpnObligation(
                          month,
                          ppnSettleAccId,
                          ppnSettleDate,
                          st.ppnNetPayable,
                          `Setoran PPN Neto ${fmtMonthId(month)}`
                        );
                        if (!res.ok) flash("err", res.error || "Gagal mencatat setor PPN.");
                        else flash("ok", "Setoran PPN Neto berhasil dicatat.");
                      }}
                      className="btn-field w-full rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                    >
                      Catat Setor PPN
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {opsSubTab === "rutin" && <FinanceRecurringPanel month={month} locked={locked} />}
          {opsSubTab === "aset" && <FinanceAssetsPanel month={month} locked={locked} />}
          {opsSubTab === "hutang" && <FinanceLiabilitiesPanel locked={locked} />}
        </div>
      )}

      {/* ==================== TAB 5: LAPORAN & TUTUP BUKU ==================== */}
      {tab === "laporan" && (
        <FinanceReportsTab month={month} onMonthChange={setMonth} locked={locked} />
      )}

      {/* ==================== MODALS ==================== */}
      {txModalMode && (
        <TransactionFormModal
          initialMode={txModalMode}
          editingTx={editingTx}
          month={month}
          onClose={() => {
            setTxModalMode(null);
            setEditingTx(null);
          }}
          onSave={(payload) => {
            const res = saveFinanceTransaction(payload);
            if (!res.ok) return res;
            const wasEdit = Boolean(editingTx);
            setTxModalMode(null);
            setEditingTx(null);
            flash("ok", wasEdit ? "Perubahan transaksi berhasil disimpan." : `Transaksi berhasil disimpan (${res.status || "Tersimpan"}).`);
            return res;
          }}
        />
      )}

      {coaModalOpen && (
        <CategoryManagerModal
          categories={categories}
          onClose={() => setCoaModalOpen(false)}
          onSave={(payload) => {
            const res = saveFinanceCategory(payload);
            if (res.ok) flash("ok", "Kategori (COA) berhasil disimpan.");
            return res;
          }}
          onDelete={(id) => {
            const res = deleteFinanceCategory(id);
            if (res.ok) flash("ok", "Kategori (COA) berhasil dihapus.");
            return res;
          }}
        />
      )}

      {accModal && (
        <AccountFormModal
          account={accModal === "new" ? null : accModal}
          onClose={() => setAccModal(null)}
          onSave={(payload) => {
            const res = saveFinanceAccount(payload);
            if (!res.ok) return res;
            setAccModal(null);
            flash("ok", "Data rekening / kas berhasil disimpan.");
            return res;
          }}
        />
      )}

      {reconcileAcc && (
        <ReconcileModal
          account={reconcileAcc.acc}
          currentBalance={reconcileAcc.current}
          onClose={() => setReconcileAcc(null)}
          onConfirm={(actualBalance, tanggal, notes) => {
            const res = reconcileFinanceAccount(reconcileAcc.acc.id, actualBalance, tanggal, notes);
            if (!res.ok) return res;
            setReconcileAcc(null);
            flash(
              "ok",
              res.diff
                ? `Saldo disesuaikan sebesar ${fmtRp(res.diff)}.`
                : "Saldo rekening sudah sesuai dengan catatan sistem."
            );
            return res;
          }}
        />
      )}

      {payArModal && (
        <InvoicePaymentModal
          item={payArModal}
          onClose={() => setPayArModal(null)}
          onSave={(payload) => {
            const res = recordInvoicePayment(payload);
            if (!res.ok) return res;
            setPayArModal(null);
            flash("ok", `Pembayaran invoice ${payArModal.invoiceNumber} berhasil dicatat.`);
            return res;
          }}
        />
      )}

      {rejectTxId && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setRejectTxId(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">Tolak Pengajuan Pengeluaran</h3>
            <p className="text-xs text-slate-500">Berikan alasan penolakan agar pemohon dapat memperbaikinya.</p>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Nota tidak jelas / nominal melebihi pagu"
              className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectTxId(null)}
                className="h-9 px-3 rounded-md border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = rejectFinanceTransaction(rejectTxId, rejectReason.trim() || "Ditolak");
                  setRejectTxId(null);
                  if (!res.ok) flash("err", res.error || "Gagal menolak transaksi.");
                  else flash("ok", "Pengajuan ditolak.");
                }}
                className="h-9 px-3.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                Tolak Pengajuan
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setDeleteConfirm(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900">Konfirmasi Hapus</h3>
            <p className="text-xs text-slate-600">
              Yakin ingin menghapus <strong>{deleteConfirm.label}</strong>? Saldo kas dan laporan akan dihitung ulang otomatis.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="h-9 px-3 rounded-md border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDeleteAction}
                className="h-9 px-3.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {previewReceipt && (
        <ReceiptPreviewModal
          url={previewReceipt.url}
          name={previewReceipt.name}
          onClose={() => setPreviewReceipt(null)}
        />
      )}
    </div>
  );
}

/* =========================================================================
   KOMPONEN PENDUKUNG & MODAL
   ========================================================================= */
function KpiCard({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "default" | "positive" | "negative" | "warning";
}) {
  const valueClass =
    tone === "positive"
      ? "text-emerald-700"
      : tone === "negative"
        ? "text-red-700"
        : tone === "warning"
          ? "text-amber-700"
          : "text-slate-900";
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-xl font-bold tabular mt-1 leading-tight ${valueClass}`}>{value}</div>
      <div className="text-xs text-slate-500 mt-1 truncate">{sub}</div>
    </div>
  );
}

function ClosingChecklistItem({
  step,
  title,
  detail,
  done,
  onClick,
}: {
  step: number;
  title: string;
  detail: string;
  done: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 -mx-1 px-1 rounded cursor-pointer transition-colors"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {done ? (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
        ) : (
          <Circle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
        )}
        <div className="min-w-0">
          <div className={`text-xs font-semibold truncate ${done ? "text-slate-600" : "text-slate-900"}`}>
            {step}. {title}
          </div>
          <div className="text-[11px] text-slate-500 truncate">{detail}</div>
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
    </button>
  );
}

function TransactionFormModal({
  initialMode,
  editingTx,
  month,
  onClose,
  onSave,
}: {
  initialMode: FinanceTxKind | "reimbursement";
  editingTx?: FinanceTransaction | null;
  month: string;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    status?: FinanceTxStatus;
    tanggal: string;
    periode: string;
    kind: FinanceTxKind;
    accountId: string;
    toAccountId?: string;
    categoryId: string;
    lokasiId?: string;
    nominal: number;
    ppnNominal?: number;
    description: string;
    counterparty?: string;
    sourceType: FinanceTxSourceType;
    attachmentDataUrl?: string;
    attachmentName?: string;
  }) => { ok: boolean; error?: string };
}) {
  const { data } = useApp();
  const accounts = resolveFinanceAccounts(data);
  const allCats = resolveFinanceCategories(data).filter((c) => c.active);
  const finSettings = resolveFinanceSettings(data);

  const [mode, setMode] = useState<FinanceTxKind | "reimbursement">(initialMode);
  const actualKind: FinanceTxKind = mode === "reimbursement" ? "out" : mode;

  const filteredCats = useMemo(() => {
    if (actualKind === "in") return allCats.filter((c) => c.group === "income");
    if (actualKind === "out") return allCats.filter((c) => c.group === "cogs" || c.group === "opex" || c.group === "tax");
    if (actualKind === "transfer") return allCats.filter((c) => c.id === "cat-ast-transfer");
    if (actualKind === "equity_in") return allCats.filter((c) => c.id === "cat-eq-modal");
    return allCats.filter((c) => c.id === "cat-eq-prive");
  }, [allCats, actualKind]);

  const [tanggal, setTanggal] = useState(() =>
    editingTx?.tanggal || (TODAY_DATE.startsWith(month) ? TODAY_DATE : `${month}-01`)
  );
  const [accountId, setAccountId] = useState(
    editingTx?.accountId || finSettings.defaultOperatingAccountId || accounts[0]?.id || ""
  );
  const [toAccountId, setToAccountId] = useState(
    editingTx?.toAccountId || accounts[1]?.id || accounts[0]?.id || ""
  );
  const [categoryId, setCategoryId] = useState(
    editingTx?.categoryId || filteredCats[0]?.id || "cat-opex-other"
  );
  const [lokasiId, setLokasiId] = useState(editingTx ? editingTx.lokasiId || "" : "");
  const [nominal, setNominal] = useState(editingTx ? String(editingTx.nominal) : "");
  const [ppnNominal, setPpnNominal] = useState(editingTx ? String(editingTx.ppnNominal || 0) : "0");
  const [counterparty, setCounterparty] = useState(editingTx?.counterparty || "");
  const [description, setDescription] = useState(editingTx?.description || "");
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>(editingTx?.attachmentDataUrl);
  const [receiptName, setReceiptName] = useState<string | undefined>(editingTx?.attachmentName);
  const [err, setErr] = useState<string | null>(null);

  const switchMode = (next: FinanceTxKind | "reimbursement") => {
    if (editingTx) return;
    setMode(next);
    const k: FinanceTxKind = next === "reimbursement" ? "out" : next;
    const nextCats =
      k === "in"
        ? allCats.filter((c) => c.group === "income")
        : k === "out"
          ? allCats.filter((c) => c.group === "cogs" || c.group === "opex" || c.group === "tax")
          : k === "transfer"
            ? allCats.filter((c) => c.id === "cat-ast-transfer")
            : k === "equity_in"
              ? allCats.filter((c) => c.id === "cat-eq-modal")
              : allCats.filter((c) => c.id === "cat-eq-prive");
    if (nextCats[0]) setCategoryId(nextCats[0].id);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await readReceiptFileAsDataUrl(file);
      setReceiptDataUrl(processed.dataUrl);
      setReceiptName(processed.fileName);
      setErr(null);
    } catch (uploadErr) {
      setErr(uploadErr instanceof Error ? uploadErr.message : "Gagal memproses lampiran nota.");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nom = Number(nominal) || 0;
    if (nom <= 0) {
      setErr("Nominal harus lebih dari 0.");
      return;
    }
    if (!description.trim()) {
      setErr("Uraian transaksi wajib diisi.");
      return;
    }
    if (actualKind === "transfer" && accountId === toAccountId) {
      setErr("Rekening asal dan tujuan tidak boleh sama.");
      return;
    }
    const srcType: FinanceTxSourceType =
      editingTx?.sourceType ||
      (mode === "reimbursement"
        ? "reimbursement"
        : actualKind === "transfer"
          ? "transfer"
          : actualKind === "equity_in" || actualKind === "equity_out"
            ? "equity"
            : "manual");
    const res = onSave({
      id: editingTx?.id,
      status: editingTx?.status,
      tanggal,
      periode: tanggal.slice(0, 7),
      kind: actualKind,
      accountId,
      toAccountId: actualKind === "transfer" ? toAccountId : undefined,
      categoryId: filteredCats.some((c) => c.id === categoryId) ? categoryId : filteredCats[0]?.id || "cat-opex-other",
      lokasiId: actualKind === "in" || actualKind === "out" ? lokasiId || undefined : undefined,
      nominal: nom,
      ppnNominal: actualKind === "in" || actualKind === "out" ? Math.max(0, Number(ppnNominal) || 0) : 0,
      description: description.trim(),
      counterparty: counterparty.trim() || undefined,
      sourceType: srcType,
      attachmentDataUrl: receiptDataUrl,
      attachmentName: receiptName,
    });
    if (!res.ok) setErr(res.error || "Gagal menyimpan transaksi.");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg w-full max-w-lg p-5 space-y-3.5 shadow-xl my-auto"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            {editingTx ? `Edit Transaksi (${editingTx.kode})` : "Catat Transaksi Keuangan"}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {(
            [
              ["out", "Pengeluaran"],
              ["reimbursement", "Reimbursement"],
              ["in", "Pemasukan"],
              ["transfer", "Transfer"],
              ["equity_in", "Setor Modal"],
              ["equity_out", "Prive"],
            ] as [FinanceTxKind | "reimbursement", string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              disabled={Boolean(editingTx) && mode !== id}
              onClick={() => switchMode(id)}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                mode === id
                  ? "bg-brand text-white border-brand"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded">{err}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tanggal</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              {actualKind === "transfer" ? "Dari Rekening" : "Rekening / Kas"}
            </label>
            <Select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-300 text-xs"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nama}
                </option>
              ))}
            </Select>
          </div>
          {actualKind === "transfer" && (
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Ke Rekening Tujuan</label>
              <Select
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                className="w-full h-9 rounded-md border border-slate-300 text-xs"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {(actualKind === "in" || actualKind === "out") && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Kategori</label>
                <Select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 text-xs"
                >
                  {filteredCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{FINANCE_CATEGORY_GROUP_LABELS[c.group]}] {c.nama}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Lokasi / Site</label>
                <Select
                  value={lokasiId}
                  onChange={(e) => setLokasiId(e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-300 text-xs"
                >
                  <option value="">Umum / Perusahaan</option>
                  {data.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nama}
                    </option>
                  ))}
                </Select>
              </div>
            </>
          )}
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Nominal (Rp)</label>
            <NumericInput
              value={nominal}
              onValueChange={setNominal}
              placeholder="0"
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
            />
          </div>
          {(actualKind === "in" || actualKind === "out") && (
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">PPN (opsional, Rp)</label>
              <NumericInput
                value={ppnNominal}
                onValueChange={setPpnNominal}
                placeholder="0"
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Pihak Terkait / Vendor / Pemohon</label>
          <input
            type="text"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            placeholder="Contoh: Toko ATK / Pemilik / Klien"
            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Uraian / Keterangan</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan keperluan transaksi secara singkat"
            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
          />
        </div>

        {(actualKind === "out" || actualKind === "in") && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Lampiran Nota / Bukti Transfer (opsional, maks 1,5 MB)
            </label>
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFile}
              className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-slate-100 file:text-slate-700 file:text-xs file:font-medium cursor-pointer"
            />
            {receiptName && <div className="text-[11px] text-emerald-700 mt-1">Terlampir: {receiptName}</div>}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="h-9 px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
          >
            {editingTx ? "Simpan Perubahan" : "Simpan Transaksi"}
          </button>
        </div>
      </form>
    </div>
  );
}

function CategoryManagerModal({
  categories,
  onClose,
  onSave,
  onDelete,
}: {
  categories: FinanceCategory[];
  onClose: () => void;
  onSave: (payload: Omit<FinanceCategory, "id"> & { id?: string }) => { ok: boolean; error?: string };
  onDelete: (id: string) => { ok: boolean; error?: string };
}) {
  const [kode, setKode] = useState("6-190");
  const [nama, setNama] = useState("");
  const [group, setGroup] = useState<FinanceCategoryGroup>("opex");
  const [description, setDescription] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const groups: FinanceCategoryGroup[] = ["income", "cogs", "opex", "tax", "asset", "liability", "equity"];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!nama.trim()) {
      setErr("Nama kategori wajib diisi.");
      return;
    }
    const res = onSave({
      kode: kode.trim() || "6-999",
      nama: nama.trim(),
      group,
      description: description.trim() || undefined,
      active: true,
    });
    if (!res.ok) {
      setErr(res.error || "Gagal menambah kategori.");
      return;
    }
    setNama("");
    setDescription("");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden shadow-xl my-auto">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Kelola Kategori / Chart of Accounts (COA)</h3>
            <p className="text-[11px] text-slate-500">
              Tambahkan pos pendapatan, HPP, atau biaya operasional kantor sesuai kebutuhan perusahaan Anda.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-2.5 shrink-0">
          {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Kode COA</label>
              <input
                type="text"
                value={kode}
                onChange={(e) => setKode(e.target.value)}
                placeholder="6-190"
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs bg-white tabular"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Nama Kategori*</label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Contoh: Biaya Internet & Cloud"
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs bg-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Kelompok</label>
              <Select
                value={group}
                onChange={(e) => setGroup(e.target.value as FinanceCategoryGroup)}
                className="w-full h-9 rounded-md border border-slate-300 text-xs bg-white"
              >
                <option value="income">Pendapatan</option>
                <option value="cogs">HPP / Biaya Langsung</option>
                <option value="opex">OPEX / Beban Kantor</option>
                <option value="tax">Pajak &amp; Iuran</option>
              </Select>
            </div>
            <div className="sm:col-span-3 flex items-end">
              <button
                type="submit"
                className="w-full h-9 px-3 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah COA
              </button>
            </div>
          </div>
          <div>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi singkat kegunaan pos akun (opsional)..."
              className="w-full h-8 px-2.5 rounded-md border border-slate-300 text-xs bg-white"
            />
          </div>
        </form>

        <div className="overflow-y-auto p-4 space-y-4 text-xs">
          {groups.map((grp) => {
            const items = categories.filter((c) => c.group === grp);
            if (items.length === 0) return null;
            return (
              <div key={grp} className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {FINANCE_CATEGORY_GROUP_LABELS[grp]} ({items.length})
                </div>
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                  {items.map((cat) => (
                    <div key={cat.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-500">{cat.kode}</span>
                          <span className={`font-medium truncate ${cat.active ? "text-slate-900" : "text-slate-400 line-through"}`}>
                            {cat.nama}
                          </span>
                          {cat.isSystem && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">Sistem</span>
                          )}
                        </div>
                        {cat.description && <div className="text-[11px] text-slate-500 truncate">{cat.description}</div>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!cat.isSystem && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setErr(null);
                                onSave({ ...cat, active: !cat.active });
                              }}
                              className="px-2 py-1 rounded border border-slate-200 text-[11px] text-slate-600 hover:bg-slate-50 cursor-pointer"
                            >
                              {cat.active ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setErr(null);
                                const res = onDelete(cat.id);
                                if (!res.ok) setErr(res.error || "Kategori tidak bisa dihapus.");
                              }}
                              className="p-1.5 rounded border border-slate-200 text-red-600 hover:bg-red-50 cursor-pointer"
                              title="Hapus Kategori"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AccountFormModal({
  account,
  onClose,
  onSave,
}: {
  account: FinanceAccount | null;
  onClose: () => void;
  onSave: (payload: Omit<FinanceAccount, "id"> & { id?: string }) => { ok: boolean; error?: string };
}) {
  const [kode, setKode] = useState(account?.kode || "BNK-NEW");
  const [nama, setNama] = useState(account?.nama || "");
  const [type, setType] = useState<FinanceAccountType>(account?.type || "bank");
  const [bankName, setBankName] = useState(account?.bankName || "");
  const [accountNumber, setAccountNumber] = useState(account?.accountNumber || "");
  const [accountHolder, setAccountHolder] = useState(account?.accountHolder || "");
  const [openingBalance, setOpeningBalance] = useState(String(account?.openingBalance || 0));
  const [openingDate, setOpeningDate] = useState(account?.openingDate || `${CURRENT_PERIOD}-01`);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) {
      setErr("Nama rekening / kas wajib diisi.");
      return;
    }
    const res = onSave({
      id: account?.id,
      kode: kode.trim() || "KAS",
      nama: nama.trim(),
      type,
      bankName: type === "bank" ? bankName.trim() || undefined : undefined,
      accountNumber: accountNumber.trim() || undefined,
      accountHolder: accountHolder.trim() || undefined,
      openingBalance: Number(openingBalance) || 0,
      openingDate,
      active: true,
    });
    if (!res.ok) setErr(res.error || "Gagal menyimpan rekening.");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            {account ? "Edit Rekening / Kas" : "Tambah Rekening / Kas"}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded">{err}</div>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Kode</label>
            <input
              type="text"
              value={kode}
              onChange={(e) => setKode(e.target.value)}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tipe</label>
            <Select
              value={type}
              onChange={(e) => setType(e.target.value as FinanceAccountType)}
              className="w-full h-9 rounded-md border border-slate-300 text-xs"
            >
              <option value="bank">Rekening Bank</option>
              <option value="cash">Kas Tunai</option>
              <option value="ewallet">E-Wallet</option>
            </Select>
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Nama Rekening / Kas</label>
          <input
            type="text"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Contoh: Bank BRI Operasional"
            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
          />
        </div>
        {type === "bank" && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Nama Bank</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">No. Rekening</label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
              />
            </div>
          </div>
        )}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Atas Nama (opsional)</label>
          <input
            type="text"
            value={accountHolder}
            onChange={(e) => setAccountHolder(e.target.value)}
            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Saldo Awal (Rp)</label>
            <NumericInput
              value={openingBalance}
              onValueChange={setOpeningBalance}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tanggal Saldo Awal</label>
            <input
              type="date"
              value={openingDate}
              onChange={(e) => setOpeningDate(e.target.value)}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="h-9 px-3 rounded-md border border-slate-300 text-xs cursor-pointer">
            Batal
          </button>
          <button type="submit" className="h-9 px-4 rounded-md bg-brand text-white text-xs font-semibold cursor-pointer">
            Simpan
          </button>
        </div>
      </form>
    </div>
  );
}

function ReconcileModal({
  account,
  currentBalance,
  onClose,
  onConfirm,
}: {
  account: FinanceAccount;
  currentBalance: number;
  onClose: () => void;
  onConfirm: (actualBalance: number, tanggal: string, notes?: string) => { ok: boolean; error?: string };
}) {
  const [actual, setActual] = useState(String(currentBalance));
  const [tanggal, setTanggal] = useState(TODAY_DATE);
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const diff = (Number(actual) || 0) - currentBalance;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Rekonsiliasi — {account.nama}</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-slate-500">
          Masukkan saldo riil menurut mutasi bank atau hitung fisik kas. Sistem akan membuat jurnal penyesuaian otomatis bila ada selisih.
        </p>
        {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded">{err}</div>}
        <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs flex justify-between">
          <span className="text-slate-600">Saldo di Sistem Saat Ini</span>
          <span className="font-bold tabular text-slate-900">{fmtRp(currentBalance)}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Saldo Riil Bank / Kas (Rp)</label>
            <NumericInput
              value={actual}
              onValueChange={setActual}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tanggal</label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
        </div>
        <div className="text-xs flex justify-between">
          <span className="text-slate-500">Selisih Penyesuaian</span>
          <span className={`font-semibold tabular ${diff === 0 ? "text-slate-600" : diff > 0 ? "text-emerald-700" : "text-red-700"}`}>
            {diff > 0 ? "+" : ""}
            {fmtRp(diff)}
          </span>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Catatan (opsional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Selisih biaya admin / bunga bank"
            className="w-full h-9 px-3 rounded-md border border-slate-300 text-xs"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="h-9 px-3 rounded-md border border-slate-300 text-xs cursor-pointer">
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              const res = onConfirm(Number(actual) || 0, tanggal, notes.trim() || undefined);
              if (!res.ok) setErr(res.error || "Gagal menyimpan rekonsiliasi.");
            }}
            className="h-9 px-4 rounded-md bg-brand text-white text-xs font-semibold cursor-pointer"
          >
            Simpan Penyesuaian
          </button>
        </div>
      </div>
    </div>
  );
}

function InvoicePaymentModal({
  item,
  onClose,
  onSave,
}: {
  item: ArInvoiceItem;
  onClose: () => void;
  onSave: (payload: {
    uccRecordId: string;
    periode: string;
    invoiceNumber: string;
    lokasiId: string;
    tanggalBayar: string;
    accountId: string;
    nominalKas: number;
    pph23Nominal: number;
    buktiPotongNo?: string;
    buktiPotongDate?: string;
    bankFeeOrAdjustment: number;
    notes?: string;
  }) => { ok: boolean; error?: string };
}) {
  const { data } = useApp();
  const accounts = resolveFinanceAccounts(data);
  const finSettings = resolveFinanceSettings(data);

  const defaultPph = Math.max(0, item.expectedPph23 - item.paidPph23Total);
  const defaultKas = Math.max(0, item.remaining - defaultPph);

  const [tanggalBayar, setTanggalBayar] = useState(TODAY_DATE);
  const [accountId, setAccountId] = useState(finSettings.defaultInvoiceAccountId || accounts[0]?.id || "");
  const [nominalKas, setNominalKas] = useState(String(defaultKas));
  const [pph23Nominal, setPph23Nominal] = useState(String(defaultPph));
  const [buktiPotongNo, setBuktiPotongNo] = useState("");
  const [buktiPotongDate, setBuktiPotongDate] = useState(TODAY_DATE);
  const [bankFee, setBankFee] = useState("0");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const kas = Math.max(0, Number(nominalKas) || 0);
    const pph = Math.max(0, Number(pph23Nominal) || 0);
    const fee = Math.max(0, Number(bankFee) || 0);
    if (kas + pph + fee <= 0) {
      setErr("Masukkan nominal pembayaran yang valid.");
      return;
    }
    const res = onSave({
      uccRecordId: item.uccRecordId,
      periode: item.periode,
      invoiceNumber: item.invoiceNumber,
      lokasiId: item.lokasiId,
      tanggalBayar,
      accountId,
      nominalKas: kas,
      pph23Nominal: pph,
      buktiPotongNo: buktiPotongNo.trim() || undefined,
      buktiPotongDate: pph > 0 ? buktiPotongDate : undefined,
      bankFeeOrAdjustment: fee,
      notes: notes.trim() || undefined,
    });
    if (!res.ok) setErr(res.error || "Gagal mencatat pembayaran.");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg w-full max-w-lg p-5 space-y-3 shadow-xl my-auto"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Catat Pelunasan — {item.invoiceNumber}</h3>
            <p className="text-xs text-slate-500">
              {item.lokasiNama} • Sisa tagihan: <strong className="tabular text-slate-800">{fmtRp(item.remaining)}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded">{err}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tanggal Terima</label>
            <input
              type="date"
              value={tanggalBayar}
              onChange={(e) => setTanggalBayar(e.target.value)}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Masuk ke Rekening</label>
            <Select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-300 text-xs"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nama}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Nominal Kas Diterima (Rp)</label>
            <NumericInput
              value={nominalKas}
              onValueChange={setNominalKas}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Potongan PPh 23 (Rp)</label>
            <NumericInput
              value={pph23Nominal}
              onValueChange={setPph23Nominal}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">No. Bukti Potong PPh 23</label>
            <input
              type="text"
              value={buktiPotongNo}
              onChange={(e) => setBuktiPotongNo(e.target.value)}
              placeholder="Opsional"
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Tgl Bukti Potong</label>
            <input
              type="date"
              value={buktiPotongDate}
              onChange={(e) => setBuktiPotongDate(e.target.value)}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Biaya Admin Bank / SLA (Rp)</label>
            <NumericInput
              value={bankFee}
              onValueChange={setBankFee}
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Catatan</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opsional"
              className="w-full h-9 px-2.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="h-9 px-3.5 rounded-md border border-slate-300 text-xs cursor-pointer">
            Batal
          </button>
          <button type="submit" className="h-9 px-4 rounded-md bg-brand text-white text-xs font-semibold cursor-pointer">
            Simpan Pembayaran
          </button>
        </div>
      </form>
    </div>
  );
}

function ReceiptPreviewModal({
  url,
  name,
  onClose,
}: {
  url: string;
  name?: string;
  onClose: () => void;
}) {
  const isPdf = url.startsWith("data:application/pdf") || /\.pdf(\?|&|$)/i.test(url);
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-slate-900 truncate">{name || "Lampiran Bukti / Nota"}</div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 bg-slate-100 overflow-auto p-3 flex items-center justify-center min-h-[280px]">
          {isPdf ? (
            <iframe src={url} title={name || "Nota PDF"} className="w-full h-[65vh] border-0 bg-white" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={name || "Bukti Nota"} className="max-w-full max-h-[70vh] object-contain rounded" />
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  FileText,
  Printer,
  Download,
  MessageSquareWarning,
  Send,
  Lock,
  Unlock,
  Sliders,
  Camera,
  MapPin,
  X,
  AlertCircle,
  Clock,
  Users,
  CalendarCheck2,
  Receipt,
  EyeOff,
  ClipboardCheck,
  Plus,
} from "lucide-react";
import Select from "./Select";
import { SingleDatePicker } from "./DateRangePicker";
import { BottomSheet } from "./BottomSheet";
import { StatusBadge } from "./ui";
import { UccBuilderModal } from "./UccBuilderModal";
import { UccDocumentPrintModal } from "./UccDocumentPrintModal";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, TODAY_DATE, fmtDateId, fmtMonthId, fmtRp } from "@/lib/seed";
import { downloadExcel, type ExcelColumnSpec } from "@/lib/excel";
import type { AttendanceRecord } from "@/lib/types";
import {
  UCC_CALC_TYPE_LABELS,
  calculateLocationUcc,
  makeDefaultHandoverNumber,
  makeDefaultInvoiceNumber,
  makeDefaultUccNumber,
  maskNikForMitra,
  resolveLocationUccConfig,
} from "@/lib/ucc";

export type UccTabId = "ringkasan" | "kehadiran" | "ucc" | "sanggahan" | "dokumen";

interface UccInvoiceViewProps {
  activeTab?: UccTabId;
  onChangeTab?: (tab: UccTabId) => void;
}

export function UccInvoiceView({ activeTab, onChangeTab }: UccInvoiceViewProps) {
  const {
    data,
    saveLocationUccConfig,
    submitUccToMitra,
    addUccDispute,
    resolveUccDispute,
    approveUccByMitra,
    reopenUccToDraft,
    issueInvoiceFromUcc,
    showToast,
  } = useApp();

  const session = data.session!;
  const isMitra = session.role === "mitra";
  const isSuperAdmin = session.role === "super_admin";
  const isKorlap = session.role === "korlap";
  const isFinance = session.role === "finance";
  const businessMode = data.settings.businessMode || "hybrid";

  // Lokasi Mitra yang tersedia sesuai peran & mode bisnis
  const availableLocations = useMemo(() => {
    const allMitra = data.locations.filter(
      (l) => businessMode === "outsourcing" || (l.unitType || "mitra") === "mitra"
    );
    if (isMitra || isKorlap) {
      return data.locations.filter((l) => l.id === session.lokasiId);
    }
    return allMitra;
  }, [data.locations, businessMode, isMitra, isKorlap, session.lokasiId]);

  const [selectedLocId, setSelectedLocId] = useState<string>(
    () => (isMitra || isKorlap ? session.lokasiId || "" : availableLocations[0]?.id || "")
  );
  const [periode] = useState<string>(CURRENT_PERIOD);
  const [internalTab, setInternalTab] = useState<UccTabId>("ringkasan");
  const tab = activeTab ?? internalTab;
  const setTab = (next: UccTabId) => {
    setInternalTab(next);
    onChangeTab?.(next);
  };

  // Attendance tab filters
  const [filterEmpId, setFilterEmpId] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [photoModalRec, setPhotoModalRec] = useState<{ rec: AttendanceRecord; empName: string } | null>(null);

  // Dispute form (PIC Mitra / Admin)
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeEmpId, setDisputeEmpId] = useState("");
  const [disputeDate, setDisputeDate] = useState(TODAY_DATE);
  const [disputeNote, setDisputeNote] = useState("");
  const [disputeErr, setDisputeErr] = useState<string | null>(null);
  const [resolveTexts, setResolveTexts] = useState<Record<string, string>>({});

  // Modals
  const [builderOpen, setBuilderOpen] = useState(false);
  const [printMode, setPrintMode] = useState<"ucc" | "invoice" | "handover" | null>(null);
  const [customInvNo, setCustomInvNo] = useState("");
  const [actionErr, setActionErr] = useState<string | null>(null);

  const activeLoc =
    availableLocations.find((l) => l.id === selectedLocId) || availableLocations[0] || null;

  const uccConfig = useMemo(
    () => (activeLoc ? resolveLocationUccConfig(activeLoc) : null),
    [activeLoc]
  );

  const uccRecord = useMemo(
    () =>
      activeLoc
        ? (data.uccRecords || []).find(
            (r) => r.lokasiId === activeLoc.id && r.periode === periode
          )
        : undefined,
    [data.uccRecords, activeLoc, periode]
  );

  // Gunakan snapshot terkunci jika status sudah Disetujui, jika belum hitung live dari absensi
  const liveCalc = useMemo(() => {
    if (!activeLoc) return null;
    if (uccRecord?.status === "Disetujui" && uccRecord.snapshot) {
      return uccRecord.snapshot;
    }
    return calculateLocationUcc(data, activeLoc, periode);
  }, [data, activeLoc, periode, uccRecord]);

  const showPricing = !isMitra || Boolean(uccConfig?.showPricingToMitra);
  const showPhotoGps = !isMitra || Boolean(uccConfig?.showPhotoGpsToMitra);

  const locAttendance = useMemo(() => {
    if (!activeLoc) return [];
    return data.attendance
      .filter((a) => a.lokasiId === activeLoc.id && a.tanggal.startsWith(periode))
      .filter((a) => (!filterEmpId || a.karyawanId === filterEmpId) && (!filterDate || a.tanggal === filterDate))
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : a.karyawanId.localeCompare(b.karyawanId)));
  }, [data.attendance, activeLoc, periode, filterEmpId, filterDate]);

  const openDisputes = (uccRecord?.disputes || []).filter((d) => !d.resolved);

  if (!activeLoc || !uccConfig || !liveCalc) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 text-center space-y-2 text-sm">
        <div className="font-semibold text-slate-900">Belum ada perusahaan bertipe Mitra Outsourcing</div>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Buka menu Pengaturan dan tandai minimal satu perusahaan sebagai <strong>Mitra Outsourcing</strong> untuk mengaktifkan UCC &amp; Proforma Invoice.
        </p>
      </div>
    );
  }

  const statusUcc = uccRecord?.status || "Draft";
  const nomorUcc = uccRecord?.nomorUcc || makeDefaultUccNumber(activeLoc.kode, periode);
  const nomorInv = uccRecord?.invoiceNumber || "";

  const handleExportExcel = async () => {
    const columns: ExcelColumnSpec[] = showPricing
      ? [
          { header: "No", kind: "integer" },
          { header: "Nama Personel", kind: "text" },
          { header: "NIK", kind: "text" },
          { header: "Hari Hadir", kind: "integer" },
          { header: "Hari Penuh", kind: "integer" },
          { header: "Setengah Hari", kind: "integer" },
          { header: "Hari Efektif", kind: "decimal" },
          { header: "Jam Kerja", kind: "decimal" },
          { header: "Jam Lembur Disetujui", kind: "decimal" },
          { header: "Tarif / Hari (Rp)", kind: "currency" },
          { header: "Upah Dasar Billing (Rp)", kind: "currency" },
          { header: "Billing Lembur (Rp)", kind: "currency" },
          { header: "Komponen Kustom (Rp)", kind: "currency" },
          { header: "Total Biaya Langsung (Rp)", kind: "currency" },
        ]
      : [
          { header: "No", kind: "integer" },
          { header: "Nama Personel", kind: "text" },
          { header: "NIK", kind: "text" },
          { header: "Hari Hadir", kind: "integer" },
          { header: "Hari Penuh", kind: "integer" },
          { header: "Setengah Hari", kind: "integer" },
          { header: "Hari Efektif", kind: "decimal" },
          { header: "Jam Kerja", kind: "decimal" },
          { header: "Jam Lembur Disetujui", kind: "decimal" },
        ];

    const rows: (string | number)[][] = liveCalc.lines.map((l, i) =>
      showPricing
        ? [
            i + 1,
            l.nama,
            isMitra ? maskNikForMitra(l.nik) : l.nik,
            l.hariHadir,
            l.hariPenuh,
            l.hariSetengah,
            l.hariEfektif,
            l.totalJamKerja,
            l.totalJamLembur,
            uccConfig.billingDailyRate,
            l.baseBilling,
            l.otBilling,
            l.customComponentsTotal,
            l.totalPersonelBilling,
          ]
        : [
            i + 1,
            l.nama,
            isMitra ? maskNikForMitra(l.nik) : l.nik,
            l.hariHadir,
            l.hariPenuh,
            l.hariSetengah,
            l.hariEfektif,
            l.totalJamKerja,
            l.totalJamLembur,
          ]
    );

    const highlightRows: number[] = [];
    const totalRows: number[] = [];
    if (showPricing) {
      const finalExcelTotal =
        liveCalc.pph23Enabled && liveCalc.pph23Nominal > 0
          ? liveCalc.netPayableAfterPph23
          : liveCalc.grandTotal;
      rows.push([]);
      highlightRows.push(rows.length);
      rows.push(["", "RINGKASAN UCC", "", "", "", "", "", "", "", "", "", "", "Subtotal Biaya Langsung", liveCalc.subtotalDirectCost]);
      highlightRows.push(rows.length);
      rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "Management Fee", liveCalc.managementFeeNominal]);
      highlightRows.push(rows.length);
      rows.push(["", "", "", "", "", "", "", "", "", "", "", "", `PPN (${liveCalc.ppnMode === "none" ? 0 : liveCalc.ppnPercent}%)`, liveCalc.ppnNominal]);
      if (liveCalc.pph23Enabled && liveCalc.pph23Nominal > 0) {
        highlightRows.push(rows.length);
        rows.push(["", "", "", "", "", "", "", "", "", "", "", "", `Potongan PPh 23 (${liveCalc.pph23Percent}%)`, -liveCalc.pph23Nominal]);
      }
      totalRows.push(rows.length);
      rows.push(["", "", "", "", "", "", "", "", "", "", "", "", "GRAND TOTAL TAGIHAN", finalExcelTotal]);
    }

    try {
      await downloadExcel({
        filename: `UCC_${activeLoc.kode}_${periode}.xlsx`,
        sheetName: `UCC ${activeLoc.kode}`,
        title: `Lampiran Rekap UCC — ${activeLoc.nama}`,
        subtitle: `Periode ${fmtMonthId(periode)} • No. UCC: ${nomorUcc}`,
        columns,
        rows,
        highlightRows,
        totalRows,
      });
      showToast(`Lampiran Excel (.xlsx) ${activeLoc.nama} (${periode}) diunduh.`);
    } catch {
      showToast("Gagal membuat file Excel. Coba ulangi.");
    }
  };

  const handleSubmitDispute = (e: React.FormEvent) => {
    e.preventDefault();
    setDisputeErr(null);
    const emp = data.employees.find((x) => x.id === disputeEmpId);
    const res = addUccDispute(activeLoc.id, periode, {
      karyawanId: emp?.id,
      karyawanNama: emp ? emp.nama : "Umum / Seluruh Tim",
      tanggal: disputeDate,
      catatanMitra: disputeNote,
    });
    if (!res.ok) {
      setDisputeErr(res.error || "Gagal mengirim sanggahan.");
      return;
    }
    setDisputeNote("");
    setDisputeEmpId("");
    setShowDisputeModal(false);
  };

  const handleApproveUcc = () => {
    setActionErr(null);
    const res = approveUccByMitra(activeLoc.id, periode);
    if (!res.ok) setActionErr(res.error || "Gagal menyetujui UCC.");
  };

  const handleIssueInvoice = () => {
    setActionErr(null);
    const res = issueInvoiceFromUcc(activeLoc.id, periode, customInvNo);
    if (!res.ok) setActionErr(res.error || "Gagal menerbitkan Proforma Invoice.");
  };

  const quickDisputeFromRow = (rec: AttendanceRecord, empName: string) => {
    setDisputeErr(null);
    setDisputeEmpId(rec.karyawanId);
    setDisputeDate(rec.tanggal);
    setDisputeNote(`Mohon verifikasi kehadiran ${empName} tanggal ${fmtDateId(rec.tanggal)} (tercatat ${rec.status}, ${rec.jamMasuk}–${rec.jamPulang}). `);
    setTab("sanggahan");
    setShowDisputeModal(true);
  };

  const tabs: { id: UccTabId; label: string; count?: number }[] = [
    { id: "ringkasan", label: "Ringkasan" },
    { id: "kehadiran", label: "Verifikasi Kehadiran" },
    { id: "ucc", label: showPricing ? "Rincian UCC" : "Rekap Man-Days" },
    { id: "sanggahan", label: "Sanggahan", count: openDisputes.length || undefined },
    { id: "dokumen", label: "Dokumen & Invoice" },
  ];

  return (
    <div className="space-y-4 text-sm">
      {/* TOP BAR: MITRA SELECTOR & PRIMARY ACTIONS */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 min-w-0">
          {!isMitra && availableLocations.length > 1 ? (
            <div className="w-full sm:w-80">
              <Select
                value={activeLoc.id}
                onChange={(e) => {
                  setSelectedLocId(e.target.value);
                  setFilterEmpId("");
                  setActionErr(null);
                }}
                className="w-full rounded-md border border-slate-300 bg-white font-semibold text-slate-900"
              >
                {availableLocations.map((l) => {
                  const rec = (data.uccRecords || []).find(
                    (r) => r.lokasiId === l.id && r.periode === periode
                  );
                  return (
                    <option key={l.id} value={l.id}>
                      {l.nama} ({rec?.status || "Draft"})
                    </option>
                  );
                })}
              </Select>
            </div>
          ) : (
            <div className="min-w-0">
              <div className="font-bold text-base text-slate-900 truncate">{activeLoc.nama}</div>
              <div className="text-xs text-slate-500 tabular">
                {activeLoc.kode} &middot; {fmtMonthId(periode)} &middot; {uccConfig.cutoffLabel}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-slate-500 tabular">
            <StatusBadge status={statusUcc} />
            <span className="hidden sm:inline">&middot;</span>
            <span className="font-medium text-slate-700 truncate">{nomorUcc}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setBuilderOpen(true)}
              className="btn-field gap-1.5 px-3.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5" /> Atur UCC &amp; SLA
            </button>
          )}

          {!isMitra && (statusUcc === "Draft" || statusUcc === "Perlu Revisi") && (
            <button
              type="button"
              onClick={() => {
                setActionErr(null);
                submitUccToMitra(activeLoc.id, periode);
              }}
              className="btn-field gap-1.5 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" /> Ajukan UCC ke Mitra
            </button>
          )}

          {isMitra && statusUcc !== "Disetujui" && (
            <button
              type="button"
              onClick={handleApproveUcc}
              className="btn-field gap-1.5 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Setujui &amp; Kunci UCC
            </button>
          )}

          {(isSuperAdmin || isFinance) && statusUcc === "Disetujui" && !nomorInv && (
            <button
              type="button"
              onClick={handleIssueInvoice}
              className="btn-field gap-1.5 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Terbitkan Proforma Invoice
            </button>
          )}

          {isSuperAdmin && statusUcc === "Disetujui" && (
            <button
              type="button"
              onClick={() => reopenUccToDraft(activeLoc.id, periode)}
              className="btn-field gap-1.5 px-3.5 rounded-md border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer whitespace-nowrap"
            >
              <Unlock className="w-3.5 h-3.5" /> Buka Kunci Revisi
            </button>
          )}
        </div>
      </div>

      {actionErr && (
        <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionErr}</span>
        </div>
      )}

      {/* SEGMENTED NAVIGATION TABS (Selalu tampil untuk Vendor termasuk di HP; PIC Mitra di HP memakai bottom nav) */}
      <div className={`${isMitra ? "hidden sm:flex" : "flex"} items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto`}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              tab === t.id
                ? "bg-white text-brand font-semibold shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>{t.label}</span>
            {t.count ? (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700 tabular">
                {t.count}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* TAB 1: RINGKASAN & ALUR SIKLUS UCC */}
      {tab === "ringkasan" && (
        <div className="space-y-4">
          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Personel Penempatan</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <div className="text-2xl font-bold tabular text-slate-900 mt-1.5">
                {liveCalc.headcount} <span className="text-xs font-normal text-slate-500">org</span>
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular">
                Periode {fmtMonthId(periode)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Hari Hadir Efektif</span>
                <CalendarCheck2 className="w-4 h-4 text-teal-600" />
              </div>
              <div className="text-2xl font-bold tabular text-slate-900 mt-1.5">
                {liveCalc.totalHariEfektif} <span className="text-xs font-normal text-slate-500">hari</span>
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular">
                {liveCalc.totalHariPenuh} penuh &middot; {liveCalc.totalHariSetengah} setengah
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>Jam Kerja &amp; Lembur</span>
                <Clock className="w-4 h-4 text-brand" />
              </div>
              <div className="text-2xl font-bold tabular text-slate-900 mt-1.5">
                {liveCalc.totalJamKerja} <span className="text-xs font-normal text-slate-500">jam</span>
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular">
                Lembur disetujui: <strong className="text-slate-700">{liveCalc.totalJamLembur} jam</strong>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500 flex items-center justify-between">
                <span>{showPricing ? "Nilai UCC / Dasar Invoice" : "Mode Tampilan Mitra"}</span>
                <Receipt className="w-4 h-4 text-brand" />
              </div>
              {showPricing ? (
                <>
                  <div className="text-xl sm:text-2xl font-bold tabular text-brand mt-1.5 truncate">
                    {fmtRp(
                      liveCalc.pph23Enabled && liveCalc.pph23Nominal > 0
                        ? liveCalc.netPayableAfterPph23
                        : liveCalc.grandTotal
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular">
                    Termasuk Fee, PPN ({liveCalc.ppnMode === "none" ? "0%" : `${liveCalc.ppnPercent}%`})
                    {liveCalc.pph23Enabled && liveCalc.pph23Nominal > 0
                      ? ` & PPh 23 (${liveCalc.pph23Percent}%)`
                      : ""}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-lg font-bold text-slate-900 mt-1.5">Kehadiran Saja</div>
                  <div className="text-xs text-slate-500 mt-1">
                    Rincian harga disembunyikan oleh Vendor
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Workflow Progress Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-semibold text-base text-slate-900">Alur Persetujuan UCC &amp; Dasar Invoice</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Data absensi dihitung otomatis sesuai konfigurasi UCC kustom {activeLoc.nama}.
                </p>
              </div>
              {uccRecord?.snapshot?.capturedAt && (
                <span className="text-xs text-teal-700 font-medium inline-flex items-center gap-1 tabular">
                  <Lock className="w-3.5 h-3.5" /> Terkunci: {uccRecord.snapshot.capturedAt}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              {[
                {
                  step: "01. Draf & Pengajuan",
                  done: statusUcc !== "Draft",
                  active: statusUcc === "Draft" || statusUcc === "Perlu Revisi",
                  info: uccRecord?.submittedAt
                    ? `Diajukan ${uccRecord.submittedBy} (${uccRecord.submittedAt})`
                    : "Belum diajukan ke Mitra",
                },
                {
                  step: "02. Verifikasi PIC Mitra",
                  done: statusUcc === "Disetujui",
                  active: statusUcc === "Menunggu Mitra",
                  info:
                    openDisputes.length > 0
                      ? `${openDisputes.length} sanggahan perlu tindak lanjut`
                      : statusUcc === "Menunggu Mitra"
                        ? "Menunggu pengecekan & approval Mitra"
                        : statusUcc === "Disetujui"
                          ? "Terverifikasi tanpa sanggahan terbuka"
                          : "Menunggu pengajuan Vendor",
                },
                {
                  step: "03. UCC Disetujui & Kunci",
                  done: statusUcc === "Disetujui",
                  active: false,
                  info: uccRecord?.approvedAt
                    ? `Disetujui ${uccRecord.approvedBy} (${uccRecord.approvedAt})`
                    : "Menunggu tombol Setujui & Kunci UCC",
                },
                {
                  step: "04. Proforma Invoice",
                  done: Boolean(nomorInv),
                  active: statusUcc === "Disetujui" && !nomorInv,
                  info: nomorInv
                    ? `${nomorInv} (${uccRecord?.invoiceIssuedAt || "-"})`
                    : statusUcc === "Disetujui"
                      ? "UCC disetujui — klik Terbitkan Proforma Invoice"
                      : "Tersedia setelah UCC Disetujui",
                  onClick: () => setTab("dokumen"),
                },
              ].map((s) => (
                <div
                  key={s.step}
                  onClick={"onClick" in s ? s.onClick : undefined}
                  className={`p-3 rounded-md border ${
                    s.done
                      ? "bg-teal-50/60 border-teal-200"
                      : s.active
                        ? "bg-amber-50/70 border-amber-200"
                        : "bg-slate-50 border-slate-200"
                  } ${"onClick" in s ? "cursor-pointer hover:border-brand/50 transition" : ""}`}
                >
                  <div className="font-semibold text-slate-900">{s.step}</div>
                  <div className="text-slate-600 mt-1 leading-relaxed">{s.info}</div>
                </div>
              ))}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100">
              <div className="text-xs text-slate-600">
                {isMitra
                  ? "Periksa tab Verifikasi Kehadiran terlebih dahulu. Jika ada ketidaksesuaian, kirim Sanggahan sebelum menyetujui UCC."
                  : statusUcc === "Disetujui" && !nomorInv
                    ? "UCC sudah disetujui PIC Mitra. Klik Terbitkan Proforma Invoice atau buka tab Dokumen & Invoice."
                    : "Setelah PIC Mitra menyetujui UCC, Finance dapat langsung menerbitkan Proforma Invoice dari tab Dokumen & Invoice."}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab("kehadiran")}
                  className="px-3 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Periksa Kehadiran
                </button>
                <button
                  type="button"
                  onClick={() => setTab("dokumen")}
                  className="px-3 py-1.5 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Dokumen &amp; Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode("ucc")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-brand text-xs font-semibold text-brand hover:bg-brand/5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Pratinjau PDF UCC
                </button>
                {(isSuperAdmin || isFinance) && statusUcc === "Disetujui" && !nomorInv && (
                  <button
                    type="button"
                    onClick={handleIssueInvoice}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Terbitkan Proforma Invoice
                  </button>
                )}
                {nomorInv && (
                  <button
                    type="button"
                    onClick={() => setPrintMode("handover")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" /> Surat Serah Terima Invoice
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VERIFIKASI KEHADIRAN (DENGAN FOTO & GPS) */}
      {tab === "kehadiran" && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="min-w-0">
              <h3 className="font-semibold text-base text-slate-900">
                Log Kehadiran Personel — {activeLoc.nama}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isMitra
                  ? "Menampilkan data kehadiran, jam kerja, lembur disetujui, serta bukti foto/GPS (tanpa data gaji internal)."
                  : "Data absensi sumber perhitungan UCC periode berjalan."}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-nowrap items-center gap-2 w-full lg:w-auto shrink-0">
              <div className="w-full lg:w-56">
                <Select
                  value={filterEmpId}
                  onChange={(e) => setFilterEmpId(e.target.value)}
                  className="w-full px-3 rounded-md border border-slate-300 bg-white text-[13px]"
                >
                  <option value="">Semua Personel ({liveCalc.headcount})</option>
                  {liveCalc.lines.map((l) => (
                    <option key={l.karyawanId} value={l.karyawanId}>
                      {l.nama}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-full lg:w-48">
                <SingleDatePicker
                  value={filterDate}
                  onChange={setFilterDate}
                  allowClear
                  align="right"
                  placeholder="Semua Tanggal"
                  title="Filter Tanggal Kehadiran"
                  ariaLabel="Filter tanggal kehadiran personel"
                  className="w-full"
                />
              </div>
              {(filterEmpId || filterDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterEmpId("");
                    setFilterDate("");
                  }}
                  className="sm:col-span-2 lg:col-span-1 btn-field px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-3 font-semibold">Tanggal</th>
                  <th className="py-2.5 px-3 font-semibold">Personel</th>
                  <th className="py-2.5 px-3 font-semibold">Shift &amp; Jam</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Durasi</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Lembur</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {locAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                      Tidak ada catatan kehadiran untuk filter yang dipilih.
                    </td>
                  </tr>
                ) : (
                  locAttendance.slice(0, 60).map((rec) => {
                    const emp = data.employees.find((e) => e.id === rec.karyawanId);
                    const empName = emp?.nama || rec.karyawanId;
                    const hasPhoto = Boolean(rec.photoIn || rec.photoOut);
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 tabular text-slate-700 whitespace-nowrap">
                          {fmtDateId(rec.tanggal)}
                        </td>
                        <td className="py-2.5 px-3 min-w-0">
                          <div className="font-medium text-slate-900 truncate">{empName}</div>
                          {rec.catatan && (
                            <div className="text-[11px] text-slate-500 truncate max-w-[260px]">
                              {rec.catatan}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 tabular whitespace-nowrap">
                          <div>{rec.shiftName || "-"}</div>
                          <div className="text-slate-500">
                            {rec.jamMasuk} – {rec.jamPulang}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <StatusBadge status={rec.status} />
                        </td>
                        <td className="py-2.5 px-3 text-right tabular font-medium text-slate-800 whitespace-nowrap">
                          {rec.durasiJam > 0 ? `${rec.durasiJam} jam` : "-"}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular text-slate-700 whitespace-nowrap">
                          {rec.overtimeApproved && (rec.overtimeHours || 0) > 0
                            ? `${rec.overtimeHours} jam`
                            : "-"}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {showPhotoGps && hasPhoto && (
                              <button
                                type="button"
                                onClick={() => setPhotoModalRec({ rec, empName })}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-xs text-slate-700 hover:border-brand hover:text-brand cursor-pointer"
                              >
                                <Camera className="w-3 h-3" /> Bukti
                              </button>
                            )}
                            {isMitra && statusUcc !== "Disetujui" && (
                              <button
                                type="button"
                                onClick={() => quickDisputeFromRow(rec, empName)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-200 bg-amber-50 text-xs text-amber-800 font-medium hover:bg-amber-100 cursor-pointer"
                              >
                                Sanggah
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {locAttendance.length > 60 && (
            <div className="text-xs text-slate-500 text-center">
              Menampilkan 60 baris terbaru dari {locAttendance.length} catatan. Gunakan filter personel/tanggal atau unduh Excel untuk daftar lengkap.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RINCIAN UCC & UNIT COST */}
      {tab === "ucc" && (
        <div className="space-y-4">
          {!showPricing && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
              <EyeOff className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-800">Mode Verifikasi Kehadiran (Man-Days)</strong> — Sesuai pengaturan kontrak Mitra, akun PIC Mitra hanya menampilkan rekap hari efektif, jam kerja, dan lembur disetujui tanpa nominal tagihan.
              </div>
            </div>
          )}

          {/* Rekap Per Personel */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <h3 className="font-semibold text-base text-slate-900">
                Rekapitulasi per Personel ({liveCalc.headcount} orang)
              </h3>
              <span className="text-xs text-slate-500 tabular">
                {uccRecord?.snapshot ? "Data Snapshot Terkunci" : "Perhitungan Live dari Absensi"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                    <th className="py-2.5 px-3 font-semibold">Personel</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Penuh</th>
                    <th className="py-2.5 px-3 font-semibold text-right">1/2 Hr</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Efektif</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Jam Kerja</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Lembur</th>
                    {showPricing && (
                      <>
                        <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Tarif / Hari</th>
                        <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Dasar Billing</th>
                        <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Komponen</th>
                        <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Subtotal</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {liveCalc.lines.map((l) => (
                    <tr key={l.karyawanId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{l.nama}</div>
                        <div className="text-[11px] text-slate-500 tabular">
                          {isMitra ? maskNikForMitra(l.nik) : l.nik}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular">{l.hariPenuh}</td>
                      <td className="py-2.5 px-3 text-right tabular">{l.hariSetengah}</td>
                      <td className="py-2.5 px-3 text-right tabular font-semibold text-slate-900">
                        {l.hariEfektif}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular">{l.totalJamKerja}j</td>
                      <td className="py-2.5 px-3 text-right tabular">{l.totalJamLembur}j</td>
                      {showPricing && (
                        <>
                          <td className="py-2.5 px-3 text-right tabular text-slate-700 whitespace-nowrap">
                            {fmtRp(uccConfig.billingDailyRate)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular whitespace-nowrap">
                            {fmtRp(l.baseBilling + l.otBilling)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular whitespace-nowrap">
                            {fmtRp(l.customComponentsTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular font-semibold text-slate-900 whitespace-nowrap">
                            {fmtRp(l.totalPersonelBilling)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Rincian Biaya Kustom, Fee & Pajak */}
          {showPricing && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                <div>
                  <h3 className="font-semibold text-base text-slate-900">
                    Rincian Unit Cost, Management Fee &amp; Pajak
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Mengikuti konfigurasi komponen UCC kustom untuk {activeLoc.nama}.
                  </p>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setBuilderOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" /> Ubah Rumus UCC
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100 text-[13px]">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900">Upah Dasar Billing</div>
                    <div className="text-xs text-slate-500 tabular">
                      {liveCalc.totalHariEfektif} hari efektif &times; {fmtRp(uccConfig.billingDailyRate)}/hari
                    </div>
                  </div>
                  <div className="font-semibold tabular text-slate-900">{fmtRp(liveCalc.baseBillingTotal)}</div>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900">Billing Lembur Disetujui</div>
                    <div className="text-xs text-slate-500 tabular">
                      {liveCalc.totalJamLembur} jam &times; {fmtRp(uccConfig.billingOvertimeRate)}/jam
                    </div>
                  </div>
                  <div className="font-semibold tabular text-slate-900">{fmtRp(liveCalc.otBillingTotal)}</div>
                </div>

                {liveCalc.componentSummaries.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900">{c.nama}</div>
                      <div className="text-xs text-slate-500 tabular">
                        {UCC_CALC_TYPE_LABELS[c.calcType]}:{" "}
                        {c.calcType === "percent_of_base" ? `${c.value}%` : fmtRp(c.value)}
                        {c.catatan ? ` · ${c.catatan}` : ""}
                      </div>
                    </div>
                    <div className="font-semibold tabular text-slate-900">{fmtRp(c.nominal)}</div>
                  </div>
                ))}

                <div className="py-2.5 flex items-center justify-between gap-3 bg-slate-50 px-3 rounded">
                  <span className="font-semibold text-slate-800">Subtotal Biaya Langsung</span>
                  <span className="font-bold tabular text-slate-900">{fmtRp(liveCalc.subtotalDirectCost)}</span>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900">Management Fee</div>
                    <div className="text-xs text-slate-500 tabular">
                      {liveCalc.managementFeeMode === "percent"
                        ? `${liveCalc.managementFeeValue}% dari Subtotal Biaya Langsung`
                        : liveCalc.managementFeeMode === "flat_per_head"
                          ? `${fmtRp(liveCalc.managementFeeValue)} × ${liveCalc.headcount} personel`
                          : "Tidak dikenakan Management Fee"}
                    </div>
                  </div>
                  <div className="font-semibold tabular text-slate-900">{fmtRp(liveCalc.managementFeeNominal)}</div>
                </div>

                <div className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-900">PPN</div>
                    <div className="text-xs text-slate-500 tabular">
                      {liveCalc.ppnMode === "fee_only"
                        ? `${liveCalc.ppnPercent}% atas Management Fee (${fmtRp(liveCalc.ppnBase)})`
                        : liveCalc.ppnMode === "total"
                          ? `${liveCalc.ppnPercent}% atas Total DPP (${fmtRp(liveCalc.ppnBase)})`
                          : "Tanpa PPN"}
                    </div>
                  </div>
                  <div className="font-semibold tabular text-slate-900">{fmtRp(liveCalc.ppnNominal)}</div>
                </div>

                {liveCalc.pph23Enabled && liveCalc.pph23Nominal > 0 && (
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900">Potongan PPh Pasal 23</div>
                      <div className="text-xs text-slate-500 tabular">
                        {liveCalc.pph23Percent}% atas Management Fee ({fmtRp(liveCalc.managementFeeNominal)})
                      </div>
                    </div>
                    <div className="font-semibold tabular text-red-700">- {fmtRp(liveCalc.pph23Nominal)}</div>
                  </div>
                )}

                <div className="py-3 flex items-center justify-between gap-3 bg-brand/5 px-3 rounded border border-brand/20">
                  <span className="font-bold text-base text-brand">Grand Total Tagihan (UCC)</span>
                  <span className="font-bold text-lg tabular text-brand">
                    {fmtRp(
                      liveCalc.pph23Enabled && liveCalc.pph23Nominal > 0
                        ? liveCalc.netPayableAfterPph23
                        : liveCalc.grandTotal
                    )}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SANGGAHAN & REVISI */}
      {tab === "sanggahan" && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="min-w-0">
              <h3 className="font-semibold text-base text-slate-900 flex items-center gap-2">
                <MessageSquareWarning className="w-4 h-4 text-amber-600 shrink-0" />
                Catatan Sanggahan ({(uccRecord?.disputes || []).length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular">
                {openDisputes.length} menunggu tindak lanjut &middot; Periode {fmtMonthId(periode)}
              </p>
            </div>
            {statusUcc === "Disetujui" ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600 shrink-0 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5" /> UCC Disetujui &amp; Dikunci
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setDisputeErr(null);
                  setDisputeEmpId("");
                  setDisputeDate(TODAY_DATE);
                  setDisputeNote("");
                  setShowDisputeModal(true);
                }}
                className="btn-field inline-flex items-center justify-center gap-1.5 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap w-full sm:w-auto"
              >
                <Plus className="w-4 h-4" /> Tambah Sanggahan
              </button>
            )}
          </div>

          {statusUcc === "Disetujui" && (
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              UCC periode ini sudah <strong>Disetujui &amp; Dikunci</strong>. Jika masih diperlukan revisi, hubungi Admin Perusahaan untuk membuka kunci UCC.
            </div>
          )}

          {(uccRecord?.disputes || []).length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md space-y-2">
              <p>Belum ada catatan sanggahan untuk periode {fmtMonthId(periode)}.</p>
              {statusUcc !== "Disetujui" && (
                <p className="text-[11px] text-slate-400">
                  Klik tombol <strong>Tambah Sanggahan</strong> di atas untuk mengajukan catatan ketidaksesuaian kehadiran.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {(uccRecord?.disputes || []).map((d) => (
                <div
                  key={d.id}
                  className={`p-3.5 rounded-md border space-y-2 ${
                    d.resolved ? "bg-slate-50 border-slate-200" : "bg-amber-50/50 border-amber-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-semibold text-slate-900">
                      {d.karyawanNama} &middot; <span className="tabular">{fmtDateId(d.tanggal)}</span>
                    </div>
                    <StatusBadge status={d.resolved ? "Disetujui" : "Menunggu"} />
                  </div>
                  <p className="text-[13px] text-slate-700 leading-relaxed">{d.catatanMitra}</p>
                  <div className="text-[11px] text-slate-500 tabular">
                    Dikirim oleh {d.createdBy} ({d.createdAt})
                  </div>

                  {d.resolved ? (
                    <div className="pt-2 border-t border-slate-200 text-xs text-teal-800">
                      <strong>Tanggapan Vendor:</strong> {d.tanggapanVendor} ({d.resolvedAt})
                    </div>
                  ) : (
                    !isMitra && (
                      <div className="pt-2 border-t border-amber-200/80 flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          type="text"
                          value={resolveTexts[d.id] || ""}
                          onChange={(e) =>
                            setResolveTexts((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          placeholder="Tulis hasil pengecekan / koreksi absensi..."
                          className="flex-1 rounded-md border border-slate-300 bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            resolveUccDispute(activeLoc.id, periode, d.id, resolveTexts[d.id] || "");
                            setResolveTexts((prev) => ({ ...prev, [d.id]: "" }));
                          }}
                          className="btn-field px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Tandai Selesai
                        </button>
                      </div>
                    )
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: DOKUMEN RESMI & PROFORMA INVOICE */}
      {tab === "dokumen" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* 1. PDF Berita Acara UCC */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <FileText className="w-5 h-5 text-brand" />
                  <StatusBadge status={statusUcc} />
                </div>
                <h3 className="font-semibold text-[15px] text-slate-900">1. PDF Berita Acara UCC</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Dokumen resmi rekap kehadiran personel, perhitungan Unit Cost kustom, dan kolom tanda tangan Vendor &amp; Mitra.
                </p>
                <div className="text-xs text-slate-600 tabular pt-1">
                  Nomor: <strong>{nomorUcc}</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPrintMode("ucc")}
                className="w-full py-2.5 px-3 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Cetak PDF UCC
              </button>
            </div>

            {/* 2. PDF Proforma / Dasar Invoice */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Receipt className="w-5 h-5 text-brand" />
                  <span className="text-xs font-semibold tabular text-slate-600">
                    {nomorInv ? "Terbit" : statusUcc === "Disetujui" ? "Siap Terbit" : "Terkunci"}
                  </span>
                </div>
                <h3 className="font-semibold text-[15px] text-slate-900">2. PDF Proforma Invoice</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Dokumen dasar penagihan lengkap dengan DPP, Management Fee, PPN, Terbilang, dan informasi PPh 23 opsional.
                </p>
                {nomorInv ? (
                  <div className="text-xs text-teal-700 font-semibold tabular pt-1">
                    No: {nomorInv} ({uccRecord?.invoiceIssuedAt})
                  </div>
                ) : (
                  !isMitra &&
                  statusUcc === "Disetujui" && (
                    <div className="pt-1">
                      <input
                        type="text"
                        value={customInvNo}
                        onChange={(e) => setCustomInvNo(e.target.value)}
                        placeholder={makeDefaultInvoiceNumber(activeLoc.kode, periode)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs tabular"
                      />
                    </div>
                  )
                )}
              </div>

              {!showPricing ? (
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
                  Nominal tagihan disembunyikan untuk akun PIC Mitra ini.
                </div>
              ) : nomorInv ? (
                <button
                  type="button"
                  onClick={() => setPrintMode("invoice")}
                  className="w-full py-2.5 px-3 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Cetak Proforma Invoice
                </button>
              ) : statusUcc === "Disetujui" && (isSuperAdmin || isFinance) ? (
                <button
                  type="button"
                  onClick={handleIssueInvoice}
                  className="w-full py-2.5 px-3 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Terbitkan Proforma Invoice
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full py-2.5 px-3 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-400 cursor-not-allowed"
                >
                  {statusUcc !== "Disetujui"
                    ? "Menunggu Persetujuan UCC Mitra"
                    : "Menunggu Penerbitan oleh Finance"}
                </button>
              )}
            </div>

            {/* 3. Surat Serah Terima Dokumen Tagihan (BAST / Tanda Terima Invoice) */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <ClipboardCheck className="w-5 h-5 text-brand" />
                  <span className="text-xs font-semibold tabular text-slate-600">
                    {nomorInv ? "Siap Cetak" : "Menunggu Invoice"}
                  </span>
                </div>
                <h3 className="font-semibold text-[15px] text-slate-900">3. Surat Serah Terima Invoice</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Tanda terima resmi berkas tagihan (Invoice, UCC, Rekap Absensi, Faktur Pajak) beserta kolom stempel AP Mitra untuk acuan jatuh tempo (TOP).
                </p>
                <div className="text-xs text-slate-600 tabular pt-1">
                  Nomor: <strong>{makeDefaultHandoverNumber(activeLoc.kode, periode)}</strong>
                </div>
              </div>
              {nomorInv ? (
                <button
                  type="button"
                  onClick={() => setPrintMode("handover")}
                  className="w-full py-2.5 px-3 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Cetak Surat Serah Terima
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full py-2.5 px-3 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-400 cursor-not-allowed"
                >
                  Tersedia setelah Proforma Invoice Terbit
                </button>
              )}
            </div>

            {/* 4. Lampiran Excel (.xlsx) */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Download className="w-5 h-5 text-brand" />
                  <span className="text-xs font-semibold text-slate-500">Excel (.xlsx)</span>
                </div>
                <h3 className="font-semibold text-[15px] text-slate-900">4. Lampiran Excel Kehadiran</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Unduh lembar kerja Excel rapi per personel (hari penuh, setengah hari, efektif, jam kerja, lembur
                  {showPricing ? ", serta rincian billing & pajak" : ""}) dengan kolom otomatis &amp; format NIK aman.
                </p>
                <div className="text-xs text-slate-600 tabular pt-1">
                  {liveCalc.headcount} baris personel &middot; {fmtMonthId(periode)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportExcel}
                className="w-full py-2.5 px-3 rounded-md border border-slate-300 bg-white text-slate-800 text-[13px] font-semibold hover:border-brand hover:text-brand inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Unduh Lampiran Excel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHOTO & GPS EVIDENCE MODAL */}
      {photoModalRec && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setPhotoModalRec(null)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="font-semibold text-sm text-slate-900 truncate">
                  Bukti Foto &amp; GPS — {photoModalRec.empName}
                </div>
                <div className="text-xs text-slate-500 tabular">
                  {fmtDateId(photoModalRec.rec.tanggal)} &middot; {photoModalRec.rec.jamMasuk}–{photoModalRec.rec.jamPulang}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModalRec(null)}
                aria-label="Tutup"
                className="p-2 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {photoModalRec.rec.photoIn && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700">Absen Masuk ({photoModalRec.rec.jamMasuk})</div>
                    <img
                      src={photoModalRec.rec.photoIn}
                      alt="Foto Masuk"
                      className="w-full h-44 object-cover rounded-md border border-slate-200"
                    />
                    {photoModalRec.rec.distanceIn !== undefined && (
                      <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular">
                        <MapPin className="w-3 h-3 text-teal-600" /> Jarak {photoModalRec.rec.distanceIn}m dari titik lokasi
                      </div>
                    )}
                  </div>
                )}
                {photoModalRec.rec.photoOut && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700">Absen Pulang ({photoModalRec.rec.jamPulang})</div>
                    <img
                      src={photoModalRec.rec.photoOut}
                      alt="Foto Pulang"
                      className="w-full h-44 object-cover rounded-md border border-slate-200"
                    />
                    {photoModalRec.rec.distanceOut !== undefined && (
                      <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 tabular">
                        <MapPin className="w-3 h-3 text-teal-600" /> Jarak {photoModalRec.rec.distanceOut}m dari titik lokasi
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM UCC BUILDER MODAL (Super Admin Shortcut) */}
      {builderOpen && isSuperAdmin && (
        <UccBuilderModal
          location={activeLoc}
          onClose={() => setBuilderOpen(false)}
          onSave={saveLocationUccConfig}
        />
      )}

      {/* BOTTOM SHEET TAMBAH SANGGAHAN (BISA DITARIK KE ATAS) */}
      <BottomSheet
        open={showDisputeModal && statusUcc !== "Disetujui"}
        onClose={() => setShowDisputeModal(false)}
        title={
          <>
            <MessageSquareWarning className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Ajukan Sanggahan Kehadiran</span>
          </>
        }
        subtitle={`${activeLoc.nama} · ${fmtMonthId(periode)}`}
        footer={
          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowDisputeModal(false)}
              className="btn-field px-4 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="ucc-dispute-sheet-form"
              className="btn-field px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
            >
              Kirim Sanggahan
            </button>
          </div>
        }
      >
        <form id="ucc-dispute-sheet-form" onSubmit={handleSubmitDispute} className="space-y-4">
          {disputeErr && (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {disputeErr}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Personel Terkait</label>
              <Select
                value={disputeEmpId}
                onChange={(e) => setDisputeEmpId(e.target.value)}
                className="w-full px-3 rounded-md border border-slate-300 bg-white text-[13px]"
              >
                <option value="">Umum / Seluruh Tim</option>
                {liveCalc.lines.map((l) => (
                  <option key={l.karyawanId} value={l.karyawanId}>
                    {l.nama}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tanggal Kejadian</label>
              <SingleDatePicker
                value={disputeDate}
                onChange={setDisputeDate}
                align="right"
                title="Pilih Tanggal Kejadian"
                ariaLabel="Pilih tanggal kejadian sanggahan"
                className="w-full"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Catatan Ketidaksesuaian*
            </label>
            <textarea
              required
              rows={5}
              value={disputeNote}
              onChange={(e) => setDisputeNote(e.target.value)}
              placeholder="Contoh: Tanggal 12 Des personel hadir penuh sampai pukul 20:00, mohon koreksi data absensi."
              className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px] min-h-[120px]"
            />
          </div>
        </form>
      </BottomSheet>

      {/* PRINTABLE PDF MODAL (UCC, PROFORMA INVOICE, or HANDOVER) */}
      {printMode && (
        <UccDocumentPrintModal
          mode={printMode}
          settings={data.settings}
          location={activeLoc}
          config={uccConfig}
          calc={liveCalc}
          record={uccRecord}
          isMitraRole={isMitra}
          onClose={() => setPrintMode(null)}
        />
      )}
    </div>
  );
}

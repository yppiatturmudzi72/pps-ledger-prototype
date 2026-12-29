"use client";

import Select from "./Select";
import React, { useEffect, useState } from "react";
import {
  RefreshCw,
  MapPin,
  Plus,
  Pencil,
  Crosshair,
  X,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Building2,
  Sliders,
  UserCheck,
  UserX,
  ArrowRight,
  Clock,
  Layers,
  Wallet,
  FileText,
  Landmark,
  Upload,
  RotateCcw,
  Archive,
  FileSpreadsheet,
  Download,
  ShieldCheck,
  AlertTriangle,
  Camera,
  Power,
  Search,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, DEFAULT_COMPANY_LOGO, fmtMonthId, fmtRp, resolveCompanyLogo } from "@/lib/seed";
import type {
  BusinessMode,
  LocationItem,
  LocationUnitType,
} from "@/lib/types";
import { getShiftsForLocation, resolveLocationDefaultWorkRule } from "@/lib/workRules";
import { resolveLocationUccConfig } from "@/lib/ucc";
import { downloadFullExcelReport } from "@/lib/fullReportExcel";
import {
  downloadBackupZip,
  formatBytes,
  inspectBackupZip,
  type BackupInspectResult,
} from "@/lib/backupZip";
import { NumericInput } from "./NumericInput";
import { UccBuilderModal } from "./UccBuilderModal";
import { StaffManagementPanel } from "./StaffManagementPanel";
import Pager, { usePaged } from "./Pager";
import { BottomSheet } from "./BottomSheet";

interface LocationFormState {
  id: string | null;
  nama: string;
  kode: string;
  alamat: string;
  lat: string;
  lng: string;
  radiusMeters: string;
  unitType: LocationUnitType;
  attendanceRuleNote: string;
  active: boolean;
}

const EMPTY_LOC_FORM: LocationFormState = {
  id: null,
  nama: "",
  kode: "",
  alamat: "",
  lat: "-6.99325",
  lng: "107.56214",
  radiusMeters: "150",
  unitType: "mitra",
  attendanceRuleNote: "",
  active: true,
};

type SettingsTabId = "umum" | "perusahaan" | "staff" | "mitra" | "koperasi" | "backup";

export function SettingsView() {
  const {
    data,
    updateSettings,
    recordBackupDownloaded,
    restoreAppData,
    addBank,
    updateLocation,
    addLocation,
    toggleLocationActive,
    deleteLocation,
    saveLocationUccConfig,
    addMitraAccount,
    toggleMitraAccount,
    deleteMitraAccount,
    resetDemoData,
    navigateTo,
    showToast,
  } = useApp();

  const s = data.settings;
  const businessMode: BusinessMode = s.businessMode || "hybrid";
  const outsourcingEnabled = businessMode !== "direct";
  const mitraLocations = data.locations.filter(
    (l) => businessMode === "outsourcing" || (l.unitType || "mitra") === "mitra"
  );

  const [tab, setTab] = useState<SettingsTabId>(() => {
    if (typeof window === "undefined") return "umum";
    try {
      const saved = sessionStorage.getItem("pps_settings_tab_v1") as SettingsTabId | null;
      if (saved && ["umum", "perusahaan", "staff", "mitra", "koperasi", "backup"].includes(saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return "umum";
  });
  useEffect(() => {
    try {
      sessionStorage.setItem("pps_settings_tab_v1", tab);
    } catch {
      // ignore
    }
  }, [tab]);
  const effectiveTab: SettingsTabId = !outsourcingEnabled && tab === "mitra" ? "umum" : tab;
  const [deleteLocTarget, setDeleteLocTarget] = useState<LocationItem | null>(null);
  const [deleteLocErr, setDeleteLocErr] = useState<string | null>(null);

  // State Backup ZIP, Laporan Lengkap Excel & Restore Manual
  const [includeExcelInZip, setIncludeExcelInZip] = useState(true);
  const [backupBusy, setBackupBusy] = useState(false);
  const [excelBusy, setExcelBusy] = useState(false);
  const [restoreInspecting, setRestoreInspecting] = useState(false);
  const [restoreResult, setRestoreResult] = useState<BackupInspectResult | null>(null);
  const [restoreFileName, setRestoreFileName] = useState<string>("");
  const [restoreConfirmText, setRestoreConfirmText] = useState("");
  const [restoreErr, setRestoreErr] = useState<string | null>(null);

  // Profil Perusahaan, Kop Surat, Legalitas & Rekening Invoice (Opsional — tampil di cetakan bila diisi)
  const [companyName, setCompanyName] = useState(s.companyName || "");
  const [companyCity, setCompanyCity] = useState(s.companyCity || "");
  const [companyAddress, setCompanyAddress] = useState(s.companyAddress || "");
  const [companyPhone, setCompanyPhone] = useState(s.companyPhone || "");
  const [companyEmail, setCompanyEmail] = useState(s.companyEmail || "");
  const [companyNpwp, setCompanyNpwp] = useState(s.companyNpwp || "");
  const [isPkp, setIsPkp] = useState(s.isPkp !== false);
  const [invoiceBankName, setInvoiceBankName] = useState(s.invoiceBankName || "");
  const [invoiceBankAccount, setInvoiceBankAccount] = useState(s.invoiceBankAccount || "");
  const [invoiceBankHolder, setInvoiceBankHolder] = useState(s.invoiceBankHolder || "");
  const [attendanceRuleNote, setAttendanceRuleNote] = useState(s.attendanceRuleNote || "");
  const [logoErr, setLogoErr] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLogoErr(null);

    const allowed = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];
    if (!allowed.includes(file.type)) {
      setLogoErr("Format logo harus PNG, JPG, WebP, atau SVG.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoErr("Ukuran file logo maksimal 2 MB.");
      return;
    }

    setLogoBusy(true);
    const reader = new FileReader();
    reader.onerror = () => {
      setLogoBusy(false);
      setLogoErr("Gagal membaca file logo. Silakan coba lagi.");
    };
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawDataUrl) {
        setLogoBusy(false);
        setLogoErr("File logo tidak valid.");
        return;
      }
      // SVG ringan langsung disimpan sebagai data URL; raster (PNG/JPG/WebP) di-resize maks 320x320 agar localStorage tetap ringan
      if (file.type === "image/svg+xml") {
        updateSettings({ companyLogo: rawDataUrl });
        setLogoBusy(false);
        return;
      }
      const img = new Image();
      img.onerror = () => {
        setLogoBusy(false);
        setLogoErr("Gambar logo tidak dapat diproses. Pastikan file tidak rusak.");
      };
      img.onload = () => {
        try {
          const maxDim = 320;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            updateSettings({ companyLogo: rawDataUrl });
            setLogoBusy(false);
            return;
          }
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const optimized = canvas.toDataURL("image/png");
          updateSettings({ companyLogo: optimized });
          setLogoBusy(false);
        } catch {
          updateSettings({ companyLogo: rawDataUrl });
          setLogoBusy(false);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Koperasi & Bank state
  const [bankInput, setBankInput] = useState("");
  const [bankErr, setBankErr] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState(String(s.koperasiOpenDay));
  const [closeDay, setCloseDay] = useState(String(s.koperasiCloseDay));
  const [limitPercent, setLimitPercent] = useState(String(s.limitPercent));
  const [limitBasis, setLimitBasis] = useState<"gross" | "net_before_kasbon">(s.limitBasis || "gross");
  const [maxLoanNominal, setMaxLoanNominal] = useState(String(s.maxLoanNominal || 0));
  const [loanInterestPercent, setLoanInterestPercent] = useState(String(s.loanInterestPercent ?? 0));
  const [maxLoanTenorMonths, setMaxLoanTenorMonths] = useState(String(s.maxLoanTenorMonths ?? 3));
  const [defaultAnnualLeaveQuota, setDefaultAnnualLeaveQuota] = useState(String(s.defaultAnnualLeaveQuota ?? 12));
  const [flatAdminFee, setFlatAdminFee] = useState(String(s.flatAdminFee));

  // UCC Builder Modal State
  const [uccLocId, setUccLocId] = useState<string | null>(null);
  const uccTargetLoc = uccLocId ? data.locations.find((l) => l.id === uccLocId) || null : null;

  // PIC Mitra Account Form State
  const [mitraNama, setMitraNama] = useState("");
  const [mitraJabatan, setMitraJabatan] = useState("");
  const [mitraUsername, setMitraUsername] = useState("");
  const [mitraPassword, setMitraPassword] = useState("12345");
  const [mitraLocId, setMitraLocId] = useState(
    () => mitraLocations[0]?.id || data.locations[0]?.id || ""
  );
  const [mitraErr, setMitraErr] = useState<string | null>(null);
  const [mitraDrawerOpen, setMitraDrawerOpen] = useState(false);

  const pgLocs = usePaged(data.locations, 6);
  const pgMitra = usePaged(data.mitraAccounts || [], 8);

  // Location & Geofence Modal State (ramping: fokus pada profil fisik, tipe unit & GPS)
  const [locModal, setLocModal] = useState<LocationFormState | null>(null);
  const [locErr, setLocErr] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const openEditLocation = (l: LocationItem) => {
    setLocErr(null);
    setLocModal({
      id: l.id,
      nama: l.nama,
      kode: l.kode,
      alamat: l.alamat || "",
      lat: String(l.lat),
      lng: String(l.lng),
      radiusMeters: String(l.radiusMeters || 150),
      unitType: l.unitType || "mitra",
      attendanceRuleNote: l.attendanceRuleNote || "",
      active: l.active,
    });
  };

  const openNewLocation = () => {
    setLocErr(null);
    setLocModal({
      ...EMPTY_LOC_FORM,
      unitType: businessMode === "direct" ? "internal" : "mitra",
    });
  };

  const detectCurrentGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocErr("Browser tidak mendukung deteksi GPS otomatis. Masukkan koordinat secara manual.");
      return;
    }
    setGpsLoading(true);
    setLocErr(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocModal((prev) =>
          prev
            ? {
                ...prev,
                lat: pos.coords.latitude.toFixed(6),
                lng: pos.coords.longitude.toFixed(6),
              }
            : prev
        );
        setGpsLoading(false);
        showToast("Koordinat GPS perangkat berhasil diambil.");
      },
      () => {
        setGpsLoading(false);
        setLocErr("Izin GPS ditolak atau sinyal tidak tersedia. Anda dapat mengisi Latitude & Longitude manual.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSaveLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!locModal) return;
    setLocErr(null);
    const latNum = Number(locModal.lat.replace(",", "."));
    const lngNum = Number(locModal.lng.replace(",", "."));
    const radiusNum = Number(locModal.radiusMeters);

    if (!locModal.nama.trim() || !locModal.kode.trim()) {
      setLocErr("Nama perusahaan dan kode lokasi wajib diisi.");
      return;
    }
    if (Number.isNaN(latNum) || latNum < -90 || latNum > 90) {
      setLocErr("Format Latitude tidak valid (contoh: -6.99325).");
      return;
    }
    if (Number.isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      setLocErr("Format Longitude tidak valid (contoh: 107.56214).");
      return;
    }
    if (Number.isNaN(radiusNum) || radiusNum < 20 || radiusNum > 5000) {
      setLocErr("Radius absensi harus antara 20 m hingga 5.000 m.");
      return;
    }

    if (locModal.id) {
      const res = updateLocation(locModal.id, {
        nama: locModal.nama,
        kode: locModal.kode,
        alamat: locModal.alamat,
        lat: latNum,
        lng: lngNum,
        radiusMeters: Math.round(radiusNum),
        unitType: locModal.unitType,
        attendanceRuleNote: locModal.attendanceRuleNote.trim() || undefined,
        active: locModal.active,
      });
      if (!res.ok) {
        setLocErr(res.error || "Gagal menyimpan perubahan lokasi.");
        return;
      }
    } else {
      const res = addLocation({
        nama: locModal.nama,
        kode: locModal.kode,
        alamat: locModal.alamat,
        lat: latNum,
        lng: lngNum,
        radiusMeters: Math.round(radiusNum),
        rate12h: 100000,
        jamMasuk: data.shifts[0]?.jamMasuk || "08:00",
        jamPulang: data.shifts[0]?.jamPulang || "16:00",
        shiftIds: data.shifts.map((sh) => sh.id),
        defaultWorkRuleId: data.workRules[0]?.id || "wr-8h-block",
        unitType: locModal.unitType,
        attendanceRuleNote: locModal.attendanceRuleNote.trim() || undefined,
        active: locModal.active,
      });
      if (!res.ok) {
        setLocErr(res.error || "Gagal menambahkan perusahaan baru.");
        return;
      }
    }
    setLocModal(null);
  };

  const handleDownloadBackupZip = async (overrideIncludeExcel?: boolean) => {
    setBackupBusy(true);
    try {
      const withExcel = overrideIncludeExcel ?? includeExcelInZip;
      const res = await downloadBackupZip(data, {
        includeExcelReport: withExcel,
        periode: CURRENT_PERIOD,
      });
      recordBackupDownloaded(
        res.filename,
        `Ukuran ${formatBytes(res.sizeBytes)}${res.excelIncluded ? " • Termasuk Laporan Lengkap Excel" : " • Data JSON saja"}`
      );
      showToast(`Backup ZIP (${formatBytes(res.sizeBytes)}) berhasil diunduh.`);
    } catch {
      showToast("Gagal membuat file Backup ZIP. Silakan coba lagi.");
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDownloadFullExcel = async () => {
    setExcelBusy(true);
    try {
      const res = await downloadFullExcelReport(data, { periode: CURRENT_PERIOD });
      showToast(`Laporan Lengkap Excel (${res.sheetCount} sheet berumus) berhasil diunduh.`);
    } catch {
      showToast("Gagal membuat Laporan Lengkap Excel. Silakan coba lagi.");
    } finally {
      setExcelBusy(false);
    }
  };

  const handleInspectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setRestoreErr(null);
    setRestoreResult(null);
    setRestoreConfirmText("");
    setRestoreFileName(file.name);
    setRestoreInspecting(true);
    try {
      const res = await inspectBackupZip(file);
      setRestoreResult(res);
      if (!res.ok) {
        setRestoreErr(res.error || "File ZIP tidak dapat dibaca sebagai backup valid.");
      }
    } catch {
      setRestoreErr("Terjadi kesalahan saat memeriksa isi file ZIP.");
    } finally {
      setRestoreInspecting(false);
    }
  };

  const handleConfirmRestore = () => {
    if (!restoreResult || !restoreResult.ok || !restoreResult.state) return;
    if (restoreConfirmText.trim().toUpperCase() !== "RESTORE") {
      setRestoreErr('Ketik kata "RESTORE" (huruf besar) untuk mengonfirmasi pemulihan data.');
      return;
    }
    const res = restoreAppData(restoreResult.state, {
      filename: restoreFileName,
      exportedAt: restoreResult.meta?.exportedAt,
      companyName: restoreResult.meta?.companyName,
    });
    if (!res.ok) {
      setRestoreErr(res.error || "Gagal memulihkan data.");
      return;
    }
    setRestoreResult(null);
    setRestoreFileName("");
    setRestoreConfirmText("");
    setRestoreErr(null);
  };

  const tabs: { id: SettingsTabId; label: string }[] = [
    { id: "umum", label: "Umum & Mode Bisnis" },
    { id: "perusahaan", label: `Perusahaan & Geofence (${data.locations.length})` },
    { id: "staff", label: `Hak Akses & Role (${(data.staffAccounts || []).length || 4})` },
    ...(outsourcingEnabled
      ? [{ id: "mitra" as SettingsTabId, label: `Akses PIC Mitra (${(data.mitraAccounts || []).length})` }]
      : []),
    { id: "koperasi", label: "Koperasi & Bank" },
    { id: "backup", label: "Backup & Restore" },
  ];

  return (
    <div className="space-y-4">
      {/* NAVIGASI TAB PENGATURAN YANG RINGKAS (gaya segmented seragam UCC) */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              effectiveTab === t.id
                ? "bg-white text-brand font-semibold shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: UMUM & MODE OPERASIONAL BISNIS */}
      {effectiveTab === "umum" && (
        <div className="space-y-4 text-sm">
          <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-brand shrink-0" />
                  Mode Operasional Bisnis
                </h2>
                <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                  Pilih model kerja perusahaan Anda. Mode ini otomatis menyesuaikan menu navigasi, Portal PIC Mitra, serta modul UCC &amp; Proforma Invoice.
                </p>
              </div>
              <span className="text-xs font-semibold text-brand shrink-0">
                Aktif:{" "}
                {businessMode === "direct"
                  ? "Perusahaan Langsung"
                  : businessMode === "outsourcing"
                    ? "Khusus Outsourcing"
                    : "Hybrid (Internal & Mitra)"}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  id: "direct" as BusinessMode,
                  title: "Perusahaan Langsung (Internal)",
                  desc: "Murni HRIS internal (Absensi, Payroll, Koperasi). Menu Mitra, UCC, dan Invoice disembunyikan.",
                },
                {
                  id: "outsourcing" as BusinessMode,
                  title: "Khusus Outsourcing (Alih Daya)",
                  desc: "Semua lokasi diperlakukan sebagai Mitra Klien dengan Builder UCC Kustom, Portal PIC Mitra & Invoice.",
                },
                {
                  id: "hybrid" as BusinessMode,
                  title: "Hybrid (Internal & Mitra)",
                  desc: "Kelola unit internal sekaligus klien outsourcing dalam satu sistem. Tipe dipilih per perusahaan.",
                },
              ].map((opt) => {
                const active = businessMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSettings({ businessMode: opt.id })}
                    className={`p-3.5 rounded-lg border text-left transition cursor-pointer ${
                      active
                        ? "border-brand bg-brand/5 ring-1 ring-brand/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[13px] font-semibold ${active ? "text-brand" : "text-slate-900"}`}>
                        {opt.title}
                      </span>
                      {active && <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PROFIL PERUSAHAAN, KOP SURAT, NPWP & REKENING INVOICE (OPSIONAL / MULTI-TENANT) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateSettings({
                companyName: companyName.trim() || s.companyName,
                companyCity: companyCity.trim(),
                companyAddress: companyAddress.trim(),
                companyPhone: companyPhone.trim(),
                companyEmail: companyEmail.trim(),
                companyNpwp: companyNpwp.trim(),
                isPkp,
                invoiceBankName: invoiceBankName.trim(),
                invoiceBankAccount: invoiceBankAccount.trim(),
                invoiceBankHolder: invoiceBankHolder.trim(),
              });
            }}
            className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-brand shrink-0" />
                  Profil Perusahaan, Kop Surat &amp; Legalitas
                </h2>
                <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                  Semua kolom selain Nama Perusahaan bersifat opsional dan hanya otomatis tercetak pada Kop Surat resmi, Berita Acara, dan Proforma Invoice bila diisi.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600 shrink-0">
                {isPkp ? "Status: PKP" : "Status: Non-PKP"}
              </span>
            </div>

            {/* LOGO PERUSAHAAN WHITE-LABEL */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-slate-100">
              <div className="w-16 h-16 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center p-2 shrink-0 overflow-hidden">
                <img
                  src={resolveCompanyLogo(s.companyLogo)}
                  onError={(e) => {
                    e.currentTarget.src = DEFAULT_COMPANY_LOGO;
                  }}
                  alt="Pratinjau Logo Perusahaan"
                  className="w-full h-full object-contain select-none"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="text-[13px] font-semibold text-slate-900">
                  Logo Perusahaan (White-Label)
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Logo yang diunggah langsung tampil otomatis di halaman Login, Sidebar, Slip Gaji, Kop Surat Berita Acara UCC, Proforma Invoice, Surat Kasbon, Ikon Browser, dan Dokumen Sistem — siap untuk skema Jual Lepas maupun Multi-Perusahaan tanpa ubah kode.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-medium hover:bg-brand-hover cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5" />
                    {logoBusy ? "Memproses..." : "Unggah / Ganti Logo"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoFileChange}
                      disabled={logoBusy}
                      className="hidden"
                    />
                  </label>
                  {s.companyLogo && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoErr(null);
                        updateSettings({ companyLogo: "" });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Kembalikan Default
                    </button>
                  )}
                  <span className="text-[11px] text-slate-400">
                    PNG transparan / JPG / WebP / SVG · maks. 2 MB
                  </span>
                </div>
                {logoErr && (
                  <div className="flex items-center gap-1.5 text-xs text-red-700 pt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{logoErr}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Nama Resmi Perusahaan*
                </label>
                <input
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Contoh: PT ADHI GUNA LESTARI PERKASA"
                  className="w-full px-3 py-2 rounded-md border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Kota Penandatanganan Surat (Opsional)
                </label>
                <input
                  value={companyCity}
                  onChange={(e) => setCompanyCity(e.target.value)}
                  placeholder="Contoh: Bandung"
                  className="w-full px-3 py-2 rounded-md border border-slate-300"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Alamat Kantor (Opsional — untuk Kop Surat)
                </label>
                <input
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  placeholder="Kosongkan jika tidak perlu dicetak di Kop Surat"
                  className="w-full px-3 py-2 rounded-md border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  No. Telepon Kantor (Opsional)
                </label>
                <input
                  value={companyPhone}
                  onChange={(e) => setCompanyPhone(e.target.value)}
                  placeholder="Contoh: (022) 5891-4420"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Email Resmi / Penagihan (Opsional)
                </label>
                <input
                  type="email"
                  value={companyEmail}
                  onChange={(e) => setCompanyEmail(e.target.value)}
                  placeholder="Contoh: finance@perusahaan.co.id"
                  className="w-full px-3 py-2 rounded-md border border-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-3 border-t border-slate-100">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  NPWP Perusahaan (Opsional)
                </label>
                <input
                  value={companyNpwp}
                  onChange={(e) => setCompanyNpwp(e.target.value)}
                  placeholder="Kosongkan jika Non-PKP / tidak dicetak"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-start gap-2.5 p-2.5 rounded-md border border-slate-200 bg-slate-50/70 w-full cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPkp}
                    onChange={(e) => setIsPkp(e.target.checked)}
                    className="mt-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-800">
                      Perusahaan Pengusaha Kena Pajak (PKP)
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Jika dimatikan (Non-PKP), baris Faktur Pajak / e-Faktur PPN otomatis disembunyikan dari Surat Serah Terima Invoice.
                    </div>
                  </div>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="text-[13px] font-semibold text-slate-900 flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-brand shrink-0" />
                Rekening Pembayaran Proforma Invoice (Opsional)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nama Bank &amp; Cabang</label>
                  <input
                    value={invoiceBankName}
                    onChange={(e) => setInvoiceBankName(e.target.value)}
                    placeholder="Contoh: Bank Mandiri KCP Bandung"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nomor Rekening</label>
                  <input
                    value={invoiceBankAccount}
                    onChange={(e) => setInvoiceBankAccount(e.target.value)}
                    placeholder="Contoh: 130-00-2481920-5"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-[13px] tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Atas Nama Rekening</label>
                  <input
                    value={invoiceBankHolder}
                    onChange={(e) => setInvoiceBankHolder(e.target.value)}
                    placeholder="Nama perusahaan / pemilik rekening"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 text-[13px]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                Perubahan langsung diterapkan ke Kop Surat BA UCC, Proforma Invoice, Serah Terima, dan Surat Kasbon.
              </span>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer shrink-0"
              >
                Simpan Profil &amp; Kop Surat
              </button>
            </div>
          </form>

          {/* ATURAN & PANDUAN ABSENSI FOTO KUSTOM (TAMPIL DI AKUN & LAYAR ABSEN KARYAWAN) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateSettings({
                attendanceRuleNote: attendanceRuleNote.trim() || undefined,
              });
            }}
            className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-semibold text-base text-slate-900 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-brand shrink-0" />
                  Aturan &amp; Panduan Absensi Foto (Custom)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Teks ini otomatis tampil di menu <strong>Profil / Pengaturan</strong> dan layar <strong>Absen Foto</strong> setiap karyawan sebagai pengingat spot foto &amp; verifikasi anti fake-GPS.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab("perusahaan")}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer shrink-0 self-start"
              >
                Atur khusus per lokasi &rarr;
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Instruksi / Aturan Absensi Foto (Berlaku Umum untuk Semua Karyawan)
              </label>
              <textarea
                rows={3}
                value={attendanceRuleNote}
                onChange={(e) => setAttendanceRuleNote(e.target.value)}
                placeholder="Contoh: Wajib foto selfie di depan Gedung A dengan latar papan nama/pos satpam terlihat jelas. Jika hujan/gerbang terkunci/ada kendala lapangan, tetap absen di area aman terdekat lalu tulis alasannya di kolom Catatan."
                className="w-full px-3 py-2 rounded-md border border-slate-300 text-[13px] leading-relaxed"
              />
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-500">Contoh cepat:</span>
                {[
                  "Wajib foto selfie di depan Gedung A dengan latar plang perusahaan terlihat jelas.",
                  "Wajib foto selfie menggunakan seragam & ID Card di area pos satpam / gerbang utama.",
                  "Foto di area kerja sesuai penempatan. Jika ada kendala (hujan/renovasi/pindah area), tulis alasannya di kolom Catatan.",
                ].map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => setAttendanceRuleNote(tpl)}
                    className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand hover:text-brand cursor-pointer text-left"
                  >
                    + Pakai template
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                Pengingat bersifat non-blokir: karyawan jujur yang terkendala tetap bisa absen &amp; menjelaskan di Catatan.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {attendanceRuleNote.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setAttendanceRuleNote("");
                      updateSettings({ attendanceRuleNote: undefined });
                    }}
                    className="px-3 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Kosongkan
                  </button>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  Simpan Aturan Absen
                </button>
              </div>
            </div>
          </form>

          {/* PINTASAN MODUL OPERASIONAL YANG SUDAH DIPISAH */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="font-semibold text-base text-slate-900">Pengaturan Operasional &amp; Penggajian Terpisah</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Untuk alur kerja yang lebih rapi, manajemen shift dipusatkan di modul Absensi dan struktur/komponen/periode gaji dipusatkan di modul Payroll.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => navigateTo({ page: "absensi", subTab: "shift" })}
                className="p-3.5 rounded-lg border border-slate-200 hover:border-brand text-left transition flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-brand shrink-0" />
                    Manajemen Shift &amp; Penugasan Lokasi
                  </div>
                  <div className="text-xs text-slate-500">
                    {data.shifts.length} master shift &middot; Roster mingguan &amp; shift aktif per perusahaan
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => navigateTo({ page: "payroll", subTab: "struktur" })}
                className="p-3.5 rounded-lg border border-slate-200 hover:border-brand text-left transition flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-brand shrink-0" />
                    Struktur, Komponen &amp; Periode Gaji
                  </div>
                  <div className="text-xs text-slate-500">
                    {(data.salaryStructures || []).length} struktur gaji &middot;{" "}
                    {(data.salaryComponents || []).length} komponen &middot;{" "}
                    {(data.payrollPeriods || []).length} periode
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PERUSAHAAN / MITRA, GEOFENCE GPS & BUILDER UCC */}
      {effectiveTab === "perusahaan" && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
            <div>
              <h2 className="font-semibold text-base tracking-tight text-slate-900">
                {outsourcingEnabled
                  ? `Daftar Perusahaan / Mitra, Geofence GPS & UCC (${data.locations.length})`
                  : `Daftar Lokasi Cabang / Pabrik & Geofence GPS (${data.locations.length})`}
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                Atur profil fisik lokasi, titik koordinat GPS, radius absen foto{outsourcingEnabled ? ", serta konfigurasi UCC Kustom untuk penagihan Mitra" : ""}.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewLocation}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> {outsourcingEnabled ? "Tambah Perusahaan / Mitra" : "Tambah Lokasi"}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {pgLocs.rows.map((l) => {
              const isActive = l.active !== false;
              const empCount = data.employees.filter((e) => e.lokasiId === l.id && e.status === "Aktif").length;
              const totalEmpCount = data.employees.filter((e) => e.lokasiId === l.id).length;
              const locShifts = getShiftsForLocation(data.shifts, l);
              const defRule = resolveLocationDefaultWorkRule(data.workRules, l);
              const locStructure = (data.salaryStructures || []).find(
                (st) => st.lokasiId === l.id && st.isDefaultForLocation
              );
              const isMitraUnit =
                outsourcingEnabled && (businessMode === "outsourcing" || (l.unitType || "mitra") === "mitra");
              const uccCfg = isMitraUnit ? resolveLocationUccConfig(l) : null;
              const activeCmpCount = uccCfg ? uccCfg.components.filter((c) => c.active).length : 0;

              return (
                <div
                  key={l.id}
                  className={`p-4 rounded-lg border transition flex flex-col justify-between gap-3.5 ${
                    isActive
                      ? "border-slate-200 hover:border-slate-300 bg-white"
                      : "border-slate-200 bg-slate-50/80 opacity-85"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="font-semibold text-[15px] text-slate-900 truncate">{l.nama}</div>
                          <span
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                              isActive
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-200/70 text-slate-600 border-slate-300"
                            }`}
                          >
                            {isActive ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 tabular mt-0.5">
                          {l.kode} &middot; {empCount} karyawan aktif
                          {totalEmpCount > empCount ? ` (${totalEmpCount} total)` : ""}
                          {outsourcingEnabled && (
                            <>
                              {" "}
                              &middot;{" "}
                              <span className={isMitraUnit ? "text-brand font-semibold" : "text-slate-600 font-medium"}>
                                {isMitraUnit ? "Mitra Outsourcing" : "Unit Internal"}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-semibold tabular text-slate-700 shrink-0">
                        Radius {l.radiusMeters}m
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{l.alamat || "-"}</span>
                    </div>

                    <div className="text-xs text-slate-500 tabular pt-2 border-t border-slate-100 space-y-1">
                      <div>
                        GPS: {l.lat.toFixed(5)}, {l.lng.toFixed(5)} &middot; {locShifts.length} shift aktif
                      </div>
                      <div>
                        Struktur Gaji: <strong className="text-slate-800">{fmtRp(locStructure?.dailyRate ?? l.rate12h)}/hr</strong> ({defRule.standardHours}j {defRule.wageMode === "block" ? "Blok" : "Per Jam"})
                      </div>
                      {isMitraUnit && uccCfg && (
                        <div className="text-brand">
                          Billing UCC: <strong>{fmtRp(uccCfg.billingDailyRate)}/hr</strong> &middot; {activeCmpCount} komp. &middot;{" "}
                          {uccCfg.managementFeeMode === "percent"
                            ? `Fee ${uccCfg.managementFeeValue}%`
                            : uccCfg.managementFeeMode === "flat_per_head"
                              ? `Fee ${fmtRp(uccCfg.managementFeeValue)}/org`
                              : "Tanpa Fee"}
                          {(uccCfg.customSlaClauses || []).filter((cl) => cl.active).length > 0 && (
                            <>
                              {" "}
                              &middot; {(uccCfg.customSlaClauses || []).filter((cl) => cl.active).length} SLA
                            </>
                          )}
                          {uccCfg.topDays ? ` · TOP ${uccCfg.topDays} hr` : ""}
                        </div>
                      )}
                      {l.attendanceRuleNote && (
                        <div className="mt-1.5 px-2.5 py-1.5 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-snug">
                          <strong className="font-semibold">Aturan Foto Lokasi:</strong> {l.attendanceRuleNote}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2.5 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => navigateTo({ page: "payroll", subTab: "struktur" })}
                        className="text-xs font-medium text-slate-600 hover:text-brand underline-offset-2 hover:underline cursor-pointer"
                      >
                        Struktur Gaji
                      </button>
                      <span className="text-slate-300">&middot;</span>
                      <button
                        type="button"
                        onClick={() => navigateTo({ page: "absensi", subTab: "shift" })}
                        className="text-xs font-medium text-slate-600 hover:text-brand underline-offset-2 hover:underline cursor-pointer"
                      >
                        Atur Shift
                      </button>
                    </div>
                    <div
                      className={`grid w-full sm:w-auto sm:flex items-center gap-1.5 ${
                        isMitraUnit ? "grid-cols-4" : "grid-cols-3"
                      }`}
                    >
                      {isMitraUnit && (
                        <button
                          type="button"
                          onClick={() => setUccLocId(l.id)}
                          title="UCC & SLA"
                          className="inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-md border border-brand/40 bg-brand/5 text-[11px] sm:text-xs font-semibold text-brand hover:bg-brand/10 cursor-pointer whitespace-nowrap min-w-0"
                        >
                          <Sliders className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            UCC<span className="hidden sm:inline"> &amp; SLA</span>
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditLocation(l)}
                        title="Edit GPS & Lokasi"
                        className="inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-[11px] sm:text-xs font-semibold text-slate-700 hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap min-w-0"
                      >
                        <Pencil className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          Edit<span className="hidden sm:inline"> GPS</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLocationActive(l.id)}
                        title={isActive ? "Nonaktifkan perusahaan ini" : "Aktifkan kembali perusahaan ini"}
                        className={`inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-md border text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap min-w-0 ${
                          isActive
                            ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        <Power className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {isActive ? (
                            <>
                              Nonaktif<span className="hidden sm:inline">kan</span>
                            </>
                          ) : (
                            "Aktifkan"
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteLocErr(null);
                          setDeleteLocTarget(l);
                        }}
                        title="Hapus perusahaan ini"
                        className="inline-flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-[11px] sm:text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer whitespace-nowrap min-w-0"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Hapus</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <Pager p={pgLocs.pager} />
        </div>
      )}

      {/* TAB: AKUN & STAFF INTERNAL */}
      {effectiveTab === "staff" && <StaffManagementPanel />}

      {/* TAB 3: AKSES PIC MITRA / KLIEN */}
      {effectiveTab === "mitra" && outsourcingEnabled && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
            <div>
              <h2 className="font-semibold text-base tracking-tight text-slate-900">
                Akun Login PIC Mitra / Klien ({(data.mitraAccounts || []).length})
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                Setiap akun PIC Mitra terisolasi pada satu perusahaan saja untuk verifikasi kehadiran, sanggahan, dan persetujuan UCC tanpa akses gaji atau koperasi internal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMitraErr(null);
                setMitraDrawerOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Tambah PIC Mitra
            </button>
          </div>

          {(data.mitraAccounts || []).length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              Belum ada akun PIC Mitra terdaftar.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {pgMitra.rows.map((acc) => {
                  const loc = data.locations.find((l) => l.id === acc.lokasiId);
                  return (
                    <div key={acc.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{acc.namaPic}</div>
                          <div className="text-xs text-slate-500">{acc.jabatan}</div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                            acc.active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                        >
                          {acc.active ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <div className="rounded-md bg-slate-50 border border-slate-100 p-2.5 text-xs space-y-1">
                        <div>
                          <span className="text-slate-500">Perusahaan:</span>{" "}
                          <strong className="text-slate-800">{loc?.nama || acc.lokasiId}</strong>
                        </div>
                        <div className="tabular">
                          <span className="text-slate-500">Username:</span>{" "}
                          <strong className="text-slate-900 font-mono">{acc.username}</strong>
                          {" · "}
                          <span className="text-slate-500">Sandi:</span>{" "}
                          <span className="font-mono text-slate-800">{acc.password}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => toggleMitraAccount(acc.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {acc.active ? (
                            <>
                              <UserX className="w-3.5 h-3.5 text-amber-700" /> Nonaktifkan
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3.5 h-3.5 text-emerald-700" /> Aktifkan
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMitraAccount(acc.id)}
                          aria-label={`Hapus ${acc.namaPic}`}
                          className="p-2 rounded-md border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop / Tablet Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4 font-semibold">Nama PIC &amp; Jabatan</th>
                      <th className="py-2.5 px-4 font-semibold">Perusahaan Mitra</th>
                      <th className="py-2.5 px-4 font-semibold">Username</th>
                      <th className="py-2.5 px-4 font-semibold">Kata Sandi</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pgMitra.rows.map((acc) => {
                      const loc = data.locations.find((l) => l.id === acc.lokasiId);
                      return (
                        <tr key={acc.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{acc.namaPic}</div>
                            <div className="text-[11px] text-slate-500">{acc.jabatan}</div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 font-medium">
                            {loc?.nama || acc.lokasiId}
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                            {acc.username}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600">{acc.password}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                                acc.active
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-500 border-slate-200"
                              }`}
                            >
                              {acc.active ? "Aktif" : "Nonaktif"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleMitraAccount(acc.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                {acc.active ? (
                                  <>
                                    <UserX className="w-3.5 h-3.5 text-amber-700" /> Nonaktifkan
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5 text-emerald-700" /> Aktifkan
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteMitraAccount(acc.id)}
                                aria-label={`Hapus ${acc.namaPic}`}
                                className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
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
            </div>
          )}
          <Pager p={pgMitra.pager} />

          <BottomSheet
            open={mitraDrawerOpen}
            onClose={() => setMitraDrawerOpen(false)}
            title="Tambah Akun PIC Mitra Baru"
            subtitle="Akun ini hanya memiliki akses pada satu perusahaan mitra yang dipilih."
          >
            <form
              id="mitra-add-form"
              onSubmit={(e) => {
                e.preventDefault();
                setMitraErr(null);
                const res = addMitraAccount({
                  namaPic: mitraNama,
                  jabatan: mitraJabatan || "PIC Operasional Mitra",
                  username: mitraUsername,
                  password: mitraPassword || "12345",
                  lokasiId: mitraLocId || mitraLocations[0]?.id || data.locations[0]?.id || "",
                  active: true,
                });
                if (!res.ok) {
                  setMitraErr(res.error || "Gagal menambah akun PIC Mitra.");
                  return;
                }
                setMitraNama("");
                setMitraJabatan("");
                setMitraUsername("");
                setMitraPassword("12345");
                setMitraDrawerOpen(false);
              }}
              className="space-y-3.5 text-sm"
            >
              {mitraErr && (
                <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs">
                  {mitraErr}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Perusahaan Mitra</label>
                <Select
                  value={mitraLocId}
                  onChange={(e) => setMitraLocId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white text-xs"
                >
                  {(mitraLocations.length > 0 ? mitraLocations : data.locations).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nama} ({l.kode})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nama PIC Mitra*</label>
                <input
                  required
                  value={mitraNama}
                  onChange={(e) => setMitraNama(e.target.value)}
                  placeholder="Contoh: Hendra Kusuma"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Jabatan PIC</label>
                <input
                  value={mitraJabatan}
                  onChange={(e) => setMitraJabatan(e.target.value)}
                  placeholder="HRGA / Operations Supervisor"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Username*</label>
                  <input
                    required
                    value={mitraUsername}
                    onChange={(e) => setMitraUsername(e.target.value.toLowerCase().replace(/\s+/g, ""))}
                    placeholder="mitra_royal"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kata Sandi*</label>
                  <input
                    required
                    value={mitraPassword}
                    onChange={(e) => setMitraPassword(e.target.value)}
                    placeholder="12345"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMitraDrawerOpen(false)}
                  className="px-4 py-2 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  Buat Akun PIC Mitra
                </button>
              </div>
            </form>
          </BottomSheet>
        </div>
      )}

      {/* TAB 4: KOPERASI & MASTER BANK */}
      {effectiveTab === "koperasi" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              updateSettings({
                koperasiOpenDay: Math.min(28, Math.max(1, Number(openDay) || 5)),
                koperasiCloseDay: Math.min(31, Math.max(1, Number(closeDay) || 25)),
                limitPercent: Math.min(90, Math.max(5, Number(limitPercent) || 60)),
                limitBasis,
                maxLoanNominal: Math.max(0, Number(maxLoanNominal) || 0),
                loanInterestPercent: Math.min(30, Math.max(0, Number(loanInterestPercent.replace(",", ".")) || 0)),
                maxLoanTenorMonths: Math.min(6, Math.max(1, Math.round(Number(maxLoanTenorMonths) || 1))),
                flatAdminFee: Math.max(0, Number(flatAdminFee) || 0),
                overrideMode: String(fd.get("overrideMode")) as "auto" | "force_open" | "force_closed",
                weekdaysOnly: fd.get("weekdaysOnly") === "on",
              });
            }}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5 text-sm"
          >
            <div>
              <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-brand shrink-0" />
                Jadwal Operasional &amp; Aturan Kasbon
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5">Berlaku langsung secara real-time di Portal Karyawan dan Payroll.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Tgl Buka (1–28)</label>
                <NumericInput value={openDay} onValueChange={setOpenDay} maxLength={2} required className="w-full px-3 py-2 rounded-md border border-slate-300" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Tgl Tutup (1–31)</label>
                <NumericInput value={closeDay} onValueChange={setCloseDay} maxLength={2} required className="w-full px-3 py-2 rounded-md border border-slate-300" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Batas Maksimum (%)</label>
                <NumericInput value={limitPercent} onValueChange={setLimitPercent} maxLength={2} required className="w-full px-3 py-2 rounded-md border border-slate-300" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Basis Perhitungan Limit</label>
                <Select
                  value={limitBasis}
                  onChange={(e) => setLimitBasis(e.target.value as "gross" | "net_before_kasbon")}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                >
                  <option value="gross">Gaji Kotor Berjalan</option>
                  <option value="net_before_kasbon">Gaji Bersih Sementara</option>
                </Select>
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Plafon Maks Nominal (Opsional)</label>
                <NumericInput value={maxLoanNominal} onValueChange={setMaxLoanNominal} maxLength={8} formatThousands prefix="Rp" placeholder="0 = tanpa batas" className="w-full px-3 py-2 rounded-md border border-slate-300" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Bunga / Jasa Koperasi (% Flat)</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step="0.1"
                  value={loanInterestPercent}
                  onChange={(e) => setLoanInterestPercent(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Admin Flat (Potong di Awal)</label>
                <NumericInput value={flatAdminFee} onValueChange={setFlatAdminFee} maxLength={7} formatThousands prefix="Rp" required className="w-full px-3 py-2 rounded-md border border-slate-300" />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Maks. Tenor Cicilan (1–6 Bln)</label>
                <Select
                  value={maxLoanTenorMonths}
                  onChange={(e) => setMaxLoanTenorMonths(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                >
                  {[1, 2, 3, 4, 5, 6].map((m) => (
                    <option key={m} value={String(m)}>
                      {m === 1 ? "1 Bulan (Lunas Langsung)" : `Hingga ${m} Bulan (Cicilan)`}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="col-span-2">
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Override Darurat</label>
                <Select name="overrideMode" defaultValue={s.overrideMode} className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                  <option value="auto">Otomatis Sesuai Jadwal</option>
                  <option value="force_open">Paksa Buka Sekarang</option>
                  <option value="force_closed">Paksa Tutup Sementara</option>
                </Select>
              </div>
            </div>
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              Rumus aktif: Karyawan bisa kasbon maksimal{" "}
              <strong className="text-slate-900">{limitPercent || 0}%</strong> dari{" "}
              <strong className="text-slate-900">
                {limitBasis === "net_before_kasbon" ? "Gaji Bersih Sementara (setelah potongan wajib)" : "Gaji Kotor Berjalan"}
              </strong>
              {Number(maxLoanNominal) > 0 ? <> (plafon maks <strong className="text-slate-900">Rp {Number(maxLoanNominal).toLocaleString("id-ID")}</strong>)</> : null}
              {" "}dengan pilihan tenor <strong className="text-slate-900">1–{maxLoanTenorMonths} bulan</strong>.
              Admin dipotong saat transfer, sedangkan <strong className="text-slate-900">Pokok + Bunga ({loanInterestPercent || 0}%)</strong> dipotong otomatis di Payroll.
            </div>
            <label className="flex items-center gap-2 text-[13px] text-slate-700 cursor-pointer">
              <input type="checkbox" name="weekdaysOnly" defaultChecked={s.weekdaysOnly} />
              <span>Tutup Sabtu &amp; Minggu</span>
            </label>
            <button type="submit" className="w-full sm:w-auto px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer">
              Simpan Pengaturan
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5 text-sm flex flex-col justify-between">
            <div className="space-y-3.5">
              <div>
                <h2 className="font-semibold text-base tracking-tight text-slate-900">Master Bank Aktif ({data.banks.length})</h2>
                <p className="text-[13px] text-slate-500 mt-0.5">Sinkron otomatis di profil karyawan, filter kasbon, dan export bank.</p>
              </div>
              <div className="text-[13px] text-slate-700 leading-relaxed">
                {data.banks.join(" · ")}
              </div>
              {bankErr && <div className="text-[13px] text-red-700">{bankErr}</div>}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setBankErr(null);
                  const res = addBank(bankInput);
                  if (!res.ok) setBankErr(res.error || "Gagal");
                  else setBankInput("");
                }}
                className="flex gap-2"
              >
                <input value={bankInput} onChange={(e) => setBankInput(e.target.value)} required placeholder="Tambah bank (misal: BSI)" className="flex-1 px-3 py-2 rounded-md border border-slate-300" />
                <button type="submit" className="px-4 py-2 rounded-md border border-slate-300 text-[13px] font-medium hover:bg-slate-50 cursor-pointer shrink-0">Tambah</button>
              </form>
            </div>

            <div className="pt-3.5 border-t border-slate-100 space-y-2.5">
              <div className="font-semibold text-[13px] text-slate-900">Kebijakan Cuti Tahunan &amp; PPh 21 TER</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kuota Cuti Default (Hari/Thn)</label>
                  <div className="flex gap-1.5">
                    <NumericInput
                      value={defaultAnnualLeaveQuota}
                      onValueChange={setDefaultAnnualLeaveQuota}
                      maxLength={2}
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          defaultAnnualLeaveQuota: Math.min(60, Math.max(0, Number(defaultAnnualLeaveQuota) || 12)),
                        })
                      }
                      className="px-3 py-1.5 rounded-md border border-slate-300 text-xs font-medium hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      Simpan
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">PPh 21 TER (PMK 168/2023)</label>
                  <button
                    type="button"
                    onClick={() => navigateTo({ page: "payroll", subTab: "pph21" })}
                    className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 hover:border-brand hover:text-brand text-xs font-semibold text-slate-800 cursor-pointer text-left flex items-center justify-between"
                  >
                    <span>{s.pph21Enabled ? "Aktif — Atur PPh 21 & THR" : "Nonaktif — Buka PPh 21 & THR"}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-[13px] text-slate-500">Kosongkan seluruh data transaksi &amp; master ke kondisi awal bersih:</span>
              <button onClick={resetDemoData} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 text-[13px] font-medium hover:bg-slate-50 cursor-pointer shrink-0">
                <RefreshCw className="w-3.5 h-3.5" /> Reset Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: BACKUP ZIP, LAPORAN LENGKAP EXCEL & RESTORE MANUAL */}
      {effectiveTab === "backup" && (
        <div className="space-y-4 text-sm">
          {/* Card 1: Backup ZIP & Laporan Lengkap Multi-Sheet */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
                  <Archive className="w-4 h-4 text-brand shrink-0" />
                  Backup Data (ZIP) &amp; Laporan Lengkap Excel
                </h2>
                <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                  Unduh seluruh basis data aplikasi dalam satu file ZIP terverifikasi untuk arsip lokal maupun pemulihan manual, atau unduh Laporan Lengkap Excel multi-sheet berumus aktif.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600 tabular shrink-0">
                Periode {fmtMonthId(CURRENT_PERIOD)}
              </span>
            </div>

            {s.lastBackupAt ? (
              <div className="p-3 rounded-md bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Backup terakhir: <strong>{s.lastBackupAt}</strong>
                    {s.lastBackupFile ? ` (${s.lastBackupFile})` : ""}
                  </span>
                </div>
                <span className="text-emerald-700 font-medium">Tercatat di Audit Log</span>
              </div>
            ) : (
              <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Belum pernah mencadangkan data di perangkat ini. Disarankan mengunduh Backup ZIP secara berkala atau sebelum mengunci periode payroll bulanan.
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular">
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Karyawan</div>
                <div className="text-lg font-bold text-slate-900 mt-0.5">{data.employees.length}</div>
                <div className="text-[11px] text-slate-500">{data.locations.length} lokasi / unit</div>
              </div>
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Absensi</div>
                <div className="text-lg font-bold text-slate-900 mt-0.5">{data.attendance.length}</div>
                <div className="text-[11px] text-slate-500">{(data.leaveRequests || []).length} izin/lembur</div>
              </div>
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Kasbon &amp; Potongan</div>
                <div className="text-lg font-bold text-slate-900 mt-0.5">{data.loans.length}</div>
                <div className="text-[11px] text-slate-500">{data.deductions.length} baris potongan</div>
              </div>
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">UCC &amp; Invoice</div>
                <div className="text-lg font-bold text-slate-900 mt-0.5">{(data.uccRecords || []).length}</div>
                <div className="text-[11px] text-slate-500">{data.auditLogs.length} log audit</div>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 bg-slate-50/60 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExcelInZip}
                onChange={(e) => setIncludeExcelInZip(e.target.checked)}
                className="mt-0.5 accent-brand cursor-pointer"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">Sertakan Laporan Lengkap Excel Multi-Sheet (.xlsx)</strong> di dalam paket ZIP. File Excel berisi rumus aktif lintas sheet (Ringkasan, Master Karyawan, Absensi, Kasbon, Potongan, Payroll, Rekap UCC, dan Invoice per Mitra) sehingga arsip tetap bisa dibaca langsung tanpa membuka aplikasi.
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => handleDownloadBackupZip()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover disabled:opacity-55 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {backupBusy ? "Menyiapkan Paket ZIP..." : "Unduh Backup ZIP (.zip)"}
              </button>
              <button
                type="button"
                disabled={excelBusy}
                onClick={handleDownloadFullExcel}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-slate-300 bg-white text-slate-800 text-[13px] font-semibold hover:border-brand hover:text-brand disabled:opacity-55 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                {excelBusy ? "Menyusun Excel Multi-Sheet..." : "Unduh Laporan Lengkap Excel (.xlsx)"}
              </button>
            </div>

            <div className="text-xs text-slate-500 leading-relaxed pt-1 border-t border-slate-100">
              Isi paket ZIP: <span className="font-mono text-slate-700">data.json</span> (seluruh data sistem untuk restore),{" "}
              <span className="font-mono text-slate-700">meta.json</span> (identitas backup &amp; checksum integritas),{" "}
              <span className="font-mono text-slate-700">arsip-excel/Laporan_Lengkap_*.xlsx</span> (opsional), dan{" "}
              <span className="font-mono text-slate-700">README.txt</span>. Seluruh NIK, No. KK, dan Rekening dikunci sebagai teks agar tidak berubah menjadi notasi eksponensial di Excel.
            </div>
          </div>

          {/* Card 2: Restore Manual dari File Backup ZIP */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-brand shrink-0" />
                Restore Manual dari File Backup ZIP
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                Unggah file <span className="font-mono text-slate-700">.zip</span> hasil backup aplikasi untuk memeriksa isinya terlebih dahulu sebelum menimpa data saat ini. Sesi login Anda tetap terjaga.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 bg-white text-[13px] font-semibold text-slate-800 hover:border-brand hover:text-brand cursor-pointer">
                <Upload className="w-4 h-4" />
                {restoreInspecting ? "Memeriksa File ZIP..." : "Pilih File Backup (.zip)"}
                <input
                  type="file"
                  accept=".zip,application/zip"
                  onChange={handleInspectRestoreFile}
                  disabled={restoreInspecting}
                  className="hidden"
                />
              </label>
              {restoreFileName && (
                <span className="text-xs text-slate-600 font-mono truncate max-w-full">
                  File terpilih: {restoreFileName}
                </span>
              )}
              {restoreResult && (
                <button
                  type="button"
                  onClick={() => {
                    setRestoreResult(null);
                    setRestoreFileName("");
                    setRestoreConfirmText("");
                    setRestoreErr(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  Batalkan pilihan
                </button>
              )}
            </div>

            {restoreErr && (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{restoreErr}</span>
              </div>
            )}

            {restoreResult?.ok && restoreResult.state && restoreResult.meta && (
              <div className="space-y-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Pratinjau Isi File Backup — {restoreResult.meta.companyName}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Dibuat: <strong>{restoreResult.meta.exportedAt}</strong> oleh{" "}
                      <strong>{restoreResult.meta.exportedBy}</strong> &middot; Ukuran{" "}
                      <strong>{formatBytes(restoreResult.fileSizeBytes)}</strong>
                      {restoreResult.hasExcelArchive ? " · Menyertakan Arsip Excel" : ""}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${
                      restoreResult.checksumValid === true
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : restoreResult.checksumValid === undefined
                          ? "bg-slate-100 border-slate-300 text-slate-700"
                          : "bg-amber-50 border-amber-300 text-amber-800"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {restoreResult.checksumValid === true
                      ? "Checksum Terverifikasi"
                      : restoreResult.checksumValid === undefined
                        ? "Tanpa Checksum"
                        : "Checksum Berbeda (Hati-hati)"}
                  </span>
                </div>

                {/* Perbandingan Jumlah Data */}
                <div className="overflow-x-auto bg-white rounded-md border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs tabular">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-600">
                        <th className="py-2 px-3">Entitas Data</th>
                        <th className="py-2 px-3 text-right">Data Saat Ini</th>
                        <th className="py-2 px-3 text-right">Di File Backup ZIP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[
                        { label: "Lokasi / Mitra", cur: data.locations.length, next: restoreResult.meta.counts.locations },
                        { label: "Karyawan", cur: data.employees.length, next: restoreResult.meta.counts.employees },
                        { label: "Catatan Absensi", cur: data.attendance.length, next: restoreResult.meta.counts.attendance },
                        { label: "Pengajuan Kasbon", cur: data.loans.length, next: restoreResult.meta.counts.loans },
                        { label: "Potongan Gaji", cur: data.deductions.length, next: restoreResult.meta.counts.deductions },
                        { label: "Izin / Cuti / Lembur", cur: (data.leaveRequests || []).length, next: restoreResult.meta.counts.leaveRequests },
                        { label: "Dokumen UCC & Invoice", cur: (data.uccRecords || []).length, next: restoreResult.meta.counts.uccRecords },
                      ].map((row) => (
                        <tr key={row.label}>
                          <td className="py-2 px-3 font-medium text-slate-700">{row.label}</td>
                          <td className="py-2 px-3 text-right text-slate-600">{row.cur}</td>
                          <td className="py-2 px-3 text-right font-semibold text-slate-900">{row.next}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pengaman sebelum menimpa */}
                <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Perhatian:</strong> Proses Restore akan menimpa seluruh data operasional di browser ini dengan isi file backup. Disarankan mengunduh backup kondisi saat ini terlebih dahulu sebagai pengaman.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => handleDownloadBackupZip(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-300 bg-white text-amber-900 font-semibold hover:bg-amber-100/60 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Backup Pengaman Kondisi Saat Ini Dulu
                  </button>
                </div>

                {/* Konfirmasi eksplisit RESTORE */}
                <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 pt-1">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Ketik <span className="font-mono font-bold text-red-700">RESTORE</span> untuk mengaktifkan pemulihan:
                    </label>
                    <input
                      value={restoreConfirmText}
                      onChange={(e) => setRestoreConfirmText(e.target.value)}
                      placeholder="Ketik RESTORE"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-mono uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={restoreConfirmText.trim().toUpperCase() !== "RESTORE"}
                    onClick={handleConfirmRestore}
                    className="px-4 py-2 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    Pulihkan Data Sekarang
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL PROFIL PERUSAHAAN & GEOFENCE GPS (Fokus & Ramping) */}
      {locModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setLocModal(null)}
        >
          <form
            onSubmit={handleSaveLocation}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden text-sm"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-semibold text-base text-slate-900 truncate">
                  {locModal.id ? `Edit Profil & GPS — ${locModal.nama}` : "Tambah Perusahaan / Lokasi Baru"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shift &amp; Struktur Gaji default otomatis disiapkan dan bisa diatur di modul Absensi &amp; Payroll.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLocModal(null)}
                aria-label="Tutup"
                className="p-2 -m-1 rounded-md border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4">
              {locErr && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{locErr}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Perusahaan / Lokasi*</label>
                  <input
                    required
                    value={locModal.nama}
                    onChange={(e) => setLocModal({ ...locModal, nama: e.target.value })}
                    placeholder="Contoh: PABRIK TEKSTIL RANCAMANYAR"
                    className="w-full px-3 py-2 rounded-md border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Kode Lokasi*</label>
                  <input
                    required
                    value={locModal.kode}
                    onChange={(e) => setLocModal({ ...locModal, kode: e.target.value.toUpperCase() })}
                    placeholder="TX-RCM"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Alamat Lengkap*</label>
                <input
                  required
                  value={locModal.alamat}
                  onChange={(e) => setLocModal({ ...locModal, alamat: e.target.value })}
                  placeholder="Jl. Industri No. 12, Kab. Bandung"
                  className="w-full px-3 py-2 rounded-md border border-slate-300"
                />
              </div>

              {businessMode === "hybrid" && (
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                    Tipe Perusahaan (Mode Hybrid)
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { id: "mitra" as LocationUnitType, label: "Mitra Outsourcing", desc: "Aktifkan UCC, PIC Mitra & Invoice" },
                      { id: "internal" as LocationUnitType, label: "Unit Internal", desc: "Cabang / kantor internal tanpa billing" },
                    ].map((t) => {
                      const active = locModal.unitType === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setLocModal({ ...locModal, unitType: t.id })}
                          className={`p-2.5 rounded-md border text-left cursor-pointer transition ${
                            active
                              ? "border-brand bg-brand/5 ring-1 ring-brand/20"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className={`text-xs font-semibold ${active ? "text-brand" : "text-slate-800"}`}>{t.label}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{t.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-slate-900 inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-brand" /> Titik Koordinat &amp; Radius Geofence
                  </div>
                  <button
                    type="button"
                    disabled={gpsLoading}
                    onClick={detectCurrentGps}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs text-slate-800 font-medium hover:border-brand hover:text-brand cursor-pointer disabled:opacity-50"
                  >
                    <Crosshair className={`w-3.5 h-3.5 ${gpsLoading ? "animate-spin" : ""}`} />
                    {gpsLoading ? "Mendeteksi GPS..." : "Ambil GPS Perangkat"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Latitude*</label>
                    <input
                      required
                      type="text"
                      value={locModal.lat}
                      onChange={(e) => setLocModal({ ...locModal, lat: e.target.value })}
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white tabular text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Longitude*</label>
                    <input
                      required
                      type="text"
                      value={locModal.lng}
                      onChange={(e) => setLocModal({ ...locModal, lng: e.target.value })}
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white tabular text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Radius Absensi Foto (Meter)*</label>
                  <NumericInput
                    value={locModal.radiusMeters}
                    onValueChange={(v) => setLocModal({ ...locModal, radiusMeters: v })}
                    maxLength={4}
                    placeholder="150"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white tabular text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Aturan Foto Absensi Khusus Lokasi Ini (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={locModal.attendanceRuleNote}
                  onChange={(e) => setLocModal({ ...locModal, attendanceRuleNote: e.target.value })}
                  placeholder="Misal: Wajib foto di depan Gedung A / Pos Satpam Utara. Kosongkan jika mengikuti aturan umum."
                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-xs leading-relaxed"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Akan muncul otomatis sebagai pengingat di Profil &amp; layar Absen Foto karyawan yang ditempatkan di lokasi ini.
                </p>
              </div>

              {locModal.id && (
                <label className="flex items-center gap-2.5 pt-2 border-t border-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={locModal.active}
                    onChange={(e) => setLocModal({ ...locModal, active: e.target.checked })}
                    className="w-4 h-4 accent-brand rounded"
                  />
                  <span className="text-[13px] font-medium text-slate-800">
                    Perusahaan / lokasi aktif (dapat dipilih untuk pendaftaran &amp; operasional)
                  </span>
                </label>
              )}
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLocModal(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 bg-white text-[13px] text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
              >
                {locModal.id ? "Simpan Perubahan" : "Tambah Perusahaan"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL BUILDER UCC KUSTOM */}
      {uccTargetLoc && (
        <UccBuilderModal
          location={uccTargetLoc}
          onClose={() => setUccLocId(null)}
          onSave={saveLocationUccConfig}
        />
      )}

      {/* MODAL KONFIRMASI HAPUS PERUSAHAAN / LOKASI */}
      {deleteLocTarget && (() => {
        const linkedEmps = data.employees.filter((e) => e.lokasiId === deleteLocTarget.id);
        const linkedMitra = (data.mitraAccounts || []).filter((m) => m.lokasiId === deleteLocTarget.id);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setDeleteLocTarget(null);
                setDeleteLocErr(null);
              }
            }}
          >
            <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-red-700 font-semibold text-[15px]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Hapus Perusahaan / Lokasi?
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteLocTarget(null);
                    setDeleteLocErr(null);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-3 text-[13px] text-slate-700">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-900">{deleteLocTarget.nama}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Kode: {deleteLocTarget.kode} &middot; {linkedEmps.length} karyawan terdaftar &middot;{" "}
                    {linkedMitra.length} akun PIC Mitra
                  </div>
                </div>

                {linkedEmps.length > 0 ? (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                    Perusahaan ini masih memiliki <strong>{linkedEmps.length} karyawan</strong> terdaftar sehingga tidak dapat dihapus permanen. Pindahkan/hapus karyawan terlebih dahulu, atau klik <strong>Nonaktifkan Saja</strong> agar seluruh riwayat absensi &amp; payroll tetap aman.
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Tindakan ini akan menghapus perusahaan beserta akun PIC Mitra &amp; struktur gaji default yang terhubung secara permanen. Jika hanya ingin menghentikan kontrak sementara sambil menjaga riwayat, pilih <strong>Nonaktifkan</strong>.
                  </p>
                )}

                {deleteLocErr && (
                  <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                    {deleteLocErr}
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeleteLocTarget(null);
                    setDeleteLocErr(null);
                  }}
                  className="px-3.5 py-2 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                {deleteLocTarget.active !== false && (
                  <button
                    type="button"
                    onClick={() => {
                      toggleLocationActive(deleteLocTarget.id);
                      setDeleteLocTarget(null);
                      setDeleteLocErr(null);
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5" /> Nonaktifkan Saja
                  </button>
                )}
                {linkedEmps.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = deleteLocation(deleteLocTarget.id);
                      if (!res.ok) {
                        setDeleteLocErr(res.error || "Gagal menghapus perusahaan.");
                        return;
                      }
                      setDeleteLocTarget(null);
                      setDeleteLocErr(null);
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus Permanen
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export function AuditLogView() {
  const { data } = useApp();
  const [modul, setModul] = useState("");
  const [query, setQuery] = useState("");

  const moduleOptions = Array.from(
    new Set([
      "Karyawan",
      "Absensi",
      "Manajemen Shift",
      "Koperasi",
      "Potongan",
      "Payroll",
      "Struktur Gaji",
      "UCC & Billing",
      "Keuangan",
      "Akses Mitra",
      "Pengaturan",
      ...data.auditLogs.map((l) => l.modul).filter(Boolean),
    ])
  );

  const q = query.trim().toLowerCase();
  const logs = data.auditLogs.filter((l) => {
    if (modul && l.modul !== modul) return false;
    if (q) {
      const hay = `${l.modul} ${l.aksi} ${l.target} ${l.detail} ${l.actor} ${l.role} ${l.time}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const pgLogs = usePaged(logs, 10);

  return (
    <div className="space-y-3.5 text-sm">
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3 text-[13px]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari aksi, target, atau pelaku..."
                className="w-full pl-9 pr-8 py-2 rounded-md border border-slate-300 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <Select
              value={modul}
              onChange={(e) => setModul(e.target.value)}
              className="w-full sm:w-56 px-3 py-2 rounded-md border border-slate-300 bg-white"
            >
              <option value="">Semua Modul ({data.auditLogs.length})</option>
              {moduleOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </div>
          <span className="text-xs text-slate-500 shrink-0">Log permanen (read-only)</span>
        </div>

        {pgLogs.pager.total > 0 && (
          <div className="pt-2.5 border-t border-slate-100">
            <Pager p={pgLogs.pager} compact />
          </div>
        )}
      </div>

      {pgLogs.rows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-1.5">
          <div className="font-semibold text-slate-700 text-sm">
            {data.auditLogs.length === 0 ? "Belum ada catatan audit." : "Tidak ada log yang cocok dengan filter."}
          </div>
          {(modul || query) && (
            <button
              type="button"
              onClick={() => {
                setModul("");
                setQuery("");
              }}
              className="text-xs font-semibold text-brand hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            {pgLogs.rows.map((l) => (
              <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-brand uppercase tracking-wide">{l.modul}</span>
                  <span className="text-slate-500 tabular">{l.time}</span>
                </div>
                <div className="font-semibold text-[15px] text-slate-900">
                  {l.aksi} &bull; {l.target}
                </div>
                <div className="text-[13px] text-slate-600 leading-relaxed">{l.detail}</div>
                <div className="text-xs text-slate-500 pt-1.5 border-t border-slate-100">
                  {l.actor} ({l.role})
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
            <Pager p={pgLogs.pager} />
          </div>
        </>
      )}
    </div>
  );
}

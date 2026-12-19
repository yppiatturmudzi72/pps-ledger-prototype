"use client";

import Select from "./Select";
import React, { useState } from "react";
import {
  RefreshCw,
  MapPin,
  Plus,
  Pencil,
  Crosshair,
  X,
  Clock,
  Radio,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Layers,
  CalendarClock,
  ShieldCheck,
  Building2,
  Sliders,
  UserCheck,
  UserX,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { fmtRp } from "@/lib/seed";
import type {
  BusinessMode,
  LatePenaltyMode,
  LocationItem,
  LocationUnitType,
  ShiftDefinition,
  WageMode,
  WorkRule,
} from "@/lib/types";
import {
  formatLatePenaltySummary,
  getShiftsForLocation,
  resolveEmployeeWorkRule,
  resolveLocationDefaultWorkRule,
} from "@/lib/workRules";
import { resolveLocationUccConfig } from "@/lib/ucc";
import { NumericInput } from "./NumericInput";
import { UccBuilderModal } from "./UccBuilderModal";

interface LocationFormState {
  id: string | null; // null = new factory
  nama: string;
  kode: string;
  alamat: string;
  lat: string;
  lng: string;
  radiusMeters: string;
  rate12h: string;
  shiftIds: string[];
  defaultWorkRuleId: string;
  resetEmployeeOverrides: boolean;
  graceMinutes: string;
  latePenaltyMode: LatePenaltyMode;
  latePenaltyPerMinute: string;
  latePenaltyBlockMinutes: string;
  latePenaltyPerBlock: string;
  earlyOutPenaltyEnabled: boolean;
  unitType: LocationUnitType;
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
  rate12h: "100000",
  shiftIds: ["shf-pagi-8", "shf-siang-8", "shf-malam-8"],
  defaultWorkRuleId: "wr-8h-block",
  resetEmployeeOverrides: false,
  graceMinutes: "10",
  latePenaltyMode: "per_minute",
  latePenaltyPerMinute: "500",
  latePenaltyBlockMinutes: "30",
  latePenaltyPerBlock: "15000",
  earlyOutPenaltyEnabled: false,
  unitType: "mitra",
  active: true,
};

interface ShiftFormState {
  id: string | null;
  kode: string;
  nama: string;
  jamMasuk: string;
  jamPulang: string;
  standardHours: string;
  crossDay: boolean;
  active: boolean;
}

const EMPTY_SHIFT_FORM: ShiftFormState = {
  id: null,
  kode: "",
  nama: "",
  jamMasuk: "08:00",
  jamPulang: "16:00",
  standardHours: "8",
  crossDay: false,
  active: true,
};

interface WorkRuleFormState {
  id: string | null;
  nama: string;
  standardHours: string;
  useCustomDailyRate: boolean;
  dailyRate: string;
  wageMode: WageMode;
  halfDayMinHours: string;
  fullDayMinHours: string;
  overtimeEnabled: boolean;
  overtimeHourlyRate: string;
  graceMinutes: string;
  latePenaltyMode: LatePenaltyMode;
  latePenaltyPerMinute: string;
  latePenaltyBlockMinutes: string;
  latePenaltyPerBlock: string;
  earlyOutPenaltyEnabled: boolean;
  active: boolean;
}

const EMPTY_RULE_FORM: WorkRuleFormState = {
  id: null,
  nama: "",
  standardHours: "8",
  useCustomDailyRate: false,
  dailyRate: "100000",
  wageMode: "block",
  halfDayMinHours: "4",
  fullDayMinHours: "8",
  overtimeEnabled: true,
  overtimeHourlyRate: "18000",
  graceMinutes: "15",
  latePenaltyMode: "per_block",
  latePenaltyPerMinute: "1000",
  latePenaltyBlockMinutes: "30",
  latePenaltyPerBlock: "15000",
  earlyOutPenaltyEnabled: false,
  active: true,
};

export function SettingsView() {
  const {
    data,
    updateSettings,
    addBank,
    updateLocation,
    addLocation,
    saveShift,
    deleteShift,
    saveWorkRule,
    deleteWorkRule,
    saveLocationUccConfig,
    addMitraAccount,
    toggleMitraAccount,
    deleteMitraAccount,
    resetDemoData,
    showToast,
  } = useApp();
  const s = data.settings;
  const businessMode: BusinessMode = s.businessMode || "hybrid";
  const outsourcingEnabled = businessMode !== "direct";
  const mitraLocations = data.locations.filter(
    (l) => businessMode === "outsourcing" || (l.unitType || "mitra") === "mitra"
  );

  const [bankInput, setBankInput] = useState("");
  const [bankErr, setBankErr] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState(String(s.koperasiOpenDay));
  const [closeDay, setCloseDay] = useState(String(s.koperasiCloseDay));
  const [limitPercent, setLimitPercent] = useState(String(s.limitPercent));
  const [flatAdminFee, setFlatAdminFee] = useState(String(s.flatAdminFee));

  // UCC Builder Modal State
  const [uccLocId, setUccLocId] = useState<string | null>(null);
  const uccTargetLoc = uccLocId ? data.locations.find((l) => l.id === uccLocId) || null : null;

  // PIC Mitra Account Form State
  const [mitraNama, setMitraNama] = useState("");
  const [mitraJabatan, setMitraJabatan] = useState("");
  const [mitraUsername, setMitraUsername] = useState("");
  const [mitraPassword, setMitraPassword] = useState("12345");
  const [mitraLocId, setMitraLocId] = useState(() => mitraLocations[0]?.id || data.locations[0]?.id || "");
  const [mitraErr, setMitraErr] = useState<string | null>(null);

  // Factory Location & Geofence Modal State
  const [locModal, setLocModal] = useState<LocationFormState | null>(null);
  const [locErr, setLocErr] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [showQuickShift, setShowQuickShift] = useState(false);
  const [quickShift, setQuickShift] = useState({
    nama: "",
    kode: "",
    jamMasuk: "07:00",
    jamPulang: "15:00",
    standardHours: "8",
    crossDay: false,
  });

  // Shift Modal State
  const [shiftModal, setShiftModal] = useState<ShiftFormState | null>(null);
  const [shiftErr, setShiftErr] = useState<string | null>(null);

  // WorkRule Modal State
  const [ruleModal, setRuleModal] = useState<WorkRuleFormState | null>(null);
  const [ruleErr, setRuleErr] = useState<string | null>(null);

  const openEditLocation = (l: LocationItem) => {
    setLocErr(null);
    setShowQuickShift(false);
    const activeShifts = getShiftsForLocation(data.shifts, l);
    const defRule = resolveLocationDefaultWorkRule(data.workRules, l);
    setLocModal({
      id: l.id,
      nama: l.nama,
      kode: l.kode,
      alamat: l.alamat || "",
      lat: String(l.lat),
      lng: String(l.lng),
      radiusMeters: String(l.radiusMeters || 150),
      rate12h: String(l.rate12h),
      shiftIds: activeShifts.map((sh) => sh.id),
      defaultWorkRuleId: defRule.id,
      resetEmployeeOverrides: false,
      graceMinutes: String(l.graceMinutes ?? 10),
      latePenaltyMode: l.latePenaltyMode ?? "per_minute",
      latePenaltyPerMinute: String(l.latePenaltyPerMinute ?? 500),
      latePenaltyBlockMinutes: String(l.latePenaltyBlockMinutes ?? 30),
      latePenaltyPerBlock: String(l.latePenaltyPerBlock ?? 15000),
      earlyOutPenaltyEnabled: Boolean(l.earlyOutPenaltyEnabled),
      unitType: l.unitType || "mitra",
      active: l.active,
    });
  };

  const openNewLocation = () => {
    setLocErr(null);
    setShowQuickShift(false);
    setLocModal({
      ...EMPTY_LOC_FORM,
      shiftIds: data.shifts.map((sh) => sh.id),
      defaultWorkRuleId: data.workRules[0]?.id || "wr-8h-block",
      resetEmployeeOverrides: false,
      unitType: businessMode === "direct" ? "internal" : "mitra",
    });
  };

  const toggleLocShift = (shiftId: string) => {
    setLocModal((prev) => {
      if (!prev) return prev;
      const exists = prev.shiftIds.includes(shiftId);
      const next = exists
        ? prev.shiftIds.filter((id) => id !== shiftId)
        : [...prev.shiftIds, shiftId];
      return { ...prev, shiftIds: next };
    });
  };

  const handleAddQuickShift = () => {
    setLocErr(null);
    const res = saveShift({
      nama: quickShift.nama,
      kode: quickShift.kode,
      jamMasuk: quickShift.jamMasuk || "08:00",
      jamPulang: quickShift.jamPulang || "16:00",
      standardHours: Math.max(1, Math.min(24, Number(quickShift.standardHours) || 8)),
      crossDay: quickShift.crossDay,
      active: true,
    });
    if (!res.ok) {
      setLocErr(res.error || "Gagal menambah shift baru.");
      return;
    }
    if (res.shiftId) {
      setLocModal((prev) =>
        prev
          ? { ...prev, shiftIds: Array.from(new Set([...prev.shiftIds, res.shiftId!])) }
          : prev
      );
    }
    setQuickShift({
      nama: "",
      kode: "",
      jamMasuk: "07:00",
      jamPulang: "15:00",
      standardHours: "8",
      crossDay: false,
    });
    setShowQuickShift(false);
  };

  const openNewShift = () => {
    setShiftErr(null);
    setShiftModal({ ...EMPTY_SHIFT_FORM });
  };

  const openEditShift = (sh: ShiftDefinition) => {
    setShiftErr(null);
    setShiftModal({
      id: sh.id,
      kode: sh.kode,
      nama: sh.nama,
      jamMasuk: sh.jamMasuk,
      jamPulang: sh.jamPulang,
      standardHours: String(sh.standardHours),
      crossDay: sh.crossDay,
      active: sh.active,
    });
  };

  const handleSaveShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftModal) return;
    setShiftErr(null);
    const stdH = Number(shiftModal.standardHours) || 8;
    const res = saveShift({
      id: shiftModal.id || undefined,
      kode: shiftModal.kode,
      nama: shiftModal.nama,
      jamMasuk: shiftModal.jamMasuk || "08:00",
      jamPulang: shiftModal.jamPulang || "16:00",
      standardHours: Math.max(1, Math.min(24, stdH)),
      crossDay: shiftModal.crossDay,
      active: shiftModal.active,
    });
    if (!res.ok) {
      setShiftErr(res.error || "Gagal menyimpan shift.");
      return;
    }
    setShiftModal(null);
  };

  const openNewRule = () => {
    setRuleErr(null);
    setRuleModal({ ...EMPTY_RULE_FORM });
  };

  const openEditRule = (wr: WorkRule) => {
    setRuleErr(null);
    setRuleModal({
      id: wr.id,
      nama: wr.nama,
      standardHours: String(wr.standardHours),
      useCustomDailyRate: Boolean(wr.useCustomDailyRate),
      dailyRate: String(wr.dailyRate),
      wageMode: wr.wageMode,
      halfDayMinHours: String(wr.halfDayMinHours),
      fullDayMinHours: String(wr.fullDayMinHours),
      overtimeEnabled: wr.overtimeEnabled,
      overtimeHourlyRate: String(wr.overtimeHourlyRate),
      graceMinutes: String(wr.graceMinutes),
      latePenaltyMode: wr.latePenaltyMode,
      latePenaltyPerMinute: String(wr.latePenaltyPerMinute),
      latePenaltyBlockMinutes: String(wr.latePenaltyBlockMinutes),
      latePenaltyPerBlock: String(wr.latePenaltyPerBlock),
      earlyOutPenaltyEnabled: wr.earlyOutPenaltyEnabled,
      active: wr.active,
    });
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleModal) return;
    setRuleErr(null);
    const stdH = Math.max(1, Math.min(24, Number(ruleModal.standardHours) || 8));
    const fullH = Math.max(1, Math.min(stdH, Number(ruleModal.fullDayMinHours) || stdH));
    const halfH = Math.max(1, Math.min(fullH - 1 || 1, Number(ruleModal.halfDayMinHours) || Math.floor(stdH / 2)));

    const res = saveWorkRule({
      id: ruleModal.id || undefined,
      nama: ruleModal.nama,
      standardHours: stdH,
      useCustomDailyRate: ruleModal.useCustomDailyRate,
      dailyRate: ruleModal.useCustomDailyRate ? Number(ruleModal.dailyRate) || 0 : 100000,
      wageMode: ruleModal.wageMode,
      halfDayMinHours: halfH,
      fullDayMinHours: fullH,
      overtimeEnabled: ruleModal.overtimeEnabled,
      overtimeHourlyRate: Number(ruleModal.overtimeHourlyRate) || 0,
      overtimeRequiresApproval: true,
      graceMinutes: Math.max(0, Number(ruleModal.graceMinutes) || 0),
      latePenaltyMode: ruleModal.latePenaltyMode,
      latePenaltyPerMinute: Number(ruleModal.latePenaltyPerMinute) || 0,
      latePenaltyBlockMinutes: Math.max(1, Number(ruleModal.latePenaltyBlockMinutes) || 30),
      latePenaltyPerBlock: Number(ruleModal.latePenaltyPerBlock) || 0,
      earlyOutPenaltyEnabled: ruleModal.earlyOutPenaltyEnabled,
      active: ruleModal.active,
    });
    if (!res.ok) {
      setRuleErr(res.error || "Gagal menyimpan skema kerja.");
      return;
    }
    setRuleModal(null);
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
    const rateNum = Number(locModal.rate12h) || 100000;

    if (!locModal.nama.trim() || !locModal.kode.trim()) {
      setLocErr("Nama pabrik dan kode lokasi wajib diisi.");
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
    if (locModal.shiftIds.length === 0) {
      setLocErr("Pilih minimal 1 shift aktif untuk perusahaan ini.");
      return;
    }

    const firstShift = data.shifts.find((sh) => sh.id === locModal.shiftIds[0]);
    const payload = {
      nama: locModal.nama,
      kode: locModal.kode,
      alamat: locModal.alamat,
      lat: latNum,
      lng: lngNum,
      radiusMeters: Math.round(radiusNum),
      rate12h: rateNum,
      shiftIds: locModal.shiftIds,
      defaultWorkRuleId: locModal.defaultWorkRuleId || data.workRules[0]?.id,
      jamMasuk: firstShift?.jamMasuk || "08:00",
      jamPulang: firstShift?.jamPulang || "16:00",
      graceMinutes: Math.max(0, Number(locModal.graceMinutes) || 0),
      latePenaltyMode: locModal.latePenaltyMode,
      latePenaltyPerMinute: Math.max(0, Number(locModal.latePenaltyPerMinute) || 0),
      latePenaltyBlockMinutes: Math.max(1, Number(locModal.latePenaltyBlockMinutes) || 30),
      latePenaltyPerBlock: Math.max(0, Number(locModal.latePenaltyPerBlock) || 0),
      earlyOutPenaltyEnabled: locModal.earlyOutPenaltyEnabled,
      unitType: locModal.unitType,
      active: locModal.active,
    };

    const res = locModal.id
      ? updateLocation(locModal.id, payload, { resetEmployeeOverrides: locModal.resetEmployeeOverrides })
      : addLocation(payload);
    if (!res.ok) {
      setLocErr(res.error || "Gagal menyimpan lokasi pabrik.");
      return;
    }
    setLocModal(null);
  };

  return (
    <div className="space-y-4">
      {/* SECTION 0: MODE OPERASIONAL BISNIS (PERUSAHAAN LANGSUNG / OUTSOURCING / HYBRID) */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-3.5 text-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-brand shrink-0" />
              Mode Operasional Bisnis
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Pilih model kerja perusahaan Anda. Mode ini otomatis menyesuaikan menu navigasi, portal PIC Mitra, serta modul UCC &amp; Proforma Invoice.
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

      {/* SECTION 1: PENGATURAN LOKASI PABRIK & GEOFENCE ABSENSI FOTO */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div>
            <h2 className="font-semibold text-base tracking-tight text-slate-900">
              {outsourcingEnabled
                ? `Daftar Perusahaan / Mitra, Geofence & UCC (${data.locations.length})`
                : `Lokasi Cabang / Pabrik, Geofence & Multi-Shift (${data.locations.length})`}
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              {outsourcingEnabled
                ? "Atur koordinat GPS, shift aktif, tarif upah karyawan, denda telat, serta Builder UCC & Billing kustom untuk setiap Mitra."
                : "Atur titik koordinat GPS, radius absensi, daftar shift aktif, tarif harian, dan denda keterlambatan setiap lokasi."}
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
          {data.locations.map((l) => {
            const locActiveEmps = data.employees.filter((e) => e.lokasiId === l.id && e.status === "Aktif");
            const empCount = locActiveEmps.length;
            const overrideCount = locActiveEmps.filter((e) => Boolean(e.workRuleId)).length;
            const locShifts = getShiftsForLocation(data.shifts, l);
            const defRule = resolveLocationDefaultWorkRule(data.workRules, l);
            const isMitraUnit =
              outsourcingEnabled && (businessMode === "outsourcing" || (l.unitType || "mitra") === "mitra");
            const uccCfg = isMitraUnit ? resolveLocationUccConfig(l) : null;
            const activeCmpCount = uccCfg ? uccCfg.components.filter((c) => c.active).length : 0;

            return (
              <div
                key={l.id}
                className="p-4 rounded-lg border border-slate-200 hover:border-slate-300 transition flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 truncate">{l.nama}</div>
                      <div className="text-xs text-slate-500 tabular mt-0.5">
                        {l.kode} &middot; {empCount} karyawan aktif
                        {outsourcingEnabled && (
                          <>
                            {" "}
                            &middot;{" "}
                            <span className={isMitraUnit ? "text-brand font-semibold" : "text-slate-600 font-medium"}>
                              {isMitraUnit ? "Mitra Outsourcing" : "Unit Internal"}
                            </span>
                          </>
                        )}{" "}
                        &middot;{" "}
                        <span className={l.active ? "text-teal-700 font-semibold" : "text-slate-400"}>
                          {l.active ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isMitraUnit && (
                        <button
                          type="button"
                          onClick={() => setUccLocId(l.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-brand/30 bg-brand/5 text-xs text-brand font-semibold hover:bg-brand/10 cursor-pointer whitespace-nowrap"
                        >
                          <Sliders className="w-3.5 h-3.5" /> UCC Kustom
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditLocation(l)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs text-slate-700 font-medium hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Atur
                      </button>
                    </div>
                  </div>

                  <p className="text-[13px] text-slate-600 leading-relaxed">{l.alamat || "Alamat perusahaan belum diatur"}</p>

                  {/* Skema Kerja Default Perusahaan */}
                  <div className="px-2.5 py-2 rounded-md bg-sky-50/70 border border-sky-200/80 space-y-0.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sky-900">Skema Default &amp; Upah Karyawan</span>
                      <span className="tabular font-semibold text-brand">{fmtRp(defRule.dailyRate)}/hr</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-slate-700">
                      <span className="font-medium truncate">{defRule.nama}</span>
                      <span className="text-[11px] text-slate-500 tabular shrink-0">
                        {overrideCount > 0 ? `${overrideCount} pengecualian` : "Semua ikut default"}
                      </span>
                    </div>
                  </div>

                  {/* Ringkasan UCC & Billing Kustom khusus Mitra Outsourcing */}
                  {isMitraUnit && uccCfg && (
                    <div className="px-2.5 py-2 rounded-md bg-slate-50 border border-slate-200 space-y-0.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">Tarif Billing UCC (Klien)</span>
                        <span className="tabular font-semibold text-teal-700">{fmtRp(uccCfg.billingDailyRate)}/hr</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600 tabular">
                        <span>
                          {activeCmpCount} komponen &middot; Fee{" "}
                          {uccCfg.managementFeeMode === "none"
                            ? "0"
                            : uccCfg.managementFeeMode === "percent"
                              ? `${uccCfg.managementFeeValue}%`
                              : `${fmtRp(uccCfg.managementFeeValue)}/org`}
                          {" · "}
                          PPN {uccCfg.ppnMode === "none" ? "0%" : `${uccCfg.ppnPercent}%`}
                        </span>
                        <span className="font-medium text-slate-700">
                          PIC Mitra: {uccCfg.showPricingToMitra ? "Lihat Harga" : "Kehadiran Saja"}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Daftar Multi-Shift Aktif di Perusahaan */}
                  <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200/80 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700">Shift Aktif Perusahaan</span>
                      <span className="tabular font-semibold text-brand">{locShifts.length} Shift</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-600 tabular">
                      {locShifts.map((sh) => (
                        <div key={sh.id} className="flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-white border border-slate-200/70">
                          <span className="font-semibold text-slate-800 truncate">{sh.kode}</span>
                          <span className="text-slate-600 shrink-0">
                            {sh.jamMasuk}–{sh.jamPulang}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Ringkasan Aturan Toleransi & Denda Keterlambatan Perusahaan */}
                  <div className="px-2.5 py-2 rounded-md bg-amber-50/70 border border-amber-200/80 flex flex-wrap items-center justify-between gap-1.5 text-xs">
                    <span className="font-semibold text-amber-900">Denda Telat</span>
                    <span className="tabular font-medium text-amber-900 text-right">
                      {formatLatePenaltySummary(l)}
                      {l.earlyOutPenaltyEnabled && l.latePenaltyMode && l.latePenaltyMode !== "none" ? " · +Pulang Cepat" : ""}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-slate-500">Titik GPS</div>
                    <div className="font-medium tabular text-slate-900 truncate mt-0.5">
                      {l.lat.toFixed(4)}, {l.lng.toFixed(4)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-slate-500">Radius Absen</div>
                    <div className="font-medium tabular text-slate-900 mt-0.5">{l.radiusMeters} meter</div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500">Upah Karyawan</div>
                    <div className="font-semibold tabular text-slate-900 mt-0.5">{fmtRp(defRule.dailyRate)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 1B: KELOLA AKUN LOGIN PIC MITRA / KLIEN (Hanya aktif di Mode Outsourcing & Hybrid) */}
      {outsourcingEnabled && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
            <div>
              <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-brand shrink-0" />
                Akun Login PIC Mitra / Klien ({(data.mitraAccounts || []).length})
              </h2>
              <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
                Akun khusus klien untuk memantau kehadiran penempatannya, mengajukan sanggahan, dan menyetujui Berita Acara UCC tanpa melihat data gaji/koperasi internal.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Daftar Akun PIC Mitra */}
            <div className="lg:col-span-7 space-y-2.5">
              {(data.mitraAccounts || []).length === 0 ? (
                <div className="p-4 rounded-md border border-dashed border-slate-300 text-xs text-slate-500 text-center">
                  Belum ada akun PIC Mitra. Tambahkan akun di formulir samping agar klien bisa login.
                </div>
              ) : (
                (data.mitraAccounts || []).map((acc) => {
                  const loc = data.locations.find((l) => l.id === acc.lokasiId);
                  return (
                    <div
                      key={acc.id}
                      className="p-3.5 rounded-md border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 truncate">
                          {acc.namaPic}{" "}
                          <span className="font-normal text-xs text-slate-500">&middot; {acc.jabatan}</span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5 tabular">
                          Mitra: <strong className="text-brand">{loc?.nama || "-"}</strong> &middot; ID:{" "}
                          <strong className="text-slate-900">{acc.username}</strong> &middot; PW:{" "}
                          <strong className="text-slate-900">{acc.password}</strong> &middot;{" "}
                          <span className={acc.active ? "text-teal-700 font-semibold" : "text-slate-400"}>
                            {acc.active ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleMitraAccount(acc.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap"
                        >
                          {acc.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          {acc.active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMitraAccount(acc.id)}
                          title="Hapus akun PIC Mitra"
                          className="p-1.5 rounded border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Form Tambah Akun PIC Mitra */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setMitraErr(null);
                const res = addMitraAccount({
                  namaPic: mitraNama,
                  jabatan: mitraJabatan,
                  username: mitraUsername,
                  password: mitraPassword,
                  lokasiId: mitraLocId || mitraLocations[0]?.id || "",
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
              }}
              className="lg:col-span-5 p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3"
            >
              <div className="font-semibold text-sm text-slate-900">Buat Akun Login PIC Mitra Baru</div>
              {mitraErr && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                  {mitraErr}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Perusahaan Mitra*</label>
                <Select
                  value={mitraLocId}
                  onChange={(e) => setMitraLocId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                >
                  {mitraLocations.map((ml) => (
                    <option key={ml.id} value={ml.id}>
                      {ml.nama} ({ml.kode})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama PIC Mitra*</label>
                  <input
                    required
                    value={mitraNama}
                    onChange={(e) => setMitraNama(e.target.value)}
                    placeholder="Contoh: Bpk. Hendro"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Jabatan</label>
                  <input
                    value={mitraJabatan}
                    onChange={(e) => setMitraJabatan(e.target.value)}
                    placeholder="HRGA / Operations"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Username Login*</label>
                  <input
                    required
                    value={mitraUsername}
                    onChange={(e) => setMitraUsername(e.target.value.toLowerCase().replace(/\s+/g, "_"))}
                    placeholder="mitra_royal"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Password*</label>
                  <input
                    required
                    value={mitraPassword}
                    onChange={(e) => setMitraPassword(e.target.value)}
                    placeholder="Min. 5 karakter"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={mitraLocations.length === 0}
                className="w-full py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
              >
                + Tambah Akun PIC Mitra
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SECTION 2: MASTER SHIFT KERJA (MULTI-SHIFT & SHIFT MALAM LINTAS HARI) */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div>
            <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-brand shrink-0" />
              Master Shift Kerja ({data.shifts.length})
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Dukung banyak shift (Pagi, Siang, Malam lintas hari, 12 Jam) untuk digunakan pada Jadwal Roster Mingguan &amp; pengajuan Tukar Shift.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewShift}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Tambah Shift
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {data.shifts.map((sh) => {
            const assignedCount = data.employees.filter((e) => e.defaultShiftId === sh.id && e.status === "Aktif").length;
            return (
              <div
                key={sh.id}
                className="p-3.5 rounded-lg border border-slate-200 hover:border-slate-300 transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">{sh.nama}</div>
                      <div className="text-xs text-slate-500 tabular mt-0.5">
                        Kode <span className="font-semibold text-slate-700">{sh.kode}</span> &middot; {sh.standardHours} jam
                      </div>
                    </div>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${sh.crossDay ? "bg-indigo-50 text-indigo-700 border-indigo-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                      {sh.crossDay ? "Lintas Hari" : "Harian"}
                    </span>
                  </div>

                  <div className="text-[15px] font-bold tabular text-brand pt-1">
                    {sh.jamMasuk} &ndash; {sh.jamPulang} WIB
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 tabular">{assignedCount} default</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditShift(sh)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-slate-700 font-medium hover:border-brand hover:text-brand cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    {data.shifts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteShift(sh.id)}
                        title="Hapus Shift"
                        className="p-1.5 rounded border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 3: SKEMA KERJA, GAJI BLOK / PER JAM, LEMBUR & DENDA KETERLAMBATAN */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div>
            <h2 className="font-semibold text-base tracking-tight text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-brand shrink-0" />
              Skema Kerja &amp; Aturan Upah ({data.workRules.length})
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Buat template skema upah di sini, lalu pasang sebagai <strong>Default Perusahaan</strong> di atas agar langsung berlaku untuk seluruh karyawan pabrik tersebut. Anda hanya perlu mengubah per karyawan/massal jika ada pengecualian.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewRule}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Tambah Skema Kerja
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {data.workRules.map((wr) => {
            const locDefaultCount = data.locations.filter(
              (l) => resolveLocationDefaultWorkRule(data.workRules, l).id === wr.id
            ).length;
            const empCount = data.employees.filter(
              (e) => e.status === "Aktif" && resolveEmployeeWorkRule(data.workRules, data.locations, e).id === wr.id
            ).length;
            const hourlyRate = Math.round(wr.dailyRate / Math.max(1, wr.standardHours));
            return (
              <div
                key={wr.id}
                className="p-4 rounded-lg border border-slate-200 hover:border-slate-300 transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 leading-snug">{wr.nama}</div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular">
                        {wr.standardHours} jam &middot; {locDefaultCount} perusahaan &middot; {empCount} karyawan aktif
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                        wr.wageMode === "block"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : "bg-sky-50 text-sky-800 border-sky-200"
                      }`}
                    >
                      {wr.wageMode === "block" ? "Gaji Blok" : "Per Jam"}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Nominal Harian</span>
                      {wr.useCustomDailyRate ? (
                        <strong className="tabular text-slate-900 text-[13px]">{fmtRp(wr.dailyRate)} / hari (Khusus)</strong>
                      ) : (
                        <strong className="text-brand text-[12px]">Ikuti Tarif Perusahaan</strong>
                      )}
                    </div>
                    {wr.wageMode === "block" ? (
                      <div className="text-slate-600 leading-relaxed pt-1 border-t border-slate-200/70 tabular">
                        &lt;{wr.halfDayMinHours}j = 0j (0%) &middot; {wr.halfDayMinHours}&ndash;{wr.fullDayMinHours - 1}j = terhitung{" "}
                        <strong>{wr.halfDayMinHours}j</strong> (50%{wr.useCustomDailyRate ? ` · ${fmtRp(Math.round(wr.dailyRate * 0.5))}` : ""}) &middot; &ge;{wr.fullDayMinHours}j ={" "}
                        <strong>{wr.standardHours}j</strong> (100%)
                      </div>
                    ) : (
                      <div className="text-slate-600 pt-1 border-t border-slate-200/70 tabular">
                        {wr.useCustomDailyRate
                          ? `Proporsional ${fmtRp(hourlyRate)} / jam (maks ${wr.standardHours} jam pokok)`
                          : `Proporsional (Tarif Perusahaan ÷ ${wr.standardHours} jam) per jam`}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Lembur (Wajib Approval)</span>
                      <span className="tabular font-medium text-slate-800">
                        {wr.overtimeEnabled ? `${fmtRp(wr.overtimeHourlyRate)} / jam` : "Nonaktif"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Toleransi &amp; denda telat mengikuti aturan Perusahaan masing-masing.
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-end gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => openEditRule(wr)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 text-slate-700 font-medium hover:border-brand hover:text-brand cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Ubah Aturan
                  </button>
                  {data.workRules.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteWorkRule(wr.id)}
                      title="Hapus Skema Kerja"
                      className="p-1.5 rounded border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 4: JADWAL KOPERASI & MASTER BANK */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            updateSettings({
              koperasiOpenDay: Math.min(28, Math.max(1, Number(openDay) || 5)),
              koperasiCloseDay: Math.min(31, Math.max(1, Number(closeDay) || 25)),
              limitPercent: Math.min(90, Math.max(10, Number(limitPercent) || 60)),
              flatAdminFee: Number(flatAdminFee) || 0,
              overrideMode: String(fd.get("overrideMode")) as "auto" | "force_open" | "force_closed",
              weekdaysOnly: fd.get("weekdaysOnly") === "on",
            });
          }}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5 text-sm"
        >
          <div>
            <h2 className="font-semibold text-base tracking-tight text-slate-900">Jadwal Operasional &amp; Aturan Kasbon</h2>
            <p className="text-[13px] text-slate-500 mt-0.5">Berlaku langsung secara real-time di Portal Karyawan.</p>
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
              <label className="block text-[13px] font-medium text-slate-700 mb-1">Limit (% Gaji)</label>
              <NumericInput value={limitPercent} onValueChange={setLimitPercent} maxLength={2} required className="w-full px-3 py-2 rounded-md border border-slate-300" />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1">Admin Flat</label>
              <NumericInput value={flatAdminFee} onValueChange={setFlatAdminFee} maxLength={7} formatThousands prefix="Rp" required className="w-full px-3 py-2 rounded-md border border-slate-300" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1">Override Darurat</label>
              <Select name="overrideMode" defaultValue={s.overrideMode} className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                <option value="auto">Otomatis Sesuai Jadwal</option>
                <option value="force_open">Paksa Buka Sekarang</option>
                <option value="force_closed">Paksa Tutup Sementara</option>
              </Select>
            </div>
            <label className="flex items-center gap-2 pt-2 sm:pt-6 text-[13px] text-slate-700 cursor-pointer">
              <input type="checkbox" name="weekdaysOnly" defaultChecked={s.weekdaysOnly} />
              <span>Tutup Sabtu &amp; Minggu</span>
            </label>
          </div>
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

          <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[13px] text-slate-500">Kembalikan seluruh data dummy ke kondisi awal:</span>
            <button onClick={resetDemoData} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 text-[13px] font-medium hover:bg-slate-50 cursor-pointer shrink-0">
              <RefreshCw className="w-3.5 h-3.5" /> Reset Data
            </button>
          </div>
        </div>
      </div>

      {/* MODAL TAMBAH / EDIT LOKASI PABRIK & GEOFENCE */}
      {locModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setLocModal(null)}
        >
          <form
            onSubmit={handleSaveLocation}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden text-sm"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-semibold text-base text-slate-900 truncate">
                  {locModal.id ? `Pengaturan Perusahaan — ${locModal.nama}` : "Tambah Perusahaan / Lokasi Baru"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur koordinat GPS, radius absen foto, dan daftar shift kerja aktif perusahaan ini.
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
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Pabrik / Lokasi*</label>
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
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Alamat Lengkap Pabrik*</label>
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

              {/* Geofence Coordinates Block */}
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3.5">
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
                  <div className="min-w-0">
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Latitude*</label>
                    <input
                      required
                      type="text"
                      inputMode="decimal"
                      value={locModal.lat}
                      onChange={(e) => setLocModal({ ...locModal, lat: e.target.value })}
                      placeholder="-6.99325"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white tabular"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[13px] font-medium text-slate-700 mb-1">Longitude*</label>
                    <input
                      required
                      type="text"
                      inputMode="decimal"
                      value={locModal.lng}
                      onChange={(e) => setLocModal({ ...locModal, lng: e.target.value })}
                      placeholder="107.56214"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white tabular"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[13px] font-medium text-slate-700">Radius Validasi Absen (meter)*</label>
                    <span className="text-xs tabular font-semibold text-brand">{locModal.radiusMeters || 0} meter</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <NumericInput
                      value={locModal.radiusMeters}
                      onValueChange={(v) => setLocModal({ ...locModal, radiusMeters: v })}
                      maxLength={4}
                      required
                      placeholder="150"
                      className="w-28 px-3 py-2 rounded-md border border-slate-300 bg-white tabular"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[50, 100, 150, 250, 500].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setLocModal({ ...locModal, radiusMeters: String(r) })}
                          className={`px-2.5 py-1.5 rounded-md border text-xs tabular font-medium cursor-pointer ${
                            locModal.radiusMeters === String(r)
                              ? "bg-brand text-white border-brand"
                              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {r}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-2 border-t border-slate-200/80">
                  <span className="inline-flex items-center gap-1">
                    <Radio className="w-3.5 h-3.5 text-teal-600" />
                    Area aktif radius {locModal.radiusMeters || 150} m dari titik pusat pabrik
                  </span>
                  <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Siap dipakai
                  </span>
                </div>
              </div>

              {/* Multi-Shift Aktif di Perusahaan */}
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-slate-900 inline-flex items-center gap-1.5">
                      <CalendarClock className="w-4 h-4 text-brand" /> Shift Kerja Aktif di Perusahaan ({locModal.shiftIds.length} dipilih)
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ceklis semua shift yang berlaku di perusahaan ini (bisa lebih dari 1 shift).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQuickShift((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs text-brand font-semibold hover:border-brand cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> {showQuickShift ? "Tutup Form Shift" : "Tambah Shift Baru"}
                  </button>
                </div>

                {/* Form inline cepat tambah shift baru langsung dari Pengaturan Perusahaan */}
                {showQuickShift && (
                  <div className="p-3 rounded-md bg-white border border-brand/30 space-y-2.5">
                    <div className="text-xs font-semibold text-brand">Buat Shift Baru &amp; Aktifkan di Perusahaan Ini</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Nama Shift*</label>
                        <input
                          type="text"
                          value={quickShift.nama}
                          onChange={(e) => setQuickShift({ ...quickShift, nama: e.target.value })}
                          placeholder="Contoh: Shift 1 Pagi (07:00)"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Kode*</label>
                        <input
                          type="text"
                          value={quickShift.kode}
                          onChange={(e) => setQuickShift({ ...quickShift, kode: e.target.value.toUpperCase() })}
                          placeholder="S1-7"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs uppercase"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="min-w-0 overflow-hidden">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Jam Masuk</label>
                        <input
                          type="time"
                          value={quickShift.jamMasuk}
                          onChange={(e) => setQuickShift({ ...quickShift, jamMasuk: e.target.value })}
                          className="w-full max-w-full min-w-0 px-2 py-1.5 rounded border border-slate-300 text-xs tabular"
                        />
                      </div>
                      <div className="min-w-0 overflow-hidden">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Jam Pulang</label>
                        <input
                          type="time"
                          value={quickShift.jamPulang}
                          onChange={(e) => setQuickShift({ ...quickShift, jamPulang: e.target.value })}
                          className="w-full max-w-full min-w-0 px-2 py-1.5 rounded border border-slate-300 text-xs tabular"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Jam Standar</label>
                        <NumericInput
                          value={quickShift.standardHours}
                          onValueChange={(v) => setQuickShift({ ...quickShift, standardHours: v })}
                          maxLength={2}
                          placeholder="8"
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs tabular"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={quickShift.crossDay}
                          onChange={(e) => setQuickShift({ ...quickShift, crossDay: e.target.checked })}
                        />
                        <span>Lintas hari (shift malam)</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleAddQuickShift}
                        className="px-3 py-1.5 rounded bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                      >
                        Simpan &amp; Ceklis Shift
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {data.shifts.map((sh) => {
                    const checked = locModal.shiftIds.includes(sh.id);
                    return (
                      <label
                        key={sh.id}
                        className={`p-2.5 rounded-md border flex items-start gap-2.5 cursor-pointer transition ${
                          checked
                            ? "bg-white border-brand ring-1 ring-brand/20"
                            : "bg-white/70 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLocShift(sh.id)}
                          className="mt-0.5 accent-[#0F2D52] cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-xs text-slate-900 truncate">{sh.nama}</span>
                            <span className="text-[11px] font-semibold text-brand tabular shrink-0">{sh.kode}</span>
                          </div>
                          <div className="text-xs text-slate-600 tabular mt-0.5">
                            {sh.jamMasuk}–{sh.jamPulang} WIB &middot; {sh.standardHours}j
                            {sh.crossDay ? " · Lintas Hari" : ""}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Aturan Toleransi & Denda Keterlambatan Per Perusahaan */}
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3.5">
                <div>
                  <div className="font-semibold text-sm text-slate-900 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-brand" /> Aturan Toleransi &amp; Denda Keterlambatan
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Atur potongan telat khusus perusahaan ini: dihitung per menit atau dipatok per kelipatan menit (misal per 30 menit).
                  </p>
                </div>

                {/* Pilihan Mode Denda */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: "none" as LatePenaltyMode, label: "Tanpa Denda", desc: "Tidak ada potongan telat" },
                    { id: "per_minute" as LatePenaltyMode, label: "Per Menit", desc: "Dihitung Rp × menit telat" },
                    { id: "per_block" as LatePenaltyMode, label: "Dipatok Per Blok", desc: "Misal per 30 menit = Rp X" },
                  ].map((opt) => {
                    const active = locModal.latePenaltyMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLocModal({ ...locModal, latePenaltyMode: opt.id })}
                        className={`p-2.5 rounded-md border text-left cursor-pointer transition ${
                          active
                            ? "border-brand bg-white ring-1 ring-brand/20"
                            : "border-slate-200 bg-white/70 hover:border-slate-300"
                        }`}
                      >
                        <div className={`text-xs font-semibold ${active ? "text-brand" : "text-slate-800"}`}>{opt.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {locModal.latePenaltyMode !== "none" && (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Toleransi Keterlambatan (menit)*</label>
                        <div className="flex items-center gap-1.5">
                          <NumericInput
                            value={locModal.graceMinutes}
                            onValueChange={(v) => setLocModal({ ...locModal, graceMinutes: v })}
                            maxLength={3}
                            placeholder="10"
                            className="w-24 px-2.5 py-2 rounded-md border border-slate-300 bg-white tabular"
                          />
                          <div className="flex flex-wrap gap-1">
                            {[0, 5, 10, 15].map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setLocModal({ ...locModal, graceMinutes: String(m) })}
                                className={`px-2 py-1.5 rounded border text-xs tabular cursor-pointer ${
                                  locModal.graceMinutes === String(m)
                                    ? "bg-brand text-white border-brand"
                                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                                }`}
                              >
                                {m}m
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {locModal.latePenaltyMode === "per_minute" ? (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Nominal Denda per Menit*</label>
                          <NumericInput
                            value={locModal.latePenaltyPerMinute}
                            onValueChange={(v) => setLocModal({ ...locModal, latePenaltyPerMinute: v })}
                            maxLength={7}
                            formatThousands
                            prefix="Rp"
                            placeholder="500"
                            className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white font-medium"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Patokan Blok (menit)*</label>
                          <div className="flex items-center gap-1.5">
                            <NumericInput
                              value={locModal.latePenaltyBlockMinutes}
                              onValueChange={(v) => setLocModal({ ...locModal, latePenaltyBlockMinutes: v })}
                              maxLength={3}
                              placeholder="30"
                              className="w-24 px-2.5 py-2 rounded-md border border-slate-300 bg-white tabular"
                            />
                            <div className="flex flex-wrap gap-1">
                              {[15, 30, 60].map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setLocModal({ ...locModal, latePenaltyBlockMinutes: String(m) })}
                                  className={`px-2 py-1.5 rounded border text-xs tabular cursor-pointer ${
                                    locModal.latePenaltyBlockMinutes === String(m)
                                      ? "bg-brand text-white border-brand"
                                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                                  }`}
                                >
                                  {m}m
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {locModal.latePenaltyMode === "per_block" && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nominal Denda per {Math.max(1, Number(locModal.latePenaltyBlockMinutes) || 30)} Menit*
                        </label>
                        <NumericInput
                          value={locModal.latePenaltyPerBlock}
                          onValueChange={(v) => setLocModal({ ...locModal, latePenaltyPerBlock: v })}
                          maxLength={7}
                          formatThousands
                          prefix="Rp"
                          placeholder="15.000"
                          className="w-full sm:w-64 px-3 py-2 rounded-md border border-slate-300 bg-white font-medium"
                        />
                      </div>
                    )}

                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={locModal.earlyOutPenaltyEnabled}
                        onChange={(e) => setLocModal({ ...locModal, earlyOutPenaltyEnabled: e.target.checked })}
                      />
                      <span>Berlaku juga untuk pulang lebih awal di luar toleransi</span>
                    </label>

                    {/* Simulasi Live Contoh Telat 40 Menit */}
                    {(() => {
                      const sampleLate = 40;
                      const grace = Math.max(0, Number(locModal.graceMinutes) || 0);
                      const billable = Math.max(0, sampleLate - grace);
                      const samplePenalty =
                        locModal.latePenaltyMode === "per_minute"
                          ? billable * (Number(locModal.latePenaltyPerMinute) || 0)
                          : billable > 0
                            ? Math.ceil(billable / Math.max(1, Number(locModal.latePenaltyBlockMinutes) || 30)) *
                              (Number(locModal.latePenaltyPerBlock) || 0)
                            : 0;
                      return (
                        <div className="p-2.5 rounded-md bg-white border border-slate-200 text-xs text-slate-600 tabular">
                          <span className="font-semibold text-slate-800">Simulasi Telat {sampleLate} mnt:</span>{" "}
                          dikurangi toleransi {grace} mnt = <strong className="text-slate-900">{billable} mnt</strong> kena denda &rarr; potongan{" "}
                          <strong className="text-amber-800">{fmtRp(samplePenalty)}</strong>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Tarif Harian & Skema Kerja Default Perusahaan */}
              <div className="p-4 rounded-lg bg-sky-50/60 border border-sky-200 space-y-3">
                <div>
                  <div className="font-semibold text-sm text-slate-900 inline-flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-brand" /> Tarif Upah Harian &amp; Skema Kerja Default Perusahaan
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Tetapkan nominal gaji penuh per hari untuk perusahaan ini beserta skema perhitungannya. Seluruh karyawan perusahaan ini otomatis mengikuti aturan ini kecuali diberi pengecualian.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Tarif Upah Penuh / Hari*</label>
                    <NumericInput
                      value={locModal.rate12h}
                      onValueChange={(v) => setLocModal({ ...locModal, rate12h: v })}
                      maxLength={7}
                      formatThousands
                      prefix="Rp"
                      required
                      placeholder="100.000"
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Skema Kerja Default*</label>
                    <Select
                      value={locModal.defaultWorkRuleId}
                      onChange={(e) => setLocModal({ ...locModal, defaultWorkRuleId: e.target.value })}
                      className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                    >
                      {data.workRules.map((wr) => (
                        <option key={wr.id} value={wr.id}>
                          {wr.nama}
                          {wr.useCustomDailyRate ? ` (Tarif Khusus ${fmtRp(wr.dailyRate)})` : ""}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                {(() => {
                  const chosenRule = data.workRules.find((r) => r.id === locModal.defaultWorkRuleId);
                  if (!chosenRule) return null;
                  const effectiveRate = chosenRule.useCustomDailyRate
                    ? chosenRule.dailyRate
                    : Number(locModal.rate12h) || 0;
                  const customEmpsInLoc = locModal.id
                    ? data.employees.filter((e) => e.lokasiId === locModal.id && Boolean(e.workRuleId)).length
                    : 0;
                  return (
                    <div className="space-y-2.5">
                      <div className="p-2.5 rounded-md bg-white border border-sky-200/80 text-xs text-slate-600 tabular leading-relaxed">
                        {chosenRule.wageMode === "block" ? (
                          <>
                            <strong>Simulasi Gaji Blok ({chosenRule.standardHours}j):</strong> &lt;{chosenRule.halfDayMinHours}j = Rp 0 &middot;{" "}
                            {chosenRule.halfDayMinHours}–{chosenRule.fullDayMinHours - 1}j = terhitung <strong>{chosenRule.halfDayMinHours}j</strong> ({fmtRp(Math.round(effectiveRate * 0.5))}) &middot;{" "}
                            &ge;{chosenRule.fullDayMinHours}j = <strong>{chosenRule.standardHours}j</strong> ({fmtRp(effectiveRate)}).
                          </>
                        ) : (
                          <>
                            <strong>Simulasi Proporsional ({chosenRule.standardHours}j):</strong>{" "}
                            {fmtRp(Math.round(effectiveRate / Math.max(1, chosenRule.standardHours)))}/jam &middot; Penuh {fmtRp(effectiveRate)}/hari.
                          </>
                        )}
                      </div>

                      {locModal.id && (
                        <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={locModal.resetEmployeeOverrides}
                            onChange={(e) => setLocModal({ ...locModal, resetEmployeeOverrides: e.target.checked })}
                            className="mt-0.5"
                          />
                          <span>
                            Terapkan ke <strong>semua karyawan</strong> di perusahaan ini (reset{" "}
                            {customEmpsInLoc > 0 ? `${customEmpsInLoc} pengecualian perorangan` : "pengecualian perorangan"} agar semuanya seragam mengikuti default ini)
                          </span>
                        </label>
                      )}
                    </div>
                  );
                })()}
              </div>

              <label className="flex items-center gap-2 pt-1 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={locModal.active}
                  onChange={(e) => setLocModal({ ...locModal, active: e.target.checked })}
                />
                <span className="text-slate-700">Lokasi perusahaan aktif menerima absensi karyawan</span>
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500 inline-flex items-center gap-1 tabular">
                <Clock className="w-3.5 h-3.5" /> {locModal.shiftIds.length} shift aktif dipilih
              </span>
              <div className="flex items-center gap-2">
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
            </div>
          </form>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT MASTER SHIFT */}
      {shiftModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setShiftModal(null)}
        >
          <form
            onSubmit={handleSaveShift}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden text-sm"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-semibold text-base text-slate-900 truncate">
                  {shiftModal.id ? `Edit Shift — ${shiftModal.nama}` : "Tambah Shift Kerja Baru"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur jam masuk, jam pulang, dan opsi lintas hari untuk shift malam.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShiftModal(null)}
                aria-label="Tutup"
                className="p-2 -m-1 rounded-md border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5">
              {shiftErr && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{shiftErr}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Shift*</label>
                  <input
                    required
                    value={shiftModal.nama}
                    onChange={(e) => setShiftModal({ ...shiftModal, nama: e.target.value })}
                    placeholder="Contoh: Shift Malam (8 Jam)"
                    className="w-full px-3 py-2 rounded-md border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Kode*</label>
                  <input
                    required
                    value={shiftModal.kode}
                    onChange={(e) => setShiftModal({ ...shiftModal, kode: e.target.value.toUpperCase() })}
                    placeholder="ML-8"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="min-w-0 overflow-hidden">
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Jam Masuk*</label>
                  <input
                    type="time"
                    required
                    value={shiftModal.jamMasuk}
                    onChange={(e) => setShiftModal({ ...shiftModal, jamMasuk: e.target.value })}
                    className="w-full max-w-full min-w-0 px-2.5 py-2 rounded-md border border-slate-300 bg-white tabular"
                  />
                </div>
                <div className="min-w-0 overflow-hidden">
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Jam Pulang*</label>
                  <input
                    type="time"
                    required
                    value={shiftModal.jamPulang}
                    onChange={(e) => setShiftModal({ ...shiftModal, jamPulang: e.target.value })}
                    className="w-full max-w-full min-w-0 px-2.5 py-2 rounded-md border border-slate-300 bg-white tabular"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Jam Standar*</label>
                  <NumericInput
                    value={shiftModal.standardHours}
                    onValueChange={(v) => setShiftModal({ ...shiftModal, standardHours: v })}
                    maxLength={2}
                    required
                    placeholder="8"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-md bg-slate-50 border border-slate-200 cursor-pointer text-[13px]">
                <input
                  type="checkbox"
                  checked={shiftModal.crossDay}
                  onChange={(e) => setShiftModal({ ...shiftModal, crossDay: e.target.checked })}
                  className="mt-0.5"
                />
                <span className="text-slate-700 leading-snug">
                  <strong className="text-slate-900 block">Shift Lintas Hari (Malam)</strong>
                  Centang jika jam pulang melewati tengah malam (misal 22:00 &ndash; 06:00).
                </span>
              </label>
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShiftModal(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 bg-white text-[13px] text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
              >
                {shiftModal.id ? "Simpan Shift" : "Tambah Shift"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT SKEMA KERJA & UPAH */}
      {ruleModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
          onClick={(e) => e.target === e.currentTarget && setRuleModal(null)}
        >
          <form
            onSubmit={handleSaveRule}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden text-sm"
          >
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-semibold text-base text-slate-900 truncate">
                  {ruleModal.id ? "Ubah Skema Kerja & Upah" : "Tambah Skema Kerja & Upah"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur jam standar, metode gaji (Blok atau Proporsional Per Jam), dan tarif lembur.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRuleModal(null)}
                aria-label="Tutup"
                className="p-2 -m-1 rounded-md border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4">
              {ruleErr && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{ruleErr}</span>
                </div>
              )}

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Skema Kerja*</label>
                <input
                  required
                  value={ruleModal.nama}
                  onChange={(e) => setRuleModal({ ...ruleModal, nama: e.target.value })}
                  placeholder="Contoh: 12 Jam — Gaji Blok (6j = Setengah)"
                  className="w-full px-3 py-2 rounded-md border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Jam Standar / Hari*</label>
                  <NumericInput
                    value={ruleModal.standardHours}
                    onValueChange={(v) => setRuleModal({ ...ruleModal, standardHours: v })}
                    maxLength={2}
                    required
                    placeholder="8"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Metode Hitung*</label>
                  <Select
                    value={ruleModal.wageMode}
                    onChange={(e) => setRuleModal({ ...ruleModal, wageMode: e.target.value as WageMode })}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                  >
                    <option value="block">Gaji Blok (Penuh / 50% / 0)</option>
                    <option value="hourly">Proporsional Per Jam</option>
                  </Select>
                </div>
              </div>

              {/* Sumber Nominal Upah Harian */}
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">Sumber Nominal Upah per Hari</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRuleModal({ ...ruleModal, useCustomDailyRate: false })}
                    className={`p-2.5 rounded-md border text-left cursor-pointer transition ${
                      !ruleModal.useCustomDailyRate
                        ? "border-brand bg-white ring-1 ring-brand/20"
                        : "border-slate-200 bg-white/70 hover:border-slate-300"
                    }`}
                  >
                    <div className={`text-xs font-semibold ${!ruleModal.useCustomDailyRate ? "text-brand" : "text-slate-800"}`}>
                      Ikuti Tarif Perusahaan
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Otomatis pakai Tarif/Hari milik masing-masing perusahaan
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRuleModal({ ...ruleModal, useCustomDailyRate: true })}
                    className={`p-2.5 rounded-md border text-left cursor-pointer transition ${
                      ruleModal.useCustomDailyRate
                        ? "border-brand bg-white ring-1 ring-brand/20"
                        : "border-slate-200 bg-white/70 hover:border-slate-300"
                    }`}
                  >
                    <div className={`text-xs font-semibold ${ruleModal.useCustomDailyRate ? "text-brand" : "text-slate-800"}`}>
                      Tarif Khusus Skema
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Timpa tarif perusahaan dengan nominal khusus
                    </div>
                  </button>
                </div>

                {ruleModal.useCustomDailyRate && (
                  <div className="pt-1">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Nominal Tarif Khusus / Hari*</label>
                    <NumericInput
                      value={ruleModal.dailyRate}
                      onValueChange={(v) => setRuleModal({ ...ruleModal, dailyRate: v })}
                      maxLength={7}
                      formatThousands
                      prefix="Rp"
                      required
                      className="w-full sm:w-64 px-3 py-2 rounded-md border border-slate-300 bg-white font-medium"
                    />
                  </div>
                )}
              </div>

              {ruleModal.wageMode === "block" && (
                <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-amber-900">Aturan Ambang Gaji Blok (Jam &amp; Upah Dipatok)</div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setRuleModal({
                            ...ruleModal,
                            standardHours: "8",
                            halfDayMinHours: "4",
                            fullDayMinHours: "8",
                          })
                        }
                        className="px-2 py-1 rounded border border-amber-300 bg-white text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        Preset 8j (4j = ½)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRuleModal({
                            ...ruleModal,
                            standardHours: "12",
                            halfDayMinHours: "6",
                            fullDayMinHours: "12",
                          })
                        }
                        className="px-2 py-1 rounded border border-amber-300 bg-white text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        Preset 12j (6j = ½)
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Minimal Setengah Hari (jam)*</label>
                      <NumericInput
                        value={ruleModal.halfDayMinHours}
                        onValueChange={(v) => setRuleModal({ ...ruleModal, halfDayMinHours: v })}
                        maxLength={2}
                        required
                        className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Minimal Hari Penuh (jam)*</label>
                      <NumericInput
                        value={ruleModal.fullDayMinHours}
                        onValueChange={(v) => setRuleModal({ ...ruleModal, fullDayMinHours: v })}
                        maxLength={2}
                        required
                        className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white tabular"
                      />
                    </div>
                  </div>
                  {(() => {
                    const halfH = Math.max(1, Number(ruleModal.halfDayMinHours) || 4);
                    const fullH = Math.max(halfH + 1, Number(ruleModal.fullDayMinHours) || 8);
                    const stdH = Math.max(fullH, Number(ruleModal.standardHours) || fullH);
                    const rate = Number(ruleModal.dailyRate) || 0;
                    return (
                      <p className="text-xs text-amber-900/90 tabular leading-relaxed">
                        Hasil: &lt;{halfH} jam = <strong>0 jam (0%)</strong> &middot;{" "}
                        {halfH}&ndash;{fullH - 1} jam (misal {halfH + 1} jam) = terhitung{" "}
                        <strong>
                          {halfH} jam / 50%{ruleModal.useCustomDailyRate ? ` (${fmtRp(Math.round(rate * 0.5))})` : " tarif perusahaan"}
                        </strong>{" "}
                        &middot; &ge;{fullH} jam = terhitung{" "}
                        <strong>
                          {stdH} jam / 100%{ruleModal.useCustomDailyRate ? ` (${fmtRp(rate)})` : " tarif perusahaan"}
                        </strong>
                        .
                      </p>
                    );
                  })()}
                </div>
              )}

              {/* Lembur Section */}
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-[13px] text-slate-900 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-brand" /> Aturan Lembur (Wajib Persetujuan)
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ruleModal.overtimeEnabled}
                      onChange={(e) => setRuleModal({ ...ruleModal, overtimeEnabled: e.target.checked })}
                    />
                    <span>Aktifkan Lembur</span>
                  </label>
                </div>
                {ruleModal.overtimeEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Tarif Lembur per Jam*</label>
                      <NumericInput
                        value={ruleModal.overtimeHourlyRate}
                        onValueChange={(v) => setRuleModal({ ...ruleModal, overtimeHourlyRate: v })}
                        maxLength={7}
                        formatThousands
                        prefix="Rp"
                        required
                        className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white font-medium"
                      />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Kelebihan jam kerja tidak langsung menambah upah. Karyawan mengajukan lembur dan dibayar hanya setelah disetujui Korlap/Admin.
                    </p>
                  </div>
                )}
              </div>

              {/* Info Denda Keterlambatan Diatur Per Perusahaan */}
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                <strong>Catatan Denda Keterlambatan:</strong> Toleransi dan denda telat (per menit / dipatok per blok menit) tidak perlu diisi di sini karena sudah diatur khusus di masing-masing <strong>Pengaturan Perusahaan</strong> di bagian atas.
              </div>
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setRuleModal(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 bg-white text-[13px] text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
              >
                {ruleModal.id ? "Simpan Skema" : "Tambah Skema"}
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
    </div>
  );
}

export function AuditLogView() {
  const { data } = useApp();
  const [modul, setModul] = useState("");
  const logs = data.auditLogs.filter((l) => !modul || l.modul === modul);

  return (
    <div className="space-y-3.5 text-sm">
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <Select value={modul} onChange={(e) => setModul(e.target.value)} className="w-full sm:w-56 px-3 py-2 rounded-md border border-slate-300 bg-white">
          <option value="">Semua Modul ({logs.length})</option>
          {["Karyawan", "Absensi", "Koperasi", "Potongan", "Payroll", "UCC & Billing", "Akses Mitra", "Pengaturan"].map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        <span className="text-xs text-slate-500">Log permanen (read-only)</span>
      </div>

      <div className="space-y-2.5">
        {logs.map((l) => (
          <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-brand uppercase tracking-wide">{l.modul}</span>
              <span className="text-slate-500 tabular">{l.time}</span>
            </div>
            <div className="font-semibold text-[15px] text-slate-900">{l.aksi} &bull; {l.target}</div>
            <div className="text-[13px] text-slate-600 leading-relaxed">{l.detail}</div>
            <div className="text-xs text-slate-500 pt-1.5 border-t border-slate-100">{l.actor} ({l.role})</div>
          </div>
        ))}
      </div>
    </div>
  );
}

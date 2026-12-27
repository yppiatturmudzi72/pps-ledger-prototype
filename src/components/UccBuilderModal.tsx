"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Plus,
  Trash2,
  Sliders,
  AlertCircle,
  Sparkles,
  FileSpreadsheet,
  Calculator,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Check,
} from "lucide-react";
import Select from "./Select";
import { NumericInput } from "./NumericInput";
import { fmtRp } from "@/lib/seed";
import type {
  LocationItem,
  ManagementFeeMode,
  PpnMode,
  UccComponentCalcType,
  UccComponentItem,
  UccConfig,
  UccSlaClause,
} from "@/lib/types";
import {
  MANAGEMENT_FEE_LABELS,
  PPN_MODE_LABELS,
  UCC_CALC_TYPE_LABELS,
  createPresetUccConfig,
  resolveLocationUccConfig,
  simulateUccConfigSample,
} from "@/lib/ucc";

interface UccBuilderModalProps {
  location: LocationItem;
  onClose: () => void;
  onSave: (locId: string, cfg: UccConfig) => { ok: boolean; error?: string };
}

type BuilderStep = 1 | 2 | 3 | 4 | 5;

const STEPS: { id: BuilderStep; short: string; title: string }[] = [
  { id: 1, short: "Tarif & Privasi", title: "Tarif Billing Klien & Privasi PIC Mitra" },
  { id: 2, short: "Komponen Biaya", title: "Komponen Biaya Kustom" },
  { id: 3, short: "Fee & Pajak", title: "Management Fee, PPN & PPh 23" },
  { id: 4, short: "Format Dokumen", title: "Format Dokumen & Penandatangan Berita Acara" },
  { id: 5, short: "Kontrak & SLA", title: "Kontrak & Service Level Agreement / SLA Mitra (Opsional)" },
];

export function UccBuilderModal({ location, onClose, onSave }: UccBuilderModalProps) {
  const [cfg, setCfg] = useState<UccConfig>(() => resolveLocationUccConfig(location));
  const [step, setStep] = useState<BuilderStep>(1);
  const [err, setErr] = useState<string | null>(null);
  const [simDays, setSimDays] = useState("22");
  const [simOt, setSimOt] = useState("4");

  const simResult = useMemo(
    () =>
      simulateUccConfigSample(
        cfg,
        Math.max(1, Number(simDays) || 22),
        8,
        Math.max(0, Number(simOt) || 0)
      ),
    [cfg, simDays, simOt]
  );

  const applyPreset = (preset: "simple_mandays" | "full_unit_cost") => {
    setErr(null);
    setCfg(createPresetUccConfig(location, preset));
  };

  const addComponentRow = () => {
    const newItem: UccComponentItem = {
      id: "cmp-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
      nama: "Komponen Baru",
      calcType: "flat_per_head",
      value: 50000,
      active: true,
      catatan: "",
    };
    setCfg((prev) => ({ ...prev, components: [...prev.components, newItem] }));
  };

  const updateComponent = (id: string, patch: Partial<UccComponentItem>) => {
    setCfg((prev) => ({
      ...prev,
      components: prev.components.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const removeComponent = (id: string) => {
    setCfg((prev) => ({
      ...prev,
      components: prev.components.filter((c) => c.id !== id),
    }));
  };

  const addSlaClause = () => {
    const newClause: UccSlaClause = {
      id: "sla-" + Date.now() + "-" + Math.random().toString(36).slice(2, 5),
      label: "",
      target: "",
      active: true,
    };
    setCfg((prev) => ({
      ...prev,
      customSlaClauses: [...(prev.customSlaClauses || []), newClause],
    }));
  };

  const updateSlaClause = (id: string, patch: Partial<UccSlaClause>) => {
    setCfg((prev) => ({
      ...prev,
      customSlaClauses: (prev.customSlaClauses || []).map((cl) =>
        cl.id === id ? { ...cl, ...patch } : cl
      ),
    }));
  };

  const removeSlaClause = (id: string) => {
    setCfg((prev) => ({
      ...prev,
      customSlaClauses: (prev.customSlaClauses || []).filter((cl) => cl.id !== id),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!cfg.billingDailyRate || cfg.billingDailyRate <= 0) {
      setStep(1);
      setErr("Tarif Billing Harian Penuh harus diisi lebih dari 0.");
      return;
    }
    if (!cfg.documentTitle.trim()) {
      setStep(4);
      setErr("Judul Dokumen UCC / Berita Acara wajib diisi.");
      return;
    }
    const res = onSave(location.id, cfg);
    if (!res.ok) {
      setErr(res.error || "Gagal menyimpan konfigurasi UCC.");
      return;
    }
    onClose();
  };

  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden text-sm"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-semibold text-base text-slate-900 truncate flex items-center gap-2">
              <Sliders className="w-4 h-4 text-brand shrink-0" />
              Builder UCC, Kontrak &amp; SLA Mitra — {location.nama}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Susun tarif billing, komponen biaya kustom, pajak, batas akses PIC Mitra, serta parameter kontrak &amp; SLA opsional.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 -m-1 rounded-md border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper Progress Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50/80 shrink-0 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">
              Tahap {step} dari {STEPS.length}: {STEPS[step - 1].short}
            </span>
            <span className="text-slate-500 tabular font-medium">{progressPct}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-brand rounded-full transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {STEPS.map((s) => {
              const isCurrent = step === s.id;
              const isPassed = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs transition cursor-pointer whitespace-nowrap shrink-0 border ${
                    isCurrent
                      ? "bg-brand text-white border-brand font-semibold"
                      : isPassed
                        ? "bg-white text-brand border-brand/30 font-medium hover:bg-brand/5"
                        : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900"
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold tabular shrink-0 ${
                      isCurrent
                        ? "bg-white/20 text-white"
                        : isPassed
                          ? "bg-brand/10 text-brand"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {isPassed ? <Check className="w-2.5 h-2.5" /> : s.id}
                  </span>
                  <span>{s.short}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y flex-1">
          {err && (
            <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{err}</span>
            </div>
          )}

          {/* Preset Bar */}
          <div className="mb-4 p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-brand shrink-0" /> Terapkan Template Cepat:
              </span>{" "}
              Isi otomatis struktur standar lalu sesuaikan komponen sesuai kontrak Mitra.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={() => applyPreset("simple_mandays")}
                className="btn-field w-full px-3.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:border-brand hover:text-brand cursor-pointer whitespace-nowrap"
              >
                Preset Simpel (Man-Days)
              </button>
              <button
                type="button"
                onClick={() => applyPreset("full_unit_cost")}
                className="btn-field w-full px-3.5 rounded-md border border-brand bg-brand/5 text-xs font-semibold text-brand hover:bg-brand/10 cursor-pointer whitespace-nowrap"
              >
                Preset Unit Cost Lengkap
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: Active Step Form (8 cols) */}
            <div className="lg:col-span-8 min-w-0">
              {/* STEP 1: Tarif Lapis 2 (Billing Klien) & Privasi PIC Mitra */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                    <h4 className="font-semibold text-sm text-slate-900">
                      1. Tarif Billing Klien &amp; Privasi PIC Mitra
                    </h4>
                    <span className="text-xs text-slate-500 tabular">
                      Upah Karyawan Internal:{" "}
                      <strong className="text-slate-700">{fmtRp(location.rate12h)}/hr</strong> (terpisah)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Tarif Billing Harian Penuh (Tagihan ke Mitra)*
                      </label>
                      <NumericInput
                        value={String(cfg.billingDailyRate)}
                        onValueChange={(v) => setCfg({ ...cfg, billingDailyRate: Number(v) || 0 })}
                        maxLength={9}
                        formatThousands
                        prefix="Rp"
                        required
                        className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Tarif Billing Lembur / Jam (Disetujui)
                      </label>
                      <NumericInput
                        value={String(cfg.billingOvertimeRate)}
                        onValueChange={(v) => setCfg({ ...cfg, billingOvertimeRate: Number(v) || 0 })}
                        maxLength={8}
                        formatThousands
                        prefix="Rp"
                        className="w-full px-3 py-2 rounded-md border border-slate-300 tabular"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 hover:bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.showPricingToMitra}
                        onChange={(e) => setCfg({ ...cfg, showPricingToMitra: e.target.checked })}
                        className="mt-0.5 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-800">
                          Tampilkan Harga &amp; Total UCC ke PIC Mitra
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                          Jika dimatikan, PIC Mitra hanya memeriksa kehadiran, jam kerja &amp; lembur (Man-Days saja).
                        </p>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 hover:bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.showPhotoGpsToMitra}
                        onChange={(e) => setCfg({ ...cfg, showPhotoGpsToMitra: e.target.checked })}
                        className="mt-0.5 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-800">
                          Izinkan PIC Mitra Lihat Foto &amp; Jarak GPS
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                          Membantu PIC Mitra memverifikasi bukti absensi lapangan secara transparan.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {/* STEP 2: Komponen Biaya Kustom */}
              {step === 2 && (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                    <div>
                      <h4 className="font-semibold text-sm text-slate-900">
                        2. Komponen Biaya Kustom ({cfg.components.length})
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Tambahkan BPJS, Provisi THR, Uang Makan/Transport, Seragam/APD, atau komponen kontrak lainnya.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addComponentRow}
                      className="btn-field inline-flex items-center gap-1 px-3 rounded-md border border-brand text-brand text-xs font-semibold hover:bg-brand/5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Komponen
                    </button>
                  </div>

                  {cfg.components.length === 0 ? (
                    <div className="p-5 rounded-md border border-dashed border-slate-300 text-center text-xs text-slate-500">
                      Belum ada komponen tambahan. Tagihan hanya menghitung Upah Dasar Billing &amp; Lembur.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {cfg.components.map((cmp) => {
                        const isPercent = cmp.calcType === "percent_of_base";
                        return (
                          <div
                            key={cmp.id}
                            className={`p-3 rounded-md border transition space-y-2.5 ${
                              cmp.active ? "border-slate-200 bg-white" : "border-slate-200/70 bg-slate-50 opacity-70"
                            }`}
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                              <div className="sm:col-span-5 flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={cmp.active}
                                  onChange={(e) => updateComponent(cmp.id, { active: e.target.checked })}
                                  aria-label={`Aktifkan ${cmp.nama}`}
                                  className="shrink-0"
                                />
                                <input
                                  type="text"
                                  value={cmp.nama}
                                  onChange={(e) => updateComponent(cmp.id, { nama: e.target.value })}
                                  placeholder="Nama komponen biaya"
                                  className="w-full px-2.5 rounded border border-slate-300 text-[13px]"
                                />
                              </div>
                              <div className="sm:col-span-4 min-w-0">
                                <Select
                                  value={cmp.calcType}
                                  onChange={(e) =>
                                    updateComponent(cmp.id, { calcType: e.target.value as UccComponentCalcType })
                                  }
                                  className="w-full px-2.5 rounded border border-slate-300 bg-white text-[13px]"
                                >
                                  {(Object.keys(UCC_CALC_TYPE_LABELS) as UccComponentCalcType[]).map((k) => (
                                    <option key={k} value={k}>
                                      {UCC_CALC_TYPE_LABELS[k]}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                              <div className="sm:col-span-3 flex items-center gap-1.5 min-w-0">
                                {isPercent ? (
                                  <div className="relative flex-1 min-w-0">
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      max="100"
                                      value={cmp.value}
                                      onChange={(e) =>
                                        updateComponent(cmp.id, { value: Number(e.target.value) || 0 })
                                      }
                                      className="w-full pr-7 pl-2.5 rounded border border-slate-300 text-[13px] tabular text-right"
                                    />
                                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                                      %
                                    </span>
                                  </div>
                                ) : (
                                  <NumericInput
                                    value={String(cmp.value)}
                                    onValueChange={(v) => updateComponent(cmp.id, { value: Number(v) || 0 })}
                                    maxLength={9}
                                    formatThousands
                                    prefix="Rp"
                                    className="flex-1 px-2.5 rounded border border-slate-300 text-[13px] tabular"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => removeComponent(cmp.id)}
                                  title="Hapus komponen"
                                  className="btn-field px-2.5 rounded border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <input
                              type="text"
                              value={cmp.catatan || ""}
                              onChange={(e) => updateComponent(cmp.id, { catatan: e.target.value })}
                              placeholder="Catatan / keterangan komponen (opsional, tampil di Berita Acara)"
                              className="w-full px-2.5 rounded border border-slate-200 bg-slate-50/70 text-xs text-slate-600"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: Management Fee, PPN & PPh 23 */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="pb-2.5 border-b border-slate-200">
                    <h4 className="font-semibold text-sm text-slate-900">
                      3. Management Fee, PPN &amp; PPh 23
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Atur besaran jasa pengelolaan, dasar pengenaan PPN, serta estimasi potongan PPh 23.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Skema Management Fee
                      </label>
                      <Select
                        value={cfg.managementFeeMode}
                        onChange={(e) =>
                          setCfg({ ...cfg, managementFeeMode: e.target.value as ManagementFeeMode })
                        }
                        className="w-full px-3 rounded-md border border-slate-300 bg-white"
                      >
                        {(Object.keys(MANAGEMENT_FEE_LABELS) as ManagementFeeMode[]).map((k) => (
                          <option key={k} value={k}>
                            {MANAGEMENT_FEE_LABELS[k]}
                          </option>
                        ))}
                      </Select>
                    </div>

                    {cfg.managementFeeMode !== "none" && (
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">
                          {cfg.managementFeeMode === "percent"
                            ? "Persentase Management Fee (%)"
                            : "Nominal Fee per Personel (Rp)"}
                        </label>
                        {cfg.managementFeeMode === "percent" ? (
                          <div className="relative">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              value={cfg.managementFeeValue}
                              onChange={(e) =>
                                setCfg({ ...cfg, managementFeeValue: Number(e.target.value) || 0 })
                              }
                              className="w-full pr-8 pl-3 rounded-md border border-slate-300 tabular"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                              %
                            </span>
                          </div>
                        ) : (
                          <NumericInput
                            value={String(cfg.managementFeeValue)}
                            onValueChange={(v) => setCfg({ ...cfg, managementFeeValue: Number(v) || 0 })}
                            maxLength={9}
                            formatThousands
                            prefix="Rp"
                            className="w-full px-3 rounded-md border border-slate-300 tabular"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Dasar Pengenaan PPN
                      </label>
                      <Select
                        value={cfg.ppnMode}
                        onChange={(e) => setCfg({ ...cfg, ppnMode: e.target.value as PpnMode })}
                        className="w-full px-3 rounded-md border border-slate-300 bg-white"
                      >
                        {(Object.keys(PPN_MODE_LABELS) as PpnMode[]).map((k) => (
                          <option key={k} value={k}>
                            {PPN_MODE_LABELS[k]}
                          </option>
                        ))}
                      </Select>
                    </div>

                    {cfg.ppnMode !== "none" && (
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Tarif PPN (%)</label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="30"
                            value={cfg.ppnPercent}
                            onChange={(e) => setCfg({ ...cfg, ppnPercent: Number(e.target.value) || 0 })}
                            className="w-full pr-8 pl-3 rounded-md border border-slate-300 tabular"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">%</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-[13px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.pph23Enabled}
                        onChange={(e) => setCfg({ ...cfg, pph23Enabled: e.target.checked })}
                      />
                      <span>Tampilkan estimasi potongan PPh 23 (dari Management Fee)</span>
                    </label>
                    {cfg.pph23Enabled && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-500">Tarif:</span>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="20"
                          value={cfg.pph23Percent}
                          onChange={(e) => setCfg({ ...cfg, pph23Percent: Number(e.target.value) || 0 })}
                          className="w-24 px-2.5 rounded border border-slate-300 bg-white text-xs tabular text-right"
                        />
                        <span className="text-xs text-slate-500">%</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 4: Judul Dokumen, Cutoff & Penandatangan */}
              {step === 4 && (
                <div className="space-y-4">
                  <div className="pb-2.5 border-b border-slate-200">
                    <h4 className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-brand shrink-0" />
                      4. Format Dokumen &amp; Penandatangan Berita Acara
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Sesuaikan judul dokumen cetak, keterangan cut-off, serta pihak penandatangan resmi.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Judul Dokumen UCC / Berita Acara*
                      </label>
                      <input
                        required
                        value={cfg.documentTitle}
                        onChange={(e) => setCfg({ ...cfg, documentTitle: e.target.value })}
                        className="w-full px-3 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Judul Dokumen Proforma Invoice
                      </label>
                      <input
                        value={cfg.invoiceTitle}
                        onChange={(e) => setCfg({ ...cfg, invoiceTitle: e.target.value })}
                        className="w-full px-3 rounded-md border border-slate-300"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Keterangan Periode Cut-Off
                      </label>
                      <input
                        value={cfg.cutoffLabel}
                        onChange={(e) => setCfg({ ...cfg, cutoffLabel: e.target.value })}
                        placeholder="Contoh: Tanggal 26 bulan lalu s/d 25 bulan berjalan"
                        className="w-full px-3 rounded-md border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Jabatan Penandatangan Vendor
                      </label>
                      <input
                        value={cfg.signers.vendorTitle}
                        onChange={(e) =>
                          setCfg({ ...cfg, signers: { ...cfg.signers, vendorTitle: e.target.value } })
                        }
                        className="w-full px-3 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Nama Penandatangan Vendor
                      </label>
                      <input
                        value={cfg.signers.vendorName}
                        onChange={(e) =>
                          setCfg({ ...cfg, signers: { ...cfg.signers, vendorName: e.target.value } })
                        }
                        className="w-full px-3 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Jabatan Penandatangan Mitra
                      </label>
                      <input
                        value={cfg.signers.mitraTitle}
                        onChange={(e) =>
                          setCfg({ ...cfg, signers: { ...cfg.signers, mitraTitle: e.target.value } })
                        }
                        className="w-full px-3 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Nama Penandatangan Mitra
                      </label>
                      <input
                        value={cfg.signers.mitraName}
                        onChange={(e) =>
                          setCfg({ ...cfg, signers: { ...cfg.signers, mitraName: e.target.value } })
                        }
                        className="w-full px-3 rounded-md border border-slate-300"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 5: Kontrak & SLA Mitra (Opsional) */}
              {step === 5 && (
                <div className="space-y-4">
                  <div className="pb-2.5 border-b border-slate-200">
                    <h4 className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-brand shrink-0" />
                      5. Kontrak &amp; Service Level Agreement / SLA Mitra (Opsional)
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Kosongkan kolom yang tidak berlaku pada kontrak mitra ini — bagian kosong otomatis disembunyikan dari dokumen cetak.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Nomor Kontrak / PKS / PO (Opsional)
                      </label>
                      <input
                        value={cfg.contractNumber || ""}
                        onChange={(e) => setCfg({ ...cfg, contractNumber: e.target.value })}
                        placeholder="Contoh: PKS/AGLP-MITRA/2026/001"
                        className="w-full px-3 rounded-md border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        NPWP Mitra (Opsional — untuk Invoice)
                      </label>
                      <input
                        value={cfg.mitraNpwp || ""}
                        onChange={(e) => setCfg({ ...cfg, mitraNpwp: e.target.value })}
                        placeholder="Kosongkan jika tidak diperlukan"
                        className="w-full px-3 rounded-md border border-slate-300 tabular"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Term of Payment / TOP (Hari)
                      </label>
                      <NumericInput
                        value={cfg.topDays ? String(cfg.topDays) : ""}
                        onValueChange={(v) => setCfg({ ...cfg, topDays: Number(v) || 0 })}
                        maxLength={3}
                        placeholder="Misal: 14 atau 30"
                        className="w-full px-3 rounded-md border border-slate-300 tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Target Kuota Personel (Org)
                      </label>
                      <NumericInput
                        value={cfg.slaTargetHeadcount ? String(cfg.slaTargetHeadcount) : ""}
                        onValueChange={(v) => setCfg({ ...cfg, slaTargetHeadcount: Number(v) || 0 })}
                        maxLength={4}
                        placeholder="Opsional"
                        className="w-full px-3 rounded-md border border-slate-300 tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 mb-1">
                        Target Min. Kehadiran (%)
                      </label>
                      <NumericInput
                        value={cfg.slaMinAttendancePercent ? String(cfg.slaMinAttendancePercent) : ""}
                        onValueChange={(v) =>
                          setCfg({ ...cfg, slaMinAttendancePercent: Math.min(100, Number(v) || 0) })
                        }
                        maxLength={3}
                        placeholder="Misal: 98"
                        className="w-full px-3 rounded-md border border-slate-300 tabular"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Klausul SLA Kustom ({(cfg.customSlaClauses || []).length})
                      </span>
                      <button
                        type="button"
                        onClick={addSlaClause}
                        className="btn-field inline-flex items-center gap-1 px-3 rounded-md border border-brand text-brand text-xs font-semibold hover:bg-brand/5 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambah Klausul SLA
                      </button>
                    </div>

                    {(cfg.customSlaClauses || []).length === 0 ? (
                      <div className="p-3.5 rounded-md border border-dashed border-slate-300 text-center text-xs text-slate-500">
                        Belum ada klausul SLA kustom. Tambahkan hanya jika kontrak mitra memiliki poin SLA khusus.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {(cfg.customSlaClauses || []).map((cl) => (
                          <div
                            key={cl.id}
                            className={`p-2.5 rounded-md border flex flex-col sm:flex-row items-stretch sm:items-center gap-2 ${
                              cl.active ? "border-slate-200 bg-white" : "border-slate-200/70 bg-slate-50 opacity-70"
                            }`}
                          >
                            <div className="flex items-center gap-2 sm:w-5/12">
                              <input
                                type="checkbox"
                                checked={cl.active}
                                onChange={(e) => updateSlaClause(cl.id, { active: e.target.checked })}
                                aria-label={`Aktifkan klausul ${cl.label || "SLA"}`}
                                className="shrink-0"
                              />
                              <input
                                type="text"
                                value={cl.label}
                                onChange={(e) => updateSlaClause(cl.id, { label: e.target.value })}
                                placeholder="Parameter (mis. SLA Penggantian Personel)"
                                className="w-full px-2.5 rounded border border-slate-300 text-xs"
                              />
                            </div>
                            <div className="flex items-center gap-1.5 sm:flex-1">
                              <input
                                type="text"
                                value={cl.target}
                                onChange={(e) => updateSlaClause(cl.id, { target: e.target.value })}
                                placeholder="Ketentuan / Target (mis. Maks. 2 hari kerja)"
                                className="w-full px-2.5 rounded border border-slate-300 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => removeSlaClause(cl.id)}
                                title="Hapus klausul SLA"
                                className="btn-field px-2.5 rounded border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: Live Unit Cost Simulator (4 cols) */}
            <div className="lg:col-span-4 lg:sticky lg:top-0">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                  <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                    <Calculator className="w-4 h-4 text-brand" /> Simulasi Unit Cost
                  </div>
                  <span className="text-[11px] font-semibold text-brand tabular">1 Personel</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-slate-500 mb-1">Hari Hadir</label>
                    <NumericInput
                      value={simDays}
                      onValueChange={setSimDays}
                      maxLength={2}
                      className="w-full px-2.5 rounded border border-slate-300 bg-white tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">Jam Lembur</label>
                    <NumericInput
                      value={simOt}
                      onValueChange={setSimOt}
                      maxLength={3}
                      className="w-full px-2.5 rounded border border-slate-300 bg-white tabular"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 text-xs pt-2 border-t border-slate-200">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Upah Dasar Billing</span>
                    <span className="tabular font-medium text-slate-900">{fmtRp(simResult.baseBilling)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Billing Lembur</span>
                    <span className="tabular font-medium text-slate-900">{fmtRp(simResult.otBilling)}</span>
                  </div>
                  {simResult.components.map((c) => (
                    <div key={c.id} className="flex justify-between gap-2">
                      <span className="text-slate-600 truncate">{c.nama}</span>
                      <span className="tabular text-slate-800 shrink-0">{fmtRp(c.nominal)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-200 font-medium">
                    <span className="text-slate-700">Subtotal Biaya Langsung</span>
                    <span className="tabular text-slate-900">{fmtRp(simResult.subtotal)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">
                      Management Fee
                      {cfg.managementFeeMode === "percent" ? ` (${cfg.managementFeeValue}%)` : ""}
                    </span>
                    <span className="tabular text-slate-900">{fmtRp(simResult.managementFee)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">
                      PPN {cfg.ppnMode === "none" ? "(0%)" : `${cfg.ppnPercent}%`}
                    </span>
                    <span className="tabular text-slate-900">{fmtRp(simResult.ppn)}</span>
                  </div>
                  {cfg.pph23Enabled && simResult.pph23 > 0 && (
                    <div className="flex justify-between gap-2 text-slate-600">
                      <span>Potongan PPh 23 ({cfg.pph23Percent}% Fee)</span>
                      <span className="tabular text-red-700">- {fmtRp(simResult.pph23)}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2 pt-2 border-t border-slate-300 text-[13px] font-bold text-brand">
                    <span>Grand Total Tagihan</span>
                    <span className="tabular">{fmtRp(simResult.netPayable)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0 bg-white">
          <div className={`grid gap-2 w-full sm:w-auto sm:flex sm:items-center ${step < 5 ? "grid-cols-2" : "grid-cols-1"}`}>
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1) as BuilderStep)}
              className="btn-field w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3.5 rounded-md border border-slate-300 text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" /> Sebelumnya
            </button>
            {step < 5 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(5, s + 1) as BuilderStep)}
                className="btn-field w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3.5 rounded-md border border-brand bg-brand/5 text-brand text-[13px] font-semibold hover:bg-brand/10 cursor-pointer whitespace-nowrap"
              >
                Lanjut <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="btn-field px-4 rounded-md border border-slate-300 text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn-field flex-1 sm:flex-initial px-4 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              Simpan Konfigurasi UCC
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

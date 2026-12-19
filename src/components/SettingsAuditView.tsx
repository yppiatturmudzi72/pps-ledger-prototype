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
} from "lucide-react";
import { useApp } from "@/lib/store";
import { fmtRp } from "@/lib/seed";
import type { LocationItem } from "@/lib/types";
import { NumericInput } from "./NumericInput";

interface LocationFormState {
  id: string | null; // null = new factory
  nama: string;
  kode: string;
  alamat: string;
  lat: string;
  lng: string;
  radiusMeters: string;
  rate12h: string;
  jamMasuk: string;
  jamPulang: string;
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
  jamMasuk: "08:00",
  jamPulang: "20:00",
  active: true,
};

export function SettingsView() {
  const { data, updateSettings, addBank, updateLocation, addLocation, resetDemoData, showToast } = useApp();
  const s = data.settings;
  const [bankInput, setBankInput] = useState("");
  const [bankErr, setBankErr] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState(String(s.koperasiOpenDay));
  const [closeDay, setCloseDay] = useState(String(s.koperasiCloseDay));
  const [limitPercent, setLimitPercent] = useState(String(s.limitPercent));
  const [flatAdminFee, setFlatAdminFee] = useState(String(s.flatAdminFee));

  // Factory Location & Geofence Modal State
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
      rate12h: String(l.rate12h),
      jamMasuk: l.jamMasuk,
      jamPulang: l.jamPulang,
      active: l.active,
    });
  };

  const openNewLocation = () => {
    setLocErr(null);
    setLocModal({ ...EMPTY_LOC_FORM });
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

    const payload = {
      nama: locModal.nama,
      kode: locModal.kode,
      alamat: locModal.alamat,
      lat: latNum,
      lng: lngNum,
      radiusMeters: Math.round(radiusNum),
      rate12h: rateNum,
      jamMasuk: locModal.jamMasuk || "08:00",
      jamPulang: locModal.jamPulang || "20:00",
      active: locModal.active,
    };

    const res = locModal.id ? updateLocation(locModal.id, payload) : addLocation(payload);
    if (!res.ok) {
      setLocErr(res.error || "Gagal menyimpan lokasi pabrik.");
      return;
    }
    setLocModal(null);
  };

  return (
    <div className="space-y-4">
      {/* SECTION 1: PENGATURAN LOKASI PABRIK & GEOFENCE ABSENSI FOTO */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div>
            <h2 className="font-semibold text-base tracking-tight text-slate-900">
              Lokasi Pabrik, Koordinat GPS &amp; Radius Absensi Foto ({data.locations.length})
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              Atur titik koordinat, radius geofence, jam shift, dan tarif setiap pabrik. Karyawan hanya bisa absen foto saat berada di dalam radius pabrik penempatannya.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewLocation}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Tambah Lokasi Pabrik
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {data.locations.map((l) => {
            const empCount = data.employees.filter((e) => e.lokasiId === l.id && e.status === "Aktif").length;
            return (
              <div
                key={l.id}
                className="p-4 rounded-lg border border-slate-200 hover:border-slate-300 transition flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 truncate">{l.nama}</div>
                      <div className="text-xs text-slate-500 tabular mt-0.5">
                        {l.kode} &middot; {empCount} karyawan aktif &middot;{" "}
                        <span className={l.active ? "text-teal-700 font-semibold" : "text-slate-400"}>
                          {l.active ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditLocation(l)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs text-slate-700 font-medium hover:border-brand hover:text-brand cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Atur GPS
                    </button>
                  </div>

                  <p className="text-[13px] text-slate-600 leading-relaxed">{l.alamat || "Alamat pabrik belum diatur"}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-slate-500">Titik GPS</div>
                    <div className="font-medium tabular text-slate-900 truncate mt-0.5">
                      {l.lat.toFixed(4)}, {l.lng.toFixed(4)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-slate-500">Radius / Shift</div>
                    <div className="font-medium tabular text-slate-900 mt-0.5">
                      {l.radiusMeters} m &middot; {l.jamMasuk}–{l.jamPulang}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500">Tarif 12 Jam</div>
                    <div className="font-semibold tabular text-slate-900 mt-0.5">{fmtRp(l.rate12h)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: JADWAL KOPERASI & MASTER BANK */}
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
                  {locModal.id ? `Pengaturan Pabrik — ${locModal.nama}` : "Tambah Lokasi Pabrik Baru"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Koordinat dan radius ini menjadi batas validasi absen foto karyawan.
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

              {/* Shift & Wage Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Tarif 12 Jam*</label>
                  <NumericInput
                    value={locModal.rate12h}
                    onValueChange={(v) => setLocModal({ ...locModal, rate12h: v })}
                    maxLength={7}
                    formatThousands
                    prefix="Rp"
                    required
                    className="w-full px-3 py-2 rounded-md border border-slate-300 font-medium"
                  />
                </div>
                <div className="min-w-0 overflow-hidden">
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Jam Masuk Shift</label>
                  <input
                    type="time"
                    value={locModal.jamMasuk}
                    onChange={(e) => setLocModal({ ...locModal, jamMasuk: e.target.value })}
                    className="w-full max-w-full min-w-0 px-3 py-2 rounded-md border border-slate-300 bg-white tabular"
                  />
                </div>
                <div className="min-w-0 overflow-hidden">
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Jam Pulang Shift</label>
                  <input
                    type="time"
                    value={locModal.jamPulang}
                    onChange={(e) => setLocModal({ ...locModal, jamPulang: e.target.value })}
                    className="w-full max-w-full min-w-0 px-3 py-2 rounded-md border border-slate-300 bg-white tabular"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={locModal.active}
                  onChange={(e) => setLocModal({ ...locModal, active: e.target.checked })}
                />
                <span className="text-slate-700">Lokasi pabrik aktif menerima absensi karyawan</span>
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500 inline-flex items-center gap-1 tabular">
                <Clock className="w-3.5 h-3.5" /> {fmtRp((Number(locModal.rate12h) || 0) / 12)}/jam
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
                  {locModal.id ? "Simpan Perubahan" : "Tambah Pabrik"}
                </button>
              </div>
            </div>
          </form>
        </div>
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
          {["Karyawan", "Absensi", "Koperasi", "Potongan", "Payroll", "Pengaturan"].map((m) => <option key={m} value={m}>{m}</option>)}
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

"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useApp } from "@/lib/store";
import type { ShiftDefinition } from "@/lib/types";
import { getShiftsForLocation } from "@/lib/workRules";
import { NumericInput } from "./NumericInput";
import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import { BottomSheet } from "./BottomSheet";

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

export function ShiftManagementPanel() {
  const { data, saveShift, deleteShift, updateLocationShifts, showToast } = useApp();
  const session = data.session!;
  const isSuperAdmin = session.role === "super_admin";
  const isKorlap = session.role === "korlap";
  const canEditMaster = isSuperAdmin;
  const canMapLocation = isSuperAdmin || isKorlap;

  const scopedLocations = isKorlap
    ? data.locations.filter((l) => l.id === session.lokasiId)
    : data.locations;

  const [shiftModal, setShiftModal] = useState<ShiftFormState | null>(null);
  const [shiftErr, setShiftErr] = useState<string | null>(null);
  const [mapErr, setMapErr] = useState<string | null>(null);
  const [locSearch, setLocSearch] = useState("");
  const [locFilter, setLocFilter] = useState<string>("all");
  const [showMasterMobile, setShowMasterMobile] = useState(false);

  const filteredLocations = useMemo(() => {
    const q = locSearch.trim().toLowerCase();
    return scopedLocations.filter((loc) => {
      if (q && !loc.nama.toLowerCase().includes(q) && !loc.kode.toLowerCase().includes(q)) {
        return false;
      }
      if (locFilter === "internal") return (loc.unitType || "mitra") === "internal";
      if (locFilter === "mitra") return (loc.unitType || "mitra") !== "internal";
      if (locFilter.startsWith("shift:")) {
        const targetShiftId = locFilter.slice(6);
        return getShiftsForLocation(data.shifts, loc).some((s) => s.id === targetShiftId);
      }
      return true;
    });
  }, [scopedLocations, locSearch, locFilter, data.shifts]);

  const pgLocs = usePaged(filteredLocations, 5);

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
    const stdH = Math.max(1, Math.min(24, Number(shiftModal.standardHours) || 8));
    const res = saveShift({
      id: shiftModal.id || undefined,
      kode: shiftModal.kode,
      nama: shiftModal.nama,
      jamMasuk: shiftModal.jamMasuk || "08:00",
      jamPulang: shiftModal.jamPulang || "16:00",
      standardHours: stdH,
      crossDay: shiftModal.crossDay,
      active: shiftModal.active,
    });
    if (!res.ok) {
      setShiftErr(res.error || "Gagal menyimpan shift.");
      return;
    }
    setShiftModal(null);
  };

  const handleDeleteShift = (sh: ShiftDefinition) => {
    const res = deleteShift(sh.id);
    if (!res.ok && res.error) {
      showToast(res.error);
    }
  };

  const handleToggleLocShift = (locId: string, shiftId: string) => {
    setMapErr(null);
    const loc = data.locations.find((l) => l.id === locId);
    if (!loc) return;
    const currentIds = getShiftsForLocation(data.shifts, loc).map((s) => s.id);
    const exists = currentIds.includes(shiftId);
    const nextIds = exists
      ? currentIds.filter((id) => id !== shiftId)
      : [...currentIds, shiftId];
    const res = updateLocationShifts(locId, nextIds);
    if (!res.ok) {
      setMapErr(res.error || "Gagal memperbarui shift perusahaan.");
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {/* SECTION A: MASTER DEFINISI SHIFT (disembunyikan default di HP agar tidak memakan ruang) */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-5 space-y-3 sm:space-y-4">
        <div
          className={`flex items-center justify-between gap-2 ${
            showMasterMobile ? "pb-3 border-b border-slate-100" : "md:pb-3.5 md:border-b md:border-slate-100"
          }`}
        >
          <div className="min-w-0">
            <h3 className="font-semibold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand shrink-0" />
              <span className="truncate">Master Shift Kerja ({data.shifts.length})</span>
            </h3>
            <p className="hidden md:block text-xs text-slate-500 mt-0.5 leading-relaxed">
              Kelola definisi jam masuk, jam pulang, durasi standar, dan penanda shift malam lintas hari.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canEditMaster && (
              <button
                type="button"
                onClick={openNewShift}
                className="hidden md:inline-flex btn-field items-center justify-center gap-1.5 px-3.5 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" /> Tambah Shift
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMasterMobile((v) => !v)}
              aria-expanded={showMasterMobile}
              className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <span>{showMasterMobile ? "Sembunyikan" : "Tampilkan"}</span>
              {showMasterMobile ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className={`${showMasterMobile ? "block" : "hidden"} md:block space-y-3`}>
          {canEditMaster && (
            <div className="md:hidden">
              <button
                type="button"
                onClick={openNewShift}
                className="btn-field w-full inline-flex items-center justify-center gap-1.5 px-3.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Tambah Master Shift
              </button>
            </div>
          )}
          <p className="md:hidden text-xs text-slate-500 leading-relaxed">
            Kelola definisi jam masuk, jam pulang, durasi standar, dan penanda shift malam lintas hari.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.shifts.map((sh) => {
              const locUsers = data.locations.filter((l) =>
                getShiftsForLocation(data.shifts, l).some((s) => s.id === sh.id)
              ).length;
              const empUsers = data.employees.filter(
                (e) => e.status === "Aktif" && e.defaultShiftId === sh.id
              ).length;
              return (
                <div
                  key={sh.id}
                  className="p-3.5 rounded-lg border border-slate-200 hover:border-slate-300 transition flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-[15px] text-slate-900">{sh.nama}</span>
                      <span className="text-xs font-semibold tabular text-brand">{sh.kode}</span>
                    </div>
                    <div className="text-xs text-slate-600 tabular">
                      {sh.jamMasuk} &ndash; {sh.jamPulang} WIB
                      {sh.crossDay ? " (Lintas hari +1h)" : ""} &middot; Standar {sh.standardHours} jam
                    </div>
                    <div className="text-xs text-slate-500 tabular">
                      Dipakai di {locUsers} perusahaan &middot; Default {empUsers} karyawan aktif
                    </div>
                  </div>
                  {canEditMaster && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditShift(sh)}
                        aria-label={`Ubah ${sh.nama}`}
                        className="p-2 rounded-md border border-slate-200 text-slate-600 hover:border-brand hover:text-brand cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {data.shifts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteShift(sh)}
                          aria-label={`Hapus ${sh.nama}`}
                          className="p-2 rounded-md border border-slate-200 text-slate-500 hover:border-red-300 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECTION B: PENUGASAN SHIFT AKTIF PER PERUSAHAAN */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="pb-3 border-b border-slate-100 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div>
            <h3 className="font-semibold text-base text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-brand shrink-0" />
              Penugasan Shift Aktif per Perusahaan ({filteredLocations.length}/{scopedLocations.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Pilih shift apa saja yang berlaku di setiap lokasi/mitra. Pilihan ini otomatis memfilter daftar shift pada Jadwal Roster &amp; Absensi Harian.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full lg:w-auto lg:min-w-[440px]">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={locSearch}
                onChange={(e) => setLocSearch(e.target.value)}
                placeholder="Cari perusahaan atau kode..."
                className="w-full pl-9 pr-3 rounded-md border border-slate-300 text-sm"
              />
            </div>
            <Select
              value={locFilter}
              onChange={(e) => setLocFilter(e.target.value)}
              className="w-full px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="all">Semua Perusahaan ({scopedLocations.length})</option>
              <option value="mitra">Mitra / Klien</option>
              <option value="internal">Unit Internal</option>
              {data.shifts.map((sh) => (
                <option key={sh.id} value={`shift:${sh.id}`}>
                  Aktif: {sh.kode} — {sh.nama}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {mapErr && (
          <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{mapErr}</span>
          </div>
        )}

        {filteredLocations.length === 0 ? (
          <div className="p-6 rounded-lg border border-dashed border-slate-300 text-center text-xs text-slate-500 space-y-2">
            <p>Tidak ada perusahaan yang cocok dengan pencarian atau filter shift yang dipilih.</p>
            {(locSearch || locFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setLocSearch("");
                  setLocFilter("all");
                }}
                className="text-brand font-semibold hover:underline cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pgLocs.rows.map((loc) => {
                const activeShifts = getShiftsForLocation(data.shifts, loc);
                const activeIds = new Set(activeShifts.map((s) => s.id));
                return (
                  <div
                    key={loc.id}
                    className="p-3.5 rounded-lg border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 truncate">{loc.nama}</div>
                        <div className="text-xs text-slate-500 tabular">
                          {loc.kode} &middot; {(loc.unitType || "mitra") === "internal" ? "Unit Internal" : "Mitra"} &middot;{" "}
                          {activeShifts.length} shift aktif
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {data.shifts.map((sh) => {
                        const checked = activeIds.has(sh.id);
                        return (
                          <button
                            key={sh.id}
                            type="button"
                            disabled={!canMapLocation}
                            onClick={() => handleToggleLocShift(loc.id, sh.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${
                              checked
                                ? "border-brand bg-brand/5 text-brand font-semibold"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                                checked
                                  ? "bg-brand border-brand text-white"
                                  : "border-slate-300 bg-white"
                              }`}
                            >
                              {checked && <Check className="w-2.5 h-2.5" />}
                            </span>
                            <span className="tabular">{sh.kode}</span>
                            <span className="text-slate-500 font-normal tabular">
                              ({sh.jamMasuk}–{sh.jamPulang})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="pt-2 border-t border-slate-100">
              <Pager p={pgLocs.pager} compact />
            </div>
          </div>
        )}
      </div>

      {/* DRAWER / BOTTOM SHEET TAMBAH & UBAH SHIFT (seragam dengan Tambah Sanggahan) */}
      <BottomSheet
        open={!!shiftModal}
        onClose={() => setShiftModal(null)}
        title={
          <>
            <Clock className="w-4 h-4 text-brand shrink-0" />
            <span>{shiftModal?.id ? "Ubah Master Shift" : "Tambah Master Shift"}</span>
          </>
        }
        subtitle="Atur jam masuk, jam pulang, durasi & penanda shift malam."
        footer={
          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setShiftModal(null)}
              className="btn-field px-4 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="master-shift-sheet-form"
              className="btn-field px-4 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
            >
              Simpan Shift
            </button>
          </div>
        }
      >
        {shiftModal && (
          <form id="master-shift-sheet-form" onSubmit={handleSaveShift} className="space-y-3 text-sm">
            {shiftErr && (
              <div className="p-2 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{shiftErr}</span>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Kode Shift</label>
                <input
                  required
                  type="text"
                  value={shiftModal.kode}
                  onChange={(e) => setShiftModal({ ...shiftModal, kode: e.target.value.toUpperCase() })}
                  placeholder="PG-8"
                  className="w-full px-2.5 rounded-md border border-slate-300 text-xs sm:text-sm uppercase tabular"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Nama Shift</label>
                <input
                  required
                  type="text"
                  value={shiftModal.nama}
                  onChange={(e) => setShiftModal({ ...shiftModal, nama: e.target.value })}
                  placeholder="Shift Pagi (8 Jam)"
                  className="w-full px-2.5 rounded-md border border-slate-300 text-xs sm:text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Jam Masuk</label>
                <input
                  required
                  type="time"
                  value={shiftModal.jamMasuk}
                  onChange={(e) => setShiftModal({ ...shiftModal, jamMasuk: e.target.value })}
                  className="w-full px-2 rounded-md border border-slate-300 text-xs sm:text-sm tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Jam Pulang</label>
                <input
                  required
                  type="time"
                  value={shiftModal.jamPulang}
                  onChange={(e) => setShiftModal({ ...shiftModal, jamPulang: e.target.value })}
                  className="w-full px-2 rounded-md border border-slate-300 text-xs sm:text-sm tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Durasi (Jam)</label>
                <NumericInput
                  value={shiftModal.standardHours}
                  onValueChange={(v) => setShiftModal({ ...shiftModal, standardHours: v })}
                  maxLength={2}
                  placeholder="8"
                  className="w-full px-2.5 rounded-md border border-slate-300 text-xs sm:text-sm tabular"
                />
              </div>
            </div>
            <label className="flex items-start gap-2.5 p-2.5 rounded-md border border-slate-200 bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={shiftModal.crossDay}
                onChange={(e) => setShiftModal({ ...shiftModal, crossDay: e.target.checked })}
                className="mt-0.5 rounded border-slate-300"
              />
              <div className="text-[11px] sm:text-xs">
                <div className="font-semibold text-slate-800">Shift Lintas Hari (Malam / +1 hari)</div>
                <div className="text-slate-500 mt-0.5">
                  Centang jika jam pulang melewati tengah malam (mis. 22:00 – 06:00).
                </div>
              </div>
            </label>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}

"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useState } from "react";
import { Plus, Search, Upload, X, Download, Layers, Check } from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, fmtDateId, fmtRp } from "@/lib/seed";
import { downloadExcel, readExcelFile } from "@/lib/excel";
import {
  getShiftsForLocation,
  resolveEmployeeWorkRule,
  resolveLocationDefaultWorkRule,
  resolveWorkRuleForLocation,
} from "@/lib/workRules";
import { StatusBadge } from "./ui";
import { NumericInput } from "./NumericInput";
import { AdminEmployeeDetailView } from "./AdminEmployeeDetailView";

export function EmployeesView({ initialLokasi }: { initialLokasi?: string }) {
  const {
    data,
    addEmployee,
    bulkUpdateEmployeeWorkRule,
    importSampleEmployees,
    importEmployeesFromExcel,
    resetEmployeePassword,
    showToast,
  } = useApp();
  const session = data.session!;
  const isKorlap = session.role === "korlap";
  const canEdit = session.role === "super_admin" || isKorlap;

  const [search, setSearch] = useState("");
  const [lokasi, setLokasi] = useState(isKorlap ? session.lokasiId || "loc-1" : initialLokasi || "");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importRows, setImportRows] = useState<
    {
      nik: string;
      noKk?: string;
      nama: string;
      lokasi?: string;
      bank?: string;
      noRek?: string;
      noHp?: string;
      tglJoin?: string;
    }[]
  >([]);
  const [importParseErr, setImportParseErr] = useState<string | null>(null);
  const [importResultErrors, setImportResultErrors] = useState<string[]>([]);
  const [addError, setAddError] = useState<string | null>(null);

  // Bulk work rule assignment selection
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [bulkRuleId, setBulkRuleId] = useState<string>("");

  // Strict numeric form fields + dynamic add-modal location
  const [addLokasiId, setAddLokasiId] = useState(isKorlap ? session.lokasiId || "loc-1" : data.locations[0]?.id || "loc-1");
  const [nikVal, setNikVal] = useState("");
  const [noKkVal, setNoKkVal] = useState("");
  const [noHpVal, setNoHpVal] = useState("");
  const [noRekVal, setNoRekVal] = useState("");

  const scopedLocs = isKorlap ? data.locations.filter((l) => l.id === session.lokasiId) : data.locations;
  const base = isKorlap ? data.employees.filter((e) => e.lokasiId === session.lokasiId) : data.employees;
  const q = search.toLowerCase();
  const filtered = base.filter((e) => {
    if (lokasi && e.lokasiId !== lokasi) return false;
    if (statusFilter && e.status !== statusFilter) return false;
    if (q && !(e.nama.toLowerCase().includes(q) || e.nik.includes(q) || e.noKk.includes(q))) return false;
    return true;
  });

  const aktif = base.filter((e) => e.status === "Aktif").length;
  const cuti = base.filter((e) => e.status === "Cuti").length;
  const nonaktif = base.filter((e) => e.status === "Resign" || e.status === "Nonaktif").length;

  const selectedEmp = selectedEmpId ? data.employees.find((e) => e.id === selectedEmpId) : null;

  const openAddModal = () => {
    setAddError(null);
    setAddLokasiId(lokasi || scopedLocs[0]?.id || "loc-1");
    setNikVal("");
    setNoKkVal("");
    setNoHpVal("");
    setNoRekVal("");
    setShowAdd(true);
  };

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleCheckAllVisible = (visibleIds: string[]) => {
    const allChecked = visibleIds.length > 0 && visibleIds.every((id) => checkedIds.includes(id));
    if (allChecked) {
      setCheckedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setCheckedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleApplyBulkRule = () => {
    if (checkedIds.length === 0) return;
    const res = bulkUpdateEmployeeWorkRule(checkedIds, bulkRuleId);
    if (res.ok) {
      setCheckedIds([]);
      setBulkRuleId("");
    }
  };

  const handleAdd = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAddError(null);
    if (nikVal.length !== 16) {
      setAddError("NIK wajib tepat 16 digit angka.");
      return;
    }
    if (noKkVal.length !== 16) {
      setAddError("No KK wajib tepat 16 digit angka.");
      return;
    }
    if (noHpVal.length < 10) {
      setAddError("No HP / WA minimal 10 digit angka.");
      return;
    }
    if (noRekVal.length < 6) {
      setAddError("No Rekening minimal 6 digit angka.");
      return;
    }
    const fd = new FormData(e.currentTarget);
    const res = addEmployee({
      nik: nikVal,
      noKk: noKkVal,
      nama: String(fd.get("nama")),
      tempatLahir: String(fd.get("tempatLahir")),
      tglLahir: String(fd.get("tglLahir")),
      alamat: String(fd.get("alamat")),
      noHp: noHpVal,
      pendidikan: String(fd.get("pendidikan")),
      ibuKandung: String(fd.get("ibuKandung")),
      tglJoin: String(fd.get("tglJoin")),
      lokasiId: String(fd.get("lokasiId")),
      salaryStructureId: String(fd.get("salaryStructureId") || "") || undefined,
      workRuleId: String(fd.get("workRuleId") || "") || undefined,
      defaultShiftId: String(fd.get("defaultShiftId") || "") || undefined,
      bank: String(fd.get("bank")),
      noRek: noRekVal,
    });
    if (!res.ok) setAddError(res.error || "Gagal menyimpan");
    else setShowAdd(false);
  };

  const pg = usePaged(filtered);

  if (selectedEmp) {
    return (
      <AdminEmployeeDetailView
        emp={selectedEmp}
        canEdit={canEdit}
        onBack={() => setSelectedEmpId(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Total</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{base.length}</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Aktif</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{aktif}</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Cuti</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{cuti}</div></div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Resign</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{nonaktif}</div></div>
      </div>

      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-[13px]">
        <div className="grid grid-cols-2 lg:flex lg:flex-wrap items-center gap-2 flex-1">
          <div className="relative col-span-2 lg:w-56">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIK, No KK..."
              className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 focus:outline-none focus:border-brand"
            />
          </div>
          <Select
            disabled={isKorlap}
            value={lokasi}
            onChange={(e) => setLokasi(e.target.value)}
            className="lg:w-48 px-3 py-2 rounded-md border border-slate-300 bg-white disabled:bg-slate-50"
          >
            <option value="">Semua Lokasi</option>
            {scopedLocs.map((l) => (
              <option key={l.id} value={l.id}>{l.nama}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="lg:w-40 px-3 py-2 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Status</option>
            {["Aktif", "Cuti", "Nonaktif", "Resign"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
        </div>

        {canEdit && (
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <button
              onClick={async () => {
                try {
                  await downloadExcel({
                    filename: `daftar_karyawan_${TODAY_DATE}.xlsx`,
                    sheetName: "Data Karyawan",
                    title: "Daftar Master Karyawan",
                    subtitle: `${data.settings.companyName} • Diekspor pada ${fmtDateId(TODAY_DATE)}`,
                    columns: [
                      { header: "NIK", kind: "text" },
                      { header: "No KK", kind: "text" },
                      { header: "Nama Lengkap", kind: "text" },
                      { header: "Lokasi Penempatan", kind: "text" },
                      { header: "No HP", kind: "text" },
                      { header: "Bank", kind: "text" },
                      { header: "No Rekening", kind: "text" },
                      { header: "Tanggal Join", kind: "date" },
                      { header: "Status", kind: "text", align: "center" },
                    ],
                    rows: filtered.map((e) => [
                      e.nik,
                      e.noKk,
                      e.nama,
                      data.locations.find((l) => l.id === e.lokasiId)?.nama || "",
                      e.noHp,
                      e.bank,
                      e.noRek,
                      e.tglJoin,
                      e.status,
                    ]),
                  });
                  showToast("Daftar karyawan Excel (.xlsx) berhasil diunduh.");
                } catch {
                  showToast("Gagal membuat file Excel. Coba ulangi.");
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" /> Export Excel
            </button>
            <button
              onClick={() => {
                setImportFileName("");
                setImportRows([]);
                setImportParseErr(null);
                setImportResultErrors([]);
                setShowImport(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" /> Import Excel
            </button>
            <button onClick={openAddModal} className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap">
              <Plus className="w-4 h-4" /> Tambah
            </button>
          </div>
        )}
      </div>

      {/* Bar Ubah Skema Kerja Massal (muncul saat ada karyawan diceklis) */}
      {canEdit && checkedIds.length > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-lg p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-[13px]">
          <div className="flex items-center gap-2 text-slate-800">
            <Layers className="w-4 h-4 text-brand shrink-0" />
            <span>
              <strong className="tabular text-brand">{checkedIds.length} karyawan</strong> dipilih untuk ubah skema kerja massal:
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={bulkRuleId}
              onChange={(e) => setBulkRuleId(e.target.value)}
              className="w-full sm:w-64 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
            >
              <option value="">Ikuti Default Perusahaan Masing-Masing</option>
              {data.workRules.map((wr) => (
                <option key={wr.id} value={wr.id}>
                  Pengecualian: {wr.nama}
                  {wr.useCustomDailyRate ? ` (Tarif Khusus ${fmtRp(wr.dailyRate)})` : " (Ikuti Tarif Perusahaan)"}
                </option>
              ))}
            </Select>
            <button
              type="button"
              onClick={handleApplyBulkRule}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" /> Terapkan Skema
            </button>
            <button
              type="button"
              onClick={() => setCheckedIds([])}
              className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs text-slate-700 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Cards (< xl so 7-column table never overflows horizontally) */}
      <div className="xl:hidden space-y-2.5 text-sm">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">Tidak ada karyawan sesuai filter.</div>
        ) : (
          pg.rows.map((e) => {
            const loc = data.locations.find((l) => l.id === e.lokasiId);
            const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
            const isCustom = Boolean(e.workRuleId);
            const isChecked = checkedIds.includes(e.id);
            return (
              <div key={e.id} onClick={() => setSelectedEmpId(e.id)} className={`bg-white border rounded-lg p-4 space-y-2.5 cursor-pointer transition ${isChecked ? "border-brand ring-1 ring-brand/20" : "border-slate-200 hover:border-slate-300"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {canEdit && (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(ev) => ev.stopPropagation()}
                        onChange={() => toggleCheck(e.id)}
                        aria-label={`Pilih ${e.nama}`}
                        className="mt-1 accent-[#0F2D52] cursor-pointer shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 truncate">{e.nama}</div>
                      <div className="text-xs text-slate-500 tabular mt-0.5">NIK: {e.nik}</div>
                    </div>
                  </div>
                  <StatusBadge status={e.status} />
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-100 text-[13px]">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">Lokasi &amp; Skema</div>
                    <div className="font-medium text-slate-900 truncate">{loc?.nama}</div>
                    <div className="text-xs text-slate-500 tabular truncate">
                      {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot;{" "}
                      <span className={isCustom ? "text-amber-700 font-semibold" : "text-slate-500"}>
                        {isCustom ? "Khusus" : "Default"}
                      </span>
                    </div>
                  </div>
                  <div className="min-w-0"><div className="text-xs text-slate-500">Rekening</div><div className="tabular text-slate-800 truncate">{e.bank} &bull; {e.noRek}</div></div>
                </div>
                <div className="flex gap-2 pt-1 text-[13px]" onClick={(ev) => ev.stopPropagation()}>
                  <button onClick={() => setSelectedEmpId(e.id)} className="flex-1 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer">Detail &amp; Absensi</button>
                  {canEdit && (
                    <button onClick={() => resetEmployeePassword(e.id)} className="px-3.5 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer">Reset PW</button>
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
              {canEdit && (
                <th scope="col" className="py-3 pl-3 pr-1 w-8">
                  <input
                    type="checkbox"
                    checked={pg.rows.length > 0 && pg.rows.every((e) => checkedIds.includes(e.id))}
                    onChange={() => toggleCheckAllVisible(pg.rows.map((e) => e.id))}
                    aria-label="Pilih semua karyawan di halaman ini"
                    className="accent-[#0F2D52] cursor-pointer"
                  />
                </th>
              )}
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Karyawan &amp; NIK</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Lokasi &amp; Skema</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Kontak &amp; Bank</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Pend.</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Join</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Status</th>
              <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {pg.rows.map((e) => {
              const loc = data.locations.find((l) => l.id === e.lokasiId);
              const rule = resolveEmployeeWorkRule(data.workRules, data.locations, e);
              const isCustom = Boolean(e.workRuleId);
              const isChecked = checkedIds.includes(e.id);
              return (
                <tr key={e.id} onClick={() => setSelectedEmpId(e.id)} className={`hover:bg-slate-50 cursor-pointer ${isChecked ? "bg-sky-50/40" : ""}`}>
                  {canEdit && (
                    <td className="py-3 pl-3 pr-1" onClick={(ev) => ev.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleCheck(e.id)}
                        aria-label={`Pilih ${e.nama}`}
                        className="accent-[#0F2D52] cursor-pointer"
                      />
                    </td>
                  )}
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className="font-semibold text-slate-900">{e.nama}</div>
                    <div className="text-xs text-slate-500 tabular">{e.nik}</div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className="text-slate-900">{loc?.nama}</div>
                    <div className="text-xs text-slate-500 tabular">
                      {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot; {fmtRp(rule.dailyRate)}/hr &middot;{" "}
                      <span className={isCustom ? "text-amber-700 font-semibold" : "text-slate-500"}>
                        {isCustom ? "Khusus" : "Default"}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className="tabular text-slate-900">{e.noHp}</div>
                    <div className="text-xs text-slate-500 tabular">{e.bank} &bull; {e.noRek}</div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap text-slate-700">{e.pendidikan}</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap tabular text-slate-700">{fmtDateId(e.tglJoin)}</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap"><StatusBadge status={e.status} /></td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right space-x-1.5 whitespace-nowrap" onClick={(ev) => ev.stopPropagation()}>
                    <button onClick={() => setSelectedEmpId(e.id)} className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium hover:bg-slate-100 cursor-pointer">Detail</button>
                    {canEdit && <button onClick={() => resetEmployeePassword(e.id)} className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium hover:bg-slate-100 cursor-pointer">Reset PW</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Pager p={pg.pager} />

      {/* Add Employee Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 overflow-hidden overscroll-none" onClick={(e) => e.target === e.currentTarget && setShowAdd(false)}>
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="font-semibold text-base text-slate-900">Tambah Karyawan Baru</h3>
              <button onClick={() => setShowAdd(false)} aria-label="Tutup" className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAdd} className="p-5 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-3.5 text-sm">
              {addError && <div className="p-3 rounded-md bg-red-50 text-red-700 border border-red-200 text-[13px]">{addError}</div>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">NIK (16 Digit)*</label>
                  <NumericInput
                    name="nik"
                    value={nikVal}
                    onValueChange={setNikVal}
                    exactLength={16}
                    showCounter
                    required
                    placeholder="320401xxxxxxxxxx"
                    className="w-full px-3 py-2 rounded-md border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">No KK (16 Digit)*</label>
                  <NumericInput
                    name="noKk"
                    value={noKkVal}
                    onValueChange={setNoKkVal}
                    exactLength={16}
                    showCounter
                    required
                    placeholder="320401xxxxxxxxxx"
                    className="w-full px-3 py-2 rounded-md border border-slate-300"
                  />
                </div>
                <div><label className="block text-[13px] font-medium text-slate-700 mb-1">Nama Lengkap*</label><input name="nama" required className="w-full px-3 py-2 rounded-md border border-slate-300" /></div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">No HP / WA*</label>
                  <NumericInput
                    name="noHp"
                    value={noHpVal}
                    onValueChange={setNoHpVal}
                    minLength={10}
                    maxLength={15}
                    showCounter
                    required
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3 py-2 rounded-md border border-slate-300"
                  />
                </div>
                <div><label className="block text-[13px] font-medium text-slate-700 mb-1">Tempat Lahir*</label><input name="tempatLahir" defaultValue="Bandung" required className="w-full px-3 py-2 rounded-md border border-slate-300" /></div>
                <div className="min-w-0 overflow-hidden"><label className="block text-[13px] font-medium text-slate-700 mb-1">Tanggal Lahir*</label><input name="tglLahir" type="date" defaultValue="1998-05-10" required className="w-full max-w-full min-w-0 px-3 py-2 rounded-md border border-slate-300 bg-white" /></div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Lokasi*</label>
                  <Select
                    name="lokasiId"
                    value={addLokasiId}
                    onChange={(e) => setAddLokasiId(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                  >
                    {scopedLocs.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Pendidikan*</label>
                  <Select name="pendidikan" defaultValue="SMA/SMK" className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                    {["SD", "SMP", "SMA/SMK", "D3", "S1", "S2"].map((p) => <option key={p} value={p}>{p}</option>)}
                  </Select>
                </div>
                {(() => {
                  const chosenLoc = data.locations.find((l) => l.id === addLokasiId);
                  const defRule = resolveLocationDefaultWorkRule(data.workRules, chosenLoc);
                  const locShifts = getShiftsForLocation(data.shifts, chosenLoc);
                  const locStructures = (data.salaryStructures || []).filter(
                    (s) => s.active && (!s.lokasiId || s.lokasiId === addLokasiId)
                  );
                  return (
                    <>
                      <div className="sm:col-span-2">
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Struktur Gaji (Tunjangan &amp; BPJS Otomatis)</label>
                        <Select name="salaryStructureId" defaultValue="" className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                          <option value="">Ikuti Struktur Default Perusahaan</option>
                          {locStructures.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.nama} ({fmtRp(st.dailyRate)}/hr)
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Skema Kerja &amp; Upah</label>
                        <Select name="workRuleId" defaultValue="" className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                          <option value="">Ikuti Default Perusahaan ({defRule.nama} · {fmtRp(defRule.dailyRate)})</option>
                          {data.workRules.map((wr) => {
                            const eff = resolveWorkRuleForLocation(wr, chosenLoc);
                            return (
                              <option key={wr.id} value={wr.id}>
                                Pengecualian: {wr.nama} ({fmtRp(eff.dailyRate)})
                              </option>
                            );
                          })}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 mb-1">Shift Default*</label>
                        <Select name="defaultShiftId" defaultValue={locShifts[0]?.id || data.shifts[0]?.id} className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                          {locShifts.map((sh) => (
                            <option key={sh.id} value={sh.id}>
                              {sh.nama} ({sh.jamMasuk}–{sh.jamPulang})
                            </option>
                          ))}
                        </Select>
                      </div>
                    </>
                  );
                })()}
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Bank*</label>
                  <Select name="bank" className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                    {data.banks.map((b) => <option key={b} value={b}>{b}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">No Rekening*</label>
                  <NumericInput
                    name="noRek"
                    value={noRekVal}
                    onValueChange={setNoRekVal}
                    minLength={6}
                    maxLength={20}
                    showCounter
                    required
                    placeholder="Hanya angka rekening"
                    className="w-full px-3 py-2 rounded-md border border-slate-300"
                  />
                </div>
                <div><label className="block text-[13px] font-medium text-slate-700 mb-1">Ibu Kandung*</label><input name="ibuKandung" required className="w-full px-3 py-2 rounded-md border border-slate-300" /></div>
                <div className="min-w-0 overflow-hidden"><label className="block text-[13px] font-medium text-slate-700 mb-1">Tanggal Join*</label><input name="tglJoin" type="date" defaultValue={TODAY_DATE} required className="w-full max-w-full min-w-0 px-3 py-2 rounded-md border border-slate-300 bg-white" /></div>
              </div>
              <div><label className="block text-[13px] font-medium text-slate-700 mb-1">Alamat*</label><textarea name="alamat" rows={2} required className="w-full px-3 py-2 rounded-md border border-slate-300" /></div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowAdd(false)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Modal (Excel .xlsx) */}
      {showImport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setShowImport(false)}>
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden text-sm">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="font-semibold text-base text-slate-900">Import Massal Karyawan (Excel)</h3>
              <button onClick={() => setShowImport(false)} aria-label="Tutup" className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3.5 overflow-y-auto">
              <p className="text-[13px] text-slate-500 leading-relaxed">
                Unggah file Excel (<strong>.xlsx</strong>) sesuai template. Kolom NIK, No KK, No Rekening, dan No HP otomatis diformat sebagai teks agar tidak berubah menjadi notasi ilmiah (seperti 3.20401E+15).
              </p>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-slate-700">Pilih File Excel (.xlsx)</label>
                <input
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    setImportParseErr(null);
                    setImportResultErrors([]);
                    if (!file) {
                      setImportFileName("");
                      setImportRows([]);
                      return;
                    }
                    setImportFileName(file.name);
                    try {
                      const parsed = await readExcelFile(file);
                      const mapped = parsed.rows.map((r) => ({
                        nik: r.nik || r.nik_16_digit || "",
                        noKk: r.no_kk || r.nokk || r.kk || "",
                        nama: r.nama || r.nama_lengkap || "",
                        lokasi: r.lokasi || r.lokasi_penempatan || r.unit || "",
                        bank: r.bank || r.nama_bank || "",
                        noRek: r.no_rek || r.norek || r.no_rekening || r.rekening || "",
                        noHp: r.no_hp || r.nohp || r.hp || r.telepon || "",
                        tglJoin: r.tgl_join || r.tanggal_join || r.tgl_masuk || "",
                      }));
                      if (mapped.length === 0) {
                        setImportParseErr("File tidak berisi baris data karyawan di bawah header.");
                        setImportRows([]);
                        return;
                      }
                      setImportRows(mapped);
                    } catch (err) {
                      setImportRows([]);
                      setImportParseErr(
                        err instanceof Error ? err.message : "Gagal membaca file Excel (.xlsx). Pastikan file sesuai template."
                      );
                    }
                  }}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white text-[13px]"
                />
              </div>

              {importParseErr && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs">
                  {importParseErr}
                </div>
              )}

              {importRows.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-2 text-[13px]">
                  <div className="font-semibold text-slate-900">
                    Pratinjau {importRows.length} Baris dari {importFileName}
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {importRows.slice(0, 8).map((r, i) => (
                      <div key={`${r.nik}-${i}`} className="flex justify-between items-center gap-2 text-xs">
                        <span className="truncate">
                          <strong className="text-slate-800">{r.nama || "(Tanpa Nama)"}</strong> &bull;{" "}
                          <span className="tabular text-slate-500">{r.nik || "-"}</span>
                        </span>
                        <span className="text-slate-500 shrink-0">{r.lokasi || "Default"}</span>
                      </div>
                    ))}
                    {importRows.length > 8 && (
                      <div className="text-xs text-slate-500 pt-1">
                        +{importRows.length - 8} baris lainnya siap divalidasi saat import.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {importResultErrors.length > 0 && (
                <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1 max-h-32 overflow-y-auto">
                  <div className="font-semibold">Catatan Validasi:</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {importResultErrors.map((msg, i) => (
                      <li key={i}>{msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {importRows.length === 0 && !importParseErr && (
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 space-y-2 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">Belum punya file Excel?</span>
                    <button
                      type="button"
                      onClick={() => {
                        importSampleEmployees();
                        setShowImport(false);
                      }}
                      className="text-xs font-medium text-brand underline hover:text-brand-hover cursor-pointer"
                    >
                      Coba 2 Data Contoh
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Unduh Template Excel di bawah, isi data karyawan (kolom angka otomatis tersimpan sebagai teks), lalu unggah kembali di sini.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-slate-100 text-[13px]">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadExcel({
                        filename: "template_import_karyawan.xlsx",
                        sheetName: "Template Karyawan",
                        columns: [
                          { header: "nik", kind: "text", minWidth: 20 },
                          { header: "no_kk", kind: "text", minWidth: 20 },
                          { header: "nama", kind: "text", minWidth: 24 },
                          { header: "lokasi", kind: "text", minWidth: 22 },
                          { header: "bank", kind: "text", minWidth: 12 },
                          { header: "no_rek", kind: "text", minWidth: 20 },
                          { header: "no_hp", kind: "text", minWidth: 16 },
                          { header: "tgl_join", kind: "date", minWidth: 14 },
                        ],
                        rows: [
                          [
                            "3204120102990021",
                            "3204120102990099",
                            "Ilham Maulana",
                            data.locations[0]?.nama || "DC JNT KATAPANG",
                            "BCA",
                            "2820410099",
                            "081220110021",
                            TODAY_DATE,
                          ],
                        ],
                        preformatBlankRows: 200,
                        autoFilter: false,
                      });
                      showToast("Template Excel (.xlsx) berhasil diunduh.");
                    } catch {
                      showToast("Gagal membuat template Excel.");
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Template Excel
                </button>
                <button
                  type="button"
                  disabled={importRows.length === 0}
                  onClick={() => {
                    const res = importEmployeesFromExcel(importRows);
                    if (res.errors.length > 0) {
                      setImportResultErrors(res.errors);
                      if (res.added > 0) setImportRows([]);
                    } else {
                      setShowImport(false);
                    }
                  }}
                  className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Konfirmasi Import
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

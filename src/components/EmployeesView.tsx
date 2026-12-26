"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useState } from "react";
import { Plus, Search, Upload, X, Download, Layers, Check, FileText, UserCheck, UserX, CreditCard, Zap, ClipboardList } from "lucide-react";
import { useApp, type EmployeeExcelImportRow } from "@/lib/store";
import { TODAY_DATE, fmtDateId, fmtRp } from "@/lib/seed";
import { downloadExcel, readExcelFile } from "@/lib/excel";
import { formatFileSize } from "@/lib/imageUtils";
import {
  getShiftsForLocation,
  resolveEmployeeWorkRule,
  resolveLocationDefaultWorkRule,
  resolveWorkRuleForLocation,
} from "@/lib/workRules";
import type { Employee } from "@/lib/types";
import { canViewInternalStaff, getSessionScopedLocationIds } from "@/lib/staffConfig";
import { resolveEmployeeSalaryStructure } from "@/lib/payrollConfig";
import { getEmployeeContractStatus } from "@/lib/hrPayrollExtras";
import { CvPdfPreviewModal, KtpPreviewModal, StatusBadge } from "./ui";
import { NumericInput } from "./NumericInput";
import { AdminEmployeeDetailView } from "./AdminEmployeeDetailView";

export function EmployeesView({ initialLokasi }: { initialLokasi?: string }) {
  const {
    data,
    addEmployee,
    approveEmployee,
    rejectEmployee,
    bulkUpdateEmployeeWorkRule,
    importSampleEmployees,
    importEmployeesFromExcel,
    resetEmployeePassword,
    showToast,
  } = useApp();
  const session = data.session!;
  const isKorlap = session.role === "korlap";
  const canEdit = session.role === "super_admin" || session.role === "hr_admin" || isKorlap;
  const canSeeInternal = canViewInternalStaff(session);
  const scopedLocIds = getSessionScopedLocationIds(session);

  const [listTab, setListTab] = useState<"master" | "pending">("master");
  const [groupFilter, setGroupFilter] = useState<"all" | "internal" | "mitra">("all");
  const [search, setSearch] = useState("");
  const [lokasi, setLokasi] = useState(
    scopedLocIds && scopedLocIds.length === 1 ? scopedLocIds[0] : initialLokasi || ""
  );
  const [statusFilter, setStatusFilter] = useState("");
  const [contractFilter, setContractFilter] = useState<"" | "expiring" | "expired" | "PKWT" | "PKWTT">("");
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Employee | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewCvEmp, setPreviewCvEmp] = useState<Employee | null>(null);
  const [previewKtpEmp, setPreviewKtpEmp] = useState<Employee | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importMode, setImportMode] = useState<"cepat" | "lengkap" | null>(null);
  const [importInputKey, setImportInputKey] = useState(0);
  const [importFileName, setImportFileName] = useState("");
  const [importRows, setImportRows] = useState<EmployeeExcelImportRow[]>([]);
  const [importParseErr, setImportParseErr] = useState<string | null>(null);
  const [importResultErrors, setImportResultErrors] = useState<string[]>([]);
  const [addError, setAddError] = useState<string | null>(null);

  // Bulk work rule assignment selection
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [bulkRuleId, setBulkRuleId] = useState<string>("");

  // Strict numeric form fields + dynamic add-modal location
  const [addLokasiId, setAddLokasiId] = useState(
    scopedLocIds?.[0] || data.locations[0]?.id || "loc-1"
  );
  const [nikVal, setNikVal] = useState("");
  const [noKkVal, setNoKkVal] = useState("");
  const [noHpVal, setNoHpVal] = useState("");
  const [noRekVal, setNoRekVal] = useState("");

  const scopedLocs = scopedLocIds
    ? data.locations.filter((l) => scopedLocIds.includes(l.id))
    : data.locations;
  const allScoped = data.employees.filter((e) => {
    if (!canSeeInternal && e.isInternalStaff) return false;
    if (scopedLocIds && !scopedLocIds.includes(e.lokasiId)) return false;
    return true;
  });
  const pendingList = allScoped
    .filter((e) => e.status === "Menunggu ACC")
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));
  const rejectedList = allScoped
    .filter((e) => e.status === "Ditolak")
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));
  const base = allScoped
    .filter((e) => e.status !== "Menunggu ACC" && e.status !== "Ditolak")
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));

  const internalCount = base.filter((e) => e.isInternalStaff).length;
  const mitraEmpCount = base.filter((e) => !e.isInternalStaff).length;

  const q = search.toLowerCase();
  const filtered = base
    .filter((e) => {
      if (canSeeInternal && groupFilter === "internal" && !e.isInternalStaff) return false;
      if (canSeeInternal && groupFilter === "mitra" && e.isInternalStaff) return false;
      if (lokasi && e.lokasiId !== lokasi) return false;
      if (statusFilter && e.status !== statusFilter) return false;
      if (contractFilter) {
        const cs = getEmployeeContractStatus(e, TODAY_DATE);
        if (contractFilter === "expiring" && !(cs.level === "expired" || cs.level === "critical" || cs.level === "warning")) return false;
        if (contractFilter === "expired" && cs.level !== "expired") return false;
        if (contractFilter === "PKWT" && cs.contractType !== "PKWT") return false;
        if (contractFilter === "PKWTT" && cs.contractType !== "PKWTT") return false;
      }
      if (
        q &&
        !(
          e.nama.toLowerCase().includes(q) ||
          e.nik.includes(q) ||
          e.noKk.includes(q) ||
          (e.jabatan || "").toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }));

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
      jabatan: String(fd.get("jabatan") || "").trim() || undefined,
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
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500 uppercase tracking-wide">Nonaktif / Resign</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{nonaktif}</div></div>
      </div>

      {/* Sub-tab: Data Karyawan (A-Z) | Menunggu ACC Pendaftaran */}
      {canEdit && (
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3 flex-nowrap">
          <button
            type="button"
            onClick={() => setListTab("master")}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-[13px] font-semibold cursor-pointer transition whitespace-nowrap ${
              listTab === "master"
                ? "bg-brand text-white shadow-xs"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span>Data Karyawan</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[11px] tabular leading-none ${
                listTab === "master" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              {base.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setListTab("pending")}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-[13px] font-semibold cursor-pointer transition whitespace-nowrap ${
              listTab === "pending"
                ? "bg-brand text-white shadow-xs"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>Menunggu ACC</span>
            {pendingList.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] tabular leading-none font-bold ${
                  listTab === "pending" ? "bg-amber-400 text-slate-900" : "bg-amber-100 text-amber-800"
                }`}
              >
                {pendingList.length}
              </span>
            )}
          </button>
        </div>
      )}

      {listTab === "pending" && canEdit ? (
        <div className="space-y-4">
          {pendingList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-1">
              <div className="font-semibold text-slate-800 text-sm">Tidak ada pendaftaran baru</div>
              <div className="text-xs text-slate-500">
                Pendaftaran mandiri dari halaman login karyawan akan tampil di sini untuk di-ACC Admin.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {pendingList.map((e) => {
                const loc = data.locations.find((l) => l.id === e.lokasiId);
                return (
                  <div key={e.id} className="bg-white border border-amber-200 rounded-xl p-4 space-y-3 text-sm">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 font-bold text-sm flex items-center justify-center shrink-0">
                          {(e.nama.trim()[0] || "K").toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[15px] text-slate-900 truncate">{e.nama}</div>
                          <div className="text-xs text-slate-500 tabular truncate">
                            NIK {e.nik} &bull; Daftar: {e.registeredAt || fmtDateId(e.tglJoin)}
                          </div>
                        </div>
                      </div>
                      <StatusBadge status={e.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-2.5 border-t border-slate-100">
                      <div><span className="text-slate-500">No KK:</span> <span className="tabular font-medium text-slate-800">{e.noKk}</span></div>
                      <div><span className="text-slate-500">No HP:</span> <span className="tabular font-medium text-slate-800">{e.noHp}</span></div>
                      <div><span className="text-slate-500">Unit:</span> <span className="font-medium text-slate-800">{loc?.nama || "-"}</span></div>
                      <div><span className="text-slate-500">Pendidikan:</span> <span className="font-medium text-slate-800">{e.pendidikan}</span></div>
                      <div className="col-span-2"><span className="text-slate-500">Rekening:</span> <span className="tabular font-medium text-slate-800">{e.bank} &bull; {e.noRek}</span></div>
                      <div className="col-span-2"><span className="text-slate-500">Alamat:</span> <span className="text-slate-800">{e.alamat}</span></div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {e.cvDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewCvEmp(e)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-brand" />
                            <span>CV PDF</span>
                            <span className="text-[10px] text-slate-500 tabular">({formatFileSize(e.cvSize)})</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Tidak ada CV</span>
                        )}
                        {e.ktpDataUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewKtpEmp(e)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5 text-brand" />
                            <span>KTP</span>
                            <span className="text-[10px] text-slate-500 tabular">({formatFileSize(e.ktpSize)})</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">&bull; Tanpa KTP</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget(e);
                            setRejectReason("");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <UserX className="w-3.5 h-3.5" /> Tolak
                        </button>
                        <button
                          type="button"
                          onClick={() => approveEmployee(e.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Setujui (ACC)
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {rejectedList.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Riwayat Pendaftaran Ditolak ({rejectedList.length})
              </div>
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                {rejectedList.map((e) => (
                  <div key={e.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 text-[13px] truncate">{e.nama}</div>
                      <div className="text-slate-500 tabular">
                        NIK {e.nik} {e.statusReason ? `• Alasan: ${e.statusReason}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {e.cvDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewCvEmp(e)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-brand" /> CV
                        </button>
                      )}
                      {e.ktpDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewKtpEmp(e)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-brand" /> KTP
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => approveEmployee(e.id)}
                        className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100 cursor-pointer"
                      >
                        ACC Sekarang
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-[13px]">
        {canSeeInternal && internalCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-slate-100">
            {[
              { id: "all" as const, label: `Semua (${base.length})` },
              { id: "internal" as const, label: `Staff Internal (${internalCount})` },
              { id: "mitra" as const, label: `Karyawan Lapangan / Mitra (${mitraEmpCount})` },
            ].map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setGroupFilter(seg.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition ${
                  groupFilter === seg.id
                    ? "bg-brand text-white"
                    : "bg-slate-100 text-slate-600 hover:text-slate-900"
                }`}
              >
                {seg.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="grid grid-cols-2 lg:flex lg:flex-wrap items-center gap-2 flex-1">
          <div className="relative col-span-2 lg:w-56">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, jabatan, NIK..."
              className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 focus:outline-none focus:border-brand"
            />
          </div>
          <Select
            disabled={Boolean(scopedLocIds && scopedLocIds.length === 1)}
            value={lokasi}
            onChange={(e) => setLokasi(e.target.value)}
            className="lg:w-48 px-3 py-2 rounded-md border border-slate-300 bg-white disabled:bg-slate-50"
          >
            <option value="">Semua Lokasi</option>
            {scopedLocs.map((l) => (
              <option key={l.id} value={l.id}>{l.nama}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="lg:w-36 px-3 py-2 rounded-md border border-slate-300 bg-white">
            <option value="">Semua Status</option>
            {["Aktif", "Cuti", "Nonaktif", "Resign"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select
            value={contractFilter}
            onChange={(e) => setContractFilter(e.target.value as "" | "expiring" | "expired" | "PKWT" | "PKWTT")}
            className="lg:w-44 px-3 py-2 rounded-md border border-slate-300 bg-white"
          >
            <option value="">Semua Kontrak</option>
            <option value="expiring">Kontrak Segera Habis / Expired</option>
            <option value="expired">Kontrak Sudah Habis</option>
            <option value="PKWT">PKWT (Kontrak)</option>
            <option value="PKWTT">PKWTT (Tetap)</option>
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
                setImportMode(null);
                setImportInputKey((k) => k + 1);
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
                    {e.photo ? (
                      <img
                        src={e.photo}
                        alt={e.nama}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {(e.nama.trim()[0] || "K").toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{e.nama}</span>
                        {e.isInternalStaff && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                            Staff Internal
                          </span>
                        )}
                      </div>
                      {e.jabatan && (
                        <div className="text-xs font-medium text-slate-600 truncate">{e.jabatan}</div>
                      )}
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
                      {e.isInternalStaff ? (
                        e.staffSalaryPackage && e.staffSalaryPackage.monthlyBaseSalary > 0 ? (
                          <span className="text-brand font-medium">
                            Paket Individual &middot; {fmtRp(e.staffSalaryPackage.monthlyBaseSalary)}/bln
                          </span>
                        ) : (
                          <span className="text-amber-700 font-semibold">Paket Gaji Belum Diatur</span>
                        )
                      ) : resolveEmployeeSalaryStructure(data, e)?.salaryType === "monthly_fixed" ? (
                        <span className="text-brand font-medium">Gaji Bulanan Tetap</span>
                      ) : (
                        <>
                          {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot;{" "}
                          <span className={isCustom ? "text-amber-700 font-semibold" : "text-slate-500"}>
                            {isCustom ? "Khusus" : "Default"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500">Rekening &amp; Kontrak</div>
                    <div className="tabular text-slate-800 truncate">{e.bank} &bull; {e.noRek}</div>
                    {(() => {
                      const cs = getEmployeeContractStatus(e, TODAY_DATE);
                      const cls =
                        cs.level === "expired" || cs.level === "critical"
                          ? "text-red-700 font-semibold"
                          : cs.level === "warning"
                            ? "text-amber-700 font-semibold"
                            : "text-slate-500";
                      return (
                        <div className={`text-xs tabular truncate ${cls}`}>
                          {cs.contractType} &middot; {cs.label}
                        </div>
                      );
                    })()}
                  </div>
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
                    <div className="flex items-center gap-2.5">
                      {e.photo ? (
                        <img
                          src={e.photo}
                          alt={e.nama}
                          className="w-8 h-8 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {(e.nama.trim()[0] || "K").toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <span className="truncate">{e.nama}</span>
                          {e.isInternalStaff && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand/10 text-brand shrink-0">
                              Internal
                            </span>
                          )}
                        </div>
                        {e.jabatan && (
                          <div className="text-[11px] font-medium text-slate-600 truncate">{e.jabatan}</div>
                        )}
                        <div className="text-xs text-slate-500 tabular">{e.nik}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className="text-slate-900">{loc?.nama}</div>
                    <div className="text-xs text-slate-500 tabular">
                      {(() => {
                        if (e.isInternalStaff) {
                          const pkg = e.staffSalaryPackage;
                          if (pkg && pkg.monthlyBaseSalary > 0) {
                            return (
                              <span className="text-brand font-medium">
                                Paket Individual &middot; {fmtRp(pkg.monthlyBaseSalary)}/bln
                              </span>
                            );
                          }
                          return (
                            <span className="text-amber-700 font-semibold">
                              Paket Gaji Belum Diatur
                            </span>
                          );
                        }
                        const empStr = resolveEmployeeSalaryStructure(data, e);
                        if (empStr?.salaryType === "monthly_fixed") {
                          return (
                            <span className="text-brand font-medium">
                              Bulanan Tetap &middot; {fmtRp(empStr.monthlyBaseSalary || 0)}/bln
                            </span>
                          );
                        }
                        return (
                          <>
                            {rule.standardHours}j {rule.wageMode === "block" ? "Blok" : "Per Jam"} &middot; {fmtRp(rule.dailyRate)}/hr &middot;{" "}
                            <span className={isCustom ? "text-amber-700 font-semibold" : "text-slate-500"}>
                              {isCustom ? "Khusus" : "Default"}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5">
                    <div className="tabular text-slate-900">{e.noHp}</div>
                    <div className="text-xs text-slate-500 tabular">{e.bank} &bull; {e.noRek}</div>
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap text-slate-700">{e.pendidikan}</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 whitespace-nowrap">
                    <div className="tabular text-slate-700">{fmtDateId(e.tglJoin)}</div>
                    {(() => {
                      const cs = getEmployeeContractStatus(e, TODAY_DATE);
                      const cls =
                        cs.level === "expired" || cs.level === "critical"
                          ? "text-red-700 font-semibold"
                          : cs.level === "warning"
                            ? "text-amber-700 font-semibold"
                            : "text-slate-500";
                      return (
                        <div className={`text-[11px] tabular ${cls}`}>
                          {cs.contractType} &middot; {cs.label}
                        </div>
                      );
                    })()}
                  </td>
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
        </>
      )}

      {/* Reject Registration Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setRejectTarget(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              rejectEmployee(rejectTarget.id, rejectReason);
              setRejectTarget(null);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-3.5 text-sm shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base text-slate-900">Tolak Pendaftaran Karyawan</h3>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-slate-600">
              Pendaftar: <strong className="text-slate-900">{rejectTarget.nama}</strong> ({rejectTarget.nik})
            </p>
            <div>
              <label className="block text-[13px] font-medium text-slate-700 mb-1">Alasan Penolakan*</label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Dokumen CV kurang lengkap / NIK tidak sesuai..."
                className="w-full p-3 rounded-md border border-slate-300"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700 cursor-pointer"
              >
                Tolak Pendaftaran
              </button>
            </div>
          </form>
        </div>
      )}

      {previewCvEmp?.cvDataUrl && (
        <CvPdfPreviewModal
          title={`Dokumen CV — ${previewCvEmp.nama}`}
          fileName={previewCvEmp.cvFileName}
          dataUrl={previewCvEmp.cvDataUrl}
          onClose={() => setPreviewCvEmp(null)}
        />
      )}

      {previewKtpEmp?.ktpDataUrl && (
        <KtpPreviewModal
          title={`Dokumen KTP — ${previewKtpEmp.nama}`}
          fileName={previewKtpEmp.ktpFileName}
          dataUrl={previewKtpEmp.ktpDataUrl}
          mimeType={previewKtpEmp.ktpMimeType}
          onClose={() => setPreviewKtpEmp(null)}
        />
      )}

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
                <div><label className="block text-[13px] font-medium text-slate-700 mb-1">Jabatan / Posisi (Opsional)</label><input name="jabatan" placeholder="Misal: Operator Gudang / Admin" className="w-full px-3 py-2 rounded-md border border-slate-300" /></div>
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

      {/* Import Modal (Excel .xlsx — Pilihan Cepat & Lengkap) */}
      {showImport && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setShowImport(false)}
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden text-sm">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-semibold text-base text-slate-900">
                  Import Massal Karyawan (Excel)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {importMode === null
                    ? "Pilih jenis template import sesuai kelengkapan data yang ingin dimasukkan."
                    : importMode === "cepat"
                      ? "Mode Cepat • 8 kolom data inti karyawan."
                      : "Mode Lengkap • 17 kolom (semua isian form Tambah Karyawan kecuali upload KTP & CV)."}
                </p>
              </div>
              <button
                onClick={() => setShowImport(false)}
                aria-label="Tutup"
                className="p-2 -m-1 rounded-md border border-slate-200 cursor-pointer hover:bg-slate-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Pilihan Mode: Cepat vs Lengkap */}
              {importMode === null ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setImportMode("cepat");
                        setImportInputKey((k) => k + 1);
                        setImportFileName("");
                        setImportRows([]);
                        setImportParseErr(null);
                        setImportResultErrors([]);
                      }}
                      className="text-left p-4 rounded-lg border border-slate-200 hover:border-brand hover:bg-slate-50/70 transition cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="w-9 h-9 rounded-md bg-brand/10 text-brand flex items-center justify-center shrink-0">
                            <Zap className="w-4 h-4" />
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500 tabular">
                            8 Kolom Inti
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 text-[15px]">
                          Import Cepat
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Template ringkas untuk input cepat: <strong>NIK, No KK, Nama, Lokasi, Bank, No Rekening, No HP, Tanggal Join</strong>. Data pribadi lainnya otomatis diisi nilai bawaan dan bisa dilengkapi belakangan.
                        </p>
                      </div>
                      <div className="text-xs font-semibold text-brand">
                        Pilih Import Cepat &rarr;
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setImportMode("lengkap");
                        setImportInputKey((k) => k + 1);
                        setImportFileName("");
                        setImportRows([]);
                        setImportParseErr(null);
                        setImportResultErrors([]);
                      }}
                      className="text-left p-4 rounded-lg border border-slate-200 hover:border-brand hover:bg-slate-50/70 transition cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="w-9 h-9 rounded-md bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <ClipboardList className="w-4 h-4" />
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-700 tabular">
                            17 Kolom Form
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 text-[15px]">
                          Import Lengkap
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Seluruh isian form <strong>Tambah Karyawan Baru</strong> kecuali upload KTP &amp; CV: <strong>Jabatan, Tempat &amp; Tgl Lahir, Alamat, Pendidikan, Ibu Kandung, Struktur Gaji, Skema Kerja, Shift Default</strong>, serta data inti &amp; rekening.
                        </p>
                      </div>
                      <div className="text-xs font-semibold text-brand">
                        Pilih Import Lengkap &rarr;
                      </div>
                    </button>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs text-slate-600 leading-relaxed">
                    Masing-masing mode menyediakan <strong>template Excel (.xlsx) berbeda</strong> dengan format kolom teks otomatis agar NIK 16 digit, No KK, No HP, dan No Rekening tidak berubah menjadi notasi ilmiah (3.20401E+15).
                  </div>
                </div>
              ) : (
                <>
                  {/* Switcher cepat antar mode di bagian atas */}
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-md bg-slate-100 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        if (importMode === "cepat") return;
                        setImportMode("cepat");
                        setImportInputKey((k) => k + 1);
                        setImportFileName("");
                        setImportRows([]);
                        setImportParseErr(null);
                        setImportResultErrors([]);
                      }}
                      className={`px-3 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        importMode === "cepat"
                          ? "bg-white text-brand border border-slate-200"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Import Cepat (8 Kolom)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (importMode === "lengkap") return;
                        setImportMode("lengkap");
                        setImportInputKey((k) => k + 1);
                        setImportFileName("");
                        setImportRows([]);
                        setImportParseErr(null);
                        setImportResultErrors([]);
                      }}
                      className={`px-3 py-2 rounded text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        importMode === "lengkap"
                          ? "bg-white text-brand border border-slate-200"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      Import Lengkap (17 Kolom)
                    </button>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                    {importMode === "cepat" ? (
                      <>
                        <div className="font-semibold text-slate-800">Kolom Template Cepat:</div>
                        <div>
                          <code>nik</code>, <code>no_kk</code>, <code>nama</code>, <code>lokasi</code>,{" "}
                          <code>bank</code>, <code>no_rek</code>, <code>no_hp</code>, <code>tgl_join</code>.
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold text-slate-800">Kolom Template Lengkap (sesuai Form Tambah Karyawan):</div>
                        <div>
                          <code>nik</code>, <code>no_kk</code>, <code>nama</code>, <code>jabatan</code> (opsional),{" "}
                          <code>no_hp</code>, <code>tempat_lahir</code>, <code>tgl_lahir</code>, <code>alamat</code>,{" "}
                          <code>pendidikan</code> (SD/SMP/SMA/SMK/D3/S1/S2), <code>ibu_kandung</code>,{" "}
                          <code>tgl_join</code>, <code>lokasi</code>, <code>struktur_gaji</code> (opsional),{" "}
                          <code>skema_kerja</code> (opsional), <code>shift_default</code> (opsional),{" "}
                          <code>bank</code>, <code>no_rek</code>.
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Kosongkan <strong>struktur_gaji</strong>, <strong>skema_kerja</strong>, atau{" "}
                          <strong>shift_default</strong> bila ingin mengikuti pengaturan default perusahaan/lokasi. Format tanggal: <code>YYYY-MM-DD</code> atau <code>DD/MM/YYYY</code>.
                        </div>
                      </>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-medium text-slate-700">
                      Unggah File Excel {importMode === "cepat" ? "Template Cepat" : "Template Lengkap"} (.xlsx)
                    </label>
                    <input
                      key={importInputKey}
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
                          const mapped: EmployeeExcelImportRow[] = parsed.rows.map((r) => ({
                            nik: r.nik || r.nik_16_digit || "",
                            noKk: r.no_kk || r.nokk || r.kk || r.no_kk_16_digit || "",
                            nama: r.nama || r.nama_lengkap || "",
                            jabatan: r.jabatan || r.posisi || r.jabatan_posisi || "",
                            noHp: r.no_hp || r.nohp || r.hp || r.telepon || r.no_hp_wa || "",
                            tempatLahir: r.tempat_lahir || r.tempatlahir || "",
                            tglLahir: r.tgl_lahir || r.tanggal_lahir || r.tgllahir || "",
                            alamat: r.alamat || r.alamat_lengkap || "",
                            pendidikan: r.pendidikan || r.pendidikan_terakhir || "",
                            ibuKandung: r.ibu_kandung || r.nama_ibu_kandung || r.ibukandung || "",
                            tglJoin: r.tgl_join || r.tanggal_join || r.tgl_masuk || r.tanggal_masuk || "",
                            lokasi: r.lokasi || r.lokasi_penempatan || r.unit || "",
                            salaryStructure: r.struktur_gaji || r.strukturgaji || r.salary_structure || "",
                            workRule: r.skema_kerja || r.skemakerja || r.skema_kerja_upah || r.work_rule || "",
                            defaultShift: r.shift_default || r.shiftdefault || r.shift || "",
                            bank: r.bank || r.nama_bank || "",
                            noRek: r.no_rek || r.norek || r.no_rekening || r.rekening || "",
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
                            err instanceof Error
                              ? err.message
                              : "Gagal membaca file Excel (.xlsx). Pastikan file sesuai template."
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
                      <div className="overflow-x-auto max-h-48 overflow-y-auto border border-slate-200 rounded bg-white">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                            <tr>
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Nama</th>
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">NIK</th>
                              {importMode === "lengkap" && (
                                <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Jabatan</th>
                              )}
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Lokasi</th>
                              {importMode === "lengkap" && (
                                <>
                                  <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">TTL</th>
                                  <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Pend.</th>
                                </>
                              )}
                              <th className="text-left px-2.5 py-1.5 font-semibold whitespace-nowrap">Rekening</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {importRows.slice(0, 8).map((r, i) => (
                              <tr key={`${r.nik}-${i}`}>
                                <td className="px-2.5 py-1.5 font-medium text-slate-800 whitespace-nowrap">
                                  {r.nama || "(Tanpa Nama)"}
                                </td>
                                <td className="px-2.5 py-1.5 tabular text-slate-600 whitespace-nowrap">
                                  {r.nik || "-"}
                                </td>
                                {importMode === "lengkap" && (
                                  <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">
                                    {r.jabatan || "-"}
                                  </td>
                                )}
                                <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">
                                  {r.lokasi || "Default"}
                                </td>
                                {importMode === "lengkap" && (
                                  <>
                                    <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap tabular">
                                      {[r.tempatLahir, r.tglLahir].filter(Boolean).join(", ") || "-"}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap">
                                      {r.pendidikan || "SMA/SMK"}
                                    </td>
                                  </>
                                )}
                                <td className="px-2.5 py-1.5 text-slate-600 whitespace-nowrap tabular">
                                  {[r.bank, r.noRek].filter(Boolean).join(" • ") || "-"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {importRows.length > 8 && (
                        <div className="text-xs text-slate-500">
                          +{importRows.length - 8} baris lainnya siap divalidasi saat import.
                        </div>
                      )}
                    </div>
                  )}

                  {importResultErrors.length > 0 && (
                    <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1 max-h-36 overflow-y-auto">
                      <div className="font-semibold">Catatan Validasi:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {importResultErrors.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {importRows.length === 0 && !importParseErr && importMode === "cepat" && (
                    <div className="bg-slate-50 border border-slate-200 rounded-md p-3 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600">
                        Ingin langsung uji coba tanpa unggah file?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          importSampleEmployees();
                          setShowImport(false);
                        }}
                        className="font-semibold text-brand underline hover:text-brand-hover cursor-pointer whitespace-nowrap"
                      >
                        Coba 2 Data Contoh
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-100 text-[13px]">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const defaultLoc = scopedLocs[0] || data.locations[0];
                          const defaultBank = data.banks[0] || "BCA";
                          if (importMode === "cepat") {
                            await downloadExcel({
                              filename: "template_import_karyawan_cepat.xlsx",
                              sheetName: "Template Cepat",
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
                                  defaultLoc?.nama || "DC JNT KATAPANG",
                                  defaultBank,
                                  "2820410099",
                                  "081220110021",
                                  TODAY_DATE,
                                ],
                              ],
                              preformatBlankRows: 200,
                              autoFilter: false,
                            });
                            showToast("Template Import Cepat (.xlsx) berhasil diunduh.");
                          } else {
                            const locShifts = getShiftsForLocation(data.shifts, defaultLoc);
                            const locStruct = (data.salaryStructures || []).find(
                              (s) => s.active && (!s.lokasiId || s.lokasiId === defaultLoc?.id)
                            );
                            const defRule = resolveLocationDefaultWorkRule(data.workRules, defaultLoc);
                            await downloadExcel({
                              filename: "template_import_karyawan_lengkap.xlsx",
                              sheetName: "Template Lengkap",
                              columns: [
                                { header: "nik", kind: "text", minWidth: 20 },
                                { header: "no_kk", kind: "text", minWidth: 20 },
                                { header: "nama", kind: "text", minWidth: 24 },
                                { header: "jabatan", kind: "text", minWidth: 20 },
                                { header: "no_hp", kind: "text", minWidth: 16 },
                                { header: "tempat_lahir", kind: "text", minWidth: 16 },
                                { header: "tgl_lahir", kind: "date", minWidth: 14 },
                                { header: "alamat", kind: "text", minWidth: 34 },
                                { header: "pendidikan", kind: "text", minWidth: 13 },
                                { header: "ibu_kandung", kind: "text", minWidth: 20 },
                                { header: "tgl_join", kind: "date", minWidth: 14 },
                                { header: "lokasi", kind: "text", minWidth: 24 },
                                { header: "struktur_gaji", kind: "text", minWidth: 24 },
                                { header: "skema_kerja", kind: "text", minWidth: 22 },
                                { header: "shift_default", kind: "text", minWidth: 18 },
                                { header: "bank", kind: "text", minWidth: 12 },
                                { header: "no_rek", kind: "text", minWidth: 20 },
                              ],
                              rows: [
                                [
                                  "3204120102990021",
                                  "3204120102990099",
                                  "Ilham Maulana",
                                  "Operator Gudang",
                                  "081220110021",
                                  "Bandung",
                                  "1998-05-10",
                                  "Jl. Raya Katapang No. 12, Kab. Bandung",
                                  "SMA/SMK",
                                  "Siti Aminah",
                                  TODAY_DATE,
                                  defaultLoc?.nama || "DC JNT KATAPANG",
                                  locStruct?.nama || "",
                                  defRule?.nama || "",
                                  locShifts[0]?.nama || data.shifts[0]?.nama || "",
                                  defaultBank,
                                  "2820410099",
                                ],
                              ],
                              preformatBlankRows: 200,
                              autoFilter: false,
                            });
                            showToast("Template Import Lengkap (.xlsx) berhasil diunduh.");
                          }
                        } catch {
                          showToast("Gagal membuat template Excel.");
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      {importMode === "cepat" ? "Download Template Cepat" : "Download Template Lengkap"}
                    </button>
                    <button
                      type="button"
                      disabled={importRows.length === 0}
                      onClick={() => {
                        const res = importEmployeesFromExcel(importRows, { mode: importMode });
                        if (res.errors.length > 0) {
                          setImportResultErrors(res.errors);
                          if (res.added > 0) setImportRows([]);
                        } else {
                          setShowImport(false);
                        }
                      }}
                      className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    >
                      Konfirmasi Import
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

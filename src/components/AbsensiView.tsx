"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useState } from "react";
import { Check, Download, Lock, X, Camera, CalendarPlus, Clock } from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, calcUpah, downloadCsv, fmtDateId, fmtRp } from "@/lib/seed";
import type { AttendanceRecord } from "@/lib/types";
import { AttendancePhotoModal, StatusBadge } from "./ui";
import { getLeaveProgress } from "./EmployeeLeavePanel";

const DURATION_OPTS = ["12", "11", "10", "9", "8", "7", "6", "Masuk", "Libur", "Izin", "Sakit", "Alpa"];

export function AbsensiView({
  initialTab,
  initialDate,
  initialLokasi,
}: {
  initialTab?: string;
  initialDate?: string;
  initialLokasi?: string;
}) {
  const {
    data,
    saveBatchAttendance,
    approveCorrection,
    rejectCorrection,
    processLeaveRequest,
    approveLeaveRequest,
    rejectLeaveRequest,
    showToast,
  } = useApp();
  const session = data.session!;
  const isKorlap = session.role === "korlap";
  const locked = data.settings.payrollLocked;
  const readOnly = locked || session.role === "finance";

  const scopedLocs = isKorlap ? data.locations.filter((l) => l.id === session.lokasiId) : data.locations;
  const [subTab, setSubTab] = useState<"input" | "koreksi" | "laporan">(
    initialTab === "koreksi" || initialTab === "laporan" ? initialTab : "input"
  );
  const [dStr, setDStr] = useState(initialDate || TODAY_DATE);
  const [locId, setLocId] = useState(isKorlap ? session.lokasiId || "loc-1" : initialLokasi || scopedLocs[0]?.id || "loc-1");

  // Local draft map for batch attendance
  const [draft, setDraft] = useState<Record<string, { status: string; catatan: string }>>({});
  const [rejectCorId, setRejectCorId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectLeaveId, setRejectLeaveId] = useState<string | null>(null);
  const [rejectLeaveReason, setRejectLeaveReason] = useState("");
  const [photoView, setPhotoView] = useState<{ rec: AttendanceRecord; empName: string } | null>(null);

  // Laporan state
  const [lapPreset, setLapPreset] = useState<"hari_ini" | "minggu_ini" | "bulan_ini" | "custom">("bulan_ini");
  const [lapDari, setLapDari] = useState("2026-12-01");
  const [lapSampai, setLapSampai] = useState(TODAY_DATE);
  const [lapLokasi, setLapLokasi] = useState(isKorlap ? session.lokasiId || "loc-1" : "");
  const [lapSearch, setLapSearch] = useState("");

  useEffect(() => {
    if (initialTab === "input" || initialTab === "koreksi" || initialTab === "laporan") setSubTab(initialTab);
  }, [initialTab]);
  useEffect(() => {
    if (initialDate) setDStr(initialDate);
  }, [initialDate]);
  useEffect(() => {
    if (initialLokasi && !isKorlap) setLocId(initialLokasi);
  }, [initialLokasi, isKorlap]);

  const activeEmps = data.employees.filter((e) => e.lokasiId === locId && e.status === "Aktif");
  const loc = data.locations.find((l) => l.id === locId) || data.locations[0];

  // Sync draft when date/loc/attendance changes
  useEffect(() => {
    const next: Record<string, { status: string; catatan: string }> = {};
    activeEmps.forEach((e) => {
      const rec = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === dStr);
      next[e.id] = { status: rec ? rec.status : "12", catatan: rec ? rec.catatan : "" };
    });
    setDraft(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dStr, locId, data.attendance.length]);

  const pendingCorList = data.corrections.filter((c) => !isKorlap || c.lokasiId === session.lokasiId);
  const pendingCorCount = pendingCorList.filter((c) => c.status === "Menunggu").length;
  const scopedLeaveList = (data.leaveRequests || []).filter((r) => !isKorlap || r.lokasiId === session.lokasiId);
  const pendingLeaveCount = scopedLeaveList.filter((r) => r.status === "Menunggu" || r.status === "Diproses").length;
  const totalReviewBadge = pendingCorCount + pendingLeaveCount;

  const setAllDraft = (val: string) => {
    const next: Record<string, { status: string; catatan: string }> = {};
    activeEmps.forEach((e) => {
      next[e.id] = { status: val, catatan: draft[e.id]?.catatan || "" };
    });
    setDraft(next);
    showToast(`Semua baris diset ke ${val === "12" ? "12 Jam" : val}. Klik Simpan Absensi.`);
  };

  const handleSaveBatch = () => {
    const entries = activeEmps.map((e) => ({
      karyawanId: e.id,
      status: draft[e.id]?.status || "12",
      catatan: draft[e.id]?.catatan || "",
    }));
    saveBatchAttendance(dStr, locId, entries);
  };

  // Laporan filtering
  let lapStart = "2026-12-01";
  let lapEnd = TODAY_DATE;
  if (lapPreset === "hari_ini") {
    lapStart = TODAY_DATE;
    lapEnd = TODAY_DATE;
  } else if (lapPreset === "minggu_ini") {
    lapStart = "2026-12-10";
    lapEnd = TODAY_DATE;
  } else if (lapPreset === "custom") {
    lapStart = lapDari;
    lapEnd = lapSampai;
  }

  const lapRows = data.attendance.filter((a) => {
    if (a.tanggal < lapStart || a.tanggal > lapEnd) return false;
    if (isKorlap && a.lokasiId !== session.lokasiId) return false;
    if (lapLokasi && a.lokasiId !== lapLokasi) return false;
    if (lapSearch) {
      const emp = data.employees.find((e) => e.id === a.karyawanId);
      const q = lapSearch.toLowerCase();
      if (emp && !(emp.nama.toLowerCase().includes(q) || emp.nik.includes(q))) return false;
    }
    return true;
  });

  const pgInput = usePaged(activeEmps);
  const pgLeave = usePaged(scopedLeaveList, 5);
  const pgCor = usePaged(pendingCorList, 5);
  const pgLap = usePaged(lapRows);

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto text-sm">
        {[
          { id: "input", label: "Input Harian" },
          { id: "koreksi", label: "Koreksi & Pengajuan", badge: totalReviewBadge },
          { id: "laporan", label: "Laporan & Export" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id as "input" | "koreksi" | "laporan")}
            className={`px-4 py-3 font-medium border-b-2 whitespace-nowrap cursor-pointer transition ${
              subTab === t.id ? "border-brand text-brand font-semibold" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
            {t.badge ? (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800 font-semibold tabular">{t.badge}</span>
            ) : null}
          </button>
        ))}
      </div>

      {/* TAB 1: INPUT BATCH */}
      {subTab === "input" && (
        <div className="space-y-3.5">
          {locked && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" /> Periode Desember 2026 terkunci. Input absensi dinonaktifkan.
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-[13px]">
            <div className="grid grid-cols-2 lg:flex lg:flex-wrap items-center gap-2">
              <input type="date" value={dStr} onChange={(e) => setDStr(e.target.value)} className="lg:w-44 px-3 py-2 rounded-md border border-slate-300 tabular bg-white" />
              <Select disabled={isKorlap} value={locId} onChange={(e) => setLocId(e.target.value)} className="lg:w-52 px-3 py-2 rounded-md border border-slate-300 bg-white disabled:bg-slate-50">
                {scopedLocs.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
              </Select>
              <span className="col-span-2 text-xs text-slate-500 tabular">
                {activeEmps.length} karyawan aktif &bull; Tarif 12 Jam: <strong className="text-slate-900">{fmtRp(loc?.rate12h || 100000)}</strong>
              </span>
            </div>

            {!readOnly && (
              <div className="grid grid-cols-2 lg:flex items-center gap-2">
                <button onClick={() => setAllDraft("12")} className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                  <Check className="w-3.5 h-3.5" /> Semua 12 Jam
                </button>
                <button onClick={() => setAllDraft("Libur")} className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                  <X className="w-3.5 h-3.5" /> Semua Libur
                </button>
                <button onClick={handleSaveBatch} className="col-span-2 px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap">
                  Simpan Absensi ({fmtDateId(dStr)})
                </button>
              </div>
            )}
          </div>

          {/* Mobile Cards */}
          <div className="lg:hidden space-y-2.5 text-sm">
            {pgInput.rows.map((e) => {
              const cur = draft[e.id] || { status: "12", catatan: "" };
              const recToday = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === dStr);
              return (
                <div key={e.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[15px] text-slate-900">{e.nama}</div>
                      <div className="text-xs text-slate-500 tabular">{e.nik}</div>
                    </div>
                    <div className="text-right space-y-1">
                      <span className="font-bold text-[15px] tabular text-slate-900 block">{fmtRp(calcUpah(data.locations, locId, cur.status))}</span>
                      {recToday && (recToday.photoIn || recToday.photoOut) && (
                        <button
                          type="button"
                          onClick={() => setPhotoView({ rec: recToday, empName: e.nama })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-teal-200 bg-teal-50 text-xs text-teal-700 font-medium cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" /> Foto GPS
                        </button>
                      )}
                    </div>
                  </div>
                  <Select
                    disabled={readOnly}
                    value={cur.status}
                    onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, status: ev.target.value } }))}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white tabular disabled:bg-slate-50"
                  >
                    {DURATION_OPTS.map((o) => (
                      <option key={o} value={o}>
                        {Number.isInteger(Number(o)) ? `${o} Jam (${fmtRp(calcUpah(data.locations, locId, o))})` : `${o} (Rp 0)`}
                      </option>
                    ))}
                  </Select>
                  <input
                    disabled={readOnly}
                    type="text"
                    value={cur.catatan}
                    onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, catatan: ev.target.value } }))}
                    placeholder="Catatan opsional..."
                    className="w-full px-3 py-2 rounded-md border border-slate-200 disabled:bg-slate-50"
                  />
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 text-left">
                  <th scope="col" className="py-3 px-3.5 font-semibold">Karyawan Aktif</th>
                  <th scope="col" className="py-3 px-3.5 font-semibold">Durasi / Status</th>
                  <th scope="col" className="py-3 px-3.5 font-semibold text-right">Upah Harian</th>
                  <th scope="col" className="py-3 px-3.5 font-semibold">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pgInput.rows.map((e) => {
                  const cur = draft[e.id] || { status: "12", catatan: "" };
                  const recToday = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === dStr);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900">{e.nama}</div>
                            <div className="text-xs text-slate-500 tabular">{e.nik}</div>
                          </div>
                          {recToday && (recToday.photoIn || recToday.photoOut) && (
                            <button
                              type="button"
                              onClick={() => setPhotoView({ rec: recToday, empName: e.nama })}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-teal-200 bg-teal-50 text-xs text-teal-700 font-medium hover:bg-teal-100 cursor-pointer shrink-0"
                            >
                              <Camera className="w-3.5 h-3.5" /> Foto GPS
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3.5">
                        <Select
                          disabled={readOnly}
                          value={cur.status}
                          onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, status: ev.target.value } }))}
                          className="w-44 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white tabular"
                        >
                          {DURATION_OPTS.map((o) => (
                            <option key={o} value={o}>
                              {Number.isInteger(Number(o)) ? `${o} Jam (${fmtRp(calcUpah(data.locations, locId, o))})` : `${o} (Rp 0)`}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="py-3 px-3.5 text-right font-semibold tabular whitespace-nowrap text-slate-900">{fmtRp(calcUpah(data.locations, locId, cur.status))}</td>
                      <td className="py-3 px-3.5">
                        <input
                          disabled={readOnly}
                          type="text"
                          value={cur.catatan}
                          onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, catatan: ev.target.value } }))}
                          placeholder="Catatan opsional..."
                          className="w-full px-2.5 py-1.5 rounded-md border border-slate-200"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager p={pgInput.pager} />
        </div>
      )}

      {/* TAB 2: KOREKSI ABSENSI & PENGAJUAN IZIN/SAKIT/CUTI */}
      {subTab === "koreksi" && (
        <div className="space-y-6 text-sm">
          {/* Pengajuan Izin (Full), Izin Terlambat, Sakit & Cuti */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-base tracking-tight text-slate-900">
                <CalendarPlus className="w-4 h-4 text-brand" />
                <span>Pengajuan Izin, Sakit &amp; Cuti ({scopedLeaveList.length})</span>
              </div>
              {pendingLeaveCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold tabular">
                  {pendingLeaveCount} perlu ditindaklanjuti
                </span>
              )}
            </div>

            {scopedLeaveList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">
                Belum ada pengajuan izin, sakit, atau cuti.
              </div>
            ) : (
              pgLeave.rows.map((r) => {
                const emp = data.employees.find((e) => e.id === r.karyawanId);
                const l = data.locations.find((x) => x.id === r.lokasiId);
                const prog = getLeaveProgress(r.status);
                const dateLabel =
                  r.jumlahHari > 1
                    ? `${fmtDateId(r.tanggalMulai)} – ${fmtDateId(r.tanggalSelesai)} (${r.jumlahHari} hari)`
                    : `${fmtDateId(r.tanggalMulai)} (1 hari)`;

                return (
                  <div key={r.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[15px] text-slate-900">{emp?.nama || "-"}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800">
                            {r.jenis}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 tabular mt-0.5">
                          {l?.nama} &bull; {dateLabel}
                          {r.jamDatang ? ` • Perkiraan tiba ${r.jamDatang} WIB` : ""}
                        </div>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>

                    {/* Progress bar ringkas */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Progress Persetujuan</span>
                        <span className="tabular font-semibold text-slate-700">{prog.percent}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${prog.barColor}`} style={{ width: `${prog.percent}%` }} />
                      </div>
                    </div>

                    <div className="p-3 rounded-md bg-slate-50 text-[13px] text-slate-700 space-y-1.5 leading-relaxed">
                      <div>{r.alasan}</div>
                      {r.lampiran && (
                        <div className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" /> Lampiran: <strong className="text-slate-700">{r.lampiran}</strong>
                        </div>
                      )}
                    </div>

                    {r.alasanTolak && <div className="text-[13px] text-red-700">Ditolak: {r.alasanTolak}</div>}

                    {(r.status === "Menunggu" || r.status === "Diproses") && !readOnly && (
                      <div className="flex flex-wrap gap-2 pt-1 text-[13px]">
                        {r.status === "Menunggu" && (
                          <button
                            type="button"
                            onClick={() => processLeaveRequest(r.id)}
                            className="px-3.5 py-2 rounded-md border border-brand/30 bg-brand/5 text-brand font-semibold hover:bg-brand/10 cursor-pointer"
                          >
                            Tinjau (Diproses)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => approveLeaveRequest(r.id)}
                          className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectLeaveId(r.id);
                            setRejectLeaveReason("");
                          }}
                          className="px-3.5 py-2 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <Pager p={pgLeave.pager} compact />
          </div>

          {/* Koreksi Absensi */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-base tracking-tight text-slate-900">
                Koreksi Catatan Absensi ({pendingCorList.length})
              </div>
              {pendingCorCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold tabular">
                  {pendingCorCount} menunggu
                </span>
              )}
            </div>

            {pendingCorList.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">
                Belum ada pengajuan koreksi absensi.
              </div>
            ) : (
              pgCor.rows.map((c) => {
                const emp = data.employees.find((e) => e.id === c.karyawanId);
                const l = data.locations.find((x) => x.id === c.lokasiId);
                return (
                  <div key={c.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[15px] text-slate-900">{emp?.nama || "-"}</div>
                        <div className="text-xs text-slate-500 tabular mt-0.5">{l?.nama} &bull; {fmtDateId(c.tanggal)}</div>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={c.statusLama} /> <span className="text-slate-400 font-semibold">&rarr;</span> <StatusBadge status={c.statusDiajukan} />
                    </div>
                    <div className="p-3 rounded-md bg-slate-50 text-[13px] text-slate-700 leading-relaxed">{c.alasan}</div>
                    {c.alasanTolak && <div className="text-[13px] text-red-700">Ditolak: {c.alasanTolak}</div>}
                    {c.status === "Menunggu" && !readOnly && (
                      <div className="flex gap-2 pt-1 text-[13px]">
                        <button onClick={() => approveCorrection(c.id)} className="flex-1 sm:flex-none px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer">Setujui</button>
                        <button onClick={() => setRejectCorId(c.id)} className="px-3.5 py-2 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer">Tolak</button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <Pager p={pgCor.pager} compact />
          </div>
        </div>
      )}

      {/* TAB 3: LAPORAN */}
      {subTab === "laporan" && (
        <div className="space-y-3.5 text-sm">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500">Hadir</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{lapRows.filter((r) => r.durasiJam > 0).length}</div></div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500">Terlambat</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{lapRows.filter((r) => r.catatan.toLowerCase().includes("terlambat")).length}</div></div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500">Libur</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{lapRows.filter((r) => r.status === "Libur").length}</div></div>
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4"><div className="text-xs font-medium text-slate-500">Izin / Sakit / Alpa</div><div className="text-xl sm:text-2xl font-bold tabular text-slate-900 mt-0.5">{lapRows.filter((r) => ["Izin", "Sakit", "Alpa"].includes(r.status)).length}</div></div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-[13px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(
                  [
                    ["hari_ini", "Hari Ini"],
                    ["minggu_ini", "7 Hari"],
                    ["bulan_ini", "Bulan Ini"],
                    ["custom", "Custom"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setLapPreset(id)}
                    className={`px-3 py-1.5 rounded-md border font-medium shrink-0 cursor-pointer ${
                      lapPreset === id ? "bg-brand text-white border-brand" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  const csvRows = lapRows.map((a) => {
                    const e = data.employees.find((x) => x.id === a.karyawanId);
                    const l = data.locations.find((x) => x.id === a.lokasiId);
                    return [a.tanggal, e?.nik || "", e?.nama || "", l?.nama || "", a.status, a.durasiJam, a.nominalUpah, a.catatan];
                  });
                  downloadCsv(`laporan_absensi_${lapStart}_sd_${lapEnd}.csv`, ["Tanggal", "NIK", "Nama", "Lokasi", "Status", "Jam", "Upah", "Catatan"], csvRows);
                  showToast("File laporan CSV berhasil diunduh.");
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            {lapPreset === "custom" && (
              <div className="grid grid-cols-2 gap-2.5 max-w-sm">
                <div className="min-w-0 overflow-hidden">
                  <input type="date" value={lapDari} onChange={(e) => setLapDari(e.target.value)} className="w-full max-w-full min-w-0 px-3 py-2 rounded-md border border-slate-300 tabular bg-white" />
                </div>
                <div className="min-w-0 overflow-hidden">
                  <input type="date" value={lapSampai} onChange={(e) => setLapSampai(e.target.value)} className="w-full max-w-full min-w-0 px-3 py-2 rounded-md border border-slate-300 tabular bg-white" />
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-lg">
              <Select disabled={isKorlap} value={lapLokasi} onChange={(e) => setLapLokasi(e.target.value)} className="px-3 py-2 rounded-md border border-slate-300 bg-white">
                <option value="">Semua Lokasi</option>
                {scopedLocs.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
              </Select>
              <input type="text" value={lapSearch} onChange={(e) => setLapSearch(e.target.value)} placeholder="Cari nama / NIK..." className="px-3 py-2 rounded-md border border-slate-300" />
            </div>
          </div>

          <div className="space-y-2.5">
            {pgLap.rows.map((r) => {
              const emp = data.employees.find((e) => e.id === r.karyawanId);
              const l = data.locations.find((x) => x.id === r.lokasiId);
              return (
                <div key={r.id} className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="font-semibold text-[15px] text-slate-900 truncate">{emp?.nama || "-"}</div>
                    <div className="text-xs text-slate-500 tabular mt-0.5">{fmtDateId(r.tanggal)} &bull; {l?.nama}</div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {(r.photoIn || r.photoOut) && (
                      <button
                        type="button"
                        onClick={() => setPhotoView({ rec: r, empName: emp?.nama || "-" })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-teal-200 bg-teal-50 text-xs text-teal-700 font-medium hover:bg-teal-100 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" /> Foto
                      </button>
                    )}
                    <div className="text-right space-y-1">
                      <StatusBadge status={r.status} />
                      <div className="font-semibold text-[13px] tabular text-slate-900">{fmtRp(r.nominalUpah)}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <Pager p={pgLap.pager} />
        </div>
      )}

      {/* Reject Correction Modal */}
      {rejectCorId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setRejectCorId(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rejectReason.trim()) return;
              rejectCorrection(rejectCorId, rejectReason.trim());
              setRejectReason("");
              setRejectCorId(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm"
          >
            <div className="font-semibold text-base text-slate-900">Tolak Koreksi Absensi</div>
            <textarea required rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Alasan penolakan..." className="w-full p-3 rounded-md border border-slate-300" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectCorId(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700 cursor-pointer">Tolak</button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Leave Request Modal */}
      {rejectLeaveId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setRejectLeaveId(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rejectLeaveReason.trim()) return;
              rejectLeaveRequest(rejectLeaveId, rejectLeaveReason.trim());
              setRejectLeaveReason("");
              setRejectLeaveId(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-5 space-y-3.5 text-sm"
          >
            <div className="font-semibold text-base text-slate-900">Tolak Pengajuan Izin / Sakit / Cuti</div>
            <textarea required rows={3} value={rejectLeaveReason} onChange={(e) => setRejectLeaveReason(e.target.value)} placeholder="Alasan penolakan pengajuan..." className="w-full p-3 rounded-md border border-slate-300" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectLeaveId(null)} className="px-3.5 py-2 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700 cursor-pointer">Tolak</button>
            </div>
          </form>
        </div>
      )}

      {photoView && (
        <AttendancePhotoModal
          record={photoView.rec}
          empName={photoView.empName}
          location={data.locations.find((l) => l.id === photoView.rec.lokasiId)}
          onClose={() => setPhotoView(null)}
        />
      )}
    </div>
  );
}

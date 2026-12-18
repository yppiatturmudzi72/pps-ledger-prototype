"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useState } from "react";
import { Check, Download, Lock, X, Camera } from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, calcUpah, downloadCsv, fmtDateId, fmtRp } from "@/lib/seed";
import type { AttendanceRecord } from "@/lib/types";
import { AttendancePhotoModal, StatusBadge } from "./ui";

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
  const { data, saveBatchAttendance, approveCorrection, rejectCorrection, showToast } = useApp();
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
  const pgCor = usePaged(pendingCorList);
  const pgLap = usePaged(lapRows);

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto text-xs sm:text-sm">
        {[
          { id: "input", label: "Input Harian" },
          { id: "koreksi", label: "Koreksi", badge: pendingCorCount },
          { id: "laporan", label: "Laporan & Export" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id as "input" | "koreksi" | "laporan")}
            className={`px-3.5 py-2.5 font-medium border-b-2 whitespace-nowrap cursor-pointer ${
              subTab === t.id ? "border-brand text-brand font-semibold" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
            {t.badge ? (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800 tabular">{t.badge}</span>
            ) : null}
          </button>
        ))}
      </div>

      {/* TAB 1: INPUT BATCH */}
      {subTab === "input" && (
        <div className="space-y-3">
          {locked && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" /> Periode Desember 2026 terkunci. Input absensi dinonaktifkan.
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs">
            <div className="grid grid-cols-2 lg:flex items-center gap-2">
              <input type="date" value={dStr} onChange={(e) => setDStr(e.target.value)} className="lg:w-56 px-2.5 py-2 rounded-md border border-slate-300 tabular bg-white" />
              <Select disabled={isKorlap} value={locId} onChange={(e) => setLocId(e.target.value)} className="lg:w-56 px-2.5 py-2 rounded-md border border-slate-300 bg-white disabled:bg-slate-50">
                {scopedLocs.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
              </Select>
              <span className="col-span-2 text-slate-500 tabular">
                {activeEmps.length} karyawan aktif &bull; Tarif 12 Jam: <strong className="text-slate-900">{fmtRp(loc?.rate12h || 100000)}</strong>
              </span>
            </div>

            {!readOnly && (
              <div className="grid grid-cols-2 lg:flex items-center gap-2">
                <button onClick={() => setAllDraft("12")} className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer">
                  <Check className="w-3.5 h-3.5" /> Semua 12 Jam
                </button>
                <button onClick={() => setAllDraft("Libur")} className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer">
                  <X className="w-3.5 h-3.5" /> Semua Libur
                </button>
                <button onClick={handleSaveBatch} className="col-span-2 px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer">
                  Simpan Absensi ({fmtDateId(dStr)})
                </button>
              </div>
            )}
          </div>

          {/* Mobile Cards */}
          <div className="lg:hidden space-y-2.5 text-xs">
            {pgInput.rows.map((e) => {
              const cur = draft[e.id] || { status: "12", catatan: "" };
              const recToday = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === dStr);
              return (
                <div key={e.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{e.nama}</div>
                      <div className="text-slate-500 tabular">{e.nik}</div>
                    </div>
                    <div className="text-right space-y-1">
                      <span className="font-bold tabular text-slate-900 block">{fmtRp(calcUpah(data.locations, locId, cur.status))}</span>
                      {recToday && (recToday.photoIn || recToday.photoOut) && (
                        <button
                          type="button"
                          onClick={() => setPhotoView({ rec: recToday, empName: e.nama })}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-teal-200 bg-teal-50 text-teal-700 font-medium cursor-pointer"
                        >
                          <Camera className="w-3 h-3" /> Foto GPS
                        </button>
                      )}
                    </div>
                  </div>
                  <Select
                    disabled={readOnly}
                    value={cur.status}
                    onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, status: ev.target.value } }))}
                    className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white tabular disabled:bg-slate-50"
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
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 disabled:bg-slate-50"
                  />
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-left">
                  <th scope="col" className="py-2.5 px-3.5 font-semibold">Karyawan Aktif</th>
                  <th scope="col" className="py-2.5 px-3.5 font-semibold">Durasi / Status</th>
                  <th scope="col" className="py-2.5 px-3.5 font-semibold text-right">Upah Harian</th>
                  <th scope="col" className="py-2.5 px-3.5 font-semibold">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pgInput.rows.map((e) => {
                  const cur = draft[e.id] || { status: "12", catatan: "" };
                  const recToday = data.attendance.find((a) => a.karyawanId === e.id && a.tanggal === dStr);
                  return (
                    <tr key={e.id}>
                      <td className="py-2.5 px-3.5">
                        <div className="flex items-center gap-2">
                          <div>
                            <div className="font-semibold text-slate-900">{e.nama}</div>
                            <div className="text-slate-500 tabular">{e.nik}</div>
                          </div>
                          {recToday && (recToday.photoIn || recToday.photoOut) && (
                            <button
                              type="button"
                              onClick={() => setPhotoView({ rec: recToday, empName: e.nama })}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-teal-200 bg-teal-50 text-teal-700 font-medium hover:bg-teal-100 cursor-pointer shrink-0"
                            >
                              <Camera className="w-3 h-3" /> Foto GPS
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5">
                        <Select
                          disabled={readOnly}
                          value={cur.status}
                          onChange={(ev) => setDraft((prev) => ({ ...prev, [e.id]: { ...cur, status: ev.target.value } }))}
                          className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white tabular"
                        >
                          {DURATION_OPTS.map((o) => (
                            <option key={o} value={o}>
                              {Number.isInteger(Number(o)) ? `${o} Jam (${fmtRp(calcUpah(data.locations, locId, o))})` : `${o} (Rp 0)`}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-semibold tabular">{fmtRp(calcUpah(data.locations, locId, cur.status))}</td>
                      <td className="py-2.5 px-3.5">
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

      {/* TAB 2: KOREKSI ABSENSI */}
      {subTab === "koreksi" && (
        <div className="space-y-2.5 text-xs">
          {pendingCorList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">Belum ada pengajuan koreksi absensi.</div>
          ) : (
            pgCor.rows.map((c) => {
              const emp = data.employees.find((e) => e.id === c.karyawanId);
              const l = data.locations.find((x) => x.id === c.lokasiId);
              return (
                <div key={c.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{emp?.nama || "-"}</div>
                      <div className="text-slate-500 tabular">{l?.nama} &bull; {fmtDateId(c.tanggal)}</div>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={c.statusLama} /> <span className="text-slate-500">&rarr;</span> <StatusBadge status={c.statusDiajukan} />
                  </div>
                  <div className="p-2.5 rounded-md bg-slate-50 text-slate-700">{c.alasan}</div>
                  {c.alasanTolak && <div className="text-red-700">Ditolak: {c.alasanTolak}</div>}
                  {c.status === "Menunggu" && !readOnly && (
                    <div className="flex gap-2 pt-1">
                      <button onClick={() => approveCorrection(c.id)} className="flex-1 sm:flex-none px-4 py-1.5 rounded-md bg-brand text-white font-medium cursor-pointer">Setujui</button>
                      <button onClick={() => setRejectCorId(c.id)} className="px-3 py-1.5 rounded-md border border-red-200 text-red-700 font-medium cursor-pointer">Tolak</button>
                    </div>
                  )}
                </div>
              );
            })
          )}
          <Pager p={pgCor.pager} />
        </div>
      )}

      {/* TAB 3: LAPORAN */}
      {subTab === "laporan" && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-4 gap-2 sm:gap-3 text-center sm:text-left">
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 sm:p-3.5"><div className="text-xs text-slate-500">Hadir</div><div className="text-lg font-bold tabular">{lapRows.filter((r) => r.durasiJam > 0).length}</div></div>
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 sm:p-3.5"><div className="text-xs text-slate-500">Telat</div><div className="text-lg font-bold tabular">{lapRows.filter((r) => r.catatan.toLowerCase().includes("terlambat")).length}</div></div>
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 sm:p-3.5"><div className="text-xs text-slate-500">Libur</div><div className="text-lg font-bold tabular">{lapRows.filter((r) => r.status === "Libur").length}</div></div>
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 sm:p-3.5"><div className="text-xs text-slate-500">Absen</div><div className="text-lg font-bold tabular">{lapRows.filter((r) => ["Izin", "Sakit", "Alpa"].includes(r.status)).length}</div></div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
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
                    className={`px-2.5 py-1.5 rounded-md border font-medium shrink-0 cursor-pointer ${
                      lapPreset === id ? "bg-brand text-white border-brand" : "bg-white text-slate-700 border-slate-200"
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            {lapPreset === "custom" && (
              <div className="grid grid-cols-2 gap-2 max-w-sm">
                <input type="date" value={lapDari} onChange={(e) => setLapDari(e.target.value)} className="px-2.5 py-1.5 rounded border border-slate-300 tabular" />
                <input type="date" value={lapSampai} onChange={(e) => setLapSampai(e.target.value)} className="px-2.5 py-1.5 rounded border border-slate-300 tabular" />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 max-w-md">
              <Select disabled={isKorlap} value={lapLokasi} onChange={(e) => setLapLokasi(e.target.value)} className="px-2.5 py-1.5 rounded border border-slate-300 bg-white">
                <option value="">Semua Lokasi</option>
                {scopedLocs.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
              </Select>
              <input type="text" value={lapSearch} onChange={(e) => setLapSearch(e.target.value)} placeholder="Cari nama / NIK..." className="px-2.5 py-1.5 rounded border border-slate-300" />
            </div>
          </div>

          <div className="space-y-2">
            {pgLap.rows.map((r) => {
              const emp = data.employees.find((e) => e.id === r.karyawanId);
              const l = data.locations.find((x) => x.id === r.lokasiId);
              return (
                <div key={r.id} className="bg-white border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{emp?.nama || "-"}</div>
                    <div className="text-slate-500 tabular">{fmtDateId(r.tanggal)} &bull; {l?.nama}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(r.photoIn || r.photoOut) && (
                      <button
                        type="button"
                        onClick={() => setPhotoView({ rec: r, empName: emp?.nama || "-" })}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-teal-200 bg-teal-50 text-teal-700 font-medium hover:bg-teal-100 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" /> Foto
                      </button>
                    )}
                    <div className="text-right space-y-1">
                      <StatusBadge status={r.status} />
                      <div className="font-semibold tabular">{fmtRp(r.nominalUpah)}</div>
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
            className="bg-white border border-slate-200 rounded-lg w-full max-w-sm p-4 space-y-3 text-xs"
          >
            <div className="font-semibold text-sm">Tolak Koreksi Absensi</div>
            <textarea required rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Alasan penolakan..." className="w-full p-2.5 rounded border border-slate-300" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectCorId(null)} className="px-3 py-1.5 rounded border border-slate-200 cursor-pointer">Batal</button>
              <button type="submit" className="px-3 py-1.5 rounded bg-red-600 text-white font-medium cursor-pointer">Tolak</button>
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

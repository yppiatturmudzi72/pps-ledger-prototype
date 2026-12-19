"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useMemo, useState } from "react";
import { CheckSquare, Download, Lock, Printer, RefreshCw, Search, Square, Unlock, Users } from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, downloadCsv, fmtMonthId, fmtRp, getPayrollSummary } from "@/lib/seed";
import { NumericInput } from "./NumericInput";

const STANDARD_POT_ORDER = ["Admin Bank", "BPU / BPJS", "Seragam", "Claim", "Kasbon Koperasi"] as const;
const PRESET_JENIS = ["Admin Bank", "BPU / BPJS", "Seragam", "Claim"] as const;

export function PayrollView({ initialTab }: { initialTab?: string }) {
  const { data, togglePayrollLock, applySelectedDeductions, setSlipEmpId, showToast } = useApp();
  const session = data.session!;
  const locked = data.settings.payrollLocked;

  const [subTab, setSubTab] = useState<"rekap" | "potongan">(initialTab === "potongan" ? "potongan" : "rekap");
  const [locFilter, setLocFilter] = useState("");

  // Filter tab Potongan Gaji: bulanan, lokasi, dan perorangan
  const [potMonth, setPotMonth] = useState<string>(CURRENT_PERIOD);
  const [potLocFilter, setPotLocFilter] = useState<string>("");
  const [potEmpFilter, setPotEmpFilter] = useState<string>("");

  // State form terpadu (1 kotak untuk 1 orang maupun banyak dengan sistem ceklis)
  const [pickSearch, setPickSearch] = useState("");
  const [pickLoc, setPickLoc] = useState("");
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [formJenis, setFormJenis] = useState<string>("Admin Bank");
  const [formNominal, setFormNominal] = useState<string>("");
  const [formKeterangan, setFormKeterangan] = useState<string>("");
  const [formErr, setFormErr] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab === "rekap" || initialTab === "potongan") setSubTab(initialTab);
  }, [initialTab]);

  // Sinkronkan pilihan ceklis bila filter perorangan dipilih agar langsung praktis untuk koreksi 1 orang
  useEffect(() => {
    if (potEmpFilter) {
      setSelectedEmpIds([potEmpFilter]);
    }
  }, [potEmpFilter]);

  const activeEmployees = useMemo(() => data.employees.filter((e) => e.status !== "Resign"), [data.employees]);

  // --- Data Rekap Payroll ---
  const emps = activeEmployees.filter((e) => !locFilter || e.lokasiId === locFilter);
  let totKotor = 0;
  let totLembur = 0;
  let totPotNon = 0;
  let totDenda = 0;
  let totKasbon = 0;
  let totBersih = 0;
  const rows = emps.map((emp) => {
    const sum = getPayrollSummary(data, emp.id);
    totKotor += sum.gajiKotor;
    totLembur += sum.upahLembur;
    totPotNon += sum.potNonKasbon + sum.dendaTelat;
    totDenda += sum.dendaTelat;
    totKasbon += sum.potKasbon;
    totBersih += sum.gajiBersih;
    return { emp, sum };
  });

  // --- Data Potongan Gaji (terfilter bulanan + lokasi + perorangan) ---
  const potEmployeesPool = useMemo(
    () => activeEmployees.filter((e) => !potLocFilter || e.lokasiId === potLocFilter),
    [activeEmployees, potLocFilter]
  );

  // Reset filter perorangan bila lokasi berubah dan karyawan tsb tidak di lokasi tersebut
  useEffect(() => {
    if (potEmpFilter && !potEmployeesPool.some((e) => e.id === potEmpFilter)) {
      setPotEmpFilter("");
    }
  }, [potEmpFilter, potEmployeesPool]);

  const filteredPots = useMemo(() => {
    const allowedEmpIds = potEmpFilter
      ? new Set([potEmpFilter])
      : new Set(potEmployeesPool.map((e) => e.id));
    return data.deductions.filter((d) => d.periode === potMonth && allowedEmpIds.has(d.karyawanId));
  }, [data.deductions, potMonth, potEmpFilter, potEmployeesPool]);

  // Ringkasan kategori berurutan dari Admin Bank sampai Kasbon Koperasi (+ kategori kustom jika ada)
  const orderedSummary = useMemo(() => {
    const map = new Map<string, { jenis: string; total: number; count: number; isSystem: boolean; sampleKet: string }>();
    STANDARD_POT_ORDER.forEach((j) => {
      map.set(j.toLowerCase(), {
        jenis: j,
        total: 0,
        count: 0,
        isSystem: j === "Kasbon Koperasi",
        sampleKet: "",
      });
    });

    filteredPots.forEach((p) => {
      const key = p.jenis.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.total += p.nominal;
        existing.count += 1;
        if (!existing.sampleKet && p.keterangan) existing.sampleKet = p.keterangan;
      } else {
        map.set(key, {
          jenis: p.jenis,
          total: p.nominal,
          count: 1,
          isSystem: p.isSystemKasbon,
          sampleKet: p.keterangan || "",
        });
      }
    });

    const stdSet = new Set(STANDARD_POT_ORDER.map((x) => x.toLowerCase()));
    const preKasbon = STANDARD_POT_ORDER.slice(0, -1).map((j) => map.get(j.toLowerCase())!);
    const customItems = Array.from(map.entries())
      .filter(([k]) => !stdSet.has(k))
      .map(([, v]) => v);
    const kasbonItem = map.get("kasbon koperasi")!;
    return [...preKasbon, ...customItems, kasbonItem];
  }, [filteredPots]);

  const totalFilteredPot = useMemo(
    () => filteredPots.reduce((s, d) => s + d.nominal, 0),
    [filteredPots]
  );

  // Daftar karyawan untuk ceklis di kotak input terpadu
  const pickCandidates = useMemo(() => {
    const q = pickSearch.trim().toLowerCase();
    return activeEmployees.filter((e) => {
      if (pickLoc && e.lokasiId !== pickLoc) return false;
      if (q && !(e.nama.toLowerCase().includes(q) || e.nik.includes(q))) return false;
      return true;
    });
  }, [activeEmployees, pickLoc, pickSearch]);

  // Nilai potongan saat ini per karyawan untuk jenis & bulan yang sedang diisi
  const currentJenisMap = useMemo(() => {
    const m = new Map<string, number>();
    const targetJenis = formJenis.trim().toLowerCase();
    if (!targetJenis) return m;
    data.deductions.forEach((d) => {
      if (d.periode === potMonth && d.jenis.toLowerCase() === targetJenis) {
        m.set(d.karyawanId, (m.get(d.karyawanId) || 0) + d.nominal);
      }
    });
    return m;
  }, [data.deductions, potMonth, formJenis]);

  const allCandidatesSelected =
    pickCandidates.length > 0 && pickCandidates.every((e) => selectedEmpIds.includes(e.id));

  const toggleOneEmp = (empId: string) => {
    setSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const selectAllCandidates = () => {
    const ids = pickCandidates.map((e) => e.id);
    setSelectedEmpIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const clearSelected = () => setSelectedEmpIds([]);

  const selectedFilterEmp = potEmpFilter ? activeEmployees.find((e) => e.id === potEmpFilter) : null;

  const handleSaveUnifiedDeduction = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const nom = formNominal === "" ? 0 : Number(formNominal);
    const res = applySelectedDeductions(
      selectedEmpIds,
      potMonth,
      formJenis,
      nom,
      formKeterangan || `Potongan ${fmtMonthId(potMonth)}`
    );
    if (!res.ok) {
      setFormErr(res.error || "Gagal menyimpan potongan.");
      return;
    }
    setFormNominal("");
    setFormKeterangan("");
  };

  const pg = usePaged(rows);

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 flex items-center gap-1 text-sm">
        <button
          onClick={() => setSubTab("rekap")}
          className={`px-4 py-3 font-medium border-b-2 cursor-pointer transition ${
            subTab === "rekap" ? "border-brand text-brand font-semibold" : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Rekap Payroll &amp; Slip PDF
        </button>
        <button
          onClick={() => setSubTab("potongan")}
          className={`px-4 py-3 font-medium border-b-2 cursor-pointer transition ${
            subTab === "potongan" ? "border-brand text-brand font-semibold" : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Potongan Gaji
        </button>
      </div>

      {subTab === "rekap" ? (
        <div className="space-y-3.5">
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-[13px]">
            <div className="flex items-center gap-2">
              <Select value={locFilter} onChange={(e) => setLocFilter(e.target.value)} className="flex-1 lg:flex-none lg:w-60 px-3 py-2 rounded-md border border-slate-300 bg-white">
                <option value="">Semua Lokasi ({rows.length} org)</option>
                {data.locations.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
              </Select>
            </div>
            <div className="grid grid-cols-2 lg:flex items-center gap-2">
              <button
                onClick={() => {
                  const sorted = [...rows].sort((a, b) => a.emp.bank.localeCompare(b.emp.bank));
                  downloadCsv(
                    `payroll_siap_transfer_${CURRENT_PERIOD}.csv`,
                    ["Bank", "No Rekening", "Nama", "NIK", "Lokasi", "Hadir", "Jam", "Jam Lembur", "Upah Pokok", "Upah Lembur", "Gaji Kotor", "Denda Telat", "Pot. Lain", "Kasbon", "Gaji Bersih"],
                    sorted.map(({ emp, sum }) => [
                      emp.bank,
                      emp.noRek,
                      emp.nama,
                      emp.nik,
                      data.locations.find((l) => l.id === emp.lokasiId)?.nama || "",
                      sum.hadir,
                      sum.totalJam,
                      sum.totalJamLembur,
                      sum.upahPokok,
                      sum.upahLembur,
                      sum.gajiKotor,
                      sum.dendaTelat,
                      sum.potNonKasbon,
                      sum.potKasbon,
                      sum.gajiBersih,
                    ])
                  );
                  showToast("Export payroll siap-transfer berhasil diunduh.");
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" /> Export Bank
              </button>
              {!locked ? (
                <button
                  onClick={() => togglePayrollLock(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" /> Kunci Periode
                </button>
              ) : session.role === "super_admin" ? (
                <button
                  onClick={() => togglePayrollLock(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-red-200 text-red-700 font-medium hover:bg-red-50 cursor-pointer whitespace-nowrap"
                >
                  <Unlock className="w-4 h-4" /> Buka Kunci
                </button>
              ) : (
                <span className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-red-50 text-red-700 border border-red-200 font-medium whitespace-nowrap">
                  <Lock className="w-4 h-4" /> Terkunci
                </span>
              )}
            </div>
          </div>

          {/* Totals + Cards (< xl so 8-column payroll table never overflows horizontally) */}
          <div className="xl:hidden space-y-2.5 text-sm">
            <div className="bg-slate-900 text-white rounded-lg p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-slate-300">Total Gaji Bersih ({rows.length} org)</div>
                <div className="text-xl sm:text-2xl font-bold tabular mt-0.5">{fmtRp(totBersih)}</div>
              </div>
              <div className="text-right text-xs text-slate-300 tabular shrink-0 space-y-0.5">
                <div>Kotor {fmtRp(totKotor)}</div>
                {totLembur > 0 && <div className="text-emerald-300">Lembur +{fmtRp(totLembur)}</div>}
                <div>Potongan -{fmtRp(totPotNon + totKasbon)}</div>
              </div>
            </div>
            {pg.rows.map(({ emp, sum }) => {
              const potNonDanDenda = sum.potNonKasbon + sum.dendaTelat;
              return (
                <div key={emp.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-[15px] text-slate-900 truncate">{emp.nama}</div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        {data.locations.find((l) => l.id === emp.lokasiId)?.nama} &bull; {sum.hadir} hr ({sum.totalJam} j
                        {sum.totalJamLembur > 0 ? ` +${sum.totalJamLembur}j lembur` : ""})
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs text-slate-500">Gaji Bersih</div>
                      <div className="text-[15px] font-bold tabular text-slate-900">{fmtRp(sum.gajiBersih)}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 tabular text-[13px]">
                    <div>
                      <div className="text-xs text-slate-500">Kotor</div>
                      <div className="text-slate-800">{fmtRp(sum.gajiKotor)}</div>
                      {sum.upahLembur > 0 && (
                        <div className="text-[11px] text-emerald-700">+{fmtRp(sum.upahLembur)} lembur</div>
                      )}
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Potongan</div>
                      <div className="text-slate-700">-{fmtRp(potNonDanDenda)}</div>
                      {sum.dendaTelat > 0 && (
                        <div className="text-[11px] text-amber-800">Denda -{fmtRp(sum.dendaTelat)}</div>
                      )}
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Kasbon</div>
                      <div className={sum.potKasbon > 0 ? "font-semibold text-slate-900" : "text-slate-500"}>
                        {sum.potKasbon > 0 ? `-${fmtRp(sum.potKasbon)}` : "Rp 0"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1.5">
                    <span className="text-xs text-slate-500 tabular">{emp.bank} &bull; {emp.noRek}</span>
                    <button onClick={() => setSlipEmpId(emp.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">
                      <Printer className="w-3.5 h-3.5" /> Slip PDF
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= xl, 8 columns, zero horizontal scroll) */}
          <div className="hidden xl:block bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 text-left">
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Karyawan &amp; Bank</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold">Lokasi</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Hadir/Jam</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Gaji Kotor</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Potongan</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Kasbon</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Gaji Bersih</th>
                  <th scope="col" className="py-3 px-2.5 2xl:px-3.5 font-semibold text-right">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pg.rows.map(({ emp, sum }) => {
                  const potNonDanDenda = sum.potNonKasbon + sum.dendaTelat;
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50">
                      <td className="py-3 px-2.5 2xl:px-3.5">
                        <div className="font-semibold text-slate-900">{emp.nama}</div>
                        <div className="text-xs text-slate-500 tabular">{emp.bank} &bull; {emp.noRek}</div>
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-slate-700">{data.locations.find((l) => l.id === emp.lokasiId)?.nama}</td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-700">
                        <div>{sum.hadir} hr / {sum.totalJam} j</div>
                        {sum.totalJamLembur > 0 && (
                          <div className="text-[11px] text-emerald-700">+{sum.totalJamLembur}j lembur</div>
                        )}
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-800">
                        <div>{fmtRp(sum.gajiKotor)}</div>
                        {sum.upahLembur > 0 && (
                          <div className="text-[11px] text-emerald-700">+{fmtRp(sum.upahLembur)}</div>
                        )}
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-500">
                        <div>- {fmtRp(potNonDanDenda)}</div>
                        {sum.dendaTelat > 0 && (
                          <div className="text-[11px] text-amber-800">Telat -{fmtRp(sum.dendaTelat)}</div>
                        )}
                      </td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap font-medium text-slate-800">{sum.potKasbon > 0 ? `- ${fmtRp(sum.potKasbon)}` : "Rp 0"}</td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap font-bold text-slate-900">{fmtRp(sum.gajiBersih)}</td>
                      <td className="py-3 px-2.5 2xl:px-3.5 text-right whitespace-nowrap">
                        <button onClick={() => setSlipEmpId(emp.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium hover:bg-slate-100 cursor-pointer">
                          <Printer className="w-3.5 h-3.5" /> PDF
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-300 font-bold text-slate-900">
                  <td colSpan={3} className="py-3 px-2.5 2xl:px-3.5">TOTAL ({rows.length} Karyawan)</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">
                    <div>{fmtRp(totKotor)}</div>
                    {totLembur > 0 && <div className="text-[11px] font-medium text-emerald-700">+{fmtRp(totLembur)} lembur</div>}
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">
                    <div>- {fmtRp(totPotNon)}</div>
                    {totDenda > 0 && <div className="text-[11px] font-medium text-amber-800">Denda -{fmtRp(totDenda)}</div>}
                  </td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">- {fmtRp(totKasbon)}</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">{fmtRp(totBersih)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <Pager p={pg.pager} />
        </div>
      ) : (
        <div className="space-y-4">
          {locked && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" /> Periode terkunci. Perubahan potongan dinonaktifkan.
            </div>
          )}

          {/* BAR FILTER BULANAN, LOKASI & PERORANGAN */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold text-base tracking-tight text-slate-900">
                  Ringkasan Potongan — {fmtMonthId(potMonth)}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedFilterEmp
                    ? `Menampilkan rincian perorangan: ${selectedFilterEmp.nama} (${data.locations.find((l) => l.id === selectedFilterEmp.lokasiId)?.nama || "-"})`
                    : `Menampilkan seluruh karyawan (${potEmployeesPool.length} orang) dari Admin Bank hingga Kasbon Koperasi`}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                {(potMonth !== CURRENT_PERIOD || potLocFilter || potEmpFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPotMonth(CURRENT_PERIOD);
                      setPotLocFilter("");
                      setPotEmpFilter("");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reset
                  </button>
                )}
                <div className="text-right pl-2 border-l border-slate-200">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500 font-medium">Total Potongan</div>
                  <div className="text-base font-bold tabular text-brand">{fmtRp(totalFilteredPot)}</div>
                </div>
              </div>
            </div>

            <div className="compact-controls grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="min-w-0 overflow-hidden">
                <label className="block text-xs font-medium text-slate-600 mb-1">Periode Bulan</label>
                <input
                  type="month"
                  value={potMonth}
                  onChange={(e) => {
                    if (e.target.value) setPotMonth(e.target.value);
                  }}
                  aria-label="Filter periode bulan potongan"
                  className="w-full max-w-full min-w-0 border border-slate-300 bg-white tabular"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Filter Lokasi</label>
                <Select
                  value={potLocFilter}
                  onChange={(e) => setPotLocFilter(e.target.value)}
                  aria-label="Filter lokasi potongan"
                  className="w-full border border-slate-300 bg-white"
                >
                  <option value="">Semua Lokasi</option>
                  {data.locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.nama}</option>
                  ))}
                </Select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">Filter Perorangan</label>
                <Select
                  value={potEmpFilter}
                  onChange={(e) => setPotEmpFilter(e.target.value)}
                  aria-label="Filter karyawan perorangan"
                  className="w-full border border-slate-300 bg-white"
                >
                  <option value="">Semua Karyawan ({potEmployeesPool.length} org)</option>
                  {potEmployeesPool.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nama} — {data.locations.find((l) => l.id === e.lokasiId)?.kode || ""}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          {/* KARTU HASIL POTONGAN: BERURUTAN DARI ADMIN BANK SAMPAI KASBON KOPERASI */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {orderedSummary.map((info) => (
              <div key={info.jenis} className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-slate-600 font-semibold truncate">{info.jenis}</span>
                  {info.isSystem && (
                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[11px] font-semibold shrink-0">
                      Auto
                    </span>
                  )}
                </div>
                <div
                  className={`text-base sm:text-lg font-bold tabular mt-1 ${
                    info.total > 0 ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  {fmtRp(info.total)}
                </div>
                <div className="text-xs text-slate-500 tabular mt-0.5 truncate">
                  {selectedFilterEmp
                    ? info.total > 0
                      ? info.sampleKet || "Tercatat"
                      : "Tidak ada potongan"
                    : `${info.count} karyawan`}
                </div>
              </div>
            ))}
          </div>

          {/* SATU KOTAK TERPADU: INPUT POTONGAN MASSAL & KOREKSI 1 KARYAWAN (SISTEM CEKLIS) */}
          <form
            onSubmit={handleSaveUnifiedDeduction}
            className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-semibold text-base tracking-tight text-slate-900">
                  Input &amp; Koreksi Potongan Gaji
                </h3>
                <p className="text-[13px] text-slate-500 mt-0.5">
                  Ceklis 1 karyawan untuk koreksi perorangan, atau ceklis banyak karyawan sekaligus untuk potongan massal. Isi nominal <strong>0</strong> untuk menghapus.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-brand text-xs font-semibold tabular shrink-0">
                Periode: {fmtMonthId(potMonth)}
              </span>
            </div>

            {formErr && (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">{formErr}</div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* KIRI: DAFTAR CEKLIS KARYAWAN (1 ORANG ATAU BANYAK) */}
              <div className="lg:col-span-6 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[13px] font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-brand" />
                    Pilih Karyawan
                    <span className="px-2 py-0.5 rounded-full bg-brand/10 text-brand text-xs font-semibold tabular">
                      {selectedEmpIds.length} dipilih
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      disabled={locked || pickCandidates.length === 0}
                      onClick={allCandidatesSelected ? clearSelected : selectAllCandidates}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      {allCandidatesSelected ? (
                        <>
                          <Square className="w-3.5 h-3.5" /> Batal Semua
                        </>
                      ) : (
                        <>
                          <CheckSquare className="w-3.5 h-3.5 text-brand" /> Ceklis Semua ({pickCandidates.length})
                        </>
                      )}
                    </button>
                    {selectedEmpIds.length > 0 && !allCandidatesSelected && (
                      <button
                        type="button"
                        disabled={locked}
                        onClick={clearSelected}
                        className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter pencarian & lokasi khusus daftar ceklis */}
                <div className="compact-controls grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      disabled={locked}
                      value={pickSearch}
                      onChange={(e) => setPickSearch(e.target.value)}
                      placeholder="Cari nama / NIK..."
                      className="w-full pl-8 pr-2.5 border border-slate-300 bg-white"
                    />
                  </div>
                  <Select
                    disabled={locked}
                    value={pickLoc}
                    onChange={(e) => setPickLoc(e.target.value)}
                    aria-label="Filter lokasi daftar ceklis"
                    className="w-full border border-slate-300 bg-white"
                  >
                    <option value="">Semua Lokasi</option>
                    {data.locations.map((l) => (
                      <option key={l.id} value={l.id}>{l.nama}</option>
                    ))}
                  </Select>
                </div>

                {/* Daftar Ceklis Karyawan */}
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-64 overflow-y-auto overflow-x-hidden bg-white">
                  {pickCandidates.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Tidak ada karyawan yang sesuai pencarian.
                    </div>
                  ) : (
                    pickCandidates.map((emp) => {
                      const checked = selectedEmpIds.includes(emp.id);
                      const locName = data.locations.find((l) => l.id === emp.lokasiId)?.nama || "-";
                      const curVal = currentJenisMap.get(emp.id) || 0;
                      return (
                        <label
                          key={emp.id}
                          className={`flex items-center justify-between gap-2.5 px-3 py-2.5 cursor-pointer transition ${
                            checked ? "bg-brand/5" : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              disabled={locked}
                              checked={checked}
                              onChange={() => toggleOneEmp(emp.id)}
                              className="w-4 h-4 rounded border-slate-300 accent-[#0F2D52] shrink-0 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-[13px] text-slate-900 truncate">{emp.nama}</div>
                              <div className="text-[11px] text-slate-500 truncate">{locName}</div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={`text-xs font-semibold tabular ${curVal > 0 ? "text-slate-900" : "text-slate-400"}`}>
                              {fmtRp(curVal)}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate max-w-[90px]">
                              {formJenis.trim() || "Saat ini"}
                            </div>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* KANAN: DETAIL POTONGAN (JENIS, NOMINAL, KETERANGAN, SIMPAN) */}
              <div className="lg:col-span-6 space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium text-slate-700">Jenis Potongan*</label>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_JENIS.map((j) => (
                      <button
                        key={j}
                        type="button"
                        disabled={locked}
                        onClick={() => setFormJenis(j)}
                        className={`px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition ${
                          formJenis.toLowerCase() === j.toLowerCase()
                            ? "border-brand bg-brand text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {j}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    required
                    disabled={locked}
                    value={formJenis}
                    onChange={(e) => setFormJenis(e.target.value)}
                    placeholder="Atau ketik jenis potongan lain (mis. Denda / Seragam)"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                  />
                  <p className="text-xs text-slate-500">
                    Kategori <strong>Kasbon Koperasi</strong> dikunci dan terisi otomatis dari pencairan pinjaman.
                  </p>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Nominal Potongan*</label>
                  <NumericInput
                    value={formNominal}
                    onValueChange={setFormNominal}
                    maxLength={8}
                    formatThousands
                    prefix="Rp"
                    required
                    disabled={locked}
                    placeholder="25.000 (isi 0 untuk hapus)"
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Keterangan</label>
                  <input
                    type="text"
                    disabled={locked}
                    value={formKeterangan}
                    onChange={(e) => setFormKeterangan(e.target.value)}
                    placeholder={`Potongan ${fmtMonthId(potMonth)} / alasan koreksi...`}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                  />
                </div>

                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="text-xs text-slate-500">
                    {selectedEmpIds.length === 0
                      ? "Belum ada karyawan yang diceklis."
                      : selectedEmpIds.length === 1
                        ? `Target: ${activeEmployees.find((e) => e.id === selectedEmpIds[0])?.nama || "1 karyawan"}`
                        : `Target: ${selectedEmpIds.length} karyawan terpilih`}
                  </div>
                  <button
                    disabled={locked || selectedEmpIds.length === 0}
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    {selectedEmpIds.length === 0
                      ? "Pilih Karyawan Dulu"
                      : Number(formNominal || 0) === 0 && formNominal !== ""
                        ? `Hapus Potongan (${selectedEmpIds.length} Org)`
                        : selectedEmpIds.length === 1
                          ? "Simpan Potongan (1 Org)"
                          : `Terapkan ke ${selectedEmpIds.length} Karyawan`}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

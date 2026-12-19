"use client";

import Select from "./Select";
import Pager, { usePaged } from "./Pager";
import React, { useEffect, useState } from "react";
import { Download, Lock, Printer, Unlock } from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, downloadCsv, fmtRp, getPayrollSummary } from "@/lib/seed";
import { NumericInput } from "./NumericInput";

export function PayrollView({ initialTab }: { initialTab?: string }) {
  const { data, togglePayrollLock, applyBulkDeduction, saveSingleDeduction, setSlipEmpId, showToast } = useApp();
  const session = data.session!;
  const locked = data.settings.payrollLocked;

  const [subTab, setSubTab] = useState<"rekap" | "potongan">(initialTab === "potongan" ? "potongan" : "rekap");
  const [locFilter, setLocFilter] = useState("");
  const [bulkErr, setBulkErr] = useState<string | null>(null);
  const [bulkNominal, setBulkNominal] = useState("");
  const [singleNominal, setSingleNominal] = useState("");

  useEffect(() => {
    if (initialTab === "rekap" || initialTab === "potongan") setSubTab(initialTab);
  }, [initialTab]);

  const emps = data.employees.filter((e) => e.status !== "Resign" && (!locFilter || e.lokasiId === locFilter));
  let totKotor = 0;
  let totPotNon = 0;
  let totKasbon = 0;
  let totBersih = 0;
  const rows = emps.map((emp) => {
    const sum = getPayrollSummary(data, emp.id);
    totKotor += sum.gajiKotor;
    totPotNon += sum.potNonKasbon;
    totKasbon += sum.potKasbon;
    totBersih += sum.gajiBersih;
    return { emp, sum };
  });

  // Deduction aggregates
  const periodPots = data.deductions.filter((d) => d.periode === CURRENT_PERIOD);
  const byJenis: Record<string, { total: number; count: number; isSystem: boolean }> = {};
  periodPots.forEach((p) => {
    if (!byJenis[p.jenis]) byJenis[p.jenis] = { total: 0, count: 0, isSystem: p.isSystemKasbon };
    byJenis[p.jenis].total += p.nominal;
    byJenis[p.jenis].count += 1;
  });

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
                    ["Bank", "No Rekening", "Nama", "NIK", "Lokasi", "Hadir", "Jam", "Gaji Kotor", "Pot. Non-Kasbon", "Kasbon", "Gaji Bersih"],
                    sorted.map(({ emp, sum }) => [
                      emp.bank,
                      emp.noRek,
                      emp.nama,
                      emp.nik,
                      data.locations.find((l) => l.id === emp.lokasiId)?.nama || "",
                      sum.hadir,
                      sum.totalJam,
                      sum.gajiKotor,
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
                <div>Kasbon -{fmtRp(totKasbon)}</div>
              </div>
            </div>
            {pg.rows.map(({ emp, sum }) => (
              <div key={emp.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[15px] text-slate-900 truncate">{emp.nama}</div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {data.locations.find((l) => l.id === emp.lokasiId)?.nama} &bull; {sum.hadir} hr ({sum.totalJam} j)
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-slate-500">Gaji Bersih</div>
                    <div className="text-[15px] font-bold tabular text-slate-900">{fmtRp(sum.gajiBersih)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 tabular text-[13px]">
                  <div><div className="text-xs text-slate-500">Kotor</div><div className="text-slate-800">{fmtRp(sum.gajiKotor)}</div></div>
                  <div><div className="text-xs text-slate-500">Potongan</div><div className="text-slate-700">-{fmtRp(sum.potNonKasbon)}</div></div>
                  <div><div className="text-xs text-slate-500">Kasbon</div><div className={sum.potKasbon > 0 ? "font-semibold text-slate-900" : "text-slate-500"}>{sum.potKasbon > 0 ? `-${fmtRp(sum.potKasbon)}` : "Rp 0"}</div></div>
                </div>
                <div className="flex items-center justify-between pt-1.5">
                  <span className="text-xs text-slate-500 tabular">{emp.bank} &bull; {emp.noRek}</span>
                  <button onClick={() => setSlipEmpId(emp.id)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-[13px] font-medium hover:bg-slate-50 cursor-pointer">
                    <Printer className="w-3.5 h-3.5" /> Slip PDF
                  </button>
                </div>
              </div>
            ))}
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
                {pg.rows.map(({ emp, sum }) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="py-3 px-2.5 2xl:px-3.5">
                      <div className="font-semibold text-slate-900">{emp.nama}</div>
                      <div className="text-xs text-slate-500 tabular">{emp.bank} &bull; {emp.noRek}</div>
                    </td>
                    <td className="py-3 px-2.5 2xl:px-3.5 text-slate-700">{data.locations.find((l) => l.id === emp.lokasiId)?.nama}</td>
                    <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-700">{sum.hadir} hr / {sum.totalJam} j</td>
                    <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-800">{fmtRp(sum.gajiKotor)}</td>
                    <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap text-slate-500">- {fmtRp(sum.potNonKasbon)}</td>
                    <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap font-medium text-slate-800">{sum.potKasbon > 0 ? `- ${fmtRp(sum.potKasbon)}` : "Rp 0"}</td>
                    <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap font-bold text-slate-900">{fmtRp(sum.gajiBersih)}</td>
                    <td className="py-3 px-2.5 2xl:px-3.5 text-right whitespace-nowrap">
                      <button onClick={() => setSlipEmpId(emp.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium hover:bg-slate-100 cursor-pointer">
                        <Printer className="w-3.5 h-3.5" /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-300 font-bold text-slate-900">
                  <td colSpan={3} className="py-3 px-2.5 2xl:px-3.5">TOTAL ({rows.length} Karyawan)</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">{fmtRp(totKotor)}</td>
                  <td className="py-3 px-2.5 2xl:px-3.5 text-right tabular whitespace-nowrap">- {fmtRp(totPotNon)}</td>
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

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {Object.entries(byJenis).map(([jenis, info]) => (
              <div key={jenis} className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs text-slate-500 font-medium truncate">{jenis}</span>
                  {info.isSystem && <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-semibold">Auto</span>}
                </div>
                <div className="text-base sm:text-lg font-bold tabular text-slate-900 mt-1">{fmtRp(info.total)}</div>
                <div className="text-xs text-slate-500 tabular mt-0.5">{info.count} karyawan</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setBulkErr(null);
                const fd = new FormData(e.currentTarget);
                const res = applyBulkDeduction(
                  String(fd.get("lokasiId")),
                  String(fd.get("jenis")),
                  Number(bulkNominal || 0),
                  String(fd.get("keterangan"))
                );
                if (!res.ok) setBulkErr(res.error || "Gagal");
                else {
                  setBulkNominal("");
                  e.currentTarget.reset();
                }
              }}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5 text-sm"
            >
              <div>
                <h3 className="font-semibold text-base tracking-tight text-slate-900">Isi Potongan Massal</h3>
                <p className="text-[13px] text-slate-500 mt-0.5">Terapkan nominal ke seluruh karyawan aktif (atau 1 lokasi).</p>
              </div>
              {bulkErr && <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">{bulkErr}</div>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Lokasi</label>
                  <Select name="lokasiId" disabled={locked} className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                    <option value="">Semua Lokasi</option>
                    {data.locations.map((l) => <option key={l.id} value={l.id}>{l.nama}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Jenis Potongan*</label>
                  <input name="jenis" required disabled={locked} aria-label="Seragam / Claim" placeholder="Seragam / Claim" className="w-full px-3 py-2 rounded-md border border-slate-300" />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Nominal*</label>
                  <NumericInput
                    value={bulkNominal}
                    onValueChange={setBulkNominal}
                    maxLength={8}
                    formatThousands
                    prefix="Rp"
                    required
                    disabled={locked}
                    placeholder="25.000"
                    className="w-full px-3 py-2 rounded-md border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Keterangan</label>
                  <input name="keterangan" disabled={locked} defaultValue="Potongan Desember 2026" className="w-full px-3 py-2 rounded-md border border-slate-300" />
                </div>
              </div>
              <button disabled={locked} type="submit" className="w-full sm:w-auto px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover disabled:opacity-50 cursor-pointer">
                Terapkan Massal
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                saveSingleDeduction(
                  String(fd.get("karyawanId")),
                  String(fd.get("jenis")),
                  Number(singleNominal || 0),
                  String(fd.get("keterangan")) || "Koreksi individual"
                );
                setSingleNominal("");
                e.currentTarget.reset();
              }}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5 text-sm"
            >
              <div>
                <h3 className="font-semibold text-base tracking-tight text-slate-900">Koreksi 1 Karyawan</h3>
                <p className="text-[13px] text-slate-500 mt-0.5">Isi 0 untuk menghapus. Item Kasbon Koperasi dikunci otomatis.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Karyawan*</label>
                  <Select name="karyawanId" disabled={locked} className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                    {data.employees.filter((e) => e.status !== "Resign").map((e) => <option key={e.id} value={e.id}>{e.nama}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Jenis*</label>
                  <Select name="jenis" disabled={locked} className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white">
                    {["Admin Bank", "BPU / BPJS", "Seragam", "Claim"].map((j) => <option key={j} value={j}>{j}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Nominal Baru*</label>
                  <NumericInput
                    value={singleNominal}
                    onValueChange={setSingleNominal}
                    maxLength={8}
                    formatThousands
                    prefix="Rp"
                    required
                    disabled={locked}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-md border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1">Keterangan</label>
                  <input name="keterangan" disabled={locked} aria-label="Alasan koreksi" placeholder="Alasan koreksi..." className="w-full px-3 py-2 rounded-md border border-slate-300" />
                </div>
              </div>
              <button disabled={locked} type="submit" className="w-full sm:w-auto px-4 py-2 rounded-md border border-slate-300 text-[13px] font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
                Simpan Koreksi
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

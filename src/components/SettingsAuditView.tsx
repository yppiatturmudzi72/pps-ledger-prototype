"use client";

import React, { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useApp } from "@/lib/store";
import { fmtRp } from "@/lib/seed";

export function SettingsView() {
  const { data, updateSettings, addBank, updateLocationRate, resetDemoData } = useApp();
  const s = data.settings;
  const [bankInput, setBankInput] = useState("");
  const [bankErr, setBankErr] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            updateSettings({
              koperasiOpenDay: Number(fd.get("openDay")),
              koperasiCloseDay: Number(fd.get("closeDay")),
              limitPercent: Number(fd.get("limitPercent")),
              flatAdminFee: Number(fd.get("flatAdminFee")),
              overrideMode: String(fd.get("overrideMode")) as "auto" | "force_open" | "force_closed",
              weekdaysOnly: fd.get("weekdaysOnly") === "on",
            });
          }}
          className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs"
        >
          <div>
            <h2 className="font-semibold text-sm text-slate-900">Jadwal Operasional &amp; Aturan Kasbon</h2>
            <p className="text-slate-500">Berlaku langsung secara real-time di Portal Karyawan.</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div><label className="block font-medium mb-1">Tgl Buka (1–28)</label><input name="openDay" type="number" min={1} max={28} defaultValue={s.koperasiOpenDay} className="w-full px-2.5 py-2 rounded border border-slate-300 tabular" /></div>
            <div><label className="block font-medium mb-1">Tgl Tutup (1–31)</label><input name="closeDay" type="number" min={1} max={31} defaultValue={s.koperasiCloseDay} className="w-full px-2.5 py-2 rounded border border-slate-300 tabular" /></div>
            <div><label className="block font-medium mb-1">Limit (% Gaji)</label><input name="limitPercent" type="number" min={10} max={90} defaultValue={s.limitPercent} className="w-full px-2.5 py-2 rounded border border-slate-300 tabular" /></div>
            <div><label className="block font-medium mb-1">Admin Flat (Rp)</label><input name="flatAdminFee" type="number" min={0} step={1000} defaultValue={s.flatAdminFee} className="w-full px-2.5 py-2 rounded border border-slate-300 tabular" /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-medium mb-1">Override Darurat</label>
              <select name="overrideMode" defaultValue={s.overrideMode} className="w-full px-2.5 py-2 rounded border border-slate-300 bg-white">
                <option value="auto">Otomatis Sesuai Jadwal</option>
                <option value="force_open">Paksa Buka Sekarang</option>
                <option value="force_closed">Paksa Tutup Sementara</option>
              </select>
            </div>
            <label className="flex items-center gap-2 pt-2 sm:pt-6 cursor-pointer">
              <input type="checkbox" name="weekdaysOnly" defaultChecked={s.weekdaysOnly} />
              <span>Tutup Sabtu &amp; Minggu</span>
            </label>
          </div>
          <button type="submit" className="w-full sm:w-auto px-4 py-2 rounded-md bg-[#0F2D52] text-white font-medium cursor-pointer">
            Simpan Pengaturan
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div>
              <h2 className="font-semibold text-sm text-slate-900">Master Bank Aktif ({data.banks.length})</h2>
              <p className="text-slate-500">Sinkron otomatis di profil karyawan, filter kasbon, dan export bank.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.banks.map((b) => (
                <span key={b} className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-medium">{b}</span>
              ))}
            </div>
            {bankErr && <div className="text-red-700">{bankErr}</div>}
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
              <input value={bankInput} onChange={(e) => setBankInput(e.target.value)} required placeholder="Tambah bank (misal: BSI)" className="flex-1 px-2.5 py-2 rounded border border-slate-300" />
              <button type="submit" className="px-3.5 py-2 rounded border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer">Tambah</button>
            </form>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-slate-500">Kembalikan seluruh data dummy ke kondisi awal:</span>
            <button onClick={resetDemoData} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 font-medium hover:bg-slate-50 cursor-pointer shrink-0">
              <RefreshCw className="w-3.5 h-3.5" /> Reset Data
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
        <div>
          <h2 className="font-semibold text-sm text-slate-900">Lokasi Penempatan &amp; Tarif Upah (12 Jam)</h2>
          <p className="text-slate-500">Ubah nominal tarif untuk langsung memengaruhi perhitungan absensi baru.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {data.locations.map((l) => (
            <div key={l.id} className="p-3 rounded-md border border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 truncate">{l.nama}</div>
                <div className="text-slate-500 tabular">{l.kode} &bull; {l.jamMasuk}–{l.jamPulang}</div>
              </div>
              <div className="text-right shrink-0">
                <input
                  type="number"
                  step={5000}
                  min={50000}
                  defaultValue={l.rate12h}
                  onBlur={(e) => updateLocationRate(l.id, Number(e.target.value) || 100000)}
                  className="w-28 px-2.5 py-1.5 rounded border border-slate-300 text-right tabular font-medium"
                />
                <div className="text-[11px] text-slate-500 tabular mt-0.5">{fmtRp(l.rate12h / 12)}/jam</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AuditLogView() {
  const { data } = useApp();
  const [modul, setModul] = useState("");
  const logs = data.auditLogs.filter((l) => !modul || l.modul === modul);

  return (
    <div className="space-y-3 text-xs">
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
        <select value={modul} onChange={(e) => setModul(e.target.value)} className="px-2.5 py-2 rounded-md border border-slate-300 bg-white">
          <option value="">Semua Modul ({logs.length})</option>
          {["Karyawan", "Absensi", "Koperasi", "Potongan", "Payroll", "Pengaturan"].map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <span className="text-slate-500">Log permanen (read-only)</span>
      </div>

      <div className="space-y-2">
        {logs.map((l) => (
          <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 font-medium text-slate-700">{l.modul}</span>
              <span className="text-slate-500 tabular">{l.time}</span>
            </div>
            <div className="font-semibold text-slate-900">{l.aksi} &bull; {l.target}</div>
            <div className="text-slate-600">{l.detail}</div>
            <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">{l.actor} ({l.role})</div>
          </div>
        ))}
      </div>
    </div>
  );
}

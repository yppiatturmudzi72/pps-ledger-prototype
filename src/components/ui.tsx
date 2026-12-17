"use client";

import React from "react";
import { Printer, X, MessageSquare } from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, fmtRp, getPayrollSummary, terbilang } from "@/lib/seed";
import type { LoanRequest } from "@/lib/types";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    Aktif: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Hadir: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Dicairkan: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Disetujui: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Diproses: "bg-blue-50 text-blue-700 border-blue-200",
    Cuti: "bg-amber-50 text-amber-800 border-amber-200",
    Menunggu: "bg-amber-50 text-amber-800 border-amber-200",
    Izin: "bg-amber-50 text-amber-800 border-amber-200",
    Sakit: "bg-amber-50 text-amber-800 border-amber-200",
    Libur: "bg-slate-100 text-slate-600 border-slate-200",
    Nonaktif: "bg-slate-100 text-slate-600 border-slate-200",
    Dibatalkan: "bg-slate-100 text-slate-600 border-slate-200",
    Resign: "bg-red-50 text-red-700 border-red-200",
    Ditolak: "bg-red-50 text-red-700 border-red-200",
    Alpa: "bg-red-50 text-red-700 border-red-200",
  };
  const isHour = Number.isInteger(Number(status));
  const cls = map[status] || (isHour ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-slate-100 text-slate-600 border-slate-200");
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${cls}`}>
      {isHour ? `${status} Jam` : status}
    </span>
  );
}

export function SlipGajiModal() {
  const { data, slipEmpId, setSlipEmpId } = useApp();
  if (!slipEmpId) return null;
  const emp = data.employees.find((e) => e.id === slipEmpId);
  if (!emp) return null;
  const loc = data.locations.find((l) => l.id === emp.lokasiId);
  const sum = getPayrollSummary(data, emp.id);
  const statusSlip = data.settings.payrollLocked ? "FINAL / RESMI" : "ESTIMASI BERJALAN";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSlipEmpId(null);
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 no-print">
          <div className="font-semibold text-sm text-slate-900">Slip Gaji — Desember 2026</div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-medium hover:bg-brand-hover cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak / PDF
            </button>
            <button
              onClick={() => setSlipEmpId(null)}
              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div id="print-slip-area" className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="flex items-start justify-between border-b border-slate-200 pb-3 gap-2">
            <div className="flex items-center gap-2.5">
              <img
                src="./logo-mark.png"
                alt="Logo"
                className="w-10 h-10 object-contain shrink-0 select-none"
              />
              <div>
                <div className="font-bold text-sm text-slate-900">SLIP UPAH &amp; POTONGAN</div>
                <div className="text-slate-500">Sistem HRIS &amp; Koperasi Karyawan</div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-semibold text-slate-900">Desember 2026</div>
              <span
                className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-xs font-medium border ${
                  data.settings.payrollLocked
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {statusSlip}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
            <div className="flex justify-between"><span className="text-slate-500">Nama</span><strong className="text-slate-900">{emp.nama}</strong></div>
            <div className="flex justify-between"><span className="text-slate-500">Lokasi</span><strong className="text-slate-900">{loc?.nama || "-"}</strong></div>
            <div className="flex justify-between"><span className="text-slate-500">NIK</span><span className="tabular text-slate-800">{emp.nik}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Rekening</span><span className="tabular text-slate-800">{emp.bank} &bull; {emp.noRek}</span></div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="border border-slate-200 rounded-md p-3 space-y-1.5">
              <div className="font-semibold uppercase tracking-wide text-slate-500 pb-1 border-b border-slate-200">Penerimaan</div>
              <div className="flex justify-between"><span>Hari Hadir</span><span className="tabular">{sum.hadir} hari</span></div>
              <div className="flex justify-between"><span>Total Jam Kerja</span><span className="tabular">{sum.totalJam} jam</span></div>
              <div className="flex justify-between"><span>Tarif 12 Jam</span><span className="tabular">{fmtRp(loc?.rate12h || 100000)}</span></div>
              <div className="flex justify-between font-semibold pt-1.5 border-t border-slate-200">
                <span>Total Gaji Kotor</span><span className="tabular">{fmtRp(sum.gajiKotor)}</span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-md p-3 space-y-1.5">
              <div className="font-semibold uppercase tracking-wide text-slate-500 pb-1 border-b border-slate-200">Potongan</div>
              {sum.pots.length === 0 ? (
                <div className="text-slate-500">Tidak ada potongan bulan ini.</div>
              ) : (
                sum.pots.map((p) => (
                  <div key={p.id} className="flex justify-between gap-2">
                    <span className="truncate">{p.jenis}{p.isSystemKasbon ? " (Auto)" : ""}</span>
                    <span className="tabular shrink-0">- {fmtRp(p.nominal)}</span>
                  </div>
                ))
              )}
              <div className="flex justify-between font-semibold pt-1.5 border-t border-slate-200">
                <span>Total Potongan</span><span className="tabular">- {fmtRp(sum.totalPotongan)}</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs uppercase font-semibold text-slate-500">Gaji Bersih Diterima (Take Home Pay)</div>
              <div className="italic text-slate-600 mt-0.5">{terbilang(sum.gajiBersih)}</div>
            </div>
            <div className="text-xl font-bold tabular text-slate-900">{fmtRp(sum.gajiBersih)}</div>
          </div>

          <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-200 tabular">
            <span>ID Dokumen: SLP-2612-{emp.nik.slice(-6)}</span>
            <span>Dicetak: {TODAY_DATE} WIB &bull; Sistem HRIS &amp; Koperasi</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProofModal({ loan, empName, onClose }: { loan: LoanRequest; empName: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-semibold text-sm">Bukti Transfer Pencairan</h3>
          <button onClick={onClose} aria-label="Tutup" className="p-2.5 -m-1 rounded border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-3 text-xs">
          <div className="bg-slate-50 border border-dashed border-slate-300 rounded-md p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase text-slate-500">Resi Transfer Digital</span>
              <StatusBadge status="Dicairkan" />
            </div>
            <div className="text-lg font-bold tabular text-slate-900">{fmtRp(loan.diterima)}</div>
            <div className="pt-2 border-t border-slate-200 space-y-1">
              <div className="flex justify-between"><span className="text-slate-500">Penerima</span><strong>{empName}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Rekening</span><span className="tabular">{loan.bank} &bull; {loan.noRek}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Kode Kasbon</span><span className="tabular">{loan.kode}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Waktu Cair</span><span className="tabular">{loan.dicairkanAt || loan.tanggal}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Berkas</span><span className="tabular truncate max-w-[180px]">{loan.buktiTransfer}</span></div>
            </div>
          </div>
          <button onClick={onClose} className="w-full py-2 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer">Tutup</button>
        </div>
      </div>
    </div>
  );
}

export function WhatsAppModal({ loan, empName, phone, onClose }: { loan: LoanRequest; empName: string; phone: string; onClose: () => void }) {
  const intl = phone.replace(/^0/, "62");
  let msg = `Halo ${empName}, informasi pengajuan kasbon Koperasi Karyawan (${loan.kode}) sebesar ${fmtRp(loan.nominal)}: `;
  if (loan.status === "Dicairkan") {
    msg += `TELAH DICAIRKAN ke rekening ${loan.bank} (${loan.noRek}). Bukti transfer tersedia di Portal Karyawan dan potongan otomatis terhitung pada slip gaji bulan ini.`;
  } else if (loan.status === "Diproses") {
    msg += `sedang DIPROSES oleh tim Keuangan dan masuk antrean transfer ke ${loan.bank} (${loan.noRek}).`;
  } else {
    msg += `DITOLAK. Alasan: ${loan.alasanTolak || "-"}. Silakan hubungi Admin Keuangan untuk informasi lebih lanjut.`;
  }
  const url = `https://wa.me/${intl}?text=${encodeURIComponent(msg)}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-semibold text-sm">Notifikasi WhatsApp Cepat</h3>
          <button onClick={onClose} aria-label="Tutup" className="p-2.5 -m-1 rounded border border-slate-200 text-slate-500 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4 space-y-3 text-xs">
          <div><span className="text-slate-500">Tujuan:</span> <strong>{empName}</strong> (<span className="tabular">{phone}</span>)</div>
          <textarea readOnly rows={5} value={msg} className="w-full p-2.5 rounded-md border border-slate-200 bg-slate-50 text-slate-800 text-xs" />
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="px-3 py-2 rounded-md border border-slate-200 font-medium cursor-pointer">Tutup</button>
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white font-medium hover:bg-brand-hover">
              <MessageSquare className="w-3.5 h-3.5" /> Buka WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

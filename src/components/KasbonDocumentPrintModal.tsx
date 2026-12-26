"use client";

import React from "react";
import { Printer, X } from "lucide-react";
import { TODAY_DATE, fmtDateId, fmtMonthId, fmtRp, terbilang } from "@/lib/seed";
import type { AppSettings, Employee, LoanRequest, LocationItem } from "@/lib/types";
import { FormalLetterhead, FormalMetaRow } from "./FormalLetterhead";

export type KasbonDocMode = "pengajuan" | "perjanjian";

interface KasbonDocumentPrintModalProps {
  mode: KasbonDocMode;
  loan: LoanRequest;
  employee: Employee;
  location?: LocationItem;
  settings: AppSettings;
  onClose: () => void;
}

export function KasbonDocumentPrintModal({
  mode,
  loan,
  employee,
  location,
  settings,
  onClose,
}: KasbonDocumentPrintModalProps) {
  const isAgreement = mode === "perjanjian";
  const docNumber = isAgreement ? `SPP/${loan.kode}` : `SPK/${loan.kode}`;
  const bungaNominal = loan.bungaNominal || 0;
  const bungaPercent = loan.bungaPercent || 0;
  const totalKewajiban = loan.totalPotong ?? (loan.nominal + bungaNominal);
  const companyName = settings.companyName;
  const companyCity = settings.companyCity?.trim();
  const dateCityLine = companyCity
    ? `${companyCity}, ${fmtDateId(TODAY_DATE)}`
    : fmtDateId(TODAY_DATE);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-none"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Control Bar (hidden on print) */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 no-print shrink-0">
          <div className="min-w-0">
            <div className="font-semibold text-base text-slate-900 truncate">
              {isAgreement
                ? `Surat Perjanjian Pinjaman — ${loan.kode}`
                : `Surat Pengajuan Kasbon (Arsip) — ${loan.kode}`}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {employee.nama} &middot; {fmtRp(loan.nominal)}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" /> Cetak / Simpan PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="p-2 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Area */}
        <div
          id="print-slip-area"
          className="p-6 sm:p-8 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-5 text-[13px] text-slate-800"
        >
          {/* KOP SURAT RESMI */}
          <FormalLetterhead settings={settings} />

          {/* JUDUL & NOMOR SURAT DI TENGAH (TANPA BADGE STATUS APLIKASI) */}
          <div className="text-center space-y-1 pt-1">
            <h1 className="font-bold text-[15px] text-slate-900 uppercase tracking-wide underline underline-offset-4">
              {isAgreement
                ? "SURAT PERJANJIAN PINJAMAN / KASBON KARYAWAN"
                : "SURAT PENGAJUAN KASBON KARYAWAN"}
            </h1>
            <div className="text-xs text-slate-700 tabular">Nomor: {docNumber}</div>
          </div>

          {/* ================================================================
              MODE 1: SURAT PENGAJUAN KASBON (ARSIP RESMI)
          ================================================================ */}
          {!isAgreement && (
            <div className="space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed text-justify">
                Dengan hormat, saya yang bertanda tangan di bawah ini mengajukan permohonan pinjaman sementara
                (kasbon) kepada Bagian Keuangan &amp; Koperasi <strong>{companyName}</strong> dengan data identitas
                dan rincian pengajuan sebagai berikut:
              </p>

              {/* A. Identitas Pemohon — Vertikal Rata Kiri Titik Dua Sejajar */}
              <div className="space-y-1.5">
                <div className="font-semibold text-xs uppercase tracking-wide text-slate-900">
                  A. Identitas Pemohon
                </div>
                <div className="text-xs pl-1">
                  <table className="w-full border-collapse">
                    <tbody>
                      <FormalMetaRow label="Nama Lengkap" value={<strong>{employee.nama}</strong>} />
                      <FormalMetaRow label="NIK (KTP)" value={<span className="tabular">{employee.nik}</span>} />
                      <FormalMetaRow label="Lokasi / Unit Kerja" value={location?.nama || "-"} />
                      <FormalMetaRow label="No. HP / WhatsApp" value={<span className="tabular">{employee.noHp}</span>} />
                      <FormalMetaRow
                        label="Tanggal Bergabung"
                        value={<span className="tabular">{fmtDateId(employee.tglJoin)}</span>}
                      />
                      <FormalMetaRow
                        label="Rekening Pencairan"
                        value={
                          <span className="tabular">
                            {loan.bank} — No. {loan.noRek}
                          </span>
                        }
                      />
                      <FormalMetaRow
                        label="Tanggal Pengajuan"
                        value={<span className="tabular">{fmtDateId(loan.tanggal)}</span>}
                      />
                    </tbody>
                  </table>
                </div>
              </div>

              {/* B. Rincian Pengajuan */}
              <div className="space-y-2">
                <div className="font-semibold text-xs uppercase tracking-wide text-slate-900">
                  B. Rincian Pengajuan &amp; Verifikasi Limit
                </div>
                <table className="w-full border-collapse text-xs border border-slate-300">
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-2 px-3 text-slate-600">Kode Referensi Pengajuan</td>
                      <td className="py-2 px-3 text-right font-semibold tabular text-slate-900">{loan.kode}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">Periode Pemotongan Payroll</td>
                      <td className="py-2 px-3 text-right font-medium text-slate-900">{fmtMonthId(loan.periode)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">
                        Plafon / Sisa Limit Saat Pengajuan ({settings.limitPercent}% Gaji Berjalan)
                      </td>
                      <td className="py-2 px-3 text-right tabular font-medium text-slate-900">
                        {fmtRp(loan.limitSaatAjuan)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">Nominal Kasbon Diajukan</td>
                      <td className="py-2.5 px-3 text-right font-bold text-sm tabular text-slate-900">
                        {fmtRp(loan.nominal)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">Biaya Administrasi Koperasi (Potong di Awal)</td>
                      <td className="py-2 px-3 text-right tabular text-slate-800">{fmtRp(loan.biayaAdmin)}</td>
                    </tr>
                    <tr className="bg-slate-100/80 font-semibold text-slate-900">
                      <td className="py-2.5 px-3">Estimasi Dana Diterima</td>
                      <td className="py-2.5 px-3 text-right tabular">{fmtRp(loan.diterima)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">
                        Bunga / Jasa Koperasi ({bungaPercent > 0 ? `${bungaPercent}% flat` : "0%"})
                      </td>
                      <td className="py-2 px-3 text-right tabular text-slate-800">{fmtRp(bungaNominal)}</td>
                    </tr>
                    <tr className="bg-slate-50 font-semibold text-slate-900">
                      <td className="py-2.5 px-3">Total Kewajiban Potong Payroll ({fmtMonthId(loan.periode)})</td>
                      <td className="py-2.5 px-3 text-right tabular">{fmtRp(totalKewajiban)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">Keperluan / Alasan Pengajuan</td>
                      <td className="py-2 px-3 text-right text-slate-900">{loan.catatan || "-"}</td>
                    </tr>
                  </tbody>
                </table>
                <div className="text-xs text-slate-700">
                  Terbilang: <em className="font-semibold">{terbilang(loan.nominal)}</em>
                </div>
              </div>

              {/* C. Pernyataan & Verifikasi Arsip */}
              <div className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                <div className="font-semibold text-xs uppercase tracking-wide text-slate-900">
                  C. Pernyataan Pemohon
                </div>
                <p className="text-justify">
                  Saya menyatakan bahwa pengajuan kasbon ini dibuat dengan sebenar-benarnya dan bersedia mengikuti
                  proses verifikasi kehadiran serta ketentuan pemotongan gaji otomatis pada periode{" "}
                  <strong>{fmtMonthId(loan.periode)}</strong> apabila permohonan ini disetujui (ACC). Surat pengajuan
                  ini disimpan sebagai arsip resmi perusahaan.
                </p>
              </div>

              {/* Kotak Keputusan Verifikasi Fisik */}
              <div className="p-3 rounded border border-slate-300 bg-slate-50/70 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Keputusan Verifikasi Keuangan / Koperasi:</span>
                <div className="flex items-center gap-4 text-slate-800 font-medium">
                  <span>
                    [ {loan.status === "Diproses" || loan.status === "Dicairkan" ? "✓" : "\u00A0"} ] Disetujui (ACC)
                  </span>
                  <span>[ {loan.status === "Ditolak" ? "✓" : "\u00A0"} ] Ditolak</span>
                  <span>[ {loan.status === "Menunggu" ? "✓" : "\u00A0"} ] Dalam Pemeriksaan</span>
                </div>
              </div>

              {/* Tanda Tangan 3 Kolom */}
              <div className="pt-3 space-y-4">
                <div className="text-right text-xs text-slate-700">{dateCityLine}</div>
                <div className="grid grid-cols-3 gap-5">
                  <div className="text-center space-y-12">
                    <div>
                      <div className="text-xs text-slate-600">Pemohon,</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">Karyawan</div>
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        {employee.nama}
                      </div>
                      <div className="text-[11px] text-slate-600 tabular mt-0.5">NIK: {employee.nik}</div>
                    </div>
                  </div>
                  <div className="text-center space-y-12">
                    <div>
                      <div className="text-xs text-slate-600">Mengetahui,</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">Korlap / Admin HR</div>
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{location?.nama || companyName}</div>
                    </div>
                  </div>
                  <div className="text-center space-y-12">
                    <div>
                      <div className="text-xs text-slate-600">Diverifikasi oleh,</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">Keuangan / Koperasi</div>
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{companyName}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              MODE 2: SURAT PERJANJIAN PINJAMAN / KASBON (SETELAH ACC)
              (FORMAT AKTA / PERJANJIAN RESMI INDONESIA — VERTIKAL RATA KIRI)
          ================================================================ */}
          {isAgreement && (
            <div className="space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed text-justify">
                Pada hari ini, tanggal <strong>{fmtDateId(TODAY_DATE)}</strong>, telah dibuat dan disepakati Surat
                Perjanjian Pinjaman / Kasbon Karyawan (ref. pengajuan <strong>{loan.kode}</strong>) oleh dan antara
                para pihak di bawah ini:
              </p>

              {/* Para Pihak — Format Vertikal Standar Perjanjian Resmi Indonesia */}
              <div className="space-y-3 text-xs pl-1">
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900">1. PIHAK PERTAMA (Pemberi Pinjaman)</div>
                  <table className="w-full border-collapse ml-3">
                    <tbody>
                      <FormalMetaRow label="Nama Perusahaan" value={<strong>{companyName}</strong>} />
                      {settings.companyAddress?.trim() && (
                        <FormalMetaRow label="Alamat Kantor" value={settings.companyAddress.trim()} />
                      )}
                      <FormalMetaRow
                        label="Mewakili"
                        value="Bagian Keuangan & Koperasi Perusahaan"
                      />
                    </tbody>
                  </table>
                  <div className="text-slate-600 ml-3">
                    Selanjutnya dalam perjanjian ini disebut sebagai <strong>PIHAK PERTAMA</strong>.
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="font-semibold text-slate-900">2. PIHAK KEDUA (Peminjam / Karyawan)</div>
                  <table className="w-full border-collapse ml-3">
                    <tbody>
                      <FormalMetaRow label="Nama Lengkap" value={<strong>{employee.nama}</strong>} />
                      <FormalMetaRow label="NIK (KTP)" value={<span className="tabular">{employee.nik}</span>} />
                      <FormalMetaRow label="Unit / Penempatan" value={location?.nama || "-"} />
                      <FormalMetaRow label="Alamat Domisili" value={employee.alamat || "-"} />
                      <FormalMetaRow label="No. HP / WhatsApp" value={<span className="tabular">{employee.noHp}</span>} />
                    </tbody>
                  </table>
                  <div className="text-slate-600 ml-3">
                    Selanjutnya dalam perjanjian ini disebut sebagai <strong>PIHAK KEDUA</strong>.
                  </div>
                </div>
              </div>

              {/* Ringkasan Nilai Pinjaman Disetujui */}
              <div className="space-y-1.5">
                <div className="font-semibold text-xs uppercase tracking-wide text-slate-900">
                  Rincian Fasilitas Pinjaman yang Disetujui
                </div>
                <table className="w-full border-collapse text-xs border border-slate-300">
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-2 px-3 text-slate-600">Pokok Pinjaman Disetujui</td>
                      <td className="py-2 px-3 text-right font-bold tabular text-slate-900">{fmtRp(loan.nominal)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">Biaya Administrasi (Potong di Awal Pencairan)</td>
                      <td className="py-2 px-3 text-right tabular text-slate-800">{fmtRp(loan.biayaAdmin)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">
                        Bunga / Jasa Koperasi ({bungaPercent > 0 ? `${bungaPercent}% flat` : "0%"})
                      </td>
                      <td className="py-2 px-3 text-right tabular text-slate-800">{fmtRp(bungaNominal)}</td>
                    </tr>
                    <tr className="bg-slate-100">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        Total Kewajiban Potong Gaji ({fmtMonthId(loan.periode)})
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-sm tabular text-slate-900">
                        {fmtRp(totalKewajiban)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">Dana Ditransfer ke Rekening PIHAK KEDUA</td>
                      <td className="py-2 px-3 text-right tabular font-semibold text-slate-900">
                        {fmtRp(loan.diterima)} ({loan.bank} — {loan.noRek})
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-slate-600">Keterangan Pencairan</td>
                      <td className="py-2 px-3 text-right font-medium text-slate-800">
                        {loan.status === "Dicairkan"
                          ? `Telah dicairkan pada ${loan.dicairkanAt || fmtDateId(loan.tanggal)}`
                          : "Disetujui (ACC) — dalam proses pencairan"}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div className="text-xs text-slate-700">
                  Terbilang: <em className="font-semibold">{terbilang(totalKewajiban)}</em>
                </div>
              </div>

              {/* Pasal-Pasal Perjanjian */}
              <div className="space-y-2.5 text-xs text-slate-700 leading-relaxed text-justify">
                <div>
                  <strong className="text-slate-900">Pasal 1 — Pokok &amp; Pencairan Pinjaman:</strong> PIHAK PERTAMA
                  memberikan fasilitas kasbon kepada PIHAK KEDUA sebesar <strong>{fmtRp(loan.nominal)}</strong> (
                  <em>{terbilang(loan.nominal)}</em>) yang dicairkan melalui transfer ke rekening{" "}
                  <strong>
                    {loan.bank} No. {loan.noRek}
                  </strong>{" "}
                  atas nama PIHAK KEDUA.
                </div>
                <div>
                  <strong className="text-slate-900">Pasal 2 — Kuasa Pemotongan Gaji Otomatis:</strong> PIHAK KEDUA
                  secara sadar dan tanpa paksaan memberikan kuasa penuh kepada PIHAK PERTAMA untuk memotong langsung
                  kewajiban pinjaman sebesar <strong>{fmtRp(totalKewajiban)}</strong> dari gaji PIHAK KEDUA pada
                  periode penggajian <strong>{fmtMonthId(loan.periode)}</strong>.
                </div>
                <div>
                  <strong className="text-slate-900">Pasal 3 — Pengakhiran Hubungan Kerja:</strong> Apabila PIHAK KEDUA
                  mengundurkan diri, diputus hubungan kerja, atau tidak lagi bekerja sebelum pinjaman lunas, maka
                  seluruh sisa kewajiban pinjaman wajib dilunasi seketika atau diperhitungkan langsung dari seluruh hak
                  upah terakhir PIHAK KEDUA.
                </div>
                <div>
                  <strong className="text-slate-900">Pasal 4 — Penutup:</strong> Surat Perjanjian ini dibuat dengan
                  itikad baik dan memiliki kekuatan mengikat sebagai bukti sah serta arsip administrasi kedua belah
                  pihak.
                </div>
              </div>

              {/* Tanda Tangan 2 Kolom + Area Meterai */}
              <div className="pt-3 space-y-4">
                <div className="text-right text-xs text-slate-700">{dateCityLine}</div>
                <div className="grid grid-cols-2 gap-8">
                  <div className="text-center space-y-14">
                    <div>
                      <div className="text-xs text-slate-600">PIHAK PERTAMA,</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">Keuangan / Koperasi</div>
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{companyName}</div>
                    </div>
                  </div>

                  <div className="text-center space-y-5">
                    <div>
                      <div className="text-xs text-slate-600">PIHAK KEDUA,</div>
                      <div className="font-semibold text-xs text-slate-900 mt-0.5">Peminjam / Karyawan</div>
                    </div>
                    <div className="mx-auto w-24 py-2 border border-dashed border-slate-400 rounded text-[10px] text-slate-500">
                      Meterai
                      <br />
                      Rp 10.000
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 underline underline-offset-4">
                        {employee.nama}
                      </div>
                      <div className="text-[11px] text-slate-600 tabular mt-0.5">NIK: {employee.nik}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Document Footer */}
          <div className="flex flex-wrap justify-between gap-2 text-[10px] text-slate-500 pt-3 border-t border-slate-200 tabular">
            <span>
              Dokumen: {docNumber} &middot; Dicetak: {fmtDateId(TODAY_DATE)}
            </span>
            <span>{companyName}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

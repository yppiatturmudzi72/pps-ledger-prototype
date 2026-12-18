"use client";

import Select from "./Select";
import React, { useState } from "react";
import { FileText, LogOut, Printer, X, Calendar, Image as ImageIcon } from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, fmtDateId, fmtRp, getKoperasiSchedule, getPayrollSummary } from "@/lib/seed";
import type { AttendanceRecord, LoanRequest } from "@/lib/types";
import { AttendancePhotoModal, ProofModal, StatusBadge } from "./ui";
import { NumericInput } from "./NumericInput";
import { EmployeePhotoAttendance } from "./EmployeePhotoAttendance";
import { EmployeeDashboardView } from "./EmployeeDashboardView";

export function EmployeePortalView({
  tab,
  onChangeTab,
  absenCameraTick = 0,
}: {
  tab: "beranda" | "absen" | "slip" | "kasbon" | "profil";
  onChangeTab: (t: "beranda" | "absen" | "slip" | "kasbon" | "profil") => void;
  absenCameraTick?: number;
}) {
  const { data, submitCorrection, createLoan, cancelLoan, changeEmployeePassword, setSlipEmpId, logout } = useApp();
  const emp = data.employees.find((e) => e.id === data.session?.karyawanId) || data.employees[0];
  const loc = data.locations.find((l) => l.id === emp.lokasiId) || data.locations[0];
  const sum = getPayrollSummary(data, emp.id);
  const sched = getKoperasiSchedule(data.settings);

  const [corTarget, setCorTarget] = useState<AttendanceRecord | null>(null);
  const [corStatus, setCorStatus] = useState("12");
  const [corReason, setCorReason] = useState("");
  const [photoViewRec, setPhotoViewRec] = useState<AttendanceRecord | null>(null);

  // 2-step kasbon modal
  const [loanStep, setLoanStep] = useState<0 | 1 | 2>(0);
  const [loanNominal, setLoanNominal] = useState(Math.min(200000, sum.sisaLimit || 50000));
  const [loanNote, setLoanNote] = useState("");
  const [loanErr, setLoanErr] = useState<string | null>(null);
  const [viewProof, setViewProof] = useState<LoanRequest | null>(null);

  // Change password state
  const [pwErr, setPwErr] = useState<string | null>(null);

  const myAtt = data.attendance
    .filter((a) => a.karyawanId === emp.id)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const todayRec = myAtt.find((a) => a.tanggal === TODAY_DATE);
  const myCors = data.corrections.filter((c) => c.karyawanId === emp.id);
  const pendingCorCount = myCors.filter((c) => c.status === "Menunggu").length;
  const myLoans = data.loans.filter((l) => l.karyawanId === emp.id);
  const canApplyLoan = sched.open && !data.settings.payrollLocked && sum.sisaLimit >= data.settings.minLoan;

  const openCorrection = (a: AttendanceRecord) => {
    setCorTarget(a);
    setCorStatus("12");
    setCorReason("");
  };

  const containerClass =
    tab === "beranda" || tab === "absen" ? "max-w-5xl mx-auto space-y-4" : "max-w-xl mx-auto space-y-4";

  return (
    <div className={containerClass}>
      {tab === "beranda" && (
        <EmployeeDashboardView
          emp={emp}
          loc={loc}
          onChangeTab={onChangeTab}
          onRequestCorrection={openCorrection}
          onOpenPhoto={setPhotoViewRec}
        />
      )}

      {tab === "absen" && (
        <div className="space-y-5">
          <EmployeePhotoAttendance
            emp={emp}
            loc={loc}
            todayRec={todayRec}
            onOpenPhoto={setPhotoViewRec}
            onGoDashboard={() => onChangeTab("beranda")}
            mobileCameraTrigger={absenCameraTick}
          />

          {/* RIWAYAT ABSENSI & KOREKSI — LANGSUNG TAMPIL DI BAWAH KOTAK ABSEN MASUK & PULANG */}
          <section className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-brand" />
                  Riwayat Absensi Desember 2026
                  <span className="text-xs font-normal text-slate-500 tabular">({myAtt.length} hari)</span>
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Catatan kehadiran harian beserta bukti foto selfie &amp; pengajuan koreksi.
                </p>
              </div>
              {pendingCorCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold tabular shrink-0">
                  {pendingCorCount} Koreksi Menunggu
                </span>
              )}
            </div>

            {myCors.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
                <div className="font-semibold text-slate-900">Status Koreksi Anda</div>
                {myCors.map((c) => (
                  <div key={c.id} className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium tabular">
                        {fmtDateId(c.tanggal)}: {c.statusLama} &rarr; {c.statusDiajukan} Jam
                      </div>
                      <div className={c.alasanTolak ? "text-red-700" : "text-slate-500 truncate"}>
                        {c.alasanTolak || c.alasan}
                      </div>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            )}

            {myAtt.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-slate-500">
                Belum ada riwayat absensi pada periode ini.
              </div>
            ) : (
              <div className="space-y-2">
                {myAtt.map((a) => (
                  <div key={a.id} className="bg-white border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {(a.photoIn || a.photoOut) && (
                        <button
                          type="button"
                          onClick={() => setPhotoViewRec(a)}
                          className="w-10 h-10 rounded-md overflow-hidden border border-slate-200 shrink-0 cursor-pointer bg-slate-900"
                          title="Lihat foto selfie"
                        >
                          <img
                            src={a.photoOut || a.photoIn}
                            alt={`Selfie ${fmtDateId(a.tanggal)}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold tabular text-slate-900 flex items-center gap-1.5 flex-wrap">
                          <span>{fmtDateId(a.tanggal)}</span>
                          {a.tanggal === TODAY_DATE && (
                            <span className="text-[10px] font-semibold text-brand uppercase">Hari Ini</span>
                          )}
                          {a.checkInMethod === "photo_gps" && (
                            <span className="text-[11px] font-medium text-teal-700">&middot; Selfie GPS</span>
                          )}
                        </div>
                        <div className="text-slate-500 tabular truncate">
                          {a.durasiJam > 0
                            ? `${a.jamMasuk}–${a.jamPulang} WIB • ${fmtRp(a.nominalUpah)}`
                            : a.status === "Masuk"
                              ? `Masuk ${a.jamMasuk} WIB • Sedang bekerja`
                              : a.catatan || "Rp 0"}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge status={a.status} />
                      {(a.photoIn || a.photoOut) && (
                        <button
                          type="button"
                          onClick={() => setPhotoViewRec(a)}
                          className="px-2 py-1 rounded-md border border-slate-200 font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" /> Foto
                        </button>
                      )}
                      {!data.settings.payrollLocked && (
                        <button
                          type="button"
                          onClick={() => openCorrection(a)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 font-medium hover:bg-slate-50 cursor-pointer"
                        >
                          Koreksi
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "slip" && (
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-sm text-slate-900">Slip Gaji Desember 2026</h2>
              <div className="text-slate-500">{loc?.nama}</div>
            </div>
            <StatusBadge status={data.settings.payrollLocked ? "Aktif" : "Menunggu"} />
          </div>
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="flex justify-between">
              <span className="text-slate-500">Gaji Kotor ({sum.hadir} hr / {sum.totalJam} j)</span>
              <span className="tabular font-medium">{fmtRp(sum.gajiKotor)}</span>
            </div>
            {sum.pots.map((p) => (
              <div key={p.id} className="flex justify-between">
                <span className="text-slate-500">{p.jenis}</span>
                <span className="tabular">- {fmtRp(p.nominal)}</span>
              </div>
            ))}
            <div className="flex justify-between font-bold text-sm pt-2 border-t border-slate-200">
              <span>Gaji Bersih</span>
              <span className="tabular">{fmtRp(sum.gajiBersih)}</span>
            </div>
          </div>
          <button
            onClick={() => setSlipEmpId(emp.id)}
            className="w-full py-2.5 rounded-md bg-brand text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Unduh / Cetak Slip PDF
          </button>
        </div>
      )}

      {tab === "kasbon" && (
        <div className="space-y-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm text-slate-900">Transparansi Limit Kasbon</h2>
              <StatusBadge status={sched.open ? "Aktif" : "Nonaktif"} />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between"><span className="text-slate-500">Gaji Berjalan Bulan Ini</span><span className="tabular">{fmtRp(sum.gajiKotor)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Plafon ({data.settings.limitPercent}%)</span><span className="tabular">{fmtRp(sum.maxCap)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Kasbon Aktif Bulan Ini</span><span className="tabular">- {fmtRp(sum.totalKasbonAktif)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-slate-100">
                <span>Sisa Limit Tersedia</span><span className="tabular">{fmtRp(sum.sisaLimit)}</span>
              </div>
            </div>
            {!sched.open ? (
              <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700">{sched.reason}</div>
            ) : data.settings.payrollLocked ? (
              <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700">Periode payroll bulan ini sudah dikunci.</div>
            ) : (
              <button
                disabled={!canApplyLoan}
                onClick={() => {
                  setLoanErr(null);
                  setLoanNominal(Math.min(200000, sum.sisaLimit));
                  setLoanNote("");
                  setLoanStep(1);
                }}
                className="w-full py-2.5 rounded-md bg-brand text-white font-semibold disabled:opacity-45 cursor-pointer"
              >
                {canApplyLoan ? "Ajukan Kasbon Baru" : "Sisa Limit Belum Mencukupi"}
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div className="font-semibold uppercase text-slate-500">Riwayat Pengajuan ({myLoans.length})</div>
            {myLoans.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-lg p-5 text-center text-slate-500">Belum ada pengajuan kasbon.</div>
            ) : (
              myLoans.map((l) => (
                <div key={l.id} className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-sm font-bold tabular text-slate-900">{fmtRp(l.nominal)}</div>
                      <div className="text-slate-500 tabular">{l.kode} &bull; {fmtDateId(l.tanggal)}</div>
                    </div>
                    <StatusBadge status={l.status} />
                  </div>
                  <div className="text-slate-500 tabular">Rekening: {l.bank} &bull; {l.noRek}</div>
                  {l.alasanTolak && <div className="text-red-700">Alasan: {l.alasanTolak}</div>}
                  <div className="flex gap-2 pt-1">
                    {l.buktiTransfer && (
                      <button onClick={() => setViewProof(l)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 font-medium cursor-pointer">
                        <FileText className="w-3.5 h-3.5" /> Bukti Transfer
                      </button>
                    )}
                    {l.status === "Menunggu" && (
                      <button onClick={() => cancelLoan(l.id)} className="px-2.5 py-1.5 rounded-md border border-red-200 text-red-700 font-medium cursor-pointer">
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "profil" && (
        <div className="space-y-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
            <h2 className="font-semibold text-sm text-slate-900 pb-1.5 border-b border-slate-100">Profil Karyawan</h2>
            <div className="flex justify-between py-0.5"><span className="text-slate-500">Nama</span><strong>{emp.nama}</strong></div>
            <div className="flex justify-between py-0.5"><span className="text-slate-500">NIK</span><span className="tabular">{emp.nik}</span></div>
            <div className="flex justify-between py-0.5"><span className="text-slate-500">Lokasi Pabrik</span><span className="font-medium">{loc?.nama}</span></div>
            <div className="flex justify-between py-0.5"><span className="text-slate-500">Radius Geofence</span><span className="tabular">{loc?.radiusMeters} meter</span></div>
            <div className="flex justify-between py-0.5"><span className="text-slate-500">No HP</span><span className="tabular">{emp.noHp}</span></div>
            <div className="flex justify-between py-0.5"><span className="text-slate-500">Rekening</span><span className="tabular font-medium">{emp.bank} &bull; {emp.noRek}</span></div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPwErr(null);
              const fd = new FormData(e.currentTarget);
              const res = changeEmployeePassword(emp.id, String(fd.get("oldPw")), String(fd.get("newPw")));
              if (!res.ok) setPwErr(res.error || "Gagal");
              else e.currentTarget.reset();
            }}
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5"
          >
            <h3 className="font-semibold text-sm text-slate-900">Ubah Password</h3>
            {pwErr && <div className="p-2 rounded bg-red-50 border border-red-200 text-red-700">{pwErr}</div>}
            <input name="oldPw" type="password" required aria-label="Password saat ini" placeholder="Password saat ini" className="w-full px-3 py-2 rounded-md border border-slate-300" />
            <input name="newPw" type="password" required minLength={5} aria-label="Password baru (min. 5 karakter)" placeholder="Password baru (min. 5 karakter)" className="w-full px-3 py-2 rounded-md border border-slate-300" />
            <button type="submit" className="w-full py-2 rounded-md bg-brand text-white font-semibold cursor-pointer">Simpan Password</button>
          </form>

          <button onClick={logout} className="w-full py-2.5 rounded-md border border-red-200 bg-white text-red-700 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
            <LogOut className="w-4 h-4" /> Keluar dari Akun
          </button>
        </div>
      )}

      {/* Attendance Correction Modal */}
      {corTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setCorTarget(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!corReason.trim()) return;
              submitCorrection(emp.id, corTarget.lokasiId, corTarget.tanggal, corTarget.status, corStatus, corReason);
              setCorTarget(null);
            }}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-sm p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">Ajukan Koreksi Absensi</h3>
              <button type="button" onClick={() => setCorTarget(null)} aria-label="Tutup" className="p-2.5 -m-1 rounded border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex justify-between"><span className="text-slate-500">Tanggal</span><strong className="tabular">{fmtDateId(corTarget.tanggal)}</strong></div>
            <div>
              <label className="block font-medium mb-1">Status Seharusnya</label>
              <Select value={corStatus} onChange={(e) => setCorStatus(e.target.value)} className="w-full px-2.5 py-2 rounded border border-slate-300 bg-white">
                {["12", "11", "10", "9", "8", "7", "6", "Izin", "Sakit"].map((o) => <option key={o} value={o}>{Number.isInteger(Number(o)) ? `${o} Jam` : o}</option>)}
              </Select>
            </div>
            <div>
              <label className="block font-medium mb-1">Alasan*</label>
              <textarea required rows={3} value={corReason} onChange={(e) => setCorReason(e.target.value)} placeholder="Jelaskan kehadiran Anda pada tanggal tersebut..." className="w-full p-2.5 rounded border border-slate-300" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCorTarget(null)} className="px-3 py-1.5 rounded border border-slate-200 cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-brand text-white font-medium cursor-pointer">Kirim ke Korlap</button>
            </div>
          </form>
        </div>
      )}

      {/* 2-Step Kasbon Modal */}
      {loanStep > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && setLoanStep(0)}>
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-sm p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">{loanStep === 1 ? "Ajukan Kasbon (1/2)" : "Konfirmasi Rincian (2/2)"}</h3>
              <button onClick={() => setLoanStep(0)} aria-label="Tutup" className="p-2.5 -m-1 rounded border border-slate-200 cursor-pointer hover:bg-slate-50"><X className="w-4 h-4" /></button>
            </div>
            {loanErr && <div className="p-2 rounded bg-red-50 border border-red-200 text-red-700">{loanErr}</div>}

            {loanStep === 1 ? (
              <div className="space-y-3">
                <div className="p-2.5 rounded bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex justify-between"><span className="text-slate-500">Rekening</span><span className="tabular font-medium">{emp.bank} &bull; {emp.noRek}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Sisa Limit</span><strong className="tabular">{fmtRp(sum.sisaLimit)}</strong></div>
                </div>
                <div>
                  <label className="block font-medium mb-1">Nominal Pinjaman*</label>
                  <NumericInput
                    value={loanNominal ? String(loanNominal) : ""}
                    onValueChange={(digits) => setLoanNominal(digits ? Number(digits) : 0)}
                    maxLength={8}
                    formatThousands
                    prefix="Rp"
                    required
                    placeholder="200.000"
                    className="w-full px-3 py-2 rounded border border-slate-300 text-sm font-bold"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {[100000, 200000, 300000, sum.sisaLimit]
                      .filter((v, i, arr) => v >= data.settings.minLoan && v <= sum.sisaLimit && arr.indexOf(v) === i)
                      .map((v) => (
                        <button key={v} type="button" onClick={() => setLoanNominal(v)} className="px-2 py-1 rounded border border-slate-200 tabular hover:bg-slate-50 cursor-pointer">
                          {fmtRp(v)}
                        </button>
                      ))}
                  </div>
                </div>
                <div>
                  <label className="block font-medium mb-1">Keperluan (Opsional)</label>
                  <input type="text" value={loanNote} onChange={(e) => setLoanNote(e.target.value)} placeholder="Kebutuhan mendesak..." className="w-full px-2.5 py-2 rounded border border-slate-300" />
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setLoanStep(0)} className="px-3 py-1.5 rounded border border-slate-200 cursor-pointer">Batal</button>
                  <button
                    onClick={() => {
                      if (loanNominal < data.settings.minLoan || loanNominal > sum.sisaLimit) {
                        setLoanErr(`Nominal harus antara ${fmtRp(data.settings.minLoan)} dan ${fmtRp(sum.sisaLimit)}.`);
                        return;
                      }
                      setLoanErr(null);
                      setLoanStep(2);
                    }}
                    className="px-4 py-1.5 rounded bg-brand text-white font-medium cursor-pointer"
                  >
                    Lihat Rincian &rarr;
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded border border-slate-200 space-y-1.5">
                  <div className="flex justify-between"><span className="text-slate-500">Nominal</span><span className="tabular font-medium">{fmtRp(loanNominal)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Biaya Admin</span><span className="tabular">{fmtRp(data.settings.flatAdminFee)}</span></div>
                  <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-slate-100"><span>Diterima Bersih</span><span className="tabular">{fmtRp(Math.max(0, loanNominal - data.settings.flatAdminFee))}</span></div>
                  <div className="flex justify-between pt-1"><span className="text-slate-500">Tujuan</span><span className="tabular">{emp.bank} &bull; {emp.noRek}</span></div>
                </div>
                <p className="text-slate-500 bg-slate-50 p-2.5 rounded">Dengan mengirim, Anda menyetujui pemotongan lunas 1x sebesar <strong>{fmtRp(loanNominal)}</strong> di slip gaji Desember 2026 bila dicairkan.</p>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setLoanStep(1)} className="px-3 py-1.5 rounded border border-slate-200 cursor-pointer">Kembali</button>
                  <button
                    onClick={() => {
                      const res = createLoan(emp.id, loanNominal, loanNote, false);
                      if (!res.ok) { setLoanErr(res.error || "Gagal"); setLoanStep(1); }
                      else setLoanStep(0);
                    }}
                    className="px-4 py-1.5 rounded bg-brand text-white font-medium cursor-pointer"
                  >
                    Kirim Pengajuan
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {viewProof && <ProofModal loan={viewProof} empName={emp.nama} onClose={() => setViewProof(null)} />}
      {photoViewRec && (
        <AttendancePhotoModal
          record={photoViewRec}
          empName={emp.nama}
          location={loc}
          onClose={() => setPhotoViewRec(null)}
        />
      )}
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  FileText,
  Printer,
  Search,
  CheckCircle2,
  Layers,
  ChevronsUpDown,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, fmtDateId } from "@/lib/seed";
import type { Role } from "@/lib/types";
import { FormalLetterhead, FormalMetaRow } from "./FormalLetterhead";
import { ErdDiagram, WireframeScreenPreview, type WireframeScreenId } from "./GuideVisuals";

interface GuideModule {
  id: string;
  number: string;
  title: string;
  summary: string;
  roleSummary: string;
  roles: Role[];
  screenId: WireframeScreenId;
  screenCaption: string;
  steps: string[];
  tips: string[];
}

const GUIDE_MODULES: GuideModule[] = [
  {
    id: "akses-branding",
    number: "01",
    title: "Masuk Aplikasi & Identitas Perusahaan (White-Label)",
    summary: "Cara masuk sesuai peran serta cara mengganti logo, kop surat, NPWP, dan rekening invoice di Pengaturan.",
    roleSummary: "Semua Peran · Pengaturan oleh Admin Perusahaan",
    roles: ["super_admin", "korlap", "finance", "mitra", "employee"],
    screenId: "login",
    screenCaption: "Pratinjau Layar Masuk (Tampilan Ponsel) — Logo dan nama perusahaan otomatis mengikuti Pengaturan.",
    steps: [
      "Buka halaman masuk aplikasi. Karyawan memilih tab Karyawan (NIK 16 digit), sedangkan Admin Perusahaan, Korlap/HR, Admin Keuangan, dan PIC Mitra memilih tab Admin / PIC Mitra.",
      "Masukkan NIK atau username beserta kata sandi, lalu klik Masuk ke Sistem. Sistem otomatis membuka menu sesuai hak akses akun.",
      "Khusus Admin Perusahaan: buka menu Pengaturan → Umum & Mode Bisnis untuk mengunggah logo perusahaan (PNG/JPG/WebP/SVG), memilih mode bisnis (Internal / Outsourcing / Hybrid), serta melengkapi profil Kop Surat, NPWP/PKP, dan Rekening Invoice.",
      "Begitu logo atau profil disimpan, seluruh halaman Login, Sidebar, Slip Gaji, Berita Acara UCC, Proforma Invoice, Surat Kasbon, dan Dokumen Sistem langsung ikut berubah tanpa perlu ubah kode.",
    ],
    tips: [
      "Semua kolom profil selain Nama Perusahaan bersifat opsional — kolom yang dikosongkan tidak akan tercetak pada Kop Surat.",
      "Jika perusahaan berstatus Non-PKP, matikan centang PKP agar baris Faktur Pajak otomatis disembunyikan pada Surat Serah Terima.",
    ],
  },
  {
    id: "dashboard-monitoring",
    number: "02",
    title: "Dashboard Operasional & Antrean Persetujuan",
    summary: "Memantau kehadiran harian, tren 7 hari, antrean izin/lembur, status kasbon, dan progres UCC dari satu layar.",
    roleSummary: "Admin Perusahaan · Korlap / HR · Admin Keuangan",
    roles: ["super_admin", "korlap", "finance"],
    screenId: "dashboard",
    screenCaption: "Pratinjau Dashboard Operasional (Tampilan Desktop) — 4 ringkasan utama, grafik tren 7 hari, dan daftar aksi cepat.",
    steps: [
      "Periksa 4 kartu ringkasan di bagian atas untuk melihat jumlah karyawan hadir, terlambat, izin/cuti, serta pengajuan yang menunggu tindakan.",
      "Gunakan filter lokasi atau periode aktif bila ingin fokus memantau unit tertentu.",
      "Tindak lanjuti antrean pengajuan (izin, lembur, tukar shift, koreksi absensi, atau kasbon) langsung dari daftar antrean.",
      "Gunakan menu Audit Log (khusus Admin Perusahaan) untuk memeriksa riwayat perubahan data dan siapa yang melakukan persetujuan.",
    ],
    tips: [
      "Korlap hanya melihat data dan antrean sesuai lokasi penempatan yang ditugaskan kepadanya.",
      "Pastikan seluruh koreksi absensi dan pengajuan lembur selesai diverifikasi sebelum Admin Keuangan mengunci periode payroll.",
    ],
  },
  {
    id: "absensi-gps",
    number: "03",
    title: "Absensi Foto Selfie, Geofence GPS & Izin / Lembur",
    summary: "Panduan karyawan melakukan Check-In/Check-Out di radius lokasi kerja serta mengajukan izin, cuti, atau lembur.",
    roleSummary: "Karyawan · Verifikasi oleh Korlap / HR",
    roles: ["super_admin", "korlap", "employee"],
    screenId: "absen_hp",
    screenCaption: "Pratinjau Absensi Foto GPS (Tampilan Ponsel) — Validasi jarak geofence, kamera depan, dan jam masuk/pulang.",
    steps: [
      "Buka menu Absen di Portal Karyawan, pastikan izin lokasi (GPS) dan kamera pada browser HP aktif.",
      "Periksa status radius lokasi di bawah jam. Jika berada dalam radius lokasi kerja, tombol Check-In aktif dan siap ditekan.",
      "Ambil foto selfie untuk Check-In saat mulai kerja dan Check-Out saat selesai shift. Sistem otomatis mencatat jam, koordinat GPS, jarak dari titik lokasi, serta keterlambatan.",
      "Jika sakit, izin, cuti, lembur, atau ingin tukar shift, ajukan melalui menu pengajuan di Portal Karyawan agar tercatat resmi dan dapat disetujui Korlap/HR.",
    ],
    tips: [
      "Karyawan dapat mencetak rekap riwayat absensi bulanan ke format PDF langsung dari menu Riwayat/Profil.",
      "Korlap tetap dapat melakukan input batch harian dan koreksi manual dengan alasan yang tercatat di log.",
    ],
  },
  {
    id: "karyawan-penempatan",
    number: "04",
    title: "Data Master Karyawan, Rekening & Penempatan",
    summary: "Menambah karyawan baru, mengatur penempatan lokasi, struktur gaji, rekening transfer, serta status aktif/resign.",
    roleSummary: "Admin Perusahaan · Korlap / HR",
    roles: ["super_admin", "korlap"],
    screenId: "karyawan",
    screenCaption: "Pratinjau Daftar Karyawan (Tampilan Desktop) — Pencarian NIK/nama, filter lokasi, struktur gaji, dan status.",
    steps: [
      "Buka menu Karyawan, gunakan kolom pencarian nama/NIK atau filter Lokasi dan Status untuk menemukan personel.",
      "Klik + Tambah Karyawan untuk mendaftarkan personel baru lengkap dengan NIK 16 digit (dipakai login), lokasi penempatan, struktur gaji, bank, dan nomor rekening.",
      "Jika ada penyesuaian tarif khusus per individu, gunakan kolom override tarif pada profil karyawan tanpa mengganggu karyawan lain.",
      "Untuk karyawan yang sudah berhenti bekerja, ubah status menjadi Resign/Nonaktif — jangan dihapus agar riwayat absensi, slip gaji, dan kasbon tetap aman untuk audit.",
    ],
    tips: [
      "Gunakan tombol Ekspor CSV untuk mengunduh daftar karyawan aktif sesuai filter yang sedang dipilih.",
    ],
  },
  {
    id: "shift-roster",
    number: "05",
    title: "Manajemen Shift, Roster Mingguan & Skema Upah",
    summary: "Mengatur shift pagi/siang/malam (lintas hari), aturan keterlambatan, dan penjadwalan roster per lokasi.",
    roleSummary: "Admin Perusahaan · Korlap / HR",
    roles: ["super_admin", "korlap"],
    screenId: "shift",
    screenCaption: "Pratinjau Shift & Roster (Tampilan Desktop) — Definisi shift lintas hari, toleransi telat, dan jadwal personel.",
    steps: [
      "Buka menu Shift & Jadwal untuk membuat atau mengubah definisi shift (misal Shift Pagi 08:00–16:00 atau Shift Malam 20:00–08:00 lintas hari).",
      "Atur skema kerja (Blok Harian atau Per Jam), toleransi keterlambatan (grace period), dan formula denda bila diberlakukan.",
      "Susun roster jadwal karyawan pada kalender mingguan/harian agar perhitungan keterlambatan dan upah pada absensi GPS akurat.",
      "Tinjau pengajuan Tukar Shift dari karyawan dan setujui jika penggantinya sesuai jadwal operasional.",
    ],
    tips: [
      "Aktifkan penanda lintas hari untuk shift malam yang jam pulangnya jatuh pada tanggal berikutnya.",
    ],
  },
  {
    id: "payroll-potongan",
    number: "06",
    title: "Payroll, Potongan Anti-Dobel BPJS & Slip Gaji Resmi",
    summary: "Mengelola periode gaji, potongan rutin/manual, proteksi anti-dobel BPJS, penguncian periode, dan cetak Slip Gaji.",
    roleSummary: "Admin Perusahaan · Admin Keuangan · Slip oleh Karyawan",
    roles: ["super_admin", "finance", "employee"],
    screenId: "payroll",
    screenCaption: "Pratinjau Payroll & Potongan (Tampilan Desktop) — Rekap gaji kotor, potongan rutin/kasbon, dan cetak slip PDF.",
    steps: [
      "Buka menu Payroll & Potongan, pilih periode gaji aktif (bulanan, 2 mingguan, atau mingguan).",
      "Tambahkan potongan rutin (misal Admin Bank atau iuran lain). Jika komponen BPJS sudah tercakup pada Struktur Gaji karyawan, sistem otomatis mencegah pemotongan BPJS ganda.",
      "Periksa kolom Kasbon — seluruh pinjaman Koperasi yang berstatus Dicairkan pada periode berjalan otomatis masuk ke potongan tanpa input ulang.",
      "Setelah seluruh angka diverifikasi, klik Kunci & Terbitkan Slip agar status slip karyawan berubah dari Estimasi Berjalan menjadi Final / Resmi, lalu unduh CSV transfer bank.",
    ],
    tips: [
      "Karyawan dapat membuka dan mencetak Slip Gaji dalam format PDF langsung dari menu Slip pada Portal Karyawan.",
      "Jika ditemukan revisi mendesak setelah periode dikunci, hanya Admin Perusahaan yang berwenang membuka kembali kunci periode.",
    ],
  },
  {
    id: "koperasi-kasbon",
    number: "07",
    title: "Koperasi Kasbon, Pencairan & Surat Perjanjian Resmi",
    summary: "Alur pengajuan kasbon karyawan berbasis limit gaji berjalan, verifikasi Keuangan, upload bukti transfer, dan cetak surat.",
    roleSummary: "Karyawan · Admin Keuangan · Admin Perusahaan",
    roles: ["super_admin", "finance", "employee"],
    screenId: "kasbon",
    screenCaption: "Pratinjau Koperasi Kasbon (Dual Ponsel) — Pengajuan karyawan di kiri dan verifikasi/pencairan Keuangan di kanan.",
    steps: [
      "Karyawan membuka tab Kasbon untuk melihat sisa limit otomatis (berdasarkan persentase gaji kotor berjalan yang diatur di Pengaturan).",
      "Isi nominal sesuai kelipatan yang berlaku dan kirim pengajuan. Status awal adalah Menunggu dan langsung tampil pada antrean Admin Keuangan.",
      "Admin Keuangan memeriksa ajuan, mengubah status ke Diproses, lalu mencairkan dana dengan mengunggah bukti transfer. Sistem otomatis menyinkronkan potongan kasbon ke Payroll.",
      "Cetak Surat Pengajuan & Perjanjian Kasbon (berkop perusahaan) dari tombol Cetak Surat untuk ditandatangani sebagai arsip resmi.",
    ],
    tips: [
      "Admin Perusahaan dapat mengatur tanggal buka–tutup Koperasi, batas maksimal persen gaji, atau melakukan override buka/tutup manual di Pengaturan → Koperasi & Bank.",
    ],
  },
  {
    id: "ucc-mitra-invoice",
    number: "08",
    title: "Portal PIC Mitra, Kontrak SLA & Proforma Invoice",
    summary: "Alur pengiriman Berita Acara Kehadiran (UCC), sanggahan PIC Mitra, klausul SLA fleksibel, hingga cetak Proforma Invoice & Serah Terima.",
    roleSummary: "Admin Perusahaan · Admin Keuangan · PIC Mitra",
    roles: ["super_admin", "finance", "mitra"],
    screenId: "ucc_mitra",
    screenCaption: "Pratinjau Portal PIC Mitra & UCC/Invoice (Tampilan Desktop) — Verifikasi kehadiran, sanggahan, ACC, dan cetak dokumen.",
    steps: [
      "Admin Perusahaan mengatur formula billing dan klausul SLA khusus per mitra pada menu Pengaturan → Perusahaan & Geofence → Atur UCC & SLA.",
      "Di akhir periode, vendor mengirim draf UCC ke PIC Mitra. PIC Mitra login ke Portal Mitra untuk memeriksa rincian kehadiran per personel.",
      "Jika ada selisih jam/hari kerja, PIC Mitra dapat mengirim Sanggahan langsung pada sistem; vendor merespons dan menyelesaikan sanggahan sebelum persetujuan.",
      "Setelah sesuai, PIC Mitra klik Setujui UCC (ACC). Admin Keuangan kemudian dapat menerbitkan Proforma Invoice dan mencetak paket lengkap: Berita Acara UCC, Proforma Invoice, serta Surat Serah Terima Dokumen (A4 PDF).",
    ],
    tips: [
      "Jika perusahaan beroperasi murni internal tanpa klien outsourcing, ubah Mode Bisnis ke Perusahaan Langsung di Pengaturan agar menu UCC & Mitra disembunyikan otomatis.",
    ],
  },
];

interface BlueprintScreenSpec {
  number: string;
  title: string;
  subtitle: string;
  screenId: WireframeScreenId;
  caption: string;
  bullets: string[];
}

const BLUEPRINT_SCREENS: BlueprintScreenSpec[] = [
  {
    number: "3.1",
    title: "Halaman Masuk (White-Label Login)",
    subtitle: "Layar autentikasi tunggal untuk Karyawan (NIK 16 digit) maupun staf operasional, PIC Mitra, dan Admin Perusahaan.",
    screenId: "login",
    caption: "Gambar 5. Pratinjau halaman masuk (tampilan ponsel)",
    bullets: [
      "Menampilkan logo dan nama perusahaan aktif secara dinamis dari Pengaturan (siap Jual Lepas & Multi-Perusahaan).",
      "Memisahkan tab Karyawan (validasi NIK 16 digit) dan tab Admin / PIC Mitra agar kesalahan input berkurang.",
      "Tombol lihat kata sandi sementara dan pesan gagal masuk yang seragam demi keamanan akun.",
      "Pada fase Multi-Tenant SaaS dengan subdomain (misal ptmaju.produkanda.id), identitas perusahaan terdeteksi otomatis dari alamat domain.",
    ],
  },
  {
    number: "3.2",
    title: "Dashboard Admin Perusahaan",
    subtitle: "Ringkasan kondisi harian seluruh unit kerja sehingga manajemen dapat bertindak cepat tanpa membuka banyak menu.",
    screenId: "dashboard",
    caption: "Gambar 6. Pratinjau dashboard operasional (tampilan desktop)",
    bullets: [
      "Empat kartu ringkasan: kehadiran hari ini, keterlambatan, izin/cuti aktif, dan antrean kasbon/persetujuan.",
      "Grafik batang tren kehadiran 7 hari terakhir untuk memantau kedisiplinan tim.",
      "Daftar antrean persetujuan cepat (lembur, izin, kasbon, UCC) dengan tombol tindak lanjut langsung.",
      "Menu samping otomatis menyesuaikan peran pengguna dan mode operasional bisnis (Internal / Outsourcing / Hybrid).",
    ],
  },
  {
    number: "3.3",
    title: "Absensi Karyawan (Selfie & Geofence GPS)",
    subtitle: "Layar yang paling sering digunakan karyawan setiap hari — dibuat sederhana dengan satu tombol aksi utama.",
    screenId: "absen_hp",
    caption: "Gambar 7. Pratinjau absen foto GPS karyawan (tampilan ponsel)",
    bullets: [
      "Menampilkan jam aktif, shift yang berlaku hari ini, dan status jarak real-time terhadap titik koordinat lokasi kerja.",
      "Kamera depan mengambil foto selfie dengan informasi waktu dan koordinat lokasi.",
      "Setelah Check-In berhasil, tombol otomatis berganti menjadi Check-Out dan ringkasan jam hari ini diperbarui.",
      "Navigasi bawah ponsel memuat maksimal 5 menu inti: Beranda, Absen, Slip, Kasbon, dan Profil.",
    ],
  },
  {
    number: "3.4",
    title: "Daftar Karyawan & Penempatan",
    subtitle: "Layar kerja utama HR/Korlap untuk mengelola biodata, NIK, penempatan lokasi, struktur gaji, dan rekening.",
    screenId: "karyawan",
    caption: "Gambar 8. Pratinjau daftar master karyawan (tampilan desktop)",
    bullets: [
      "Pencarian cepat berdasarkan nama atau NIK 16 digit, dilengkapi filter lokasi penempatan dan status kerja.",
      "Setiap karyawan terhubung ke satu lokasi penempatan dan satu Struktur Gaji (dengan opsi override tarif bila perlu).",
      "Karyawan yang resign/nonaktif tidak dihapus agar jejak absensi, slip gaji, dan potongan tetap utuh.",
      "Mendukung ekspor daftar karyawan ke CSV untuk kebutuhan pelaporan administrasi.",
    ],
  },
  {
    number: "3.5",
    title: "Manajemen Shift, Roster & Skema Upah",
    subtitle: "Pengaturan jadwal kerja multi-shift termasuk shift malam lintas hari dan aturan keterlambatan.",
    screenId: "shift",
    caption: "Gambar 9. Pratinjau manajemen shift dan roster mingguan",
    bullets: [
      "Mendukung shift reguler maupun shift malam lintas hari (jam pulang pada tanggal berikutnya).",
      "Toleransi keterlambatan (grace period) dan mode denda (per menit atau per blok) dapat dikonfigurasi per struktur/lokasi.",
      "Jadwal roster mingguan menentukan acuan keterlambatan saat karyawan melakukan absensi GPS.",
      "Terintegrasi dengan pengajuan Tukar Shift dari Portal Karyawan.",
    ],
  },
  {
    number: "3.6",
    title: "Payroll, Potongan Anti-Dobel & Slip Gaji",
    subtitle: "Perhitungan gaji otomatis dari rekap kehadiran, tunjangan, potongan rutin, hingga sinkronisasi kasbon.",
    screenId: "payroll",
    caption: "Gambar 10. Pratinjau modul payroll dan slip gaji resmi",
    bullets: [
      "Proteksi Anti-Dobel BPJS: jika BPJS sudah aktif pada Struktur Gaji, potongan BPJS manual otomatis dicegah atau dapat dibersihkan satu klik.",
      "Kasbon yang dicairkan Koperasi otomatis masuk sebagai baris potongan sistem pada periode terkait.",
      "Fitur Kunci Periode mengubah status slip dari Estimasi Berjalan menjadi Final / Resmi dan mengunci edit data.",
      "Menyediakan ekspor CSV transfer bank dan cetak Slip Gaji PDF individual.",
    ],
  },
  {
    number: "3.7",
    title: "Koperasi Kasbon & Surat Perjanjian ACC",
    subtitle: "Dua alur terhubung: karyawan mengajukan kasbon sesuai sisa limit, Keuangan memverifikasi dan menerbitkan surat resmi.",
    screenId: "kasbon",
    caption: "Gambar 11. Pratinjau pengajuan kasbon (kiri) dan verifikasi Keuangan (kanan)",
    bullets: [
      "Limit kasbon dihitung otomatis dari persentase gaji kotor berjalan dengan kelipatan nominal yang dapat diatur.",
      "Jadwal buka–tutup Koperasi berjalan otomatis per tanggal setiap bulan dengan opsi override oleh Admin Perusahaan.",
      "Pencairan dana disertai bukti transfer dan langsung mengaktifkan potongan otomatis di slip gaji periode aktif.",
      "Tersedia cetakan resmi Surat Pengajuan & Perjanjian Kasbon berkop surat perusahaan.",
    ],
  },
  {
    number: "3.8",
    title: "Portal PIC Mitra, SLA & Proforma Invoice",
    subtitle: "Kolaborasi transparan antara vendor alih daya dan PIC Mitra klien mulai dari verifikasi kehadiran hingga penagihan.",
    screenId: "ucc_mitra",
    caption: "Gambar 12. Pratinjau portal verifikasi UCC, SLA fleksibel, dan Proforma Invoice",
    bullets: [
      "PIC Mitra hanya dapat mengakses data penempatan miliknya sendiri untuk meninjau kehadiran dan mengajukan sanggahan.",
      "Klausul SLA (penggantian personel, keterlambatan, kerahasiaan, TOP) bersifat fleksibel dan dapat dikustom per kontrak mitra.",
      "Persetujuan UCC (ACC) mengunci snapshot angka tagihan agar Proforma Invoice dan Berita Acara selalu konsisten.",
      "Paket dokumen siap cetak A4: Berita Acara UCC, Proforma Invoice (PKP/Non-PKP), dan Surat Tanda Terima Berkas.",
    ],
  },
];

export function GuideDocsView() {
  const { data } = useApp();
  const role: Role = data.session?.role || "employee";
  const isCompanyAdmin = role === "super_admin";

  const [activeTab, setActiveTab] = useState<"panduan" | "dokumen">("panduan");
  const effectiveTab = isCompanyAdmin ? activeTab : "panduan";

  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<string[]>(() => {
    const firstForRole = GUIDE_MODULES.find((m) => m.roles.includes(role));
    return firstForRole ? [firstForRole.id] : [];
  });

  const roleModules = useMemo(() => {
    const allowed = GUIDE_MODULES.filter((m) => m.roles.includes(role));
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.steps.some((s) => s.toLowerCase().includes(q)) ||
        m.tips.some((t) => t.toLowerCase().includes(q))
    );
  }, [role, searchQuery]);

  const allExpanded =
    roleModules.length > 0 && roleModules.every((m) => expandedIds.includes(m.id));

  const toggleItem = (id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds([]);
    } else {
      setExpandedIds(roleModules.map((m) => m.id));
    }
  };

  const jumpToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="space-y-4">
      {/* HEADER & TAB BAR */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold text-base sm:text-lg tracking-tight text-slate-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-brand shrink-0" />
              Panduan Penggunaan &amp; Dokumen Sistem
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              {isCompanyAdmin
                ? "Panduan operasional interaktif per modul beserta Dokumen Blueprint, Diagram ERD, dan Pratinjau Layar yang siap dicetak PDF."
                : "Panduan langkah demi langkah sesuai peran Anda, lengkap dengan contoh tampilan layar."}
            </p>
          </div>
          {isCompanyAdmin && effectiveTab === "dokumen" && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-brand text-white text-[13px] font-medium hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak / Simpan PDF
            </button>
          )}
        </div>

        {isCompanyAdmin && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab("panduan")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap ${
                effectiveTab === "panduan"
                  ? "bg-brand text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200/80"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Panduan Penggunaan ({GUIDE_MODULES.length} Modul)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("dokumen")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-[13px] font-medium transition cursor-pointer whitespace-nowrap ${
                effectiveTab === "dokumen"
                  ? "bg-brand text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200/80"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Dokumen Sistem (Blueprint, ERD &amp; SS Layar)
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: PANDUAN PENGGUNAAN INTERAKTIF */}
      {effectiveTab === "panduan" && (
        <div className="space-y-3">
          {/* Search & Expand/Collapse All Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari panduan (misal: logo, kasbon, absen, BPJS, UCC)..."
                className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-200 bg-white text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-brand"
              />
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ChevronsUpDown className="w-4 h-4 text-slate-500" />
              {allExpanded ? "Tutup Semua" : "Buka Semua"}
            </button>
          </div>

          {roleModules.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
              Tidak ada panduan yang cocok dengan kata kunci &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="space-y-3">
              {roleModules.map((mod) => {
                const isOpen = expandedIds.includes(mod.id);
                return (
                  <div
                    key={mod.id}
                    className="bg-white border border-slate-200 rounded-lg overflow-hidden transition"
                  >
                    <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-xs font-bold text-brand tabular shrink-0">
                            {mod.number}.
                          </span>
                          <h3 className="font-semibold text-[15px] text-slate-900 leading-snug">
                            {mod.title}
                          </h3>
                        </div>
                        <p className="text-[13px] text-slate-600 leading-relaxed pl-6">
                          {mod.summary}
                        </p>
                        <div className="text-xs text-slate-400 pl-6 pt-0.5">
                          {mod.roleSummary} · {mod.steps.length} langkah · Termasuk pratinjau layar
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleItem(mod.id)}
                        aria-expanded={isOpen}
                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold border transition cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-center ${
                          isOpen
                            ? "border-brand bg-brand/5 text-brand"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span>{isOpen ? "Tutup" : "Selengkapnya"}</span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                    </div>

                    {isOpen && (
                      <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-slate-100 bg-slate-50/40 space-y-5">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                          <div className="lg:col-span-6 space-y-4">
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                                Langkah Operasional
                              </h4>
                              <ol className="space-y-2.5 text-[13px] text-slate-700 leading-relaxed">
                                {mod.steps.map((step, i) => (
                                  <li key={i} className="flex items-start gap-2.5">
                                    <span className="w-5 h-5 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular">
                                      {i + 1}
                                    </span>
                                    <span>{step}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>

                            {mod.tips.length > 0 && (
                              <div className="pt-3 border-t border-slate-200/80 space-y-1.5">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                  Catatan Praktis
                                </h4>
                                <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                                  {mod.tips.map((tip, idx) => (
                                    <li key={idx} className="flex items-start gap-2">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                      <span>{tip}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>

                          <div className="lg:col-span-6 space-y-2">
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                              Pratinjau / SS Layar
                            </div>
                            <WireframeScreenPreview
                              screenId={mod.screenId}
                              companyName={data.settings.companyName}
                              companyLogo={data.settings.companyLogo}
                            />
                            <p className="text-[11px] text-slate-500 italic text-center">
                              {mod.screenCaption}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DOKUMEN SISTEM (BLUEPRINT, ERD & WIREFRAME — KHUSUS ADMIN PERUSAHAAN) */}
      {effectiveTab === "dokumen" && isCompanyAdmin && (
        <div className="space-y-4">
          {/* Quick-Jump Bar */}
          <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Layers className="w-3.5 h-3.5 text-brand" />
              <span>Lompat ke bagian:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {[
                { id: "doc-bab-1", label: "1. Notasi" },
                { id: "doc-bab-2", label: "2. 4 Diagram ERD" },
                { id: "doc-bab-3", label: "3. 8 SS Layar" },
                { id: "doc-bab-4", label: "4. Peta Peran" },
                { id: "doc-bab-5", label: "5. Arsitektur & Peta Jalan" },
              ].map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => jumpToSection(sec.id)}
                  className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                >
                  {sec.label}
                </button>
              ))}
            </div>
          </div>

          {/* Printable Formal System Blueprint Document */}
          <div
            id="print-slip-area"
            className="bg-white border border-slate-200 rounded-lg p-5 sm:p-8 space-y-8 text-[13px] text-slate-800 leading-relaxed"
          >
            {/* KOP SURAT RESMI DINAMIS */}
            <FormalLetterhead settings={data.settings} />

            {/* IDENTITAS & COVER DOKUMEN */}
            <section className="space-y-5">
              <table className="w-full text-[13px]">
                <tbody>
                  <FormalMetaRow
                    label="Perusahaan / Organisasi"
                    value={<strong>{data.settings.companyName}</strong>}
                  />
                  <FormalMetaRow
                    label="Nomor Dokumen"
                    value={<span className="tabular font-medium">DOC-HRIS/2026/12-001</span>}
                  />
                  <FormalMetaRow
                    label="Perihal"
                    value="Blueprint Sistem, ERD &amp; Pratinjau Layar (Wireframe)"
                  />
                  <FormalMetaRow
                    label="Tanggal Terbit"
                    value={fmtDateId(TODAY_DATE)}
                  />
                </tbody>
              </table>

              <div className="pt-2 pb-4 border-b-2 border-brand">
                <div className="text-xs font-bold uppercase tracking-wider text-brand">
                  Dokumen Blueprint &amp; Arsitektur Sistem
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
                  ERD dan Pratinjau Layar Aplikasi
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Sistem HRIS, Absensi GPS, Payroll, Koperasi Kasbon &amp; Penagihan Mitra (Siap Jual Lepas White-Label &amp; Multi-Perusahaan)
                </p>
              </div>

              <div className="space-y-1 text-[13px]">
                <div>
                  <strong>Versi Dokumen:</strong> 1.0 (Rancangan Aktif &amp; Peta Jalan Produksi)
                </div>
                <div>
                  <strong>Cakupan Isi:</strong> 4 Diagram ERD (25 entitas data), 8 Pratinjau Layar Utama, Peta Navigasi 6 Peran, dan Peta Jalan Produksi
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-bold text-slate-900">Daftar Isi</div>
                <ol className="list-decimal pl-5 space-y-0.5 text-slate-700">
                  <li>Cara membaca dokumen dan notasi ERD</li>
                  <li>ERD (Entity Relationship Diagram) dan aturan database wajib</li>
                  <li>Pratinjau / SS layar utama (8 alur inti)</li>
                  <li>Peta navigasi dan hak akses per peran</li>
                  <li>Catatan arsitektur, skema jual lepas, dan peta jalan produksi</li>
                </ol>
              </div>
            </section>

            {/* BAB 1 */}
            <section id="doc-bab-1" className="pt-6 border-t border-slate-200 space-y-4 print-break-before print:border-t-0 print:pt-0">
              <div>
                <h2 className="text-lg font-bold text-brand">1. Cara Membaca Dokumen</h2>
                <p className="mt-1 text-slate-700">
                  Dokumen ini menjadi acuan bersama antara pemilik bisnis, tim HR/Keuangan, dan tim pengembang. Diagram ERD menjawab pertanyaan <em>&ldquo;data apa yang disimpan dan bagaimana hubungannya&rdquo;</em>, sedangkan Pratinjau Layar (Wireframe / SS) menjawab <em>&ldquo;apa yang dilihat dan dilakukan pengguna pada tiap layar&rdquo;</em>.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-bold text-slate-900">1.1 Notasi ERD</h3>
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-brand text-white">
                        <th className="py-2 px-3 w-44">Simbol</th>
                        <th className="py-2 px-3">Arti</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="py-2 px-3 font-semibold text-brand">Kotak biru tua</td>
                        <td className="py-2 px-3">Tabel inti yang didefinisikan pada diagram tersebut.</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-slate-600">Kotak abu-abu (ref)</td>
                        <td className="py-2 px-3">Tabel yang sudah dijelaskan pada diagram lain dan ditampilkan ulang sebagai penghubung relasi.</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-red-700">PK (merah)</td>
                        <td className="py-2 px-3">Primary Key: kolom identitas unik untuk setiap baris data.</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-teal-700">FK (hijau)</td>
                        <td className="py-2 px-3">Foreign Key: kolom penghubung yang menunjuk ke baris pada tabel induk.</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-semibold text-slate-900">1 dan N</td>
                        <td className="py-2 px-3">Kardinalitas hubungan. Contoh &ldquo;1 ke N&rdquo;: satu perusahaan memiliki banyak karyawan atau satu karyawan memiliki banyak catatan absensi.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-slate-700">
                <h3 className="font-bold text-sm text-slate-900">1.2 Catatan Multi-Perusahaan &amp; White-Label</h3>
                <p>
                  Seluruh tabel operasional (kecuali <code className="font-mono text-[11px]">plans</code> dan <code className="font-mono text-[11px]">tenants</code>) dirancang memiliki kolom <code className="font-mono text-[11px]">tenant_id</code>. Pada instalasi <strong>Jual Lepas</strong>, satu instalasi menyimpan satu perusahaan aktif. Pada fase <strong>SaaS Multi-Perusahaan</strong>, skema database yang sama langsung mendukung puluhan perusahaan secara terisolasi tanpa perlu merombak ulang tabel.
                </p>
              </div>
            </section>

            {/* BAB 2 */}
            <section id="doc-bab-2" className="pt-6 border-t border-slate-200 space-y-6 print-break-before print:border-t-0 print:pt-0">
              <div>
                <h2 className="text-lg font-bold text-brand">2. ERD (Entity Relationship Diagram)</h2>
                <p className="mt-1 text-slate-700">
                  Struktur data dibagi menjadi 4 kelompok utama agar mudah dibaca: (1) Platform &amp; Akun, (2) Lokasi, Karyawan &amp; Struktur Gaji, (3) Shift, Absensi GPS &amp; Izin, serta (4) Payroll, Koperasi Kasbon &amp; Penagihan UCC/Invoice.
                </p>
              </div>

              {/* ERD 1 */}
              <div className="space-y-2.5 print-avoid-break">
                <h3 className="font-bold text-slate-900">2.1 ERD 1: Platform Multi-Perusahaan, Akun, Peran &amp; Audit</h3>
                <p className="text-xs text-slate-600">
                  Mengatur profil perusahaan (tenant), paket langganan (jika SaaS), logo &amp; pengaturan perusahaan, akun pengguna, peran, dan jejak audit aktivitas.
                </p>
                <ErdDiagram variant={1} />
                <div className="text-[11px] text-slate-500 italic text-center">Gambar 1. ERD platform, perusahaan, akun &amp; audit log</div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  <li><strong>tenants.kode_perusahaan</strong> bersifat unik secara global dan dipakai untuk pemisahan subdomain atau login multi-perusahaan.</li>
                  <li><strong>company_settings</strong> menyimpan logo kustom, kop surat, status PKP/NPWP, rekening invoice, mode bisnis, dan aturan Koperasi per perusahaan.</li>
                  <li><strong>audit_logs</strong> mencatat setiap aksi penting (kunci payroll, cairkan kasbon, ubah pengaturan, ACC UCC) beserta pelaku dan waktunya.</li>
                </ul>
              </div>

              {/* ERD 2 */}
              <div className="space-y-2.5 print-avoid-break">
                <h3 className="font-bold text-slate-900">2.2 ERD 2: Lokasi Geofence, Karyawan, PIC Mitra &amp; Struktur Gaji</h3>
                <p className="text-xs text-slate-600">
                  Data master lokasi penempatan (unit internal maupun mitra klien), koordinat radius absensi, akun PIC Mitra, karyawan, dan komponen gaji.
                </p>
                <ErdDiagram variant={2} />
                <div className="text-[11px] text-slate-500 italic text-center">Gambar 2. ERD lokasi, karyawan, PIC mitra &amp; struktur gaji</div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  <li><strong>locations.unit_type</strong> membedakan unit internal dan klien outsourcing; kolom <strong>ucc_config</strong> menyimpan formula tagihan dan daftar klausul SLA kustom per mitra.</li>
                  <li><strong>employees.nik</strong> wajib unik per perusahaan (16 digit) dan karyawan resign tetap dipertahankan (soft status) demi integritas riwayat payroll.</li>
                  <li><strong>salary_structures</strong> menyatukan tarif harian, lembur, aturan denda telat, dan komponen BPJS sehingga tidak terjadi pemotongan ganda.</li>
                </ul>
              </div>

              {/* ERD 3 */}
              <div className="space-y-2.5 print-avoid-break">
                <h3 className="font-bold text-slate-900">2.3 ERD 3: Shift, Jadwal Roster, Absensi GPS, Koreksi &amp; Izin</h3>
                <p className="text-xs text-slate-600">
                  Tabel <code className="font-mono text-[11px]">attendances</code> merupakan tabel transaksi terpadat sehingga memerlukan indeks gabungan berbasis <code className="font-mono text-[11px]">tenant_id</code> dan tanggal.
                </p>
                <ErdDiagram variant={3} />
                <div className="text-[11px] text-slate-500 italic text-center">Gambar 3. ERD shift, absensi GPS, koreksi &amp; izin/lembur</div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  <li>Setiap karyawan memiliki maksimal 1 baris catatan absensi utama per tanggal kerja, termasuk foto selfie, jarak GPS, dan kalkulasi denda/lembur.</li>
                  <li>Foto selfie absensi pada fase produksi disimpan di object storage (Cloud Storage / S3 / R2); database hanya menyimpan URL ringkasnya.</li>
                  <li>Koreksi manual HR/Korlap tersimpan terpisah di <strong>attendance_corrections</strong> agar perubahan status selalu memiliki alasan dan jejak persetujuan.</li>
                </ul>
              </div>

              {/* ERD 4 */}
              <div className="space-y-2.5 print-avoid-break">
                <h3 className="font-bold text-slate-900">2.4 ERD 4: Payroll, Potongan Anti-Dobel, Koperasi Kasbon &amp; UCC/Invoice</h3>
                <p className="text-xs text-slate-600">
                  Menghubungkan periode penggajian, potongan rutin/kasbon, pinjaman Koperasi, serta dokumen penagihan Berita Acara UCC dan Proforma Invoice.
                </p>
                <ErdDiagram variant={4} />
                <div className="text-[11px] text-slate-500 italic text-center">Gambar 4. ERD payroll, potongan, koperasi kasbon &amp; UCC invoice</div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  <li>Pencairan pada <strong>loan_requests</strong> otomatis membuat baris terhubung pada <strong>deductions</strong> (<code className="font-mono text-[11px]">is_system_kasbon = true</code>).</li>
                  <li><strong>ucc_documents.snapshot_billing</strong> mengunci angka tagihan final saat PIC Mitra menekan Setujui (ACC) agar Proforma Invoice tidak berubah meski ada perubahan master di bulan berikutnya.</li>
                </ul>
              </div>

              {/* ATURAN DATABASE WAJIB */}
              <div className="space-y-3 pt-2 print-avoid-break">
                <h3 className="font-bold text-slate-900">2.5 Aturan Database Wajib (Batasan Keunikan &amp; Indeks)</h3>
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-brand text-white">
                        <th className="py-2 px-3">Tabel</th>
                        <th className="py-2 px-3">Kombinasi Unik (Unique Constraint)</th>
                        <th className="py-2 px-3">Tujuan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {[
                        { t: "tenants", k: "kode_perusahaan", d: "Kode perusahaan/subdomain tidak boleh kembar di seluruh platform." },
                        { t: "users", k: "tenant_id + username", d: "Username unik di dalam satu perusahaan; perusahaan berbeda boleh memakai username sama." },
                        { t: "employees", k: "tenant_id + nik", d: "Mencegah duplikasi NIK 16 digit dalam perusahaan yang sama." },
                        { t: "attendances", k: "tenant_id + employee_id + tanggal", d: "Satu catatan absensi utama per karyawan per hari." },
                        { t: "shift_schedules", k: "tenant_id + employee_id + tanggal", d: "Satu penugasan shift utama per karyawan per hari." },
                        { t: "ucc_documents", k: "tenant_id + lokasi_id + periode", d: "Satu Berita Acara UCC & Proforma Invoice per lokasi mitra per periode." },
                      ].map((row) => (
                        <tr key={row.t}>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-800">{row.t}</td>
                          <td className="py-2 px-3 font-mono text-slate-700">{row.k}</td>
                          <td className="py-2 px-3 text-slate-700">{row.d}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div><strong>Konvensi Tipe Data Produksi:</strong> Gunakan UUID/BigInt untuk ID, <code className="font-mono">BIGINT</code> rupiah (hindari float) untuk nominal uang, <code className="font-mono">DECIMAL(10,7)</code> untuk koordinat GPS, serta <code className="font-mono">TIMESTAMP WITH TIME ZONE</code> (UTC) yang ditampilkan sesuai zona waktu perusahaan (WIB/WITA/WIT).</div>
                </div>
              </div>
            </section>

            {/* BAB 3 */}
            <section id="doc-bab-3" className="pt-6 border-t border-slate-200 space-y-6 print-break-before print:border-t-0 print:pt-0">
              <div>
                <h2 className="text-lg font-bold text-brand">3. Pratinjau / SS Layar Utama</h2>
                <p className="mt-1 text-slate-700">
                  Delapan layar berikut merangkum alur lengkap dari login white-label, dashboard manajemen, absensi GPS ponsel, pengelolaan karyawan &amp; shift, penggajian, Koperasi kasbon, hingga verifikasi UCC dan Proforma Invoice oleh PIC Mitra.
                </p>
              </div>

              <div className="space-y-7">
                {BLUEPRINT_SCREENS.map((sc) => (
                  <div key={sc.number} className="space-y-2.5 pb-6 border-b border-slate-100 last:border-0 last:pb-0 print-avoid-break">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        {sc.number} {sc.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">{sc.subtitle}</p>
                    </div>
                    <WireframeScreenPreview
                      screenId={sc.screenId}
                      companyName={data.settings.companyName}
                      companyLogo={data.settings.companyLogo}
                    />
                    <div className="text-[11px] text-slate-500 italic text-center">{sc.caption}</div>
                    <div className="pt-1">
                      <div className="text-xs font-bold text-slate-900 mb-1">Elemen &amp; Perilaku</div>
                      <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                        {sc.bullets.map((b, idx) => (
                          <li key={idx}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* BAB 4 */}
            <section id="doc-bab-4" className="pt-6 border-t border-slate-200 space-y-4 print-break-before print:border-t-0 print:pt-0 print-avoid-break">
              <div>
                <h2 className="text-lg font-bold text-brand">4. Peta Navigasi &amp; Hak Akses per Peran</h2>
                <p className="mt-1 text-slate-700">
                  Tabel di bawah memisahkan secara tegas peran <strong>Super Admin Platform</strong> (milik pemilik produk saat menjalankan SaaS banyak perusahaan) dan <strong>Admin Perusahaan</strong> (admin tertinggi pada masing-masing perusahaan klien). Tanda &ldquo;–&rdquo; berarti menu tidak ditampilkan.
                </p>
              </div>

              <div className="overflow-x-auto print:overflow-visible border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-brand text-white">
                      <th className="py-2 px-2.5">Menu / Modul</th>
                      <th className="py-2 px-2.5">Super Admin Platform (SaaS)</th>
                      <th className="py-2 px-2.5">Admin Perusahaan</th>
                      <th className="py-2 px-2.5">Korlap / HR</th>
                      <th className="py-2 px-2.5">Admin Keuangan</th>
                      <th className="py-2 px-2.5">PIC Mitra</th>
                      <th className="py-2 px-2.5">Karyawan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {[
                      ["Panel Tenant & Paket", "Semua perusahaan", "–", "–", "–", "–", "–"],
                      ["Dashboard", "Statistik platform", "Semua lokasi", "Lokasi tugas", "Keuangan & Payroll", "Ringkas site mitra", "Beranda pribadi"],
                      ["Karyawan", "–", "Kelola semua", "Kelola lokasi", "Lihat data", "Daftar tim site", "Profil sendiri"],
                      ["Absensi & Koreksi", "–", "Kelola & ACC", "Input & koreksi", "Lihat rekap", "Verifikasi UCC", "Absen GPS & riwayat"],
                      ["Shift & Jadwal", "–", "Kelola semua", "Kelola roster", "–", "–", "Lihat & tukar shift"],
                      ["Payroll & Slip", "–", "Kelola & kunci", "–", "Proses & ekspor", "–", "Lihat & cetak slip"],
                      ["Koperasi Kasbon", "–", "Atur & override", "–", "Proses & cairkan", "–", "Ajukan & pantau"],
                      ["UCC, SLA & Invoice", "–", "Atur SLA & pantau", "Kirim draf UCC", "Terbit Invoice", "Sanggah & ACC", "–"],
                      ["Pengaturan & Logo", "Pengaturan global", "Kelola penuh", "–", "–", "–", "–"],
                      ["Audit Log", "Semua tenant", "Perusahaan sendiri", "–", "–", "–", "–"],
                      ["Panduan & Dokumen", "Lengkap", "Panduan + Blueprint", "Panduan peran", "Panduan peran", "Panduan peran", "Panduan karyawan"],
                    ].map((row) => (
                      <tr key={row[0]}>
                        <td className="py-2 px-2.5 font-semibold text-slate-900 whitespace-nowrap">{row[0]}</td>
                        <td className="py-2 px-2.5 text-slate-600">{row[1]}</td>
                        <td className="py-2 px-2.5 text-slate-800 font-medium">{row[2]}</td>
                        <td className="py-2 px-2.5 text-slate-700">{row[3]}</td>
                        <td className="py-2 px-2.5 text-slate-700">{row[4]}</td>
                        <td className="py-2 px-2.5 text-slate-700">{row[5]}</td>
                        <td className="py-2 px-2.5 text-slate-700">{row[6]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* BAB 5 */}
            <section id="doc-bab-5" className="pt-6 border-t border-slate-200 space-y-4 print-avoid-break">
              <div>
                <h2 className="text-lg font-bold text-brand">5. Catatan Arsitektur &amp; Peta Jalan Produksi</h2>
                <p className="mt-1 text-slate-700">
                  Aplikasi dibangun dengan pola <strong>satu kode inti (white-label)</strong> sehingga dapat langsung dipakai untuk model <strong>Jual Lepas</strong> ke satu klien hari ini, maupun dikembangkan menjadi layanan <strong>Berlangganan (SaaS Multi-Perusahaan)</strong> di masa depan.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-md border border-slate-200 space-y-1.5">
                  <div className="font-bold text-slate-900">Fase A — Siap Jual Lepas White-Label (Aktif)</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    <li>Logo, nama perusahaan, kop surat, status PKP/NPWP, dan rekening invoice diganti langsung dari menu Pengaturan tanpa mengubah kode program.</li>
                    <li>Mode bisnis dapat disesuaikan (Internal, Outsourcing, atau Hybrid) dan peran tertinggi di sisi klien berlabel <strong>Admin Perusahaan</strong>.</li>
                    <li>Klausul SLA per mitra dan format surat korporasi Indonesia siap cetak A4 PDF.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-md border border-slate-200 space-y-1.5">
                  <div className="font-bold text-slate-900">Fase B — Database Cloud, Storage &amp; Custom Domain</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    <li>Migrasi penyimpanan dari prototipe browser ke Database Cloud (PostgreSQL / Supabase / Firestore) agar sinkron lintas HP karyawan, laptop HR, dan Keuangan.</li>
                    <li>Penyimpanan foto selfie absensi dan bukti transfer di Object Storage dengan retensi otomatis 12 bulan.</li>
                    <li>Pemasangan custom domain klien (misal <code className="font-mono">hris.namaklien.co.id</code>) dengan sertifikat HTTPS otomatis.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-md border border-slate-200 space-y-1.5 md:col-span-2">
                  <div className="font-bold text-slate-900">Fase C — Aktivasi Multi-Perusahaan (SaaS) &amp; Panel Super Admin Platform</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    <li>Mengaktifkan isolasi data <code className="font-mono">tenant_id</code> pada setiap tabel sesuai ERD Bab 2 sehingga banyak perusahaan berlangganan dapat berjalan di satu server utama.</li>
                    <li>Menambahkan Panel <strong>Super Admin Platform</strong> khusus pemilik produk untuk membuat akun perusahaan baru, mengatur paket kuota karyawan, memantau masa aktif langganan, dan mode dukungan berjejak audit.</li>
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
                <span>Dokumen internal · {data.settings.companyName}</span>
                <span className="tabular">DOC-HRIS/2026/12-001 · Versi 1.0</span>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

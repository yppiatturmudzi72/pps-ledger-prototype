"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  Printer,
  Search,
  CheckCircle2,
  Layers,
  ChevronsUpDown,
  Lightbulb,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { TODAY_DATE, fmtDateId } from "@/lib/seed";
import type { Role } from "@/lib/types";
import { FormalLetterhead, FormalMetaRow } from "./FormalLetterhead";
import { ErdDiagram, WireframeScreenPreview, type WireframeScreenId } from "./GuideVisuals";

interface GuideModule {
  id: string;
  title: string;
  summary: string;
  concept?: {
    purpose: string;
    terms?: { term: string; meaning: string }[];
  };
  screenId: WireframeScreenId;
  screenCaption: string;
  steps: string[];
  tips: string[];
  requiresMitra?: boolean;
}

const ROLE_META: Record<Role, { label: string; subtitle: string; searchHint: string }> = {
  employee: {
    label: "Karyawan",
    subtitle: "Panduan khusus Karyawan untuk absen foto & GPS, cek shift/riwayat, slip gaji, kasbon, serta memasang aplikasi (PWA) di HP — lengkap dengan penjelasan dasar tiap fitur.",
    searchHint: "Cari panduan karyawan (absen, shift, izin, slip gaji, kasbon, install PWA)...",
  },
  hr_admin: {
    label: "Admin HR / Personalia",
    subtitle: "Panduan khusus Admin HR untuk mengelola data karyawan & staff internal, absensi, jadwal shift, koreksi, dan UCC — lengkap dengan tips sidebar ringkas & PWA.",
    searchHint: "Cari panduan HR (karyawan, staff internal, absensi, koreksi, shift, izin, PWA)...",
  },
  korlap: {
    label: "Korlap / Operasional",
    subtitle: "Panduan khusus Korlap / Operasional untuk absensi lapangan, ACC koreksi/izin, roster shift, dan data tim.",
    searchHint: "Cari panduan korlap (absensi, koreksi, izin, shift, karyawan)...",
  },
  finance: {
    label: "Admin Keuangan",
    subtitle: "Panduan lengkap Admin Keuangan: Keuangan & Akuntansi, Kasbon, Payroll, Struktur & Paket Gaji, Potongan Gaji, Kalkulator THR, PPh 21, dan Invoice — disertai penjelasan dasar.",
    searchHint: "Cari panduan keuangan (kas, laba rugi, struktur gaji, potongan, THR, PPh 21, kasbon, invoice)...",
  },
  mitra: {
    label: "PIC Mitra",
    subtitle: "Panduan khusus PIC Mitra untuk verifikasi kehadiran personel, sanggahan, ACC UCC, dan cetak dokumen tagihan.",
    searchHint: "Cari panduan mitra (kehadiran, sanggahan, ACC UCC, invoice)...",
  },
  super_admin: {
    label: "Admin Perusahaan",
    subtitle: "Panduan lengkap Admin Perusahaan: pengaturan perusahaan & PWA, sidebar ringkas, SDM, Keuangan & Akuntansi, Struktur & Paket Gaji, Kalkulator THR, dan Dokumen Sistem.",
    searchHint: "Cari panduan admin (keuangan, struktur gaji, potongan, THR, PWA, logo, geofence, sidebar)...",
  },
};

const ROLE_GUIDES: Record<Role, GuideModule[]> = {
  employee: [
    {
      id: "emp-login-profil",
      title: "Masuk Portal Karyawan & Cek Profil Akun",
      summary: "Cara masuk menggunakan NIK 16 digit, memeriksa data pribadi, rekening pencairan, serta mengganti kata sandi.",
      concept: {
        purpose: "Bagian ini adalah pintu masuk pribadi setiap karyawan agar data absensi, gaji, dan kasbon hanya bisa diakses oleh pemilik akun yang sah.",
        terms: [
          { term: "NIK (16 Digit)", meaning: "Nomor Induk Kependudukan pada KTP yang digunakan sebagai identitas login unik di aplikasi." },
        ],
      },
      screenId: "login",
      screenCaption: "Pratinjau Halaman Masuk — Pilih tab Karyawan (NIK) lalu masukkan 16 digit NIK dan kata sandi Anda.",
      steps: [
        "Buka halaman masuk aplikasi dan pastikan tab Karyawan (NIK) aktif.",
        "Ketik NIK KTP Anda (tepat 16 digit angka) dan kata sandi, lalu ketuk tombol Masuk.",
        "Untuk memeriksa biodata, lokasi penempatan, atau rekening transfer gaji, ketuk menu Profil Saya pada ikon profil di kanan atas (atau di sidebar pada laptop/tablet).",
        "Ganti kata sandi secara berkala melalui menu Profil Saya agar akun dan slip gaji Anda tetap aman.",
      ],
      tips: [
        "Jika lupa kata sandi, hubungi Korlap atau Admin Perusahaan untuk reset akses.",
        "Segera lapor ke Korlap/Admin jika nomor rekening pada profil berbeda dengan rekening aktif Anda.",
      ],
    },
    {
      id: "emp-absen-gps",
      title: "Absensi Foto Selfie & Geofence GPS",
      summary: "Langkah Check-In saat mulai kerja dan Check-Out saat pulang dengan verifikasi lokasi serta kamera layar penuh.",
      concept: {
        purpose: "Mencatat bukti kehadiran nyata di lokasi kerja secara transparan agar perhitungan hari kerja, keterlambatan, dan lembur di slip gaji tidak keliru.",
        terms: [
          { term: "Geofence GPS", meaning: "Batas radius jarak (misal 150 meter) di sekitar titik lokasi kerja tempat absensi diizinkan." },
          { term: "Check-In / Check-Out", meaning: "Absen masuk saat mulai shift dan absen pulang saat shift berakhir." },
        ],
      },
      screenId: "absen_hp",
      screenCaption: "Pratinjau Absensi Foto GPS — Tampilan kamera layar penuh otomatis menyesuaikan notch / Dynamic Island iPhone dan layar Android.",
      steps: [
        "Ketuk tombol Absen di tengah navigasi bawah dan izinkan akses Kamera serta Lokasi (GPS) saat diminta browser.",
        "Pastikan indikator jarak menampilkan status berada di dalam radius lokasi kerja Anda.",
        "Ambil foto selfie yang jelas pada layar kamera penuh lalu tekan Check-In saat masuk kerja, dan ulangi Check-Out saat shift selesai.",
        "Jam masuk, jam pulang, titik koordinat, dan bukti foto otomatis tercatat pada riwayat absensi Anda.",
      ],
      tips: [
        "Aktifkan GPS berakurasi tinggi pada ponsel agar jarak terbaca cepat dan tepat.",
        "Jika terjadi kendala jaringan atau lupa absen pulang, ajukan koreksi dari tab Riwayat Absen agar segera ditinjau Korlap.",
      ],
    },
    {
      id: "emp-dashboard-riwayat-izin",
      title: "Dashboard Ringkas, Pengingat Shift & Pengajuan Izin / Lembur",
      summary: "Memantau jam masuk/pulang hari ini, jadwal shift besok, 5 riwayat terakhir, serta mengajukan izin, sakit, cuti, atau lembur.",
      concept: {
        purpose: "Memudahkan karyawan mengetahui jadwal shift aktif dan mengajukan ketidakhadiran/lembur secara tertulis agar tercatat resmi di sistem HR.",
      },
      screenId: "shift",
      screenCaption: "Pratinjau Jadwal & Riwayat — Ketuk baris riwayat di Dashboard untuk membuka seluruh riwayat absensi Anda.",
      steps: [
        "Buka tab Dashboard untuk melihat kotak kehadiran hari ini, pengingat shift hari ini dan besok, serta 5 riwayat absensi terbaru.",
        "Buka menu Absen lalu pilih sub-tab Riwayat Absen, atau ketuk salah satu baris riwayat / tombol Semua Riwayat di Dashboard untuk membuka tabel riwayat lengkap sekaligus mencetak rekap PDF.",
        "Untuk mengajukan Izin, Sakit, Cuti, Lembur, atau Tukar Shift, buka menu pengajuan di tab Absen, isi tanggal serta alasan, lalu kirim.",
        "Pantau status persetujuan (Menunggu / Disetujui / Ditolak) langsung dari Dashboard atau halaman Riwayat.",
      ],
      tips: [
        "Pengajuan lembur yang disetujui Korlap otomatis dihitung masuk ke upah lembur pada periode gaji berjalan.",
      ],
    },
    {
      id: "emp-slip-gaji",
      title: "Melihat & Mencetak Slip Gaji PDF",
      summary: "Memeriksa estimasi maupun slip gaji resmi periode berjalan, riwayat slip bulan sebelumnya, rincian tunjangan, dan cetak PDF.",
      concept: {
        purpose: "Memberikan transparansi penuh atas komponen pendapatan (gaji pokok, tunjangan, lembur) dan potongan (BPJS, kasbon, denda telat) sebelum dan sesudah gajian.",
        terms: [
          { term: "Estimasi Berjalan", meaning: "Perhitungan gaji sementara sebelum akhir periode — angka masih dapat berubah mengikuti absensi/koreksi." },
          { term: "Final / Resmi", meaning: "Slip gaji yang sudah dikunci oleh Admin Keuangan/Perusahaan dan siap dibayarkan." },
        ],
      },
      screenId: "payroll",
      screenCaption: "Pratinjau Slip Gaji — Rincian hari hadir, upah pokok, lembur, tunjangan, potongan kasbon, dan gaji bersih.",
      steps: [
        "Buka menu Slip Gaji (di HP lewat tab Slip pada navigasi bawah, di laptop/tablet lewat menu Slip Gaji di sidebar).",
        "Periksa ringkasan slip periode berjalan beserta daftar Riwayat Slip Gaji dari bulan-bulan sebelumnya.",
        "Perhatikan label status slip: Estimasi Berjalan berarti periode masih aktif, sedangkan Final / Resmi berarti payroll sudah dikunci.",
        "Ketuk tombol Lihat / Cetak Slip PDF pada slip bulan berjalan maupun riwayat untuk menyimpan atau mencetak slip resmi Anda.",
      ],
      tips: [
        "Jika ada selisih hari kerja pada slip berstatus Estimasi, segera ajukan koreksi absensi sebelum periode dikunci.",
      ],
    },
    {
      id: "emp-kasbon",
      title: "Mengajukan Kasbon Koperasi & Cetak Surat",
      summary: "Mengecek jadwal buka-tutup Koperasi, sisa limit otomatis dari gaji berjalan, bunga/tenor, hingga memantau riwayat pencairan dana.",
      concept: {
        purpose: "Fasilitas pinjaman talangan resmi karyawan sebelum tanggal gajian dengan batas limit otomatis agar cicilan tidak memberatkan gaji bulanan.",
        terms: [
          { term: "Plafon / Sisa Limit", meaning: "Batas maksimum nominal yang masih bisa diajukan karyawan berdasarkan persentase gaji berjalan." },
          { term: "Tenor & Bunga Flat", meaning: "Jangka waktu cicilan (bulan) serta biaya jasa/bunga tetap per bulan jika diberlakukan perusahaan." },
        ],
      },
      screenId: "kasbon",
      screenCaption: "Pratinjau Pengajuan Kasbon — Limit dihitung otomatis dari gaji berjalan dan langsung terhubung ke potongan slip.",
      steps: [
        "Buka menu Koperasi Kasbon (di HP lewat tab Kasbon pada navigasi bawah, di laptop/tablet lewat menu Koperasi Kasbon di sidebar).",
        "Perhatikan kotak informasi nominal maksimum yang dapat Anda ajukan saat ini beserta simulasi cicilan dan bunga (jika berlaku).",
        "Masukkan nominal kasbon sesuai batas minimal dan kelipatan yang berlaku, tambahkan catatan keperluan, lalu kirim pengajuan.",
        "Pantau riwayat dan status ajuan Anda mulai dari Menunggu, Diproses, hingga Dicairkan beserta bukti transfer dari Admin Keuangan.",
      ],
      tips: [
        "Kasbon yang sudah berstatus Dicairkan akan otomatis terpotong di slip gaji sesuai jadwal cicilan bulan berjalan.",
      ],
    },
    {
      id: "emp-pwa-layar",
      title: "Install Aplikasi (PWA), Layar Penuh & Status Koneksi",
      summary: "Memasang aplikasi berlogo perusahaan ke layar utama HP (Android/iOS) atau PC agar dibuka layar penuh seperti aplikasi native.",
      concept: {
        purpose: "Dengan memasang aplikasi sebagai PWA, Anda tidak perlu membuka browser dan mengetik alamat web setiap hari. Tampilan juga otomatis mengisi penuh layar HP termasuk area notch / Dynamic Island iPhone dan kamera punch-hole Android.",
        terms: [
          { term: "PWA (Progressive Web App)", meaning: "Aplikasi web yang dapat dipasang di layar utama HP/PC memakai logo perusahaan dan dibuka tanpa bilah alamat browser." },
          { term: "Tampilan Layar Penuh (Edge-to-Edge)", meaning: "Warna latar dan navigasi menyesuaikan penuh hingga tepi atas/bawah layar tanpa terpotong area tompel/notch." },
        ],
      },
      screenId: "login",
      screenCaption: "Pratinjau Halaman Masuk — Gunakan kartu Install Aplikasi agar pintasan berlogo perusahaan tampil di layar utama perangkat.",
      steps: [
        "Di Android (Chrome/Edge) atau PC, ketuk tombol Install Aplikasi pada halaman masuk atau menu sidebar/profil lalu konfirmasi pemasangan.",
        "Di iPhone/iPad (Safari), ketuk tombol Install di iOS → ikuti panduan ketuk Bagikan (Share) → pilih Tambah ke Layar Utama.",
        "Buka aplikasi dari ikon berlogo perusahaan di layar utama untuk pengalaman layar penuh yang rapi (navigasi bawah: Beranda, Slip, Absen, Kasbon, Panduan).",
        "Saat sinyal internet terputus, pita pemberitahuan offline akan muncul otomatis; pastikan kembali terhubung sebelum mengirim absen atau pengajuan.",
      ],
      tips: [
        "Pembaruan aplikasi berjalan otomatis di latar belakang sehingga Anda selalu menggunakan versi terbaru tanpa perlu install ulang.",
      ],
    },
  ],

  hr_admin: [
    {
      id: "hr-dashboard",
      title: "Dashboard HR & Pemantauan Kehadiran",
      summary: "Memantau kehadiran karyawan lapangan maupun staff internal, antrean ACC, dan status penempatan unit.",
      screenId: "dashboard",
      screenCaption: "Pratinjau Dashboard HR — Pantau kehadiran harian, antrean persetujuan, dan ringkasan unit.",
      steps: [
        "Periksa ringkasan Hadir Hari Ini, Perlu Dicek, dan Antrean ACC di halaman Dashboard.",
        "Gunakan filter lokasi atau kategori Internal / Mitra pada menu Data Karyawan untuk mengecek status tim.",
        "Proses persetujuan koreksi absensi, izin/sakit/cuti, dan pendaftaran karyawan baru secara langsung.",
      ],
      tips: [
        "Jika akun HR Anda ditautkan ke absensi & gaji internal, gunakan menu Absen & Slip Saya untuk check-in harian dan melihat slip gaji pribadi.",
        "Di laptop/PC/tablet lanskap, klik tombol panah di tepi kanan sidebar untuk mempersempit menu menjadi ikon saja (hanya logo di header). Aplikasi juga dapat dipasang sebagai PWA lewat tombol Install Aplikasi.",
      ],
    },
    {
      id: "hr-karyawan",
      title: "Kelola Data Karyawan & Staff Internal",
      summary: "Mendaftarkan karyawan baru, memperbarui jabatan/shift/rekening, dan mengelola data lintas unit.",
      screenId: "karyawan",
      screenCaption: "Pratinjau Data Karyawan — Filter Semua, Staff Internal, atau Karyawan Mitra dengan cepat.",
      steps: [
        "Buka menu Data Karyawan dan pilih filter Semua, Staff Internal, atau Karyawan Mitra.",
        "Klik + Tambah Karyawan untuk mendaftarkan personel baru lengkap dengan NIK 16 digit, jabatan, dan penempatan.",
        "Gunakan tombol detail atau edit untuk memperbarui shift, mode GPS absen, rekening, atau status kerja.",
      ],
      tips: [
        "Staff Internal otomatis terpisah dari rekap UCC & tagihan Mitra sehingga tidak ikut tertagih ke klien.",
      ],
    },
    {
      id: "hr-absensi-shift",
      title: "Absensi Harian, Roster Shift & ACC Izin/Lembur",
      summary: "Memverifikasi foto selfie GPS, menyusun jadwal shift, dan menindaklanjuti koreksi absensi tim.",
      screenId: "shift",
      screenCaption: "Pratinjau Absensi & Shift — Verifikasi kehadiran dan kelola jadwal kerja tim.",
      steps: [
        "Buka menu Absensi & Shift untuk memantau log harian dan melakukan input batch bila diperlukan.",
        "Buka sub-tab Koreksi & Izin untuk menyetujui atau menolak koreksi, sakit, cuti, serta lembur.",
        "Susun jadwal shift mingguan pada sub-tab Jadwal Shift agar perhitungan keterlambatan tetap akurat.",
      ],
      tips: [
        "Pastikan seluruh pengajuan koreksi dan lembur selesai diproses sebelum periode payroll dikunci oleh Keuangan.",
      ],
    },
  ],

  korlap: [
    {
      id: "korlap-dashboard",
      title: "Dashboard Lapangan & Pantau Kehadiran Tim",
      summary: "Memantau jumlah hadir hari ini, karyawan belum absen/terlambat, dan antrean persetujuan pada lokasi tugas Anda.",
      screenId: "dashboard",
      screenCaption: "Pratinjau Dashboard Operasional — Ringkasan kehadiran tim hari ini dan daftar persetujuan cepat.",
      steps: [
        "Periksa 4 kartu ringkasan di bagian atas: Hadir Hari Ini, Perlu Dicek (belum absen & telat), Antrean ACC, serta status unit/mitra.",
        "Tinjau daftar Status Absensi Tim Hari Ini untuk memastikan seluruh personel sudah Check-In sesuai jadwal shift-nya.",
        "Gunakan tombol Setujui atau Tolak langsung pada blok Antrean Persetujuan untuk memproses koreksi dan izin/lembur secara cepat.",
      ],
      tips: [
        "Seluruh data di akun Korlap otomatis terfokus pada lokasi penempatan yang menjadi tanggung jawab Anda.",
      ],
    },
    {
      id: "korlap-absensi-koreksi",
      title: "Input Absensi Harian & ACC Koreksi / Izin / Lembur",
      summary: "Mencatat kehadiran batch harian, memverifikasi foto GPS karyawan, dan menyetujui pengajuan koreksi maupun lembur.",
      screenId: "absen_hp",
      screenCaption: "Pratinjau Absensi & Verifikasi — Pantau jam masuk/pulang, bukti selfie GPS, dan status kehadiran tim.",
      steps: [
        "Buka menu Absensi & Shift lalu pilih sub-tab Input Absen untuk mencatat atau memperbarui status hadir, libur, sakit, izin, atau alpa secara cepat.",
        "Buka sub-tab Koreksi & Izin untuk memeriksa alasan pengajuan koreksi absensi, izin/sakit/cuti, serta lembur dari anggota tim.",
        "Klik Setujui bila valid, atau klik Tolak sambil menuliskan alasan penolakan agar karyawan mengetahui tindak lanjutnya.",
        "Gunakan sub-tab Laporan untuk meninjau rekap bulanan dan mengekspor daftar kehadiran tim.",
      ],
      tips: [
        "Pastikan seluruh antrean koreksi dan lembur tuntas sebelum Admin Keuangan mengunci periode payroll.",
      ],
    },
    {
      id: "korlap-karyawan",
      title: "Mengelola Data Karyawan di Lokasi Tugas",
      summary: "Mendaftarkan personel baru, memperbarui biodata dan rekening, serta mengubah status cuti/resign tanpa menghapus riwayat.",
      screenId: "karyawan",
      screenCaption: "Pratinjau Daftar Karyawan — Cari berdasarkan nama atau NIK 16 digit dan kelola status personel lokasi Anda.",
      steps: [
        "Buka menu Data Karyawan untuk melihat seluruh personel pada lokasi penempatan Anda.",
        "Klik + Tambah Karyawan untuk mendaftarkan anggota baru lengkap dengan NIK 16 digit, nomor HP, rekening bank, dan shift bawaan.",
        "Gunakan tombol edit pada baris karyawan jika ada pembaruan nomor HP, rekening, atau status kerja (Aktif / Cuti / Resign).",
        "Gunakan tombol Export Excel bila membutuhkan rekap daftar personel lapangan dalam format .xlsx.",
      ],
      tips: [
        "Jangan menghapus data karyawan yang berhenti; cukup ubah statusnya menjadi Resign/Nonaktif agar histori absen dan gaji tetap terjaga.",
      ],
    },
    {
      id: "korlap-shift",
      title: "Menyusun Roster Shift & Persetujuan Tukar Shift",
      summary: "Mengatur jadwal shift pagi, siang, dan malam lintas hari agar perhitungan telat serta upah tim akurat.",
      screenId: "shift",
      screenCaption: "Pratinjau Shift & Roster — Atur jadwal harian personel dan tinjau pengajuan tukar shift.",
      steps: [
        "Buka menu Absensi & Shift → sub-tab Jadwal Shift untuk melihat susunan roster mingguan seluruh personel di lokasi Anda.",
        "Tetapkan shift Pagi, Siang, Malam (lintas hari), atau Libur pada tiap tanggal kerja karyawan.",
        "Tinjau pengajuan Tukar Shift dari karyawan dan pastikan penggantian jadwal tidak mengosongkan pos kerja sebelum menyetujui.",
      ],
      tips: [
        "Jadwal shift yang rapi memastikan sistem menghitung menit keterlambatan dan pengingat shift di aplikasi karyawan dengan akurat.",
      ],
    },
    {
      id: "korlap-ucc-mitra",
      title: "Pengajuan Rekap UCC & Tanggapan Sanggahan Mitra",
      summary: "Menyiapkan Berita Acara Kehadiran (UCC) untuk PIC Mitra serta menanggapi catatan sanggahan dari lapangan.",
      screenId: "ucc_mitra",
      screenCaption: "Pratinjau UCC Mitra — Kirim draf kehadiran ke PIC Mitra dan selesaikan sanggahan sebelum ACC.",
      requiresMitra: true,
      steps: [
        "Buka menu UCC & Invoice Mitra menjelang akhir periode untuk memeriksa total hari efektif, jam kerja, dan lembur tim Anda.",
        "Pastikan seluruh absensi dan lembur sudah final, lalu kirim draf UCC agar dapat diperiksa oleh PIC Mitra.",
        "Jika PIC Mitra mengirimkan Sanggahan terkait selisih absen personel, buka tab Sanggahan, lakukan pengecekan lapangan, lalu kirim tanggapan penyelesaian.",
        "Setelah PIC Mitra menekan Setujui (ACC), Admin Keuangan dapat langsung menerbitkan invoice resmi.",
      ],
      tips: [
        "Pantau kotak Progress dengan Mitra di Dashboard Korlap agar tidak ada sanggahan yang terlewat.",
      ],
    },
  ],

  finance: [
    {
      id: "fin-dashboard",
      title: "Dashboard Keuangan & Prioritas Harian",
      summary: "Memantau ringkasan kas/bank, laba rugi bulan berjalan, antrean kasbon, beban payroll, serta kesiapan penagihan mitra.",
      concept: {
        purpose: "Menjadi papan kontrol harian agar bagian keuangan langsung mengetahui kondisi uang kas, profitabilitas bulan ini, kewajiban yang perlu dibayar, dan antrean kasbon tanpa membuka banyak menu.",
        terms: [
          { term: "Saldo Kas & Bank", meaning: "Total uang tunai/rekening riil yang saat ini tersedia di seluruh akun keuangan perusahaan." },
          { term: "Laba / Rugi Bersih", meaning: "Selisih antara total pendapatan diakui bulan ini dikurangi seluruh biaya langsung (HPP) dan biaya operasional (OPEX)." },
        ],
      },
      screenId: "dashboard",
      screenCaption: "Pratinjau Dashboard Keuangan — Ringkasan keuangan, antrean kasbon, dan beban payroll per lokasi dalam satu layar.",
      steps: [
        "Periksa blok Ringkasan Keuangan & Laba Rugi untuk mengecek Saldo Kas & Bank, Pendapatan, Beban, Laba Bersih, dan Kewajiban Menunggu Bayar.",
        "Proses atau cairkan antrean kasbon langsung dari blok Antrean Kasbon tanpa harus berpindah banyak halaman.",
        "Tinjau blok Ringkasan Payroll per Lokasi (maksimal 3 lokasi utama ditampilkan, klik Lihat Selengkapnya untuk seluruh lokasi).",
        "Jika perusahaan memiliki mitra aktif, pantau blok Progress dengan Mitra untuk melihat UCC yang sudah di-ACC dan siap dibuatkan invoice.",
      ],
      tips: [
        "Klik tombol Buka Menu Keuangan pada blok Ringkasan Keuangan untuk langsung masuk ke pembukuan detail.",
      ],
    },
    {
      id: "fin-keuangan-ringkasan-kas",
      title: "Keuangan: Ringkasan, Buku Kas/Bank & Rekonsiliasi",
      summary: "Memahami dasar pencatatan kas masuk/keluar, transfer antar rekening, dan mencocokkan saldo sistem dengan rekening koran bank.",
      concept: {
        purpose: "Bagian ini berfungsi sebagai buku kas dan rekening bank perusahaan. Semua uang yang benar-benar masuk dan keluar tercatat di sini agar saldo uang riil selalu terkontrol dan tidak bocor.",
        terms: [
          { term: "Kas & Bank", meaning: "Tempat menyimpan uang perusahaan, misalnya Kas Kecil (Petty Cash) kantor dan Rekening Bank Operasional (BCA/Mandiri)." },
          { term: "Transfer Antar Rekening", meaning: "Memindahkan uang dari satu rekening perusahaan ke rekening perusahaan lainnya — bukan pendapatan dan bukan biaya sehingga tidak mengganggu Laba Rugi." },
          { term: "Rekonsiliasi Bank", meaning: "Mencocokkan saldo di aplikasi dengan saldo asli di m-banking / rekening koran bank agar setiap selisih langsung terdeteksi." },
        ],
      },
      screenId: "dashboard",
      screenCaption: "Pratinjau Menu Keuangan — Pilih bulan pembukuan di kanan atas, lalu kelola Ringkasan dan Buku Kas/Bank.",
      steps: [
        "Buka menu Keuangan & Akuntansi lalu pilih periode bulan yang ingin dipantau pada pemilih bulan di kanan atas.",
        "Pada tab Ringkasan, baca kartu Saldo Kas & Bank, Pendapatan, Total Beban, dan Laba/Rugi Bersih beserta rasio marginnya.",
        "Buka tab Kas & Bank untuk melihat saldo setiap akun, menambah rekening/kas baru, mencatat Transfer Antar Rekening, atau melihat mutasi keluar-masuk.",
        "Lakukan Rekonsiliasi secara rutin (misal tiap minggu/akhir bulan) dengan memasukkan saldo asli dari m-banking untuk memverifikasi kesesuaian catatan.",
      ],
      tips: [
        "Catat transaksi menggunakan tombol + Catat Transaksi di pojok kanan atas untuk pemasukan non-invoice, pengeluaran operasional, atau transfer antar akun.",
      ],
    },
    {
      id: "fin-keuangan-pemasukan-piutang",
      title: "Keuangan: Pemasukan & Piutang Mitra (AR)",
      summary: "Memantau tagihan invoice yang belum dibayar klien (Accounts Receivable), mencatat pelunasan bertahap/lunas, dan potongan PPh 23.",
      concept: {
        purpose: "Mencatat uang yang seharusnya diterima perusahaan dari klien/mitra. Invoice yang sudah terbit tetapi belum ditransfer klien dicatat sebagai Piutang agar tim keuangan tahu siapa yang harus ditagih.",
        terms: [
          { term: "Piutang Usaha (AR / Accounts Receivable)", meaning: "Hak tagih perusahaan kepada klien atas invoice yang sudah diterbitkan namun pembayarannya belum diterima." },
          { term: "Aging / Umur Piutang", meaning: "Pengelompokan invoice yang belum lunas berdasarkan lamanya keterlambatan jatuh tempo (TOP)." },
          { term: "Bukti Potong PPh 23", meaning: "Pajak penghasilan (umumnya 2% dari jasa/Management Fee) yang dipotong oleh klien saat membayar invoice." },
        ],
      },
      screenId: "ucc_mitra",
      screenCaption: "Pratinjau Pemasukan & Piutang — Lacak invoice tertagih, status jatuh tempo, dan catat pelunasan ke rekening bank.",
      steps: [
        "Buka menu Keuangan → tab Pemasukan & Piutang untuk melihat seluruh invoice mitra yang sudah diterbitkan beserta status lunas/belum lunasnya.",
        "Perhatikan status Jatuh Tempo (Overdue) untuk memprioritaskan penagihan ke klien.",
        "Saat klien mentransfer pembayaran, klik Catat Pembayaran pada invoice terkait, pilih rekening bank tujuan, masukkan nominal diterima serta potongan PPh 23 (jika ada), lalu simpan.",
        "Saldo rekening bank tujuan dan Laporan Arus Kas otomatis bertambah saat pelunasan dicatat.",
      ],
      tips: [
        "Pembayaran bertahap (termin/parsial) didukung penuh — status invoice otomatis berubah dari Belum Lunas → Sebagian → Lunas saat total bayar mencukupi.",
      ],
    },
    {
      id: "fin-keuangan-pengeluaran-kewajiban",
      title: "Keuangan: Pengeluaran, Approval, Kewajiban & Aset/Hutang",
      summary: "Mengelola biaya operasional, persetujuan pengeluaran, pembayaran kewajiban (Payroll, BPJS, PPN), biaya rutin, aset tetap, dan hutang.",
      concept: {
        purpose: "Mengontrol seluruh arus keluar uang perusahaan agar setiap pengeluaran tercatat kategorinya, disetujui sebelum dibayar, dan kewajiban pemerintah/karyawan (Gaji, BPJS, PPN) tidak pernah terlewat.",
        terms: [
          { term: "HPP (Direct Cost) vs OPEX", meaning: "HPP adalah biaya langsung tenaga kerja/proyek klien (gaji lapangan, seragam site), sedangkan OPEX adalah biaya rutin kantor (listrik, sewa, internet, ATK)." },
          { term: "Titipan BPJS & PPN Neto", meaning: "Uang potongan BPJS karyawan + iuran perusahaan serta selisih PPN Keluaran dikurangi PPN Masukan yang wajib disetorkan ke negara/BPJS." },
          { term: "Aset Tetap & Penyusutan", meaning: "Barang bernilai jangka panjang (laptop, motor, mesin) yang nilainya turun bertahap tiap bulan (depresiasi) sebagai beban non-kas." },
        ],
      },
      screenId: "payroll",
      screenCaption: "Pratinjau Pengeluaran & Kewajiban — Pisahkan Pengajuan/Approval, Kewajiban Payroll/BPJS/PPN, Beban Rutin, serta Aset & Hutang.",
      steps: [
        "Buka menu Keuangan → tab Pengeluaran & Aset untuk melihat sub-tab Pengeluaran & Approval, Kewajiban & Pajak, Beban Rutin, serta Aset & Hutang.",
        "Gunakan Kewajiban & Pajak untuk mencatat pembayaran Gaji (Payroll), Setoran BPJS, dan Setoran PPN Neto langsung dari rekening bank terpilih.",
        "Pada Pengeluaran & Approval, setujui (ACC) transaksi yang diajukan tim lalu klik Tandai Dibayar setelah transfer dilakukan agar saldo kas berkurang.",
        "Catat tagihan bulanan tetap (sewa kantor, internet) pada Beban Rutin agar bisa dibuatkan transaksi tiap bulan dalam 1 klik, serta pantau nilai buku barang pada Aset & Hutang.",
      ],
      tips: [
        "Setoran BPJS dan PPN menggunakan tanggal setor dan rekening bank pilihan sehingga langsung tercatat rapi di mutasi Kas & Bank.",
      ],
    },
    {
      id: "fin-keuangan-laporan-tutup-buku",
      title: "Keuangan: Laporan Keuangan (Laba Rugi, Neraca, Arus Kas) & Tutup Buku",
      summary: "Membaca 3 laporan akuntansi utama perusahaan, Buku Besar (COA), mengekspor laporan, dan mengunci buku bulanan.",
      concept: {
        purpose: "Menyusun seluruh transaksi menjadi laporan keuangan standar akuntansi agar pemilik usaha, akuntan, maupun perbankan dapat menilai kesehatan perusahaan secara objektif.",
        terms: [
          { term: "Laba Rugi (Income Statement)", meaning: "Laporan kinerja bulan berjalan: Pendapatan dikurangi HPP & OPEX = Laba/Rugi Bersih." },
          { term: "Neraca (Balance Sheet)", meaning: "Potret posisi kekayaan perusahaan pada satu waktu: Total Aset harus selalu seimbang dengan Kewajiban (Hutang) + Ekuitas (Modal)." },
          { term: "Arus Kas (Cash Flow)", meaning: "Rincian aliran uang tunai riil dari aktivitas Operasional, Investasi (beli aset), dan Pendanaan (hutang/modal)." },
          { term: "Tutup Buku (Period Lock)", meaning: "Mengunci pembukuan bulan yang sudah selesai diaudit agar transaksi bulan tersebut tidak berubah lagi." },
        ],
      },
      screenId: "dashboard",
      screenCaption: "Pratinjau Laporan Keuangan — Laba Rugi, Neraca seimbang otomatis, Arus Kas, Buku Besar, dan tombol Tutup Buku.",
      steps: [
        "Buka menu Keuangan → tab Laporan & Tutup Buku untuk melihat Laba Rugi, Neraca (Balance Sheet), Arus Kas, serta Buku Besar per akun (COA).",
        "Pastikan indikator Neraca menampilkan status Seimbang (Aset = Kewajiban + Ekuitas).",
        "Unduh laporan ke Excel atau cetak untuk keperluan arsip manajemen dan pelaporan pajak.",
        "Jika seluruh transaksi bulan tersebut sudah lengkap dan direkonsiliasi, klik Tutup Buku Periode agar data bulan tersebut aman dari perubahan tidak sengaja.",
      ],
      tips: [
        "Jika perlu merevisi transaksi pada bulan yang sudah ditutup, Admin Perusahaan dapat membuka kembali kunci periode sementara lalu menguncinya lagi.",
      ],
    },
    {
      id: "fin-kasbon",
      title: "Verifikasi, Pencairan Kasbon & Surat Perjanjian",
      summary: "Memproses pengajuan kasbon karyawan, mengatur bunga/plafon, mengunggah bukti transfer pencairan, dan mencetak surat resmi.",
      concept: {
        purpose: "Mengelola pinjaman karyawan secara tertib mulai dari pengecekan plafon maksimal hingga pemotongan cicilan otomatis di slip gaji.",
      },
      screenId: "kasbon",
      screenCaption: "Pratinjau Koperasi Kasbon — Verifikasi ajuan, cairkan dana dengan bukti transfer, dan sinkron otomatis ke slip gaji.",
      steps: [
        "Buka menu Koperasi Kasbon lalu filter status Menunggu untuk memeriksa ajuan baru beserta sisa limit, tenor, dan simulasi bunga karyawan.",
        "Klik Proses untuk menandai ajuan sedang diverifikasi/disiapkan, atau Tolak dengan catatan alasan bila tidak memenuhi syarat.",
        "Setelah transfer dilakukan, klik Cairkan dan unggah bukti transfer. Sistem otomatis memasukkan baris potongan Kasbon ke Payroll periode berjalan.",
        "Cetak Surat Pengajuan (arsip) dan Surat Perjanjian Pinjaman (berkop resmi & kolom meterai) untuk ditandatangani kedua pihak.",
      ],
      tips: [
        "Pencairan kasbon tidak dapat dilakukan apabila periode payroll bulan berjalan sudah dikunci.",
      ],
    },
    {
      id: "fin-payroll",
      title: "Payroll, Struktur & Paket Gaji, Potongan Gaji & Excel Bank",
      summary: "Mengelola template Struktur Lokasi / Mitra & Paket Staff Internal terpadu, master Komponen Gaji, potongan filter-aware anti-dobel BPJS, dan ekspor transfer bank.",
      concept: {
        purpose: "Menyatukan aturan upah karyawan lapangan dan staff internal dalam satu alur rapi sehingga perhitungan gaji pokok, tunjangan, lembur, denda telat, BPJS, kasbon, dan PPh 21 konsisten setiap bulan.",
        terms: [
          { term: "Struktur & Paket Gaji", meaning: "Satu tab terpadu dengan 2 pilihan: Struktur Lokasi / Mitra (template per lokasi) dan Paket Staff Internal (paket individual + kebijakan potongan internal)." },
          { term: "Komponen Gaji", meaning: "Katalog tunggal penambah (tunjangan) & pengurang (potongan rutin/BPJS) yang dipakai bersama oleh Struktur Lokasi / Mitra dan Paket Staff Internal." },
        ],
      },
      screenId: "payroll",
      screenCaption: "Pratinjau Payroll & Potongan — Struktur & Paket Gaji terpadu, Potongan Gaji filter-aware, Slip Gaji PDF, dan ekspor Excel transfer bank.",
      steps: [
        "Buka menu Payroll & Gaji → tab Komponen Gaji bila perlu menambah tunjangan atau potongan rutin (otomatis tersinkron ke BPJS & struktur gaji).",
        "Buka tab Struktur & Paket Gaji lalu pilih sub-menu Struktur Lokasi / Mitra atau Paket Staff Internal; gunakan kotak ceklis untuk mengedit banyak struktur/paket sekaligus (edit massal).",
        "Buka tab Potongan Gaji untuk potongan insidental bulan berjalan. Gunakan filter penuh Semua | Staff Internal | Mitra, lalu gunakan satu tombol Pilih Semua / Batal yang otomatis mengikuti filter aktif; klik ikon tanda seru kuning bila butuh penjelasan ringkas.",
        "Buka tab Rekap & Proses Gaji untuk memeriksa gaji bersih, PPh 21, pratinjau Slip Gaji, lalu unduh Excel Transfer Bank (.xlsx) sebelum koordinasi kunci periode.",
      ],
      tips: [
        "Sistem otomatis mencegah potongan BPJS ganda bila BPJS sudah aktif pada Struktur & Paket Gaji.",
        "Seluruh perubahan potongan dan pencairan kasbon tercatat otomatis pada Audit Log.",
      ],
    },
    {
      id: "fin-thr",
      title: "Kalkulator THR: Skema Fleksibel, Edit Massal & Gabung Slip",
      summary: "Menghitung THR per karyawan dengan pilihan Permenaker, Nominal Sama Rata, atau Custom per orang, lalu menghubungkannya ke Slip Gaji dan PPh 21 TER.",
      concept: {
        purpose: "Mempercepat perhitungan Tunjangan Hari Raya (THR) dalam jumlah banyak dengan kontrol yang rapi—baik mengikuti rumus masa kerja Permenaker maupun kebijakan nominal perusahaan.",
        terms: [
          { term: "Permenaker vs Sama Rata vs Custom", meaning: "Permenaker menghitung prorata sesuai masa kerja; Sama Rata memberi nominal seragam untuk karyawan terceklis; Custom mengatur nominal/skema per individu." },
          { term: "Tombol Cepat (Semua Custom / Permenaker / Nonaktif)", meaning: "Menerapkan satu mode sekaligus ke seluruh karyawan terpilih dengan penanda warna aktif yang jelas." },
        ],
      },
      screenId: "payroll",
      screenCaption: "Pratinjau Kalkulator THR — Pemilih bulan/tanggal modern, kotak Tahun & Catatan Batch seragam, serta tombol aksi massal Edit Skema, Sama Rata, dan Nonaktif.",
      steps: [
        "Buka menu Payroll & Gaji → tab THR. Gunakan ikon tanda seru kuning di samping judul Kalkulator THR untuk membuka/menutup keterangan ringkas.",
        "Atur parameter pada kotak atas yang ringkas: Periode Pencairan (Month Picker), Tanggal Acuan Hari Raya (Date Picker), Tahun THR, dan Catatan Batch THR.",
        "Ceklis karyawan yang akan diatur (atau klik Pilih Semua), lalu tekan tombol aksi massal: Edit Skema, Sama Rata / Isi Sama Rata, atau Nonaktif.",
        "Pada jendela edit massal, gunakan tombol cepat Semua Custom, Semua Permenaker, atau Semua Nonaktif (warna aktif menunjukkan pilihan yang diterapkan), lalu simpan dan gabungkan ke slip gaji & PPh 21 TER bila diperlukan.",
      ],
      tips: [
        "Jika ada karyawan tertentu yang tidak menerima THR pada batch ini, cukup ceklis lalu pilih Nonaktif agar total batch tetap akurat.",
        "Cek tab PPh 21 setelah THR digabungkan ke periode gaji untuk memverifikasi estimasi potongan pajak TER bulan berjalan.",
      ],
    },
    {
      id: "fin-ucc-invoice",
      title: "Penerbitan Proforma Invoice & Surat Tanda Terima Mitra",
      summary: "Menerbitkan invoice dari UCC yang telah di-ACC Mitra, memastikan urutan PPN & PPh 23, serta mencetak paket dokumen A4.",
      concept: {
        purpose: "Mengubah rekap kehadiran personel yang telah disetujui klien (UCC) menjadi dokumen penagihan resmi (Invoice) yang langsung terhubung ke Piutang (AR) di menu Keuangan.",
        terms: [
          { term: "UCC (Unit Cost Calculation)", meaning: "Berita acara perhitungan biaya per personel (upah billing, lembur, tunjangan/BPJS, Management Fee, PPN, PPh 23)." },
          { term: "DPP (Dasar Pengenaan Pajak)", meaning: "Nilai dasar yang dikalikan tarif PPN sesuai ketentuan kontrak (seluruh tagihan atau khusus Management Fee)." },
        ],
      },
      screenId: "ucc_mitra",
      screenCaption: "Pratinjau Invoice & Tanda Terima Mitra — Urutan DPP, PPN, potongan PPh 23, hingga Grand Total siap cetak A4.",
      requiresMitra: true,
      steps: [
        "Buka menu UCC & Invoice Mitra dan pilih lokasi mitra yang status UCC-nya sudah Disetujui (ACC) oleh PIC Mitra.",
        "Periksa ringkasan tagihan mulai dari Subtotal Biaya Langsung, Management Fee, DPP, PPN, Potongan PPh Pasal 23, hingga Grand Total Tagihan.",
        "Klik Terbitkan Proforma Invoice untuk mengunci nomor invoice resmi periode berjalan.",
        "Buka tab Dokumen untuk mencetak paket lengkap A4: Berita Acara UCC, Proforma Invoice, serta Surat Tanda Terima Berkas (dengan nilai Grand Total setelah PPh 23).",
      ],
      tips: [
        "Gunakan fitur Unduh Lampiran Excel pada tab Validasi UCC apabila tim AP Mitra meminta lampiran spreadsheet (.xlsx).",
      ],
    },
  ],

  mitra: [
    {
      id: "mitra-ringkasan",
      title: "Masuk Portal PIC Mitra & Ringkasan Penempatan",
      summary: "Cara masuk menggunakan akun PIC Mitra serta memantau ringkasan jumlah personel aktif dan status UCC bulan berjalan.",
      screenId: "login",
      screenCaption: "Pratinjau Halaman Masuk — Pilih tab Admin / PIC Mitra lalu masukkan username dan kata sandi PIC Mitra Anda.",
      steps: [
        "Buka halaman masuk, pilih tab Admin / PIC Mitra, lalu masukkan username dan kata sandi yang diberikan vendor.",
        "Pada tab Ringkasan Mitra, pantau total personel aktif, akumulasi hari efektif, jam kerja, jam lembur disetujui, serta status tahapan UCC.",
        "Periksa apakah seluruh kehadiran periode berjalan sudah siap untuk tahap validasi dan persetujuan.",
      ],
      tips: [
        "Akun PIC Mitra hanya menampilkan data penempatan milik perusahaan Anda saja secara terisolasi.",
      ],
    },
    {
      id: "mitra-kehadiran",
      title: "Verifikasi Kehadiran, Foto Selfie & Jarak GPS Personel",
      summary: "Memeriksa catatan absensi harian tiap personel, bukti foto Check-In/Check-Out, dan kesesuaian lokasi penempatan.",
      screenId: "absen_hp",
      screenCaption: "Pratinjau Verifikasi Kehadiran — Pastikan jam masuk, pulang, lembur, dan bukti foto GPS personel sesuai catatan site.",
      steps: [
        "Buka menu Verifikasi Kehadiran untuk melihat log kehadiran personel penempatan Anda berdasarkan tanggal atau nama.",
        "Periksa jam masuk, jam pulang, durasi kerja, menit keterlambatan, dan lembur yang tercatat.",
        "Bila diaktifkan oleh vendor, ketuk ikon bukti foto/GPS untuk memeriksa foto selfie dan jarak absen terhadap titik lokasi.",
      ],
      tips: [
        "Data NIK personel ditampilkan tersamar sebagian demi menjaga privasi data pribadi karyawan.",
      ],
    },
    {
      id: "mitra-validasi-sanggah",
      title: "Validasi UCC & Mengirim Sanggahan / Revisi",
      summary: "Memeriksa rekap man-days dan rincian biaya UCC, serta mengirim catatan sanggahan resmi jika ada ketidaksesuaian.",
      screenId: "ucc_mitra",
      screenCaption: "Pratinjau Validasi UCC & Sanggahan — Kirim catatan selisih per personel/tanggal agar segera direvisi vendor.",
      steps: [
        "Buka menu Validasi UCC untuk memeriksa rekap hari penuh, setengah hari, hari efektif, lembur, dan rincian biaya (bila ditampilkan vendor).",
        "Jika ditemukan selisih hari kerja atau lembur personel tertentu, buka menu Sanggahan.",
        "Pilih nama personel (atau Umum), tanggal terkait, tuliskan catatan koreksi yang diminta, lalu kirim.",
        "Pantau tanggapan vendor pada daftar sanggahan hingga seluruh catatan berstatus Selesai sebelum melakukan persetujuan.",
      ],
      tips: [
        "Mengirim sanggahan otomatis mengubah status UCC menjadi Perlu Revisi sehingga invoice belum dapat diterbitkan sebelum diselesaikan.",
      ],
    },
    {
      id: "mitra-acc-dokumen",
      title: "Persetujuan (ACC) UCC & Cetak Dokumen Tagihan",
      summary: "Menyetujui Berita Acara Kehadiran (UCC) untuk mengunci angka tagihan dan mencetak Berita Acara, Invoice, serta Tanda Terima.",
      screenId: "ucc_mitra",
      screenCaption: "Pratinjau Dokumen Resmi — Berita Acara UCC, Proforma Invoice, dan Surat Serah Terima siap cetak A4 PDF.",
      steps: [
        "Setelah seluruh data kehadiran dan sanggahan sesuai, tekan tombol Setujui (ACC) UCC pada menu Ringkasan atau Validasi UCC.",
        "Sistem otomatis mengunci snapshot angka periode tersebut beserta nama Anda dan waktu persetujuan.",
        "Buka menu Dokumen & Invoice untuk membuka pratinjau dan mencetak Berita Acara UCC, Proforma Invoice, serta Surat Tanda Terima Dokumen ke PDF A4.",
        "Gunakan tombol Unduh Lampiran Excel bila bagian keuangan/AP Anda membutuhkan lampiran rekap dalam format Excel (.xlsx).",
      ],
      tips: [
        "Nilai Tagihan pada Surat Tanda Terima dan Proforma Invoice sudah menampilkan Grand Total bersih setelah potongan PPh Pasal 23.",
      ],
    },
  ],

  super_admin: [
    {
      id: "adm-branding-mode",
      title: "Identitas Perusahaan, Logo & Mode Operasional",
      summary: "Mengganti logo, nama perusahaan, kop surat, status PKP/NPWP, rekening invoice, serta memilih mode Internal / Outsourcing / Hybrid.",
      concept: {
        purpose: "Menyesuaikan identitas visual dan model bisnis aplikasi agar seluruh dokumen cetak (Slip Gaji, Invoice, Berita Acara) tampil profesional atas nama perusahaan Anda.",
        terms: [
          { term: "PKP (Pengusaha Kena Pajak)", meaning: "Status perusahaan yang wajib memungut PPN (mis. 11%) dan menerbitkan Faktur Pajak pada setiap invoice." },
          { term: "Mode Bisnis (Direct / Outsourcing / Hybrid)", meaning: "Pengaturan apakah perusahaan hanya mengelola karyawan internal, khusus alih daya mitra, atau gabungan keduanya." },
        ],
      },
      screenId: "login",
      screenCaption: "Pratinjau Halaman Masuk — Logo dan profil perusahaan di Pengaturan otomatis diterapkan ke Login, Sidebar, dan seluruh cetakan PDF.",
      steps: [
        "Buka menu Pengaturan → Umum & Mode Bisnis untuk mengubah Nama Perusahaan dan mengunggah Logo Perusahaan (PNG/JPG/WebP/SVG). Logo ini otomatis dipakai juga sebagai ikon browser (favicon) dan ikon aplikasi PWA saat dipasang di HP/PC.",
        "Pilih Mode Operasional sesuai model bisnis: Perusahaan Langsung (tanpa menu Mitra/UCC), Khusus Outsourcing, atau Hybrid.",
        "Lengkapi Kop Surat (Alamat, Kota, Telepon, Email), NPWP, status PKP, dan Rekening Penerima Invoice. Kolom yang dikosongkan otomatis tidak dicetak.",
        "Di laptop/PC/tablet lanskap, Anda dapat mempersempit sidebar ke kiri lewat tombol panah bulat di tepi kanan sehingga hanya menampilkan 10 ikon menu berwarna dan logo perusahaan di bagian header.",
      ],
      tips: [
        "Jika status PKP dimatikan, baris Faktur Pajak PPN otomatis tidak muncul pada daftar kelengkapan Surat Tanda Terima.",
        "Gunakan mode Perusahaan Langsung bila perusahaan tidak memiliki layanan outsourcing agar seluruh menu dan progress mitra tersembunyi rapi.",
      ],
    },
    {
      id: "adm-lokasi-struktur",
      title: "Lokasi Geofence, Staff Internal (NIK) & Struktur & Paket Gaji",
      summary: "Menentukan titik radius GPS, tipe unit (Internal/Mitra), akun Staff Internal NIK 16 digit, serta Struktur & Paket Gaji terpadu.",
      concept: {
        purpose: "Membangun fondasi operasional SDM agar setiap lokasi memiliki aturan jam kerja, radius absen GPS, dan paket komponen upah yang terhubung ke katalog tunggal tanpa hitung manual.",
        terms: [
          { term: "Login Staff Internal (NIK 16 Digit)", meaning: "Seluruh staff internal (Admin, HR, Korlap, Keuangan) masuk menggunakan NIK 16 digit agar terhubung langsung ke profil karyawan/absensinya; khusus PIC Mitra tetap memakai username." },
          { term: "Struktur & Paket Gaji", meaning: "Tab terpadu berisi Struktur Lokasi / Mitra (template per lokasi) dan Paket Staff Internal (paket individual) yang terhubung ke master Komponen Gaji & BPJS." },
        ],
      },
      screenId: "karyawan",
      screenCaption: "Pratinjau Master Penempatan & Struktur & Paket Gaji — Satukan tarif, lembur, denda telat, tunjangan, dan BPJS dengan dukungan edit massal.",
      steps: [
        "Buka menu Pengaturan → Lokasi & Geofence untuk menambah lokasi kerja, mengatur koordinat latitude/longitude, radius meter, dan tipe unit (Internal atau Mitra).",
        "Kelola akun Staff Internal pada Pengaturan → Akun Staff & Role menggunakan NIK 16 digit sebagai ID login (tersedia juga fitur Import Excel Cepat & Lengkap).",
        "Susun katalog tunjangan/potongan di Payroll & Gaji → Komponen Gaji, lalu atur Struktur Lokasi / Mitra atau Paket Staff Internal di tab Struktur & Paket Gaji (mendukung ceklis edit massal).",
        "Hubungkan setiap karyawan ke lokasi penempatan dan struktur gaji yang sesuai di menu Data Karyawan.",
      ],
      tips: [
        "Anda tetap dapat melakukan override tarif khusus pada profil individu karyawan tanpa mengubah struktur gaji karyawan lain.",
      ],
    },
    {
      id: "adm-keuangan-dasar",
      title: "Keuangan & Akuntansi: Panduan Lengkap dari Dasar (Kas, Piutang, Beban & Laporan)",
      summary: "Memahami cara kerja modul Keuangan & Akuntansi secara menyeluruh — mulai dari pencatatan Kas/Bank, Piutang Mitra, Kewajiban BPJS/Pajak, hingga membaca Laba Rugi & Neraca.",
      concept: {
        purpose: "Modul Keuangan & Akuntansi adalah pusat pembukuan perusahaan. Fitur ini dirancang dengan istilah akuntansi profesional namun tetap mudah dipahami pemula agar pemilik usaha tahu persis berapa uang kas yang tersedia, berapa tagihan belum dibayar klien, dan apakah perusahaan untung atau rugi tiap bulan.",
        terms: [
          { term: "Kas & Bank vs Laba Rugi", meaning: "Kas & Bank adalah uang tunai nyata di rekening hari ini; Laba Rugi adalah keuntungan/kerugian berdasarkan pendapatan & beban bulan berjalan (bisa berbeda jika ada invoice yang belum dibayar klien)." },
          { term: "Piutang (AR) & Kewajiban (AP)", meaning: "Piutang adalah uang milik perusahaan yang masih di tangan klien (invoice belum lunas); Kewajiban adalah uang yang harus dibayar perusahaan (gaji, BPJS, PPN, hutang)." },
          { term: "HPP (Biaya Langsung) vs OPEX", meaning: "HPP adalah biaya langsung personel/proyek; OPEX adalah biaya operasional kantor seperti sewa, listrik, internet, dan ATK." },
          { term: "Neraca (Aset = Kewajiban + Ekuitas)", meaning: "Laporan posisi keuangan yang selalu seimbang: total harta perusahaan (kas, piutang, aset tetap) sama dengan total hutang ditambah modal/laba ditahan." },
        ],
      },
      screenId: "dashboard",
      screenCaption: "Pratinjau Menu Keuangan & Akuntansi — 5 tab terstruktur: Ringkasan, Kas & Bank, Pemasukan & Piutang, Pengeluaran & Aset, dan Laporan & Tutup Buku.",
      steps: [
        "Ringkasan: Pantau 4 angka utama (Saldo Kas & Bank, Pendapatan, Beban, Laba/Rugi Bersih) plus grafik arus keuangan dan kewajiban berjalan.",
        "Kas & Bank: Kelola akun kas/rekening bank perusahaan, catat mutasi atau Transfer Antar Rekening, dan lakukan Rekonsiliasi dengan m-banking.",
        "Pemasukan & Piutang (AR): Pantau invoice mitra yang belum lunas, cek jatuh tempo (TOP), lalu klik Catat Pembayaran saat klien mentransfer (termasuk potongan PPh 23).",
        "Pengeluaran & Aset: Setujui (ACC) pengeluaran operasional, bayarkan Kewajiban Payroll/BPJS/PPN Neto, kelola Beban Rutin bulanan, serta catat Aset Tetap (otomatis terhitung penyusutannya) & Hutang.",
        "Laporan & Tutup Buku: Baca Laba Rugi, Neraca, Arus Kas, dan Buku Besar (COA), lalu klik Tutup Buku di akhir bulan agar pembukuan aman terkunci.",
      ],
      tips: [
        "Ringkasan Keuangan & Laba Rugi juga tampil langsung di Dashboard utama sehingga Anda tidak perlu membuka banyak menu untuk memantau kondisi kas dan profit bulan ini.",
        "Jika ada transaksi pengeluaran yang dibuat oleh staff, gunakan alur Approval terlebih dahulu sebelum menandainya sebagai Dibayar.",
      ],
    },
    {
      id: "adm-koperasi-mitra-sla",
      title: "Pengaturan Koperasi Kasbon, Akun PIC Mitra & Builder UCC 5 Tahap",
      summary: "Mengatur jadwal buka-tutup, batas plafon % dan bunga flat kasbon, mengelola akun PIC Mitra, serta menyusun UCC & SLA dalam 5 tahap ringkas.",
      concept: {
        purpose: "Mengendalikan kebijakan pinjaman koperasi karyawan dan kontrak penagihan ke klien mitra agar seluruh hitungan bunga, limit, Management Fee, PPN, dan PPh 23 berjalan otomatis.",
        terms: [
          { term: "Plafon % Gaji & Bunga Flat", meaning: "Persentase batas maksimal pinjaman dari gaji karyawan dan suku bunga tetap per bulan (opsional, bisa 0%) yang otomatis dihitung dan diinformasikan ke karyawan." },
          { term: "SLA (Service Level Agreement)", meaning: "Standar layanan yang disepakati dengan klien mitra seperti kuota personel dan target minimal kehadiran (%)." },
        ],
      },
      screenId: "ucc_mitra",
      screenCaption: "Pratinjau Pengaturan UCC & SLA Mitra — Builder 5 tahap dengan Simulasi Unit Cost langsung di sebelah kanan.",
      steps: [
        "Buka menu Pengaturan → Koperasi & Bank untuk menetapkan jadwal buka–tutup kasbon, batas maksimum (% dari gaji), bunga flat (%/bulan), kelipatan nominal, biaya admin, atau override manual.",
        "Pada mode Outsourcing/Hybrid, klik Atur UCC & SLA pada masing-masing lokasi mitra lalu ikuti 5 tahap wizard: (1) Tarif & Privasi, (2) Komponen Biaya, (3) Fee & Pajak, (4) Format Dokumen, dan (5) Kontrak & SLA.",
        "Kelola akun login PIC Mitra pada Pengaturan → Akun PIC Mitra (khusus PIC Mitra menggunakan username, bukan NIK) agar tiap klien hanya melihat unit miliknya.",
      ],
      tips: [
        "Gunakan panel Simulasi Unit Cost di sebelah kanan jendela UCC Builder untuk memverifikasi urutan DPP, PPN, potongan PPh 23, hingga Grand Total sebelum disimpan.",
      ],
    },
    {
      id: "adm-payroll-thr-pwa",
      title: "Kontrol Potongan Gaji, Kalkulator THR & Aplikasi PWA Layar Penuh",
      summary: "Menyiapkan potongan filter-aware anti-dobel, menghitung THR massal dengan skema fleksibel, serta memastikan seluruh tim memasang aplikasi PWA layar penuh.",
      concept: {
        purpose: "Memastikan proses penggajian insidental/tahunan (potongan & THR) cepat dijalankan dengan sedikit klik, sekaligus menghadirkan pengalaman aplikasi yang mulus di semua ukuran layar HP, tablet, maupun PC.",
      },
      screenId: "payroll",
      screenCaption: "Pratinjau Payroll, Potongan Gaji & Kalkulator THR — Ceklis massal, pemilih bulan/tanggal modern, serta tampilan penuh bebas area notch.",
      steps: [
        "Potongan Gaji: Buka Payroll & Gaji → tab Potongan Gaji, filter Semua | Staff Internal | Mitra, lalu gunakan satu tombol Pilih Semua / Batal yang mengikuti filter aktif. Klik ikon tanda seru kuning untuk penjelasan aturan potongan.",
        "Kalkulator THR: Buka tab THR, atur Periode Pencairan (Month Picker), Tanggal Acuan Hari Raya (Date Picker), Tahun THR, dan Catatan Batch THR (tinggi & ukuran huruf seragam).",
        "Ceklis karyawan di daftar THR lalu gunakan aksi massal Edit Skema, Sama Rata, atau Nonaktif; tersedia tombol cepat Semua Custom, Semua Permenaker, dan Semua Nonaktif dengan warna sorotan aktif.",
        "Instalasi PWA & Layar Penuh: Arahkan seluruh tim menggunakan tombol Install Aplikasi (Android/PC) atau Install di iOS (Safari) agar aplikasi tampil layar penuh menyesuaikan notch / Dynamic Island / kamera punch-hole dengan ikon logo perusahaan.",
      ],
      tips: [
        "Pembaruan aplikasi menggunakan strategi network-first sehingga perubahan baru langsung tampil otomatis tanpa tertahan cache lama.",
        "Mode sidebar ringkas (ikon saja & logo saja di header) tersimpan otomatis di perangkat sehingga tetap nyaman saat berpindah halaman.",
      ],
    },
    {
      id: "adm-monitoring-audit",
      title: "Dashboard Eksekutif, Kunci Periode Payroll, Backup & Audit Log",
      summary: "Memantau analitik kehadiran, keuangan, payroll, progress mitra, mengunci periode gaji, cadangan ZIP, dan Audit Log.",
      concept: {
        purpose: "Menjaga akuntabilitas dan keamanan data perusahaan melalui kontrol kunci periode, cadangan data (Backup/Restore), serta pencatatan riwayat aktivitas pengguna (Audit Log).",
      },
      screenId: "dashboard",
      screenCaption: "Pratinjau Dashboard Eksekutif — Grafik tren harian, ringkasan keuangan, beban payroll, progress mitra, dan antrean tindakan cepat.",
      steps: [
        "Pantau Dashboard untuk melihat grafik tren kehadiran/upah harian, Ringkasan Keuangan & Laba Rugi, beban payroll per lokasi, dan blok Progress dengan Mitra (klik Lihat Selengkapnya bila lebih dari 3 item).",
        "Gunakan tombol filter Lokasi di atas Dashboard untuk cross-filter data ke satu unit tertentu (blok Progress Mitra otomatis tersembunyi bila memilih unit internal).",
        "Di akhir periode, lakukan Kunci Periode pada menu Payroll & Gaji (tersedia opsi Backup ZIP & Kunci Periode sekaligus) agar seluruh slip gaji berubah menjadi Final / Resmi dan arsip cadangan tersimpan aman.",
        "Buka menu Pengaturan → Backup & Restore untuk mengunduh paket cadangan ZIP lengkap atau memulihkan data dari file ZIP terverifikasi, serta pantau Audit Log untuk seluruh riwayat tindakan.",
      ],
      tips: [
        "Hanya Admin Perusahaan yang berwenang membuka kembali kunci periode payroll maupun menjalankan Restore manual dari file Backup ZIP.",
        "Gunakan tab Dokumen Sistem di atas untuk melihat dan mencetak Blueprint, 4 Diagram ERD, serta 8 SS Layar ke PDF multi-halaman.",
      ],
    },
  ],
};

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
    title: "Halaman Masuk Aplikasi",
    subtitle: "Layar autentikasi tunggal untuk Karyawan (NIK 16 digit) maupun staf operasional, PIC Mitra, dan Admin Perusahaan.",
    screenId: "login",
    caption: "Gambar 5. Pratinjau halaman masuk (tampilan ponsel)",
    bullets: [
      "Menampilkan logo dan nama perusahaan secara dinamis sesuai konfigurasi pada menu Pengaturan.",
      "Memisahkan tab Karyawan (validasi NIK 16 digit) dan tab Admin / PIC Mitra agar kesalahan input berkurang.",
      "Dilengkapi kartu Install Aplikasi (PWA) berlogo perusahaan untuk Android, PC, dan panduan Add to Home Screen di iOS Safari.",
      "Tampilan penuh hingga tepi atas layar (safe-area navy) agar menyatu rapi dengan notch / Dynamic Island iPhone dan punch-hole Android.",
    ],
  },
  {
    number: "3.2",
    title: "Dashboard Admin Perusahaan",
    subtitle: "Ringkasan kondisi harian seluruh unit kerja sehingga manajemen dapat bertindak cepat tanpa membuka banyak menu.",
    screenId: "dashboard",
    caption: "Gambar 6. Pratinjau dashboard operasional (tampilan desktop)",
    bullets: [
      "Ringkasan kehadiran, keterlambatan, antrean kasbon/persetujuan, Ringkasan Keuangan & Laba Rugi, beban payroll, dan progress mitra.",
      "Menggunakan 10 ikon menu berwarna di navigasi samping/bawah serta mendukung sidebar ringkas (ikon saja & logo saja di header) pada laptop/PC/tablet lanskap.",
      "Grafik batang tren kehadiran 7 hari terakhir dan daftar antrean persetujuan cepat (lembur, izin, kasbon, UCC).",
      "Tata letak layar penuh (edge-to-edge) menyesuaikan peran pengguna, mode bisnis (Internal / Outsourcing / Hybrid), dan area aman layar perangkat.",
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
      "Kamera depan mengambil foto selfie layar penuh dengan penyesuaian area aman (notch / Dynamic Island / gesture bar) beserta waktu dan koordinat lokasi.",
      "Setelah Check-In berhasil, tombol otomatis berganti menjadi Check-Out dan ringkasan jam hari ini diperbarui.",
      "Navigasi bawah ponsel memuat 5 menu inti: Beranda, Slip, Absen, Kasbon, dan Panduan (menu Profil Saya ada pada ikon profil di kanan atas).",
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
      "Mendukung impor dan ekspor daftar karyawan dalam format Excel (.xlsx) dengan format teks otomatis untuk NIK & rekening.",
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
    title: "Payroll, Struktur & Paket Gaji, Potongan & Kalkulator THR",
    subtitle: "Perhitungan gaji, tunjangan, potongan rutin/insidental, PPh 21 TER, dan THR massal yang saling terhubung hingga Slip Gaji resmi.",
    screenId: "payroll",
    caption: "Gambar 10. Pratinjau modul payroll, potongan anti-dobel, kalkulator THR, dan slip gaji resmi",
    bullets: [
      "Tab terpadu Struktur & Paket Gaji (Struktur Lokasi / Mitra & Paket Staff Internal) terhubung ke katalog Komponen Gaji dengan dukungan ceklis edit massal.",
      "Tab Potongan Gaji dilengkapi tombol info seru kuning, filter penuh Semua | Staff Internal | Mitra, tombol Pilih Semua / Batal kontekstual, dan proteksi anti-dobel BPJS.",
      "Tab THR (Kalkulator THR): pemilih bulan/tanggal modern, parameter Tahun & Catatan Batch seragam, ceklis massal Edit Skema / Sama Rata / Nonaktif, tombol cepat Semua Custom / Semua Permenaker / Semua Nonaktif, serta integrasi ke slip gaji & PPh 21 TER.",
      "Fitur Kunci Periode mengubah status slip dari Estimasi Berjalan menjadi Final / Resmi, disertai ekspor Excel (.xlsx) transfer bank dan cetak Slip Gaji PDF individual.",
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
  const businessMode = data.settings.businessMode || "hybrid";
  const outsourcingEnabled = businessMode !== "direct";
  const roleMeta = ROLE_META[role];

  // Cek apakah peran saat ini memiliki cakupan mitra aktif (untuk menyembunyikan modul UCC bila tidak ada mitra)
  const hasMitraContext = useMemo(() => {
    if (!outsourcingEnabled) return false;
    if (role === "korlap") {
      const loc = data.locations.find((l) => l.id === data.session?.lokasiId);
      return Boolean(loc && loc.active && (businessMode === "outsourcing" || (loc.unitType || "mitra") === "mitra"));
    }
    return data.locations.some(
      (l) => l.active && (businessMode === "outsourcing" || (l.unitType || "mitra") === "mitra")
    );
  }, [outsourcingEnabled, role, data.locations, data.session?.lokasiId, businessMode]);

  const baseRoleModules = useMemo(() => {
    return (ROLE_GUIDES[role] || []).filter((m) => !m.requiresMitra || hasMitraContext);
  }, [role, hasMitraContext]);

  const [activeTab, setActiveTab] = useState<"panduan" | "dokumen">("panduan");
  const effectiveTab = isCompanyAdmin ? activeTab : "panduan";

  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<string[]>(() =>
    baseRoleModules[0] ? [baseRoleModules[0].id] : []
  );

  // Reset pencarian & buka modul pertama saat berpindah peran
  useEffect(() => {
    setSearchQuery("");
    setActiveTab("panduan");
    setExpandedIds(baseRoleModules[0] ? [baseRoleModules[0].id] : []);
  }, [role, baseRoleModules]);

  const roleModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseRoleModules;
    return baseRoleModules.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        (m.concept?.purpose || "").toLowerCase().includes(q) ||
        (m.concept?.terms || []).some(
          (t) => t.term.toLowerCase().includes(q) || t.meaning.toLowerCase().includes(q)
        ) ||
        m.steps.some((s) => s.toLowerCase().includes(q)) ||
        m.tips.some((t) => t.toLowerCase().includes(q))
    );
  }, [baseRoleModules, searchQuery]);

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
              {isCompanyAdmin
                ? "Panduan Admin Perusahaan & Dokumen Sistem"
                : `Panduan Penggunaan — ${roleMeta.label}`}
            </h2>
            <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">
              {roleMeta.subtitle}
            </p>
          </div>
          {isCompanyAdmin && effectiveTab === "dokumen" && (
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-field inline-flex items-center justify-center gap-1.5 px-3.5 rounded-md bg-brand text-white text-[13px] font-medium hover:bg-brand-hover cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Cetak / Simpan PDF
            </button>
          )}
        </div>

        {isCompanyAdmin && (
          <div className="mt-4 pt-3 border-t border-slate-100">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setActiveTab("panduan")}
                className={`px-3.5 py-1.5 rounded-md text-[13px] transition cursor-pointer whitespace-nowrap ${
                  effectiveTab === "panduan"
                    ? "bg-white text-brand font-semibold shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Panduan Admin ({baseRoleModules.length} Topik)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("dokumen")}
                className={`px-3.5 py-1.5 rounded-md text-[13px] transition cursor-pointer whitespace-nowrap ${
                  effectiveTab === "dokumen"
                    ? "bg-white text-brand font-semibold shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Dokumen Sistem (Blueprint, ERD &amp; SS Layar)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: PANDUAN PENGGUNAAN KHUSUS PERAN AKTIF */}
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
                placeholder={roleMeta.searchHint}
                className="w-full pl-9 pr-3 rounded-md border border-slate-200 bg-white text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-brand"
              />
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="btn-field inline-flex items-center justify-center gap-1.5 px-3.5 rounded-md border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0 whitespace-nowrap"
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
              {roleModules.map((mod, index) => {
                const isOpen = expandedIds.includes(mod.id);
                const numLabel = String(index + 1).padStart(2, "0");
                return (
                  <div
                    key={mod.id}
                    className="bg-white border border-slate-200 rounded-lg overflow-hidden transition"
                  >
                    <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-xs font-bold text-brand tabular shrink-0">
                            {numLabel}.
                          </span>
                          <h3 className="font-semibold text-[15px] text-slate-900 leading-snug">
                            {mod.title}
                          </h3>
                        </div>
                        <p className="text-[13px] text-slate-600 leading-relaxed pl-6">
                          {mod.summary}
                        </p>
                        <div className="text-xs text-slate-400 pl-6 pt-0.5">
                          Khusus {roleMeta.label} &middot; {mod.steps.length} langkah &middot; Termasuk pratinjau layar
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
                        {mod.concept && (
                          <div className="p-3.5 sm:p-4 rounded-lg bg-sky-50/70 border border-sky-200/80 space-y-2.5">
                            <div className="flex items-start gap-2">
                              <Lightbulb className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                              <div className="space-y-1 min-w-0">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-brand">
                                  Penjelasan Dasar — Untuk Apa Bagian Ini?
                                </h4>
                                <p className="text-[13px] text-slate-700 leading-relaxed">
                                  {mod.concept.purpose}
                                </p>
                              </div>
                            </div>
                            {mod.concept.terms && mod.concept.terms.length > 0 && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-sky-200/70">
                                {mod.concept.terms.map((t, idx) => (
                                  <div
                                    key={idx}
                                    className="bg-white/90 border border-sky-100 rounded-md p-2.5 text-xs leading-relaxed"
                                  >
                                    <div className="font-semibold text-slate-900">{t.term}</div>
                                    <div className="text-slate-600 mt-0.5">{t.meaning}</div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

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
                { id: "doc-bab-5", label: "5. Operasional & Pemeliharaan" },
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
              <div className="overflow-x-auto print:overflow-visible">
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
              </div>

              <div className="pt-2 pb-4 border-b-2 border-brand">
                <div className="text-xs font-bold uppercase tracking-wider text-brand">
                  Dokumentasi Resmi Sistem
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
                  ERD dan Pratinjau Layar Aplikasi
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Sistem HRIS, Absensi GPS, Keuangan &amp; Akuntansi, Payroll, Kalkulator THR, Koperasi Kasbon, PWA &amp; Penagihan Mitra
                </p>
              </div>

              <div className="space-y-1 text-[13px]">
                <div>
                  <strong>Versi Dokumen:</strong> 2.0 (Dokumentasi Aktif)
                </div>
                <div>
                  <strong>Cakupan Isi:</strong> 4 Diagram ERD (25 entitas data), 8 Pratinjau Layar Utama, Peta Hak Akses 6 Peran (termasuk Keuangan, THR &amp; PWA), dan Ketentuan Pemeliharaan
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-bold text-slate-900">Daftar Isi</div>
                <ol className="list-decimal pl-5 space-y-0.5 text-slate-700">
                  <li>Cara membaca dokumen dan notasi ERD</li>
                  <li>ERD (Entity Relationship Diagram) dan aturan integritas database</li>
                  <li>Pratinjau / SS layar utama (8 alur inti)</li>
                  <li>Peta navigasi dan hak akses per peran</li>
                  <li>Ketentuan operasional, keamanan, dan pemeliharaan sistem</li>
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
                <h3 className="font-bold text-sm text-slate-900">1.2 Catatan Struktur &amp; Isolasi Data Perusahaan</h3>
                <p>
                  Seluruh tabel operasional (kecuali <code className="font-mono text-[11px]">plans</code> dan <code className="font-mono text-[11px]">tenants</code>) menyertakan penanda identitas perusahaan (<code className="font-mono text-[11px]">tenant_id</code>). Struktur ini menjaga agar setiap catatan karyawan, absensi, payroll, kasbon, dan dokumen penagihan selalu terisolasi rapi, akurat, serta aman untuk audit.
                </p>
              </div>
            </section>

            {/* BAB 2 */}
            <section id="doc-bab-2" className="pt-6 border-t border-slate-200 space-y-6 print-break-before print:border-t-0 print:pt-0">
              <div>
                <h2 className="text-lg font-bold text-brand">2. ERD (Entity Relationship Diagram)</h2>
                <p className="mt-1 text-slate-700">
                  Struktur data dibagi menjadi 4 kelompok utama agar mudah dibaca: (1) Profil Perusahaan &amp; Akun, (2) Lokasi, Karyawan &amp; Struktur Gaji, (3) Shift, Absensi GPS &amp; Izin, serta (4) Payroll, Koperasi Kasbon &amp; Penagihan UCC/Invoice.
                </p>
              </div>

              {/* ERD 1 */}
              <div className="space-y-2.5 print-avoid-break">
                <h3 className="font-bold text-slate-900">2.1 ERD 1: Profil Perusahaan, Akun, Peran &amp; Audit Log</h3>
                <p className="text-xs text-slate-600">
                  Mengatur profil perusahaan, logo &amp; konfigurasi operasional, akun pengguna, pembagian peran, dan jejak audit aktivitas sistem.
                </p>
                <ErdDiagram variant={1} />
                <div className="text-[11px] text-slate-500 italic text-center">Gambar 1. ERD profil perusahaan, akun &amp; audit log</div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  <li><strong>tenants.kode_perusahaan</strong> merupakan kode identitas unik perusahaan pada sistem.</li>
                  <li><strong>company_settings</strong> menyimpan logo kustom, kop surat, status PKP/NPWP, rekening invoice, mode bisnis, dan aturan Koperasi.</li>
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
                  Tabel <code className="font-mono text-[11px]">attendances</code> merupakan tabel transaksi terpadat sehingga dilengkapi indeks gabungan berbasis identitas perusahaan dan tanggal.
                </p>
                <ErdDiagram variant={3} />
                <div className="text-[11px] text-slate-500 italic text-center">Gambar 3. ERD shift, absensi GPS, koreksi &amp; izin/lembur</div>
                <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                  <li>Setiap karyawan memiliki maksimal 1 baris catatan absensi utama per tanggal kerja, termasuk foto selfie, jarak GPS, dan kalkulasi denda/lembur.</li>
                  <li>Foto selfie absensi dikelola pada penyimpanan file terpisah (object storage); database hanya menyimpan tautan referensinya agar kinerja tetap ringan.</li>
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
                        { t: "tenants", k: "kode_perusahaan", d: "Kode identitas perusahaan bersifat unik." },
                        { t: "users", k: "tenant_id + username", d: "Username unik dan tidak boleh ganda di dalam lingkungan perusahaan." },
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
                  <div><strong>Konvensi Tipe Data:</strong> Menggunakan UUID/BigInt untuk identitas baris, <code className="font-mono">BIGINT</code> rupiah (bukan float) untuk akurasi nominal uang, <code className="font-mono">DECIMAL(10,7)</code> untuk koordinat GPS, serta <code className="font-mono">TIMESTAMP WITH TIME ZONE</code> (UTC) yang dikonversi otomatis ke zona waktu operasional perusahaan (WIB/WITA/WIT).</div>
                </div>
              </div>
            </section>

            {/* BAB 3 */}
            <section id="doc-bab-3" className="pt-6 border-t border-slate-200 space-y-6 print-break-before print:border-t-0 print:pt-0">
              <div>
                <h2 className="text-lg font-bold text-brand">3. Pratinjau / SS Layar Utama</h2>
                <p className="mt-1 text-slate-700">
                  Delapan layar berikut merangkum alur lengkap dari halaman masuk, dashboard manajemen, absensi GPS ponsel, pengelolaan karyawan &amp; shift, penggajian, Koperasi kasbon, hingga verifikasi UCC dan Proforma Invoice oleh PIC Mitra.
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
                  Tabel di bawah menunjukkan cakupan menu dan kewenangan masing-masing peran pengguna di dalam perusahaan agar setiap tugas operasional berjalan tertib dan terisolasi sesuai tanggung jawabnya. Tanda &ldquo;–&rdquo; berarti menu tidak ditampilkan.
                </p>
              </div>

              <div className="overflow-x-auto print:overflow-visible border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                  <thead>
                    <tr className="bg-brand text-white">
                      <th className="py-2 px-2">Menu / Modul</th>
                      <th className="py-2 px-2">Admin Perusahaan</th>
                      <th className="py-2 px-2">Admin HR</th>
                      <th className="py-2 px-2">Korlap</th>
                      <th className="py-2 px-2">Admin Keuangan</th>
                      <th className="py-2 px-2">PIC Mitra</th>
                      <th className="py-2 px-2">Karyawan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {[
                      ["Dashboard", "Semua lokasi", "SDM & unit", "Lokasi tugas", "Keuangan & Payroll", "Ringkas site mitra", "Beranda pribadi"],
                      ["Karyawan", "Kelola semua", "Kelola semua", "Kelola lokasi", "Lihat data", "Daftar tim site", "Profil sendiri"],
                      ["Absensi & Koreksi", "Kelola & ACC", "Kelola & ACC", "Input & koreksi", "Lihat rekap", "Verifikasi UCC", "Absen GPS & riwayat"],
                      ["Shift & Jadwal", "Kelola semua", "Kelola semua", "Kelola roster", "–", "–", "Lihat & tukar shift"],
                      ["Payroll & Struktur", "Kelola & kunci", "–", "–", "Proses & ekspor", "–", "Lihat & cetak slip"],
                      ["Potongan & THR", "Kelola & kunci", "–", "–", "Proses & hitung", "–", "Lihat di slip"],
                      ["Keuangan & Akuntansi", "Kelola penuh", "–", "–", "Kelola penuh", "–", "–"],
                      ["Koperasi Kasbon", "Atur & override", "–", "–", "Proses & cairkan", "–", "Ajukan & pantau"],
                      ["UCC, SLA & Invoice", "Atur SLA & pantau", "Kelola draf UCC", "Kirim draf UCC", "Terbit Invoice", "Sanggah & ACC", "–"],
                      ["Pengaturan & Logo", "Kelola penuh", "–", "–", "–", "–", "–"],
                      ["Audit Log", "Semua aktivitas", "–", "–", "Lihat riwayat", "–", "–"],
                      ["Install PWA", "Semua perangkat", "Semua perangkat", "Semua perangkat", "Semua perangkat", "Semua perangkat", "Semua perangkat"],
                      ["Panduan & Dokumen", "Panduan + Dokumen", "Panduan peran", "Panduan peran", "Panduan peran", "Panduan peran", "Panduan karyawan"],
                    ].map((row) => (
                      <tr key={row[0]}>
                        <td className="py-2 px-2 font-semibold text-slate-900 whitespace-nowrap">{row[0]}</td>
                        <td className="py-2 px-2 text-slate-800 font-medium">{row[1]}</td>
                        <td className="py-2 px-2 text-slate-700">{row[2]}</td>
                        <td className="py-2 px-2 text-slate-700">{row[3]}</td>
                        <td className="py-2 px-2 text-slate-700">{row[4]}</td>
                        <td className="py-2 px-2 text-slate-700">{row[5]}</td>
                        <td className="py-2 px-2 text-slate-700">{row[6]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* BAB 5 */}
            <section id="doc-bab-5" className="pt-6 border-t border-slate-200 space-y-4 print-avoid-break">
              <div>
                <h2 className="text-lg font-bold text-brand">5. Ketentuan Operasional, Keamanan &amp; Pemeliharaan Sistem</h2>
                <p className="mt-1 text-slate-700">
                  Ringkasan pedoman penggunaan, pengelolaan data, dan pengamanan sistem untuk mendukung operasional harian {data.settings.companyName} secara konsisten dan siap audit.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-md border border-slate-200 space-y-1.5">
                  <div className="font-bold text-slate-900">5.1 Keamanan Akses &amp; Jejak Audit</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    <li>Setiap pengguna wajib menggunakan akun dan kata sandi masing-masing sesuai peran; dilarang berbagi akses lintas divisi.</li>
                    <li>Fitur penguncian periode payroll memastikan angka slip gaji final tidak berubah tanpa otorisasi Admin Perusahaan.</li>
                    <li>Seluruh aktivitas penting tercatat pada menu <strong>Audit Log</strong> beserta pelaku, waktu, dan rincian perubahan.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-md border border-slate-200 space-y-1.5">
                  <div className="font-bold text-slate-900">5.2 Retensi Data &amp; Pengarsipan Lampiran</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    <li>Data karyawan yang berhenti bekerja ditandai <strong>Resign / Nonaktif</strong> tanpa dihapus agar histori absensi, slip gaji, dan kasbon tetap utuh.</li>
                    <li>Foto selfie absensi dan bukti transfer pencairan kasbon dikelola dengan masa simpan sesuai kebijakan internal perusahaan (rekomendasi minimal 12 bulan).</li>
                    <li>Dokumen resmi (Slip Gaji, Surat Kasbon, Berita Acara UCC, Invoice, dan Surat Tanda Terima) dapat dicetak ke format PDF kapan saja.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-md border border-slate-200 space-y-1.5">
                  <div className="font-bold text-slate-900">5.3 Pencadangan Data &amp; Kesinambungan</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    <li>Tersedia fitur <strong>Backup Data (ZIP) &amp; Restore Manual</strong> pada menu <strong>Pengaturan → Backup &amp; Restore</strong> yang membungkus seluruh basis data aplikasi, checksum integritas, dan opsi arsip <strong>Laporan Lengkap Excel Multi-Sheet (.xlsx)</strong> berumus aktif (termasuk seluruh Invoice per Mitra).</li>
                    <li>Saat penutupan periode di menu <strong>Payroll &amp; Gaji</strong>, sistem menyediakan opsi <strong>Backup ZIP &amp; Kunci Periode</strong> agar arsip tutup buku bulanan otomatis tersimpan secara konsisten.</li>
                    <li>Proses Restore manual hanya dapat dilakukan oleh <strong>Admin Perusahaan</strong> dengan pratinjau perbandingan data, verifikasi checksum, opsi unduh backup pengaman, serta konfirmasi eksplisit.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-md border border-slate-200 space-y-1.5">
                  <div className="font-bold text-slate-900">5.4 Pengelolaan Identitas &amp; Dokumen Resmi</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    <li>Perubahan logo (yang otomatis menyinkronkan favicon &amp; ikon aplikasi PWA), kop surat, status PKP/NPWP, rekening bank invoice, dan aturan Koperasi dikelola langsung melalui menu <strong>Pengaturan</strong>.</li>
                    <li>Klausul SLA dan parameter penagihan setiap lokasi mitra diperbarui secara berkala sesuai kontrak kerja sama (PKS/PO) yang berlaku.</li>
                    <li>Setiap revisi kebijakan operasional disarankan dicatat dan disosialisasikan kepada seluruh peran terkait.</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-md border border-slate-200 space-y-1.5 md:col-span-2">
                  <div className="font-bold text-slate-900">5.5 Aplikasi PWA, Tampilan Layar Penuh &amp; Pembaruan Otomatis</div>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    <li>Aplikasi mendukung pemasangan <strong>PWA (Progressive Web App)</strong> berlogo perusahaan di Android, PC (Chrome/Edge), dan iOS (Safari Add to Home Screen) melalui tombol <strong>Install Aplikasi</strong>.</li>
                    <li>Tata letak <strong>edge-to-edge safe area</strong> otomatis menyesuaikan layar penuh pada iPhone ber-<em>notch</em> / <em>Dynamic Island</em>, Android <em>punch-hole</em>, maupun <em>gesture bar</em> bawah, lengkap dengan 10 ikon menu berwarna dan sidebar ringkas di desktop/tablet lanskap.</li>
                    <li>Service Worker menggunakan strategi <strong>network-first</strong> dengan pembersihan cache lama otomatis saat pembaruan rilis sehingga pengguna selalu melihat fitur terbaru, serta menampilkan pemberitahuan saat koneksi offline.</li>
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
                <span>Dokumen internal · {data.settings.companyName}</span>
                <span className="tabular">DOC-HRIS/2026/12-001 · Versi 2.0</span>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

# PPS Ledger — Prototipe HRIS, Payroll & Koperasi Kasbon

Prototipe web interaktif (single-file HTML) untuk **Sistem Manajemen Karyawan, Absensi, Payroll & Koperasi Kasbon** dengan standar desain *Utilitarian Ledger*.

## Fitur Utama dalam Prototipe
- **Mode Role Switcher (4 Peran RBAC):** Super Admin, Korlap / Admin HR (scoped ke lokasi `DC JNT KATAPANG`), Admin Keuangan, dan Portal Karyawan (Mobile-First).
- **Dashboard Interaktif:** Cross-filter lokasi, grafik tren kehadiran & upah harian (klik tanggal untuk inspeksi & buka absen), diagram komposisi payroll, perbandingan lokasi, serta antrean tindakan langsung.
- **Data Master Karyawan:** Pencarian, filter, side drawer detail upah & kasbon, tambah karyawan, dan simulasi import massal Excel/CSV.
- **Absensi & Koreksi:** Input batch harian, pengajuan koreksi dari HP karyawan, approval Korlap/HR, serta laporan & export CSV.
- **Koperasi Kasbon & Payroll:** Validasi jadwal & limit gaji berjalan, alur `Menunggu → Diproses → Dicairkan`, upload bukti transfer, **auto-sync** potongan `Kasbon Koperasi` ke Payroll, tombol notifikasi WhatsApp (`wa.me`), Payroll Lock, Export Excel/CSV siap-transfer per bank, dan **Slip Gaji siap cetak PDF**.
- **Pengaturan & Audit Log:** Konfigurasi jadwal buka, limit kasbon, tarif upah per lokasi, master bank, dan riwayat aktivitas permanen.

## Dokumen Pendukung
- [PRD.md](./PRD.md) — Product Requirements Document lengkap (arsitektur, ERD, RBAC, dan spesifikasi desain).

## Menjalankan Lokal / GitHub Pages
Buka langsung `index.html` di browser, atau aktifkan **Settings → Pages → Deploy from a branch (`main` / `/root`)** untuk mendapatkan URL publik `https://yppiatturmudzi72.github.io/pps-ledger-prototype/`.

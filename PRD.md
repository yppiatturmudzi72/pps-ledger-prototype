# Product Requirements Document (PRD)
## Sistem Manajemen Karyawan, Absensi, Payroll & Koperasi Kasbon

| Atribut | Detail |
|---|---|
| **Versi Dokumen** | 1.0 (Baseline MVP + Roadmap) |
| **Tanggal** | 16 Desember 2026 |
| **Model Organisasi** | 1 Perusahaan Penyalur / Outsourcing — Multi-Lokasi Penempatan Klien |
| **Target Stack** | Next.js (App Router, TypeScript), Tailwind CSS, PostgreSQL, Prisma/Drizzle ORM, PWA |
| **Arah Desain UI/UX** | *Utilitarian Ledger* (Desktop-Dense untuk Operasional, Mobile-First untuk Karyawan, Anti-AI-Slop) |
| **Referensi Sistem Lama** | Audit aplikasi eksisting di [analisis_aplikasi_pps.md](file:///home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/ebcb2161-b470-42dc-a51c-d5853d168c54/analisis_aplikasi_pps.md) |

---

## 1. Latar Belakang & Tujuan Produk

### 1.1 Masalah pada Sistem Lama (`pps.free.je`)
Hasil audit pada sistem sebelumnya mengungkap beberapa hambatan operasional dan risiko serius:
1. **Keamanan & Privasi Kritis:** Form pengajuan pinjaman terbuka ke publik tanpa login (rawan *scraping* data NIK/identitas), aksi mutasi (`Proses`, `Cairkan`, `Tolak`, `Hapus`) menggunakan metode HTTP `GET`, tombol `Logout` di modul Koperasi tidak menghapus sesi, serta belum ada pemisahan peran (RBAC) dan *audit trail*.
2. **Data Terputus (Manual & Rawan Selisih):** Pinjaman yang sudah dicairkan tidak otomatis memotong gaji di modul Potongan; daftar bank & lokasi penempatan di-*hardcode* dan tidak sinkron antarhalaman; tidak ada mekanisme penguncian periode (*Payroll Lock*).
3. **Keterbatasan Operasional:** Tidak ada Slip Gaji PDF, tidak ada import massal karyawan via Excel/CSV, tidak ada unggah bukti transfer pencairan, dan karyawan tidak bisa mengajukan koreksi absensi secara terstruktur.
4. **Kualitas UI/UX Rendah:** Tampilan antarhalaman tidak seragam, terdapat tautan rusak (404), bug tata letak (ikon mata keluar kotak, kolom aksi terpotong), serta teks debug database yang bocor ke tampilan pengguna.

### 1.2 Tujuan Produk (Versi Baru)
Membangun satu platform web terintegrasi (**HRIS + Payroll + Koperasi Kasbon**) yang:
- **Akurat secara finansial:** Perhitungan upah harian, potongan, limit kasbon (berbasis upah berjalan), hingga *Take Home Pay* terhubung otomatis dalam satu buku besar (*single source of truth*).
- **Cepat dipakai kerja harian:** Dirancang untuk kecepatan input Korlap/Admin (bulk action, keyboard navigation, filter instan) dan kemudahan Karyawan di ponsel (PWA ringan).
- **Aman & akuntabel:** RBAC 4 peran, autentikasi aman, tanpa paparan data publik, serta *Audit Log* penuh.
- **Tampilan profesional & autentik:** Desain *Utilitarian Ledger* yang bersih, tajam, dan benar-benar terasa seperti perangkat lunak operasional korporat—jauh dari estetika generik "AI Slop".

### 1.3 Metrik Keberhasilan (Success Metrics)
- **Waktu input absensi harian:** < 2 menit untuk 100 karyawan per lokasi (menggunakan *bulk-fill* + pengecualian).
- **Akurasi rekonsiliasi kasbon ↔ gaji:** 0 selisih antara total kasbon berstatus *Dicairkan* dengan total potongan kasbon di slip gaji periode berjalan.
- **Adopsi portal karyawan:** ≥ 85% pengajuan kasbon dan unduh slip gaji dilakukan mandiri oleh karyawan melalui HP dalam 2 bulan pertama.
- **Keamanan:** 0 aksi mutasi berbasis `GET`, 0 tautan 404, 100% aksi finansial tercatat di *Audit Log*.

---

## 2. Peran Pengguna & Matriks Hak Akses (RBAC)

Sistem membagi akses menjadi **4 peran terstruktur**:

| Modul / Fitur | Super Admin | Korlap / Admin HR | Admin Keuangan / Koperasi | Karyawan |
|---|:---:|:---:|:---:|:---:|
| Dashboard Ringkasan Eksekutif | Penuh (Semua Lokasi) | Lokasi Ditugaskan | Fokus Keuangan & Kasbon | Portal Pribadi |
| Data Master Karyawan (CRUD & Import) | Penuh | Lokasi Ditugaskan *(tanpa hapus permanen)* | Baca (Read-only) | Profil Pribadi *(baca + ubah password/rekening\*)* |
| Manajemen Lokasi, Tarif Upah, Bank, Jadwal | Penuh | Baca | Baca | — |
| Input Absensi Harian (Batch) | Penuh | Lokasi Ditugaskan | Baca | — |
| Pengajuan & Approval Koreksi Absensi | Approve / Tolak | Approve / Tolak *(Lokasi Ditugaskan)* | Baca | Ajukan Koreksi |
| Rekap Absen & Gaji Kotor | Penuh | Lokasi Ditugaskan | Penuh | Pribadi |
| Potongan Gaji (Massal & Koreksi) | Penuh | — | Penuh | Pribadi (di Slip) |
| Pengajuan Kasbon | Buat Manual / Monitor | — | Buat Manual / Monitor | Ajukan Mandiri |
| Proses, Cairkan (+ Bukti TF), Tolak Kasbon | Penuh | — | Penuh | Lihat Status & Bukti TF |
| Penutupan Periode (*Payroll Lock*) | Kunci & Buka Kunci | — | Kunci Periode | — |
| Cetak / Unduh Slip Gaji PDF | Semua | Lokasi Ditugaskan *(opsional)* | Semua | Pribadi |
| Export Excel Siap-Transfer Bank | Ya | — | Ya | — |
| Manajemen User & Audit Log | Penuh | — | Baca Log Keuangan | — |

> [!NOTE]
> \*Perubahan nomor rekening oleh karyawan sebaiknya melalui verifikasi/approval Admin Keuangan (atau hanya dapat diubah oleh Admin HR/Keuangan) untuk mencegah penyalahgunaan pencairan dana jika akun karyawan diambil alih pihak lain.

---

## 3. Arsitektur Informasi & Alur Kerja Inti

### 3.1 Peta Navigasi

```mermaid
flowchart LR
    Auth["Login Terpadu (Email/Username atau NIK)"]

    Auth -->|"Super Admin / HR / Keuangan"| AdminShell["Workspace Operasional (Desktop-First Sidebar)"]
    Auth -->|"Karyawan"| EmpShell["Portal Karyawan (Mobile-First Bottom Nav)"]

    AdminShell --> M1["Ringkasan (Overview)"]
    AdminShell --> M2["Karyawan (Master, Import, Akun)"]
    AdminShell --> M3["Absensi (Input Harian, Koreksi, Laporan)"]
    AdminShell --> M4["Payroll (Rekap Upah, Potongan, Lock, Slip PDF)"]
    AdminShell --> M5["Koperasi Kasbon (Antrean, Pencairan, Export Bank)"]
    AdminShell --> M6["Pengaturan (Lokasi, Tarif, Bank, Jadwal, User)"]
    AdminShell --> M7["Audit Log"]

    EmpShell --> E1["Beranda (Ringkasan Bulan Ini)"]
    EmpShell --> E2["Absensi (Kalender & Ajukan Koreksi)"]
    EmpShell --> E3["Slip Gaji (Rincian & Unduh PDF)"]
    EmpShell --> E4["Kasbon (Cek Limit, Ajukan, Riwayat & Bukti TF)"]
    EmpShell --> E5["Profil (Data Diri, Rekening, Ubah Password)"]
```

### 3.2 Siklus Hidup Kasbon & Sinkronisasi Payroll

```mermaid
stateDiagram-v2
    [*] --> Menunggu : "Karyawan ajukan (atau Admin input manual)"
    Menunggu --> Diproses : "Keuangan verifikasi & klik Proses"
    Menunggu --> Dibatalkan : "Karyawan batalkan sebelum diproses"
    Menunggu --> Ditolak : "Keuangan tolak + alasan wajib"
    Diproses --> Dicairkan : "Keuangan upload bukti TF & klik Cairkan"
    Diproses --> Ditolak : "Keuangan tolak + alasan wajib"
    Dicairkan --> Terpotong_Di_Payroll : "Otomatis masuk item potongan gaji bulan berjalan"
    Terpotong_Di_Payroll --> [*] : "Periode Payroll dikunci (Lunas)"
    Ditolak --> [*]
    Dibatalkan --> [*]
```

---

## 4. Spesifikasi Fungsional Mendalam (Fase 1 — MVP)

### 4.1 Autentikasi & Keamanan Sesi
- **Halaman Login Tunggal & Bersih:** Mendukung login menggunakan `Username / Email` (untuk Admin/Korlap/Keuangan) atau `NIK / ID Karyawan` (untuk Karyawan) dengan password terenkripsi (`Argon2id` / `bcrypt`).
- **Manajemen Password:**
  - Saat akun karyawan dibuat (manual atau via import), sistem menghasilkan password awal sementara (atau pola yang ditetapkan admin) dengan flag `wajib_ganti_password_pertama = true`.
  - Admin dapat melakukan **Reset Password** karyawan (tercatat di Audit Log).
  - Karyawan dapat mengganti password sendiri di halaman Profil.
- **Keamanan Sesi:** Cookie `HttpOnly`, `Secure`, `SameSite=Lax`; proteksi *rate limiting* pada endpoint login (maks. 5 percobaan gagal per 15 menit); tombol **Keluar** wajib menghapus sesi di server.

---

### 4.2 Modul Master Data & Pengaturan Dinamis (Upgrade dari Sistem Lama)

#### A. Pengaturan Lokasi Penempatan & Skema Tarif Upah
Menggantikan daftar lokasi & tarif yang sebelumnya di-*hardcode*:
- **Master Lokasi Klien:** Nama lokasi (misal: `DC JNT KATAPANG`, `COMBIPHAR`, dll.), kode lokasi, alamat singkat, status aktif/nonaktif, dan penugasan Korlap.
- **Skema Tarif Upah per Lokasi:**
  - Admin dapat mengatur **Tarif Dasar Harian (misal Rp 100.000 / 12 jam)** atau **Tarif per Jam (misal Rp 8.333,33/jam)** serta aturan pembulatan (misal ke ratusan terdekat atau sesuai tabel tetap 6–12 jam).
  - Mendukung aturan jam masuk standar (misal `08:00`) dan jam pulang standar (misal `20:00`) per lokasi untuk perhitungan keterlambatan.
- **Master Bank:** Daftar bank aktif yang dikelola terpusat (`BCA`, `BRI`, `BNI`, `Mandiri`, `BTN`, `SeaBank`, `Bank Jago`, `NeoBank`, dll.) sehingga dropdown pengajuan, profil karyawan, filter, dan export **selalu 100% sinkron**.
- **Pengaturan Operasional Koperasi:**
  - Tanggal buka–tutup bulanan (default: tanggal `5` s/d `25`).
  - Hari operasional (default: Senin–Jumat; Sabtu & Minggu libur) + daftar tanggal libur nasional opsional.
  - Saklar **Override Darurat** (*Buka/Tutup Manual* oleh Super Admin).
  - **Aturan Limit Kasbon:** Persentase maksimal dari *Estimasi Gaji Berjalan* bulan ini (misal default `50%` atau `70%` dari `(Gaji Kotor s/d hari ini - Potongan Tetap - Kasbon Aktif bulan ini)`), nominal minimum pengajuan (misal Rp 50.000), kelipatan pengajuan (misal Rp 50.000), batas jumlah pengajuan aktif per bulan, dan **Biaya Admin Flat** (default `Rp 0`, dapat diubah bila diperlukan).

#### B. Data Master Karyawan
- **KPI Akurat:** Menampilkan 4 angka yang konsisten secara matematis: `Total Terdaftar (= Aktif + Cuti + Nonaktif/Resign)`, `Aktif`, `Cuti`, `Nonaktif / Resign`.
- **Atribut Karyawan:** `NIK` (unik, 16 digit), `No KK` (16 digit), `Nama Lengkap`, `Tempat & Tanggal Lahir`, `Alamat`, `No HP / WA`, `Pendidikan` (`SD`, `SMP`, `SMA/SMK`, `D3`, `S1`, `S2`), `Nama Ibu Kandung`, `Tanggal Join`, `Lokasi Penempatan` (relasi ke Master Lokasi), `Bank & No Rekening` (disimpan di profil agar pengajuan kasbon otomatis terisi), `Status` (`Aktif`, `Cuti`, `Nonaktif`, `Resign`).
- **Import Massal Excel/CSV:**
  - Tersedia tombol **Unduh Template Excel**.
  - Saat file diunggah, tampilkan **Halaman Preview & Validasi** (menandai baris valid, NIK duplikat, format tanggal salah, atau nama lokasi belum terdaftar) sebelum tombol **Konfirmasi Import** dieksekusi.
- **Detail Karyawan (Side Drawer / Tab):** Klik baris karyawan membuka panel ringkas berisi Profil, Riwayat Absensi bulan berjalan, Ringkasan Upah & Potongan, dan Riwayat Kasbon tanpa meninggalkan daftar.

---

### 4.3 Modul Absensi Harian & Koreksi Absensi

#### A. Input Absensi Batch (Admin / Korlap)
- Filter berdasarkan **Tanggal** (default hari ini) dan **Lokasi Penempatan** (Korlap otomatis hanya melihat lokasi yang ditugaskan).
- **Alur Kerja Cepat (High-Speed Entry):**
  - Default hanya menampilkan karyawan berstatus `Aktif` (karyawan `Resign/Nonaktif` otomatis dikecualikan agar tidak salah input).
  - Tombol *bulk action*: **Set Semua 12 Jam**, **Set Semua Libur**, atau **Salin dari Kemarin**.
  - Daftar karyawan dengan pilihan durasi/status yang cepat dipilih (6–12 jam, Libur, Izin, Sakit, Alpa) + kolom opsional `Jam Masuk`, `Jam Pulang`, dan `Catatan` (misal alasan keterlambatan/izin).
  - Indikator perubahan belum tersimpan (*unsaved changes indicator*) dan tombol **Simpan Absensi**.
  - Jika periode bulan tersebut sudah berstatus **Terkunci (Payroll Locked)**, tampilan berubah otomatis menjadi *read-only* dengan banner informasi.

#### B. Pengajuan Koreksi Absensi (Fitur Baru)
- Di portal HP, karyawan melihat kalender/daftar absensi bulan berjalan.
- Jika ada ketidaksesuaian (misal tercatat *Alpa* padahal hadir *12 Jam*), karyawan dapat klik tanggal tersebut → **Ajukan Koreksi**, memilih status/durasi yang seharusnya, menulis alasan singkat, dan opsional melampirkan foto bukti.
- Pengajuan masuk ke tab **Antrean Koreksi Absensi** milik Korlap lokasi terkait / Super Admin dengan aksi **Setujui** (otomatis memperbarui record absensi & memperbarui perhitungan upah, tercatat di Audit Log) atau **Tolak** (wajib isi alasan penolakan).

#### C. Laporan Absensi
- Preset periode: `Hari Ini`, `Minggu Ini`, `Bulan Ini`, dan `Custom Range` + filter **Lokasi Penempatan** dan pencarian `Nama / NIK`.
- 4 Kartu KPI: `Hadir`, `Terlambat`, `Libur`, `Tidak Hadir (Izin/Sakit/Alpa)`.
- Tabel terkelompok per status (*collapsible*) + tombol **Export Excel**.

---

### 4.4 Modul Koperasi Kasbon (Terintegrasi Payroll)

#### A. Pengajuan Mandiri oleh Karyawan (Mobile-First)
1. **Pengecekan Otomatis Saat Membuka Menu Kasbon:**
   - Cek jadwal buka koperasi (tanggal 5–25, Senin–Jumat, bukan hari libur, atau status *override*). Jika tutup, tampilkan banner informatif kapan koperasi buka kembali dan nonaktifkan tombol ajukan.
   - Hitung **Limit Tersedia Saat Ini** secara real-time:
     $$\text{Gaji Berjalan} = \sum \text{Upah Harian Bulan Ini}$$
     $$\text{Limit Maksimal} = \lfloor (\text{Gaji Berjalan} \times \text{Persentase Limit}) - \text{Total Kasbon Aktif Bulan Ini} \rfloor$$
   - Tampilkan transparansi angka ke karyawan (*Gaji berjalan s/d hari ini*, *Sudah diajukan/cair bulan ini*, *Sisa limit tersedia*).
2. **Alur 2 Tahap (Form → Rincian Konfirmasi):**
   - Data diri (`NIK`, `Nama`, `Lokasi`, `Bank`, `No Rekening`, `No WA`) otomatis terisi dari profil (read-only).
   - Karyawan cukup memasukkan **Jumlah Pinjaman** (input numeric dengan auto-format Rupiah & pilihan cepat nominal) serta catatan opsional.
   - Tahap **Konfirmasi Rincian** menampilkan: *Nominal Pengajuan*, *Biaya Admin (jika ada)*, *Jumlah Diterima Bersih*, *Rekening Tujuan*, dan *Pernyataan Potong Lunas 1x di Gaji Bulan Berjalan*.
   - Setelah submit, status menjadi `Menunggu`.

#### B. Pengelolaan & Pencairan oleh Admin Keuangan
- **Filter Lengkap:** Pencarian Nama/NIK, Filter **Status**, Filter **Lokasi**, Filter **Bank** (dinamis dari Master Bank), dan Rentang Tanggal.
- **Alur Approval Aman (Semua via `POST`/`PATCH`, bukan `GET`):**
  - `Menunggu` → klik **Proses** (validasi data) atau **Tolak** (modal wajib isi alasan).
  - `Diproses` → klik **Cairkan** membuka modal pencairan: wajib konfirmasi nominal + **Upload Bukti Transfer (JPG/PNG/PDF, opsional/wajib sesuai pengaturan)** → status berubah menjadi `Dicairkan`.
  - **Otomatisasi Payroll:** Saat status berubah ke `Dicairkan`, sistem **otomatis** membuat/memperbarui catatan potongan kategori sistem `Kasbon Koperasi` pada tabel `potongan_gaji` untuk karyawan dan bulan berjalan tersebut (terhubung lewat `pinjaman_id` agar tidak bisa duplikat dan tidak bisa dihapus manual secara terpisah).
- **Notifikasi WhatsApp Cepat (`wa.me`):**
  - Setelah status diubah (`Diproses`, `Dicairkan`, atau `Ditolak`), muncul tombol **Kirim Info via WhatsApp** yang membuka `https://wa.me/62...` dengan pesan template rapi berisi nama karyawan, nominal, status, nomor rekening, dan tanggal (untuk status ditolak menyertakan alasannya).
- **Input Manual oleh Admin:** Tetap menyediakan tombol **Catat Kasbon Manual** (untuk kasus darurat karyawan tanpa HP), tetap mematuhi validasi limit (dengan opsi *override* ber-alasan yang tercatat di Audit Log).
- **Export Excel Siap-Transfer:** Tombol **Export Daftar Pencairan (Excel)** khusus baris berstatus `Diproses` (atau sesuai filter), dikelompokkan berdasarkan **Nama Bank**, lengkap dengan kolom `No Rekening`, `Nama Penerima`, `Nominal`, dan `Keterangan` untuk memudahkan transfer massal.

---

### 4.5 Modul Payroll, Potongan Gaji & Slip Gaji PDF

#### A. Manajemen Potongan Gaji
- Kategori potongan dapat dikelola dinamis (default: `Admin Bank`, `BPU / BPJS`, `Claim`, `Seragam`, plus kategori sistem otomatis `Kasbon Koperasi`).
- **2 Mode Input (Dipertahankan & Disempurnakan):**
  1. **Isi Massal:** Pilih `Bulan` + filter `Lokasi` (opsional: semua lokasi atau per lokasi tertentu) → isi nominal per jenis potongan → preview jumlah karyawan terdampak → simpan. Nilai `0` tidak membuat potongan.
  2. **Koreksi 1 Karyawan:** Cari karyawan (searchable select) → pilih bulan & jenis potongan → ubah nominal (`0` untuk menghapus) + wajib/opsional keterangan.
- **Proteksi Integritas:** Item potongan yang berasal dari `Kasbon Koperasi` bertanda *Auto-Synced* (tidak dapat diedit nominalnya secara manual agar selalu cocok dengan buku kasbon).

#### B. Rekap Payroll Bulanan & Payroll Lock
- Menampilkan tabel per karyawan untuk bulan & lokasi terpilih:
  - `Nama & NIK`, `Lokasi`, `Hari Hadir`, `Libur/Absen`, `Total Jam`, `Gaji Kotor`, `Total Potongan Non-Kasbon`, `Total Kasbon Cair`, **`Gaji Bersih (Take Home Pay)`**.
- Rumus:
  $$\text{Gaji Bersih} = \text{Gaji Kotor} - (\text{Potongan Non-Kasbon} + \text{Kasbon Dicairkan} + \text{Biaya Admin Kasbon})$$
- **Penguncian Periode (*Payroll Lock*):**
  - Setelah data diverifikasi di akhir bulan, Admin Keuangan mengklik **Kunci Periode Bulan Ini**.
  - Saat terkunci: Absensi, Potongan, dan Kasbon periode tersebut tidak dapat diubah, dan **Slip Gaji Resmi** diterbitkan ke portal karyawan. Hanya `Super Admin` yang dapat membuka kunci (*Unlock*) dengan alasan tercatat di Audit Log.
- **Export Payroll Siap-Transfer:** Export Excel berisi rekap payroll lengkap (Sheet 1: Rekap Keseluruhan, Sheet 2+: Daftar Transfer per Bank).

#### C. Slip Gaji PDF
- Dapat diunduh langsung oleh **Karyawan** (di HP) dan **Admin Keuangan** (satuan atau unduh massal per lokasi).
- **Isi Slip Gaji PDF (Desain bersih ala dokumen finansial resmi):**
  - Header perusahaan (Logo, Nama PT, Periode Gaji, Status *Draft/Final*).
  - Identitas karyawan (Nama, NIK, Lokasi Penempatan, Bank & No Rekening tersamarkan sebagian/penuh).
  - Rincian Penerimaan (Total Hari Hadir, Total Jam Kerja, Rincian per durasi/tarif, Total Gaji Kotor).
  - Rincian Potongan (per item: Admin Bank, BPU, Seragam, Claim, Kasbon Koperasi + daftar tanggal kasbon).
  - Kotak ringkasan **Gaji Bersih Diterima (Take Home Pay)** dalam angka tabular & terbilang.
  - Footer timestamp cetak & ID dokumen unik.

---

### 4.6 Modul Audit Log
Mencatat secara otomatis (tidak dapat diubah/dihapus) seluruh aktivitas penting:
- Login gagal berulang, Reset Password, Perubahan Role.
- CRUD Karyawan & Import Massal.
- Penyimpanan/perubahan Absensi Harian & Approval Koreksi Absensi.
- Input/koreksi Potongan Gaji.
- Transisi status Kasbon (`Proses`, `Cairkan`, `Tolak`, `Override Limit`).
- Kunci / Buka Kunci Periode Payroll.
- **Format Log:** `Waktu (WIB)`, `Aktor (Nama & Role)`, `Modul`, `Aksi`, `Target Entitas`, `Ringkasan Perubahan (Before → After)`, `Alasan (jika ada)`.

---

## 5. Sistem Desain UI/UX — *Utilitarian Ledger* (Standar Anti-AI-Slop)

Bagian ini menjadi **kontrak desain wajib** agar hasil implementasi terlihat seperti produk perangkat lunak operasional buatan tim desain profesional, bukan keluaran generik AI.

### 5.1 Larangan Keras (Anti-AI-Slop Guardrails)

| Elemen "AI Slop" yang DILARANG | Pengganti Wajib (*Utilitarian Ledger*) |
|---|---|
| Background gradient ungu/biru/neon (`#667eea → #764ba2`) | Latar datar solid: Canvas `#F7F8FA`, Surface kartu `#FFFFFF` |
| Glassmorphism (`backdrop-blur`), glow effect, shadow tebal (`shadow-xl`) | Border hairline tegas `1px solid #E2E8F0` dengan elevasi datar (shadow halus hanya pada dropdown/modal) |
| Emoji di label tombol/navigasi/header (`🏦`, `💾`, `🚀`, `📋`) | Ikon vektor stroke 1.5px yang seragam (**Lucide Icons** ukuran `16px` / `18px`), konsisten di seluruh aplikasi |
| KPI Card berukuran raksasa dengan ikon bulat warna-warni & dekorasi tak berguna | Strip metrik ringkas dengan label kecil uppercase muted, angka besar `tabular-nums`, dan selisih/konteks konkret |
| Sudut terlalu bulat (`rounded-2xl` / `rounded-3xl`) pada tabel & form admin | Radius terukur dan tajam: `6px` (`rounded-md`) untuk tombol/input, `8px` (`rounded-lg`) untuk panel/kartu |
| Teks marketing / filler di dalam dashboard (*"Welcome back, let's boost productivity!"*) | Langsung ke konteks operasional (*"Ringkasan Periode Desember 2026 • 8 Lokasi Aktif"*) |
| Angka uang tidak sejajar di tabel | Wajib `font-variant-numeric: tabular-nums` + rata kanan (*right-aligned*) untuk semua kolom nominal & jam |
| Tombol aksi tabel meluber/terpotong di layar 1280px | Maksimal 1 aksi primer + menu `•••` (dropdown aksi sekunder) per baris, dengan tabel responsif terstruktur |

### 5.2 Token Desain Inti
- **Palet Warna:**
  - **Brand Primary (Deep Corporate Navy):** `#0F2D52` (hover `#163D6E`) — hanya untuk tombol aksi utama, item navigasi aktif, dan aksen kunci.
  - **Neutral Surfaces:** Canvas `#F7F8FA`, Card/Table `#FFFFFF`, Subtle Header/Hover `#F1F5F9`, Border `#E2E8F0`.
  - **Tipografi:** Primary Text `#0F172A`, Secondary `#475569`, Muted `#64748B`.
  - **Semantik Status (Tinted Pill + 1px Border, bukan blok warna neon):**
    - *Aktif / Hadir / Dicairkan:* Teks `#166534`, BG `#F0FDF4`, Border `#BBF7D0`.
    - *Menunggu / Diproses / Cuti:* Teks `#92400E`, BG `#FFFBEB`, Border `#FDE68A` (atau Biru `#1E40AF` / `#EFF6FF` untuk *Diproses*).
    - *Ditolak / Alpa / Nonaktif / Error:* Teks `#991B1B`, BG `#FEF2F2`, Border `#FECACA`.
- **Tipografi:**
  - UI & Headings: **`Inter`** atau **`Plus Jakarta Sans`** (bobot 400, 500, 600).
  - Angka & Kode (NIK, Nominal Rp, No Rekening, Jam): **`JetBrains Mono`** atau `Inter` dengan `tabular-nums` aktif.
- **Kepadatan & Responsivitas:**
  - **Workspace Admin/Korlap/Keuangan (Desktop-First):** Sidebar kiri ramping (`240px`, collapsible) dengan navigasi teks + ikon bersih, top bar kontekstual (breadcrumb + pemilih periode aktif + menu user), tinggi baris tabel padat (`40px–44px`) agar muat banyak data tanpa scroll berlebihan.
  - **Portal Karyawan (Mobile-First, PWA):** Layout satu kolom maksimal `480px` (rapi di HP & desktop), navigasi bawah (*Bottom Tab Bar*: Beranda, Absen, Slip, Kasbon, Profil), target sentuh tombol minimal `44px`, tanpa tabel lebar yang harus digeser ke samping.

---

## 6. Model Data (Entity-Relationship Diagram)

```mermaid
erDiagram
    USERS ||--o{ AUDIT_LOGS : "mencatat"
    USERS ||--o{ USER_LOKASI_SCOPE : "ditugaskan"
    LOKASI_KERJA ||--o{ USER_LOKASI_SCOPE : "dicakup"
    LOKASI_KERJA ||--o{ TARIF_UPAH : "memiliki"
    LOKASI_KERJA ||--o{ KARYAWAN : "menempatkan"
    MASTER_BANK ||--o{ KARYAWAN : "rekening"
    KARYAWAN ||--o{ ABSENSI : "tercatat"
    KARYAWAN ||--o{ KOREKSI_ABSENSI : "mengajukan"
    ABSENSI ||--o{ KOREKSI_ABSENSI : "dikoreksi"
    KARYAWAN ||--o{ PINJAMAN_KASBON : "mengajukan"
    KARYAWAN ||--o{ POTONGAN_GAJI : "dikenakan"
    PINJAMAN_KASBON ||--o| POTONGAN_GAJI : "auto_sync"
    PERIODE_PAYROLL ||--o{ SLIP_GAJI : "menerbitkan"
    KARYAWAN ||--o{ SLIP_GAJI : "menerima"

    LOKASI_KERJA {
        uuid id PK
        string kode UK
        string nama
        time jam_masuk_standar
        time jam_pulang_standar
        boolean is_active
    }

    TARIF_UPAH {
        uuid id PK
        uuid lokasi_id FK
        int durasi_jam
        int nominal_upah
    }

    KARYAWAN {
        uuid id PK
        uuid user_id FK
        string nik UK
        string no_kk
        string nama_lengkap
        string tempat_lahir
        date tanggal_lahir
        text alamat
        string no_hp
        string pendidikan
        string ibu_kandung
        date tanggal_join
        uuid lokasi_id FK
        uuid bank_id FK
        string no_rekening
        string status
    }

    ABSENSI {
        uuid id PK
        uuid karyawan_id FK
        uuid lokasi_id FK
        date tanggal
        string status
        int durasi_jam
        int nominal_upah
        time jam_masuk
        time jam_pulang
        text catatan
    }

    PINJAMAN_KASBON {
        uuid id PK
        string kode_pengajuan UK
        uuid karyawan_id FK
        string periode_bulan
        int nominal_pengajuan
        int biaya_admin
        int nominal_diterima
        int limit_saat_pengajuan
        string bank_snapshot
        string rekening_snapshot
        string status
        string bukti_transfer_url
        text alasan_tolak
        timestamp dicairkan_at
    }

    POTONGAN_GAJI {
        uuid id PK
        uuid karyawan_id FK
        string periode_bulan
        string jenis_potongan
        int nominal
        boolean is_system_kasbon
        uuid pinjaman_id FK
        text keterangan
    }

    PERIODE_PAYROLL {
        uuid id PK
        string periode_bulan UK
        string status_lock
        uuid locked_by FK
        timestamp locked_at
    }
```

> [!IMPORTANT]
> Gunakan tipe integer (`BIGINT`/`INT`) untuk seluruh nominal Rupiah (hindari `FLOAT`) serta simpan **snapshot** `nominal_upah` pada tabel `ABSENSI` dan `bank_snapshot`/`rekening_snapshot` pada tabel `PINJAMAN_KASBON`, agar perubahan tarif upah atau ganti rekening di masa depan tidak merusak data historis bulan-bulan sebelumnya.

---

## 7. Arsitektur Teknis & Persyaratan Non-Fungsional

### 7.1 Stack yang Direkomendasikan
- **Framework Fullstack:** Next.js (App Router, TypeScript strict).
- **UI & Styling:** Tailwind CSS + Radix UI / shadcn/ui (dikonfigurasi ketat dengan token *Utilitarian Ledger*) + Lucide Icons + TanStack Table (untuk tabel admin yang cepat & terstruktur).
- **Database & ORM:** PostgreSQL + Prisma atau Drizzle ORM (dengan transaksi database ACID untuk pencairan kasbon ↔ potongan gaji & payroll lock).
- **Validasi:** Zod (validasi skema terpadu di client & server).
- **PDF & Excel:** `@react-pdf/renderer` (Slip Gaji PDF ringan & konsisten) + `exceljs` (Import karyawan & Export Excel multi-sheet siap transfer bank).
- **Storage Bukti Transfer:** S3-compatible storage (Cloudflare R2 / MinIO / GCS) dengan signed URL privat (bukti transfer tidak boleh diakses publik tanpa autentikasi).
- **PWA:** `manifest.json` + ikon aplikasi agar karyawan dapat *Add to Home Screen* di Android/iOS.

### 7.2 Persyaratan Non-Fungsional
- **Integritas Transaksi:** Operasi *Cairkan Kasbon* (ubah status + simpan bukti TF + insert potongan otomatis + catat audit log) wajib berjalan dalam **1 transaksi database atomik**.
- **Performa:** Halaman tabel karyawan & absensi batch hingga 500 karyawan harus termuat < 1 detik; query memakai indeks komposit pada `(periode_bulan, karyawan_id)` dan `(tanggal, lokasi_id)`.
- **Backup & Recovery:** Automated daily database backup (retensi min. 30 hari) karena aplikasi menyimpan data finansial dan payroll.
- **Lokalisasi:** Bahasa Indonesia penuh, format mata uang `Rp 1.250.000`, format tanggal `16 Des 2026`, zona waktu konsisten **WIB (`Asia/Jakarta`)** di seluruh server & validasi jadwal koperasi.

---

## 8. Pentahapan Pengembangan (Roadmap)

### Fase 1 — MVP (Siap Operasional Penuh)
1. **Fondasi:** Auth 4 Role (RBAC), Design System *Utilitarian Ledger*, Master Lokasi, Tarif Upah, Master Bank, Pengaturan Jadwal & Limit Koperasi.
2. **Master Karyawan:** CRUD Karyawan, Import Excel dengan preview validasi, reset password, profil karyawan.
3. **Absensi & Koreksi:** Input Batch Harian per lokasi, Pengajuan & Approval Koreksi Absensi, Laporan Absensi + Export Excel.
4. **Koperasi Kasbon:** Portal Pengajuan Mandiri Karyawan (validasi jadwal & limit earned-wage), Workflow Proses → Cairkan (+ upload bukti TF) / Tolak, Auto-sync ke Potongan Gaji, Tombol WA cepat (`wa.me`), Export Excel Siap-Transfer Bank.
5. **Payroll & Audit:** Potongan Massal & Koreksi Individu, Rekap Payroll & *Payroll Lock*, Cetak/Unduh Slip Gaji PDF, Audit Log lengkap.

### Fase 2 — Peningkatan Lanjutan (Post-MVP)
- Integrasi **WhatsApp Gateway Otomatis** (Fonnte/Wablas/Official API) untuk notifikasi background tanpa klik manual.
- Opsi **Pinjaman Reguler Bertenor (Cicilan 2–6 Bulan)** berdampingan dengan Kasbon 1x potong.
- **Absensi Mandiri GPS/Selfie** opsional untuk lokasi klien tertentu yang tidak memiliki Korlap tetap.
- **Dashboard Analitik Tren:** Grafik rasio kehadiran per lokasi klien, tren pencairan kasbon bulanan, dan tingkat *turnover* karyawan.

---

## 9. Daftar Periksa Penerimaan Kunci (Acceptance Criteria Ringkas)

- [ ] Tidak ada halaman/endpoint pengajuan kasbon yang dapat diakses tanpa login; tidak ada aksi mutasi yang memakai HTTP `GET`.
- [ ] Perubahan jadwal buka koperasi (tanggal & hari) di menu Pengaturan langsung memengaruhi ketersediaan form kasbon karyawan secara real-time (berdasarkan waktu WIB).
- [ ] Karyawan tidak dapat mengajukan kasbon melebihi sisa limit berjalan bulan ini; saat kasbon berstatus `Dicairkan`, potongan `Kasbon Koperasi` otomatis muncul di payroll bulan berjalan dalam 1 transaksi atomik.
- [ ] Korlap hanya dapat melihat dan menginput absensi untuk karyawan di lokasi penempatan yang ditugaskan kepadanya.
- [ ] Periode yang sudah di-*Payroll Lock* menolak seluruh perubahan absensi, potongan, maupun pencairan kasbon untuk bulan tersebut.
- [ ] Slip Gaji PDF menampilkan angka yang 100% identik dengan Rekap Payroll, dan seluruh angka nominal tampil sejajar (`tabular-nums`) tanpa overflow di layar desktop 1280px maupun mobile 360px.

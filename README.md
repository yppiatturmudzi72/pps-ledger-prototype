# PPS Ledger — Aplikasi HRIS, Absensi, Payroll & Koperasi Kasbon

Aplikasi web modern berbasis **Next.js (App Router + TypeScript + Tailwind CSS)** untuk **PT. Putra Perdana Selaras** dengan desain *Utilitarian Ledger* (desktop sidebar + mobile *fixed bottom navigation*).

Saat ini menggunakan data *dummy* terstruktur (`src/lib/store.tsx` + `localStorage`) agar seluruh alur dapat langsung diuji klien, dengan arsitektur siap disambungkan ke **PostgreSQL + Prisma** pada tahap produksi.

## Live Demo (GitHub Pages)
https://yppiatturmudzi72.github.io/pps-ledger-prototype/

## Akun Pengujian (Dimulai dari Halaman Login)
| Peran | Username / NIK | Password | Hak Akses |
|---|---|---|---|
| **Super Admin** | `admin` | `54321` | Penuh (8 lokasi, Payroll Lock/Unlock, Pengaturan, Audit Log) |
| **Korlap / Admin HR** | `korlap` | `12345` | Karyawan, Absensi Batch, & Koreksi lokasi `DC JNT KATAPANG` |
| **Admin Keuangan** | `keuangan` | `12345` | Proses/Cairkan Kasbon, Potongan Gaji, Payroll, Slip PDF |
| **Karyawan** | `3204011205960001` | `12345` | Cek Absensi & Koreksi, Slip Gaji PDF, Ajukan Kasbon 2-Tahap |

## Menjalankan Lokal
```bash
npm install
npm run dev
```

## Build untuk GitHub Pages (`/docs`)
```bash
npm run build:pages
```

## Dokumen PRD
Lihat [PRD.md](./PRD.md) untuk spesifikasi produk, ERD, RBAC, dan standar desain lengkap.

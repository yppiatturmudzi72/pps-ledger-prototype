# Panduan Setup 1 Kali: Auto-Deploy GitHub → Rumah Hosting (Tanpa Buka cPanel Lagi)

Dengan file `.github/workflows/deploy-hosting.yml`, setiap kali Anda sinkron/push perubahan kode ke GitHub, **GitHub Actions otomatis melakukan build dan mengirim file website terbaru langsung ke Rumah Hosting** — tanpa perlu zip, download, atau buka File Manager cPanel lagi.

> **Keamanan Data Terjamin:**  
> Workflow otomatis **melewati (tidak menimpa/menghapus)** file `api/config.php` dan folder `api/uploads/` di server Anda, serta **tidak menyentuh database MySQL**. Jadi kredensial database, data karyawan, dan seluruh foto absensi/KTP/CV tetap 100% aman.

---

## Langkah 1 — Buat 1 Akun FTP Khusus di cPanel Rumah Hosting
1. Masuk ke **cPanel Rumah Hosting** → buka menu **FTP Accounts** (di bagian *Files*).
2. Isi form *Add FTP Account*:
   - **Log In**: misalnya `deploy` (nanti username lengkapnya jadi `deploy@domain-anda.com`).
   - **Password**: buat password acak yang kuat (simpan sementara untuk Langkah 2).
   - **Directory**: arahkan langsung ke **`public_html`** (atau folder subdomain aplikasi Anda, misalnya `public_html/hris`).
   - **Quota**: pilih *Unlimited*.
3. Klik **Create FTP Account**.
4. Catat 3 informasi berikut (bisa dilihat juga di tombol *Configure FTP Client*):
   - **FTP Server / Host**: biasanya `ftp.domain-anda.com` (atau hostname/IP server cPanel Anda).
   - **FTP Username**: misalnya `deploy@domain-anda.com`.
   - **FTP Password**: password yang baru Anda buat.

---

## Langkah 2 — Masukkan Kredensial ke GitHub Secrets (1 Kali Saja)
1. Buka repository proyek Anda di **GitHub**.
2. Klik tab **Settings** → di menu kiri pilih **Secrets and variables** → klik **Actions**.
3. Klik **New repository secret** lalu tambahkan **3 secret wajib** berikut:

| Name (Persis huruf besar) | Value (Contoh) |
|---|---|
| `FTP_SERVER` | `ftp.domain-anda.com` *(atau IP/hostname server cPanel)* |
| `FTP_USERNAME` | `deploy@domain-anda.com` |
| `FTP_PASSWORD` | `password-ftp-anda` |

### Secret Opsional (hanya jika diperlukan):
- `FTP_SERVER_DIR` → defaultnya `/` (sudah benar jika akun FTP diarahkan langsung ke `public_html`). Jika akun FTP Anda diarahkan ke root home cPanel, isi `/public_html/`.
- `FTP_PROTOCOL` → defaultnya `ftps` (terenkripsi TLS). Jika server Rumah Hosting Anda memunculkan error sertifikat TLS saat deploy pertama, tambahkan secret `FTP_PROTOCOL` dengan isi `ftp`.
- `FTP_PORT` → defaultnya `21`.

---

## Langkah 3 — Uji & Pakai Otomatis Seterusnya
1. Hubungkan / push perubahan proyek ke branch `main` di GitHub (atau buka tab **Actions** di GitHub → pilih workflow **Deploy Website ke Rumah Hosting (FTP)** → klik **Run workflow**).
2. Tunggu sekitar 1–2 menit hingga muncul centang hijau ✅.
3. Buka website Anda di browser lalu *hard refresh* (`Ctrl + Shift + R`) — fitur terbaru langsung aktif!

Mulai saat ini, setiap ada perubahan fitur di aplikasi, cukup **push/sinkron ke GitHub** saja dan website di Rumah Hosting otomatis terupdate sendiri.

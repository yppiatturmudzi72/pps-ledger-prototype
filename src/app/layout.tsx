import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "PPS Ledger — HRIS, Absensi, Payroll & Koperasi Kasbon",
  description: "Sistem Manajemen Karyawan, Absensi, Payroll, dan Koperasi Kasbon PT. Putra Perdana Selaras.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0F2D52",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}

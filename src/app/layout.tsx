import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "Sistem HRIS, Absensi, Payroll & Koperasi",
  description: "Sistem Manajemen Karyawan, Absensi, Payroll, dan Koperasi Kasbon.",
  openGraph: {
    title: "Sistem HRIS, Absensi, Payroll & Koperasi",
    description: "Sistem Manajemen Karyawan, Absensi, Payroll, dan Koperasi Kasbon.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0F2D52",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}

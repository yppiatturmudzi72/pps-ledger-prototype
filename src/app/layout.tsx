import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/store";
import { PWAManager } from "@/components/PWAManager";

const basePath = process.env.GITHUB_PAGES === "true" ? "/pps-ledger-prototype" : "";

export const metadata: Metadata = {
  title: "Sistem HRIS, Absensi, Payroll & Koperasi",
  description: "Sistem Manajemen Karyawan, Absensi, Payroll, dan Koperasi Kasbon.",
  applicationName: "HRIS AGLP",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HRIS AGLP",
  },
  icons: {
    icon: [
      { url: `${basePath}/favicon-32x32.png`, sizes: "32x32", type: "image/png" },
      { url: `${basePath}/pwa-192x192.png`, sizes: "192x192", type: "image/png" },
      { url: `${basePath}/pwa-512x512.png`, sizes: "512x512", type: "image/png" },
    ],
    shortcut: `${basePath}/favicon-32x32.png`,
    apple: [{ url: `${basePath}/apple-touch-icon.png`, sizes: "180x180", type: "image/png" }],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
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
  const swHealScript = `(function(){try{if(!('caches' in window))return;var V=['hris-aglp-pwa-v4','hris-aglp-runtime-v4'];caches.keys().then(function(keys){var stale=keys.filter(function(k){return k.indexOf('hris-aglp-')===0&&V.indexOf(k)===-1;});if(!stale.length)return;Promise.all(stale.map(function(k){return caches.delete(k);})).then(function(){if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(regs){Promise.all(regs.map(function(r){return r.unregister();})).then(function(){if(!sessionStorage.getItem('hris_sw_healed_v4')){sessionStorage.setItem('hris_sw_healed_v4','1');location.reload();}});});}else if(!sessionStorage.getItem('hris_sw_healed_v4')){sessionStorage.setItem('hris_sw_healed_v4','1');location.reload();}});});}catch(e){}})();`;
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: swHealScript }} />
      </head>
      <body suppressHydrationWarning>
        <AppProvider>
          {children}
          <PWAManager />
        </AppProvider>
      </body>
    </html>
  );
}

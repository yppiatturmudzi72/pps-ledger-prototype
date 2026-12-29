import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const basePath = process.env.GITHUB_PAGES === "true" ? "/pps-ledger-prototype" : "";
const rootUrl = basePath ? `${basePath}/` : "/";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: rootUrl,
    name: "Sistem HRIS, Absensi, Payroll & Koperasi",
    short_name: "HRIS AGLP",
    description: "Sistem Manajemen Karyawan, Absensi, Payroll, dan Koperasi Kasbon.",
    start_url: rootUrl,
    scope: rootUrl,
    display: "standalone",
    background_color: "#F7F8FA",
    theme_color: "#0F2D52",
    lang: "id",
    icons: [
      {
        src: `${basePath}/pwa-192x192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${basePath}/pwa-512x512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${basePath}/pwa-maskable-512x512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const isPages = process.env.GITHUB_PAGES === "true";

export default function nextConfig(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
    output: "export",
    trailingSlash: true,
    basePath: isPages ? "/pps-ledger-prototype" : "",
    assetPrefix: isPages ? "/pps-ledger-prototype/" : undefined,
    images: {
      unoptimized: true,
    },
    env: {
      NEXT_PUBLIC_BASE_PATH: isPages ? "/pps-ledger-prototype" : "",
    },
    experimental: {
      optimizePackageImports: ["lucide-react"],
      webpackMemoryOptimizations: true,
    },
  };
}

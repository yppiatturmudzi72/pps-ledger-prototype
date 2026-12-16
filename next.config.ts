import type { NextConfig } from "next";

const isPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: isPages ? "/pps-ledger-prototype" : "",
  assetPrefix: isPages ? "/pps-ledger-prototype/" : undefined,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

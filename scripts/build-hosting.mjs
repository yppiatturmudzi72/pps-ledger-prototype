import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const outDir = path.join(rootDir, "out");
const packageDir = path.join(rootDir, "hosting-package");
const websiteDir = path.join(packageDir, "website");
const dbFile = path.join(packageDir, "database", "schema_hris_mysql.sql");

// File dan folder hosting yang dipertahankan saat menyalin ulang bundle static export
const PRESERVE_ENTRIES = new Set(["api", ".htaccess", "hosting-config.js"]);

function assertExists(targetPath, label) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`${label} tidak ditemukan di ${targetPath}. Jalankan "npm run build" terlebih dahulu.`);
  }
}

function cleanOldWebsiteAssets() {
  fs.mkdirSync(websiteDir, { recursive: true });
  for (const entry of fs.readdirSync(websiteDir)) {
    if (PRESERVE_ENTRIES.has(entry)) continue;
    fs.rmSync(path.join(websiteDir, entry), { recursive: true, force: true });
  }
}

function copyDirectory(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function injectHostingConfigIntoHtml(htmlPath) {
  if (!fs.existsSync(htmlPath)) return;
  const scriptTag = '<script src="./hosting-config.js"></script>';
  let html = fs.readFileSync(htmlPath, "utf8");
  if (html.includes("hosting-config.js")) return;

  if (html.includes("</head>")) {
    html = html.replace("</head>", `${scriptTag}</head>`);
  } else {
    html = `${scriptTag}\n${html}`;
  }
  fs.writeFileSync(htmlPath, html, "utf8");
}

function main() {
  assertExists(path.join(outDir, "index.html"), "Hasil build static Next.js (out/index.html)");
  assertExists(dbFile, "File database MySQL (hosting-package/database/schema_hris_mysql.sql)");

  cleanOldWebsiteAssets();
  copyDirectory(outDir, websiteDir);
  injectHostingConfigIntoHtml(path.join(websiteDir, "index.html"));

  console.log("Paket hosting berhasil diperbarui tanpa mengubah infrastruktur utama:");
  console.log(`  1. Folder Website  : ${path.relative(rootDir, websiteDir)}/`);
  console.log(`  2. Folder Database : ${path.relative(rootDir, path.dirname(dbFile))}/schema_hris_mysql.sql`);
}

main();

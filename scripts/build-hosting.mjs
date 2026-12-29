import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import JSZip from "jszip";

const rootDir = process.cwd();
const outDir = path.join(rootDir, "out");
const packageDir = path.join(rootDir, "hosting-package");
const websiteDir = path.join(packageDir, "website");
const dbFile = path.join(packageDir, "database", "schema_hris_mysql.sql");
const tarGzPath = path.join(packageDir, "website-siap-upload-cpanel.tar.gz");
const zipPath = path.join(packageDir, "website-siap-upload-cpanel.zip");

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

/**
 * Hapus semua folder kosong (misalnya folder sisa build Next.js `_next/<buildId>/`)
 * agar ekstraktor File Manager cPanel / Rumah Hosting tidak error atau gagal ekstrak.
 */
function pruneEmptyDirectories(dir, isRoot = false) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      pruneEmptyDirectories(path.join(dir, entry.name), false);
    }
  }
  if (!isRoot && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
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

function collectFilesRecursively(baseDir, currentDir = baseDir, acc = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursively(baseDir, fullPath, acc);
    } else if (entry.isFile()) {
      // Pastikan pemisah path selalu `/` (standar Linux cPanel, bukan `\` Windows)
      const relPath = path.relative(baseDir, fullPath).split(path.sep).join("/");
      acc.push({ fullPath, relPath });
    }
  }
  return acc;
}

async function createCleanCpanelZip() {
  const zip = new JSZip();
  const files = collectFilesRecursively(websiteDir);
  for (const f of files) {
    // Jangan ikutkan config.php lokal jika pernah dibuat saat pengujian
    if (f.relPath === "api/config.php") continue;
    const data = fs.readFileSync(f.fullPath);
    zip.file(f.relPath, data, {
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
      unixPermissions: "644",
    });
  }
  const buf = await zip.generateAsync({
    type: "nodebuffer",
    platform: "UNIX",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  fs.writeFileSync(zipPath, buf);
}

function createCleanCpanelTarGz() {
  try {
    if (fs.existsSync(tarGzPath)) fs.unlinkSync(tarGzPath);
    const entries = fs
      .readdirSync(websiteDir)
      .filter((name) => name !== ".DS_Store");
    execFileSync("tar", ["-czf", tarGzPath, "-C", websiteDir, "--exclude=api/config.php", ...entries], {
      stdio: "pipe",
    });
  } catch (err) {
    console.warn("Peringatan: gagal membuat arsip .tar.gz:", err instanceof Error ? err.message : String(err));
  }
}

async function main() {
  assertExists(path.join(outDir, "index.html"), "Hasil build static Next.js (out/index.html)");
  assertExists(dbFile, "File database MySQL (hosting-package/database/schema_hris_mysql.sql)");

  cleanOldWebsiteAssets();
  copyDirectory(outDir, websiteDir);
  injectHostingConfigIntoHtml(path.join(websiteDir, "index.html"));
  pruneEmptyDirectories(websiteDir, true);

  await createCleanCpanelZip();
  createCleanCpanelTarGz();

  const zipKb = Math.round(fs.statSync(zipPath).size / 1024);
  const tarKb = fs.existsSync(tarGzPath) ? Math.round(fs.statSync(tarGzPath).size / 1024) : 0;

  console.log("Paket hosting cPanel berhasil diperbarui tanpa mengubah infrastruktur utama:");
  console.log(`  1. Folder Website (bersih) : ${path.relative(rootDir, websiteDir)}/`);
  console.log(`  2. Arsip cPanel (.tar.gz)  : ${path.relative(rootDir, tarGzPath)} (${tarKb} KB) [Rekomendasi Rumah Hosting]`);
  console.log(`  3. Arsip cPanel (.zip)     : ${path.relative(rootDir, zipPath)} (${zipKb} KB)`);
  console.log(`  4. File Database MySQL     : ${path.relative(rootDir, dbFile)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

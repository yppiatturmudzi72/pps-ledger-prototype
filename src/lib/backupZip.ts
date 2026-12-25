import type { AppDataState } from "./types";
import { CURRENT_PERIOD, TODAY_DATE } from "./seed";
import { triggerBlobDownload } from "./excel";
import { buildFullReportWorkbookBuffer } from "./fullReportExcel";

export const BACKUP_FORMAT_ID = "HRIS_BACKUP_ZIP";
export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupCounts {
  employees: number;
  locations: number;
  attendance: number;
  loans: number;
  deductions: number;
  leaveRequests: number;
  corrections: number;
  uccRecords: number;
  financeTransactions?: number;
  invoicePayments?: number;
  auditLogs: number;
}

export interface BackupMetadata {
  format: string;
  schemaVersion: number;
  exportedAt: string;
  exportedBy: string;
  companyName: string;
  period: string;
  checksum: string;
  includesExcelReport: boolean;
  excelReportFilename?: string;
  counts: BackupCounts;
}

export interface BackupInspectResult {
  ok: boolean;
  error?: string;
  warning?: string;
  meta?: BackupMetadata;
  state?: AppDataState;
  checksumValid?: boolean;
  hasExcelArchive?: boolean;
  fileSizeBytes: number;
}

/** Hash deterministik FNV-1a 64-bit (2x32-bit hex) untuk mendeteksi korupsi/perubahan data.json. */
function computeChecksum(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `${p1}${p2}`.toUpperCase();
}

function summarizeCounts(data: AppDataState): BackupCounts {
  return {
    employees: Array.isArray(data.employees) ? data.employees.length : 0,
    locations: Array.isArray(data.locations) ? data.locations.length : 0,
    attendance: Array.isArray(data.attendance) ? data.attendance.length : 0,
    loans: Array.isArray(data.loans) ? data.loans.length : 0,
    deductions: Array.isArray(data.deductions) ? data.deductions.length : 0,
    leaveRequests: Array.isArray(data.leaveRequests) ? data.leaveRequests.length : 0,
    corrections: Array.isArray(data.corrections) ? data.corrections.length : 0,
    uccRecords: Array.isArray(data.uccRecords) ? data.uccRecords.length : 0,
    financeTransactions: Array.isArray(data.financeTransactions) ? data.financeTransactions.length : 0,
    invoicePayments: Array.isArray(data.invoicePayments) ? data.invoicePayments.length : 0,
    auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs.length : 0,
  };
}

async function loadJSZip() {
  const mod = (await import("jszip")) as unknown as {
    default?: typeof import("jszip");
  } & typeof import("jszip");
  return mod.default || mod;
}

function makeTimestampSlug(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${y}${m}${d}_${hh}${mm}`;
}

/**
 * Membuat paket arsip backup terkompresi (.zip) berisi:
 * - meta.json (identitas perusahaan, tanggal backup, ringkasan data, checksum integritas)
 * - data.json (salinan penuh database aplikasi untuk restore manual)
 * - arsip-excel/Laporan_Lengkap_*.xlsx (opsional, default aktif)
 * - README.txt (panduan singkat pemulihan)
 */
export async function downloadBackupZip(
  data: AppDataState,
  options: {
    includeExcelReport?: boolean;
    reasonLabel?: string;
    periode?: string;
    periodId?: string;
  } = {}
): Promise<{ filename: string; meta: BackupMetadata; sizeBytes: number; excelIncluded: boolean }> {
  const includeExcelReport = options.includeExcelReport !== false;
  const JSZip = await loadJSZip();
  const zip = new JSZip();

  // Salinan data bersih tanpa session login agar aman saat restore di perangkat/akun lain
  const snapshot: AppDataState = {
    ...data,
    session: null,
  };
  const dataJson = JSON.stringify(snapshot, null, 2);
  const checksum = computeChecksum(dataJson);

  let excelFilename: string | undefined;
  if (includeExcelReport) {
    const excelRes = await buildFullReportWorkbookBuffer(data, {
      periode: options.periode,
      periodId: options.periodId,
    });
    excelFilename = excelRes.filename;
    zip.file(`arsip-excel/${excelRes.filename}`, excelRes.buffer);
  }

  const nowIso = new Date().toISOString();
  const meta: BackupMetadata = {
    format: BACKUP_FORMAT_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: nowIso,
    exportedBy: data.session?.name || "Admin Perusahaan",
    companyName: data.settings.companyName || "Perusahaan",
    period: CURRENT_PERIOD,
    checksum,
    includesExcelReport: includeExcelReport,
    excelReportFilename: excelFilename,
    counts: summarizeCounts(data),
  };

  zip.file("meta.json", JSON.stringify(meta, null, 2));
  zip.file("data.json", dataJson);
  zip.file(
    "README.txt",
    [
      `ARSIP BACKUP DATA SISTEM HRIS`,
      `==============================`,
      `Perusahaan   : ${meta.companyName}`,
      `Tanggal      : ${TODAY_DATE} (${nowIso})`,
      `Dibuat Oleh  : ${meta.exportedBy}`,
      options.reasonLabel ? `Keterangan   : ${options.reasonLabel}` : null,
      `Checksum     : ${meta.checksum}`,
      ``,
      `ISI ARSIP:`,
      `1. meta.json     -> Informasi metadata & checksum integritas backup`,
      `2. data.json     -> Database lengkap aplikasi untuk proses Restore Manual`,
      includeExcelReport && excelFilename
        ? `3. arsip-excel/${excelFilename} -> Laporan lengkap multi-sheet Excel berumus`
        : null,
      ``,
      `CARA RESTORE MANUAL:`,
      `1. Masuk ke aplikasi menggunakan akun Admin Perusahaan.`,
      `2. Buka menu Pengaturan -> tab Backup & Restore.`,
      `3. Unggah file .zip ini pada bagian Restore Manual, periksa ringkasan data, lalu konfirmasi.`,
      `4. Jangan mengubah isi data.json secara manual agar checksum integritas tetap valid.`,
    ]
      .filter(Boolean)
      .join("\n")
  );

  const blob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const slugCompany = (data.settings.companyName || "hris")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 24) || "hris";
  const filename = `backup_hris_${slugCompany}_${makeTimestampSlug()}.zip`;
  triggerBlobDownload(blob, filename);

  return { filename, meta, sizeBytes: blob.size, excelIncluded: includeExcelReport };
}

/**
 * Memeriksa dan memvalidasi file backup .zip sebelum di-restore ke aplikasi.
 */
export async function inspectBackupZip(file: File): Promise<BackupInspectResult> {
  const fileSizeBytes = file.size || 0;
  try {
    const JSZip = await loadJSZip();
    const buf = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);

    const dataEntry = zip.file("data.json");
    const metaEntry = zip.file("meta.json");

    if (!dataEntry) {
      return {
        ok: false,
        fileSizeBytes,
        error: "File ZIP tidak valid: berkas data.json tidak ditemukan di dalam arsip.",
      };
    }

    const dataText = await dataEntry.async("string");
    let parsedState: AppDataState;
    try {
      parsedState = JSON.parse(dataText) as AppDataState;
    } catch {
      return {
        ok: false,
        fileSizeBytes,
        error: "Berkas data.json rusak atau tidak dapat dibaca.",
      };
    }

    // Validasi struktur inti AppDataState
    if (
      !parsedState ||
      typeof parsedState !== "object" ||
      !Array.isArray(parsedState.employees) ||
      !Array.isArray(parsedState.locations) ||
      !Array.isArray(parsedState.attendance) ||
      !parsedState.settings ||
      typeof parsedState.settings.companyName !== "string"
    ) {
      return {
        ok: false,
        fileSizeBytes,
        error: "Struktur data di dalam backup tidak sesuai dengan skema aplikasi HRIS.",
      };
    }

    let meta: BackupMetadata | undefined;
    let checksumValid = true;
    let warning: string | undefined;

    if (metaEntry) {
      try {
        meta = JSON.parse(await metaEntry.async("string")) as BackupMetadata;
        if (meta.format !== BACKUP_FORMAT_ID) {
          return {
            ok: false,
            fileSizeBytes,
            error: "Format arsip backup tidak dikenali oleh aplikasi ini.",
          };
        }
        const actualChecksum = computeChecksum(dataText);
        checksumValid = meta.checksum === actualChecksum;
        if (!checksumValid) {
          warning =
            "Checksum tidak cocok — berkas data.json kemungkinan pernah diubah manual setelah dibuat. Periksa ringkasan sebelum melanjutkan.";
        }
      } catch {
        warning = "Metadata arsip (meta.json) tidak lengkap, menggunakan ringkasan langsung dari data.json.";
      }
    } else {
      warning = "Berkas meta.json tidak ditemukan; ringkasan dihitung langsung dari data.json.";
    }

    const counts = summarizeCounts(parsedState);
    const resolvedMeta: BackupMetadata = meta
      ? { ...meta, counts }
      : {
          format: BACKUP_FORMAT_ID,
          schemaVersion: BACKUP_SCHEMA_VERSION,
          exportedAt: new Date(file.lastModified || Date.now()).toISOString(),
          exportedBy: "-",
          companyName: parsedState.settings.companyName,
          period: CURRENT_PERIOD,
          checksum: computeChecksum(dataText),
          includesExcelReport: false,
          counts,
        };

    const hasExcelArchive = Object.keys(zip.files).some((name) =>
      name.toLowerCase().endsWith(".xlsx")
    );

    return {
      ok: true,
      warning,
      meta: resolvedMeta,
      state: parsedState,
      checksumValid,
      hasExcelArchive,
      fileSizeBytes,
    };
  } catch {
    return {
      ok: false,
      fileSizeBytes,
      error: "File bukan arsip ZIP yang valid atau file rusak.",
    };
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

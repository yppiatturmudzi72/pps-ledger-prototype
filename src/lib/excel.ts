export type ExcelColumnKind = "text" | "currency" | "integer" | "decimal" | "date";

export interface ExcelColumnSpec {
  header: string;
  kind?: ExcelColumnKind;
  minWidth?: number;
  maxWidth?: number;
  align?: "left" | "center" | "right";
  /** Tandai apakah kolom wajib diisi (untuk baris catatan & sheet Panduan Pengisian). */
  required?: boolean;
  /** Catatan petunjuk pengisian untuk kolom ini (format, aturan, arti kode, atau opsi). */
  note?: string;
  /** Daftar pilihan valid (dropdown) — otomatis dibuatkan dropdown Excel & dimasukkan ke sheet Daftar Pilihan. */
  options?: string[];
  /** Contoh isi singkat untuk ditampilkan di sheet Panduan Pengisian. */
  example?: string;
}

export interface ExcelExportOptions {
  /** Nama file (otomatis ditambah .xlsx bila belum ada). */
  filename: string;
  /** Nama worksheet (maks 31 karakter). */
  sheetName?: string;
  /** Daftar header atau konfigurasi kolom detail. */
  columns: (string | ExcelColumnSpec)[];
  /** Isi baris data. */
  rows: (string | number | null | undefined)[][];
  /** Indeks baris (0-based relatif terhadap `rows`) yang diberi gaya ringkasan/total. */
  highlightRows?: number[];
  /** Indeks baris (0-based relatif terhadap `rows`) yang diberi gaya grand total (tebal + warna aksen). */
  totalRows?: number[];
  /** Bila diisi, siapkan sejumlah baris kosong berformat teks pada kolom teks (cocok untuk template import). */
  preformatBlankRows?: number;
  /** Aktifkan autofilter pada baris header (default: true jika tidak ada baris ringkasan kosong). */
  autoFilter?: boolean;
  /** Warna header hex tanpa `#` (default mengikuti tema aplikasi `--color-brand: #0f2d52`). */
  headerColor?: string;
  /** Warna judul opsional di atas tabel (baris banner). */
  title?: string;
  subtitle?: string;
  /** Tampilkan baris catatan pengisian di bawah header, komentar sel, dropdown pilihan, serta sheet Panduan & Daftar Pilihan. */
  includeGuide?: boolean;
  /** Daftar poin pengantar opsional pada bagian atas sheet Panduan Pengisian. */
  guideIntro?: string[];
}

export const DEFAULT_HEADER_COLOR = "0F2D52"; // --color-brand (navy)
const TEXT_HEADER_RE =
  /\b(nik|no[\s._-]*kk|no[\s._-]*rek|rekening|no[\s._-]*hp|hp|telp|telepon|phone|wa|whatsapp|npwp|nip|kode|code|id|nomor|no\.?)\b/i;
const CURRENCY_HEADER_RE =
  /\b(rp|upah|gaji|lembur|tunjangan|denda|pot\.?|potongan|kasbon|nominal|billing|biaya|tarif|fee|ppn|pph|total|subtotal|diterima)\b/i;
const DECIMAL_HEADER_RE = /\b(jam|efektif)\b/i;
const INTEGER_HEADER_RE = /^(no|hadir|hari\s+hadir|hari\s+penuh|setengah\s+hari|telat|telat_mnt|jumlah)$/i;
const DATE_HEADER_RE = /\b(tanggal|tgl|date)\b/i;

function normalizeFilename(filename: string): string {
  const clean = filename.trim().replace(/\.(csv|xls|xlsx)$/i, "");
  return `${clean || "export"}.xlsx`;
}

export function sanitizeSheetName(name?: string): string {
  const clean = (name || "Data")
    .replace(/[\\/*?:\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (clean || "Data").slice(0, 31);
}

function normalizeColumnSpec(col: string | ExcelColumnSpec): Required<Pick<ExcelColumnSpec, "header">> & ExcelColumnSpec {
  return typeof col === "string" ? { header: col } : col;
}

function excelColLetter(colNum1Based: number): string {
  let n = colNum1Based;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || "A";
}

function cleanUniqueOptions(options?: string[]): string[] {
  if (!options || options.length === 0) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of options) {
    const v = String(raw || "").trim();
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

function buildColumnGuideCellText(spec: ExcelColumnSpec, cleanOpts: string[]): string {
  const tag = spec.required ? "[WAJIB]" : "[OPSIONAL]";
  const parts: string[] = [];
  if (spec.note && spec.note.trim()) {
    parts.push(spec.note.trim());
  }
  if (cleanOpts.length > 0) {
    const shown = cleanOpts.slice(0, 8).join(" | ");
    const extra = cleanOpts.length > 8 ? ` | +${cleanOpts.length - 8} lainnya (lihat sheet Daftar Pilihan)` : "";
    const optLine = `Pilihan: ${shown}${extra}`;
    if (!parts.some((p) => p.toLowerCase().includes("pilihan:"))) {
      parts.push(optLine);
    }
  }
  if (parts.length === 0) {
    return `${tag} Isi sesuai kolom ${spec.header}.`;
  }
  return `${tag} ${parts.join("\n")}`;
}

function isGuideNoteRow(values: string[]): boolean {
  const nonEmpty = values.map((v) => v.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return false;
  const tagMatches = nonEmpty.filter((v) =>
    /^\[(WAJIB|OPSIONAL|CATATAN|PETUNJUK|INFO|CONTOH)\]/i.test(v)
  ).length;
  return tagMatches >= Math.max(2, Math.ceil(nonEmpty.length * 0.4));
}

function inferColumnKind(header: string, samples: (string | number | null | undefined)[]): ExcelColumnKind {
  const h = header.trim();
  if (TEXT_HEADER_RE.test(h) && !/^no$/i.test(h)) return "text";
  if (DATE_HEADER_RE.test(h)) return "date";
  if (CURRENCY_HEADER_RE.test(h) && !/jam|mnt|menit/i.test(h)) return "currency";
  if (INTEGER_HEADER_RE.test(h)) return "integer";
  if (DECIMAL_HEADER_RE.test(h)) return "decimal";

  // Fallback check on actual data values
  let hasStringDigits = false;
  let hasNumber = false;
  let hasDecimal = false;
  for (const s of samples) {
    if (s === null || s === undefined || s === "") continue;
    if (typeof s === "string") {
      if (/^0\d+$/.test(s.trim()) || /^\d{8,}$/.test(s.trim())) {
        hasStringDigits = true;
      }
    } else if (typeof s === "number" && Number.isFinite(s)) {
      hasNumber = true;
      if (!Number.isInteger(s)) hasDecimal = true;
    }
  }
  if (hasStringDigits) return "text";
  if (hasNumber) return hasDecimal ? "decimal" : "integer";
  return "text";
}

export function toSafeText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    // Hindari notasi ilmiah untuk bilangan bulat panjang
    if (Number.isInteger(value)) {
      try {
        return BigInt(value).toString();
      } catch {
        return value.toLocaleString("en-US", { useGrouping: false });
      }
    }
    return String(value);
  }
  return String(value);
}

function estimateDisplayLength(value: string | number | null | undefined, kind: ExcelColumnKind): number {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number" && Number.isFinite(value)) {
    if (kind === "currency") {
      // Estimasi format "#,##0" termasuk pemisah ribuan dan tanda minus
      const formatted = Math.round(Math.abs(value)).toLocaleString("id-ID");
      return formatted.length + (value < 0 ? 1 : 0);
    }
    if (kind === "integer") {
      return Math.round(value).toLocaleString("id-ID").length;
    }
    if (kind === "decimal") {
      return value.toFixed(2).length;
    }
  }
  const str = String(value);
  // Jika multi-baris, ambil baris terpanjang
  return str.split(/\r?\n/).reduce((max, line) => Math.max(max, line.length), 0);
}

export function thinBorder(color = "CBD5E1") {
  return {
    top: { style: "thin" as const, color: { argb: `FF${color}` } },
    left: { style: "thin" as const, color: { argb: `FF${color}` } },
    bottom: { style: "thin" as const, color: { argb: `FF${color}` } },
    right: { style: "thin" as const, color: { argb: `FF${color}` } },
  };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerExcelDownload(buffer: ArrayBuffer | Uint8Array, filename: string) {
  const bytes = buffer instanceof Uint8Array ? new Uint8Array(buffer) : new Uint8Array(buffer);
  const blob = new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerBlobDownload(blob, normalizeFilename(filename));
}

function triggerDownload(buffer: ArrayBuffer | Uint8Array, filename: string) {
  triggerExcelDownload(buffer, filename);
}

export async function loadExcelJS() {
  const mod = (await import("exceljs")) as unknown as {
    Workbook?: typeof import("exceljs").Workbook;
    default?: { Workbook?: typeof import("exceljs").Workbook };
  };
  if (mod && typeof mod.Workbook === "function") {
    return mod as unknown as typeof import("exceljs");
  }
  if (mod?.default && typeof mod.default.Workbook === "function") {
    return mod.default as unknown as typeof import("exceljs");
  }
  return mod as unknown as typeof import("exceljs");
}

/**
 * Ekspor data ke file Excel (.xlsx) dengan styling tema aplikasi (navy #0F2D52),
 * lebar kolom otomatis mengikuti isi, dan proteksi format teks untuk NIK/No KK/No Rekening/HP
 * agar tidak terbaca notasi ilmiah (3.20401E+15).
 */
export async function downloadExcel(opts: ExcelExportOptions): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = "HRIS";
  wb.created = new Date();

  const headerArgb = `FF${(opts.headerColor || DEFAULT_HEADER_COLOR).replace("#", "").toUpperCase()}`;
  const sheet = wb.addWorksheet(sanitizeSheetName(opts.sheetName));
  const colSpecs = opts.columns.map(normalizeColumnSpec);
  const colCount = colSpecs.length;

  const colKinds: ExcelColumnKind[] = colSpecs.map((spec, idx) => {
    if (spec.kind) return spec.kind;
    const samples = opts.rows.map((r) => r[idx]);
    return inferColumnKind(spec.header, samples);
  });

  // Baris judul & subjudul opsional
  let currentRow = 1;
  if (opts.title) {
    const titleRow = sheet.getRow(currentRow);
    titleRow.getCell(1).value = opts.title;
    titleRow.getCell(1).font = {
      name: "Calibri",
      size: 13,
      bold: true,
      color: { argb: headerArgb },
    };
    titleRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    titleRow.height = 24;
    if (colCount > 1) {
      sheet.mergeCells(currentRow, 1, currentRow, colCount);
    }
    currentRow += 1;
  }
  if (opts.subtitle) {
    const subRow = sheet.getRow(currentRow);
    subRow.getCell(1).value = opts.subtitle;
    subRow.getCell(1).font = {
      name: "Calibri",
      size: 10,
      italic: true,
      color: { argb: "FF475569" },
    };
    subRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    subRow.height = 18;
    if (colCount > 1) {
      sheet.mergeCells(currentRow, 1, currentRow, colCount);
    }
    currentRow += 1;
  }
  if (opts.title || opts.subtitle) {
    // Baris pemisah tipis
    sheet.getRow(currentRow).height = 8;
    currentRow += 1;
  }

  // Baris header berwarna sesuai tema aplikasi
  const headerRowIdx = currentRow;
  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.height = 26;

  colSpecs.forEach((spec, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = spec.header;
    cell.font = {
      name: "Calibri",
      size: 10.5,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: headerArgb },
    };
    const kind = colKinds[idx];
    const alignH =
      spec.align ||
      (kind === "currency" ? "right" : kind === "integer" || kind === "decimal" || kind === "date" ? "center" : "left");
    cell.alignment = { vertical: "middle", horizontal: alignH, wrapText: true };
    cell.border = thinBorder("0A213D");
  });

  const hasGuide = Boolean(opts.includeGuide || colSpecs.some((s) => Boolean(s.note || (s.options && s.options.length > 0))));
  const cleanOptionsByCol = colSpecs.map((spec) => cleanUniqueOptions(spec.options));

  // Tambahkan catatan (comment/note) pada tiap sel header jika mode panduan aktif
  if (hasGuide) {
    colSpecs.forEach((spec, idx) => {
      const cell = headerRow.getCell(idx + 1);
      const fullGuide = buildColumnGuideCellText(spec, cleanOptionsByCol[idx]);
      const exLine = spec.example ? `\nContoh: ${spec.example}` : "";
      cell.note = `${spec.header}\n${fullGuide}${exLine}`;
    });
  }

  // Baris 2 (tepat di bawah header): Baris Catatan / Petunjuk Pengisian per kolom (otomatis dilewati saat import)
  let dataStartRowIdx = headerRowIdx + 1;
  let guideRowIdx = 0;
  if (hasGuide) {
    guideRowIdx = headerRowIdx + 1;
    dataStartRowIdx = guideRowIdx + 1;
    const guideRow = sheet.getRow(guideRowIdx);
    let maxEstimatedLines = 2;

    colSpecs.forEach((spec, idx) => {
      const cell = guideRow.getCell(idx + 1);
      const text = buildColumnGuideCellText(spec, cleanOptionsByCol[idx]);
      cell.value = text;
      cell.numFmt = "@";
      cell.font = {
        name: "Calibri",
        size: 8.5,
        italic: true,
        color: { argb: spec.required ? "FF92400E" : "FF475569" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: spec.required ? "FFFEF3C7" : "FFFFFBEB" },
      };
      cell.alignment = { vertical: "top", horizontal: "left", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: "FFF59E0B" } },
        bottom: { style: "medium", color: { argb: "FFF59E0B" } },
        left: { style: "thin", color: { argb: "FFFDE68A" } },
        right: { style: "thin", color: { argb: "FFFDE68A" } },
      };

      const targetW = Math.max(spec.minWidth ?? 18, 22);
      const lines = text.split(/\r?\n/).reduce((sum, seg) => sum + Math.max(1, Math.ceil(seg.length / Math.max(14, targetW - 2))), 0);
      if (lines > maxEstimatedLines) maxEstimatedLines = lines;
    });

    guideRow.height = Math.min(78, Math.max(36, maxEstimatedLines * 12 + 8));
  }

  // Set default numFmt pada definisi kolom agar saat user mengetik/paste NIK baru di template Excel tetap teks
  colSpecs.forEach((spec, idx) => {
    const col = sheet.getColumn(idx + 1);
    const kind = colKinds[idx];
    if (kind === "text") col.numFmt = "@";
    else if (kind === "currency") col.numFmt = '#,##0;-#,##0;"-"';
    else if (kind === "integer") col.numFmt = "#,##0";
    else if (kind === "decimal") col.numFmt = "0.0#";
    else if (kind === "date") col.numFmt = "@";
  });

  const highlightSet = new Set(opts.highlightRows || []);
  const totalSet = new Set(opts.totalRows || []);
  const maxLengths = colSpecs.map((spec) => spec.header.length + 2);

  // Isi baris data
  opts.rows.forEach((rowData, rIdx) => {
    const excelRowIdx = dataStartRowIdx + rIdx;
    const row = sheet.getRow(excelRowIdx);
    const isTotal = totalSet.has(rIdx);
    const isHighlight = highlightSet.has(rIdx);
    const isEmptyRow = rowData.length === 0 || rowData.every((v) => v === null || v === undefined || v === "");
    const isZebra = !isTotal && !isHighlight && !isEmptyRow && rIdx % 2 === 1;

    row.height = isTotal ? 23 : 20;

    if (isEmptyRow) {
      return;
    }

    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      const spec = colSpecs[cIdx];
      const kind = colKinds[cIdx];
      const raw = rowData[cIdx];
      const cell = row.getCell(cIdx + 1);

      // Tulis nilai dengan tipe yang benar
      if (raw === null || raw === undefined || raw === "") {
        cell.value = "";
        if (kind === "text" || kind === "date") {
          cell.numFmt = "@";
        }
      } else if (kind === "text" || kind === "date") {
        // Wajib string + numFmt '@' agar tidak pernah terbaca 3.20401E+15
        const textVal = toSafeText(raw);
        cell.value = textVal;
        cell.numFmt = "@";
      } else if (typeof raw === "number" && Number.isFinite(raw)) {
        cell.value = raw;
        if (kind === "currency") cell.numFmt = '#,##0;-#,##0;"-"';
        else if (kind === "integer") cell.numFmt = "#,##0";
        else if (kind === "decimal") cell.numFmt = "0.0#";
      } else {
        const strVal = String(raw).trim();
        // Jika teks sebenarnya berisi angka panjang (mis. NIK yang nyasar ke kolom tak bertipe), simpan sebagai teks
        if (/^0\d+$/.test(strVal) || /^\d{10,}$/.test(strVal)) {
          cell.value = strVal;
          cell.numFmt = "@";
        } else {
          cell.value = raw;
        }
      }

      // Styling font & fill
      cell.font = {
        name: "Calibri",
        size: 10,
        bold: isTotal || isHighlight,
        color: { argb: isTotal ? headerArgb : "FF0F172A" },
      };

      if (isTotal) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFE2E8F0" },
        };
      } else if (isHighlight) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
      } else if (isZebra) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }

      const alignH =
        spec.align ||
        (kind === "currency"
          ? "right"
          : kind === "integer" || kind === "decimal" || kind === "date"
            ? "center"
            : "left");
      cell.alignment = { vertical: "middle", horizontal: alignH };

      cell.border = isTotal
        ? {
            top: { style: "medium", color: { argb: headerArgb } },
            bottom: { style: "double", color: { argb: headerArgb } },
            left: { style: "thin", color: { argb: "FFCBD5E1" } },
            right: { style: "thin", color: { argb: "FFCBD5E1" } },
          }
        : thinBorder("E2E8F0");

      const len = estimateDisplayLength(raw, kind);
      if (len > maxLengths[cIdx]) {
        maxLengths[cIdx] = len;
      }
    }
  });

  // Pra-format baris kosong sebagai teks pada template import supaya user mengetik NIK/No KK tidak jadi E+15
  const blankCount = opts.preformatBlankRows && opts.preformatBlankRows > 0 ? opts.preformatBlankRows : 0;
  if (blankCount > 0) {
    const startBlank = dataStartRowIdx + opts.rows.length;
    for (let i = 0; i < blankCount; i++) {
      const r = sheet.getRow(startBlank + i);
      colKinds.forEach((kind, cIdx) => {
        if (kind === "text" || kind === "date") {
          r.getCell(cIdx + 1).numFmt = "@";
        }
      });
    }
  }

  // Hitung otomatis lebar kolom agar sesuai isi tanpa terpotong / ###
  colSpecs.forEach((spec, cIdx) => {
    const col = sheet.getColumn(cIdx + 1);
    const guideFloor = hasGuide ? 20 : 11;
    const minW = spec.minWidth ?? (colKinds[cIdx] === "integer" ? 7 : guideFloor);
    const effectiveMinW = hasGuide ? Math.max(minW, 18) : minW;
    const maxW = spec.maxWidth ?? 56;
    const computed = Math.ceil(maxLengths[cIdx] * 1.08) + 4;
    col.width = Math.min(maxW, Math.max(effectiveMinW, computed));
  });

  // Bekukan baris header (+ baris catatan jika ada) agar nyaman saat di-scroll di Excel
  sheet.views = [{ state: "frozen", ySplit: hasGuide ? guideRowIdx : headerRowIdx }];

  // Aktifkan filter otomatis jika tidak ada baris total/ringkasan di bawah
  const enableFilter =
    opts.autoFilter !== undefined
      ? opts.autoFilter
      : highlightSet.size === 0 && totalSet.size === 0 && opts.rows.length > 0;
  if (enableFilter && colCount > 0) {
    sheet.autoFilter = {
      from: { row: headerRowIdx, column: 1 },
      to: { row: dataStartRowIdx + opts.rows.length - 1, column: colCount },
    };
  }

  // Jika mode panduan aktif: buat sheet "Panduan Pengisian" & "Daftar Pilihan" + pasang dropdown validasi di Excel
  if (hasGuide) {
    const guideSheet = wb.addWorksheet("Panduan Pengisian");
    guideSheet.getRow(1).height = 26;
    guideSheet.mergeCells("A1:E1");
    const gTitle = guideSheet.getCell("A1");
    gTitle.value = `PANDUAN PENGISIAN — ${sanitizeSheetName(opts.sheetName).toUpperCase()}`;
    gTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    gTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerArgb } };
    gTitle.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    const introLines = opts.guideIntro && opts.guideIntro.length > 0
      ? opts.guideIntro
      : [
          "1. Baris ke-2 berwarna kuning pada sheet pertama adalah baris catatan petunjuk pengisian — TIDAK PERLU dihapus, sistem otomatis melewatinya saat file diunggah.",
          "2. Baris ke-3 berisi 1 contoh data. Anda dapat menimpa atau menghapus baris contoh tersebut lalu mulai mengisi data dari baris ke-3 ke bawah.",
          "3. Kolom bertanda WAJIB harus diisi; kolom OPSIONAL boleh dikosongkan (sistem akan memakai nilai bawaan).",
          "4. Kolom berbentuk pilihan (dropdown) sudah dilengkapi menu pilih langsung di sel Excel serta daftar lengkapnya pada sheet 'Daftar Pilihan'.",
          "5. Format tanggal: YYYY-MM-DD (contoh: 2026-01-15) atau DD/MM/YYYY (contoh: 15/01/2026). Kolom NIK, No KK, No HP, dan No Rekening sudah diformat Teks agar tidak berubah menjadi E+15.",
        ];

    let gRowIdx = 2;
    introLines.forEach((line) => {
      const r = guideSheet.getRow(gRowIdx);
      guideSheet.mergeCells(gRowIdx, 1, gRowIdx, 5);
      const c = r.getCell(1);
      c.value = line;
      c.font = { name: "Calibri", size: 9.5, color: { argb: "FF334155" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      c.alignment = { vertical: "middle", horizontal: "left", wrapText: true, indent: 1 };
      r.height = line.length > 110 ? 28 : 20;
      gRowIdx += 1;
    });

    guideSheet.getRow(gRowIdx).height = 8;
    gRowIdx += 1;

    const gHeaderRowIdx = gRowIdx;
    const gHeaderRow = guideSheet.getRow(gHeaderRowIdx);
    gHeaderRow.height = 24;
    const guideHeaders = ["No", "Nama Kolom", "Sifat", "Pilihan / Format Isi", "Contoh & Catatan Tambahan"];
    guideHeaders.forEach((label, i) => {
      const cell = gHeaderRow.getCell(i + 1);
      cell.value = label;
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerArgb } };
      cell.alignment = { vertical: "middle", horizontal: i === 0 || i === 2 ? "center" : "left" };
      cell.border = thinBorder("0A213D");
    });

    colSpecs.forEach((spec, idx) => {
      const r = guideSheet.getRow(gHeaderRowIdx + 1 + idx);
      const optsList = cleanOptionsByCol[idx];
      const sampleFromRow = opts.rows[0]?.[idx];
      const exampleText = spec.example ?? (sampleFromRow !== undefined && sampleFromRow !== null && String(sampleFromRow).trim() !== "" ? String(sampleFromRow) : "-");
      const pilihanText = optsList.length > 0
        ? `Dropdown: ${optsList.join(" | ")}`
        : colKinds[idx] === "date"
          ? "Tanggal (YYYY-MM-DD atau DD/MM/YYYY)"
          : colKinds[idx] === "currency"
            ? "Angka bulat Rupiah tanpa titik/Rp"
            : "Teks bebas";
      const noteText = [spec.note || `Isian untuk kolom ${spec.header}.`, exampleText && exampleText !== "-" ? `Contoh: ${exampleText}` : ""]
        .filter(Boolean)
        .join("\n");

      const vals = [idx + 1, spec.header, spec.required ? "WAJIB" : "OPSIONAL", pilihanText, noteText];
      vals.forEach((val, cI) => {
        const cell = r.getCell(cI + 1);
        cell.value = val;
        cell.font = {
          name: "Calibri",
          size: 9.5,
          bold: cI === 1 || cI === 2,
          color: {
            argb:
              cI === 2
                ? spec.required
                  ? "FFB91C1C"
                  : "FF475569"
                : "FF0F172A",
          },
        };
        if (cI === 2) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: spec.required ? "FFFEE2E2" : "FFF1F5F9" },
          };
        } else if (idx % 2 === 1) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        }
        cell.alignment = {
          vertical: "top",
          horizontal: cI === 0 || cI === 2 ? "center" : "left",
          wrapText: true,
        };
        cell.border = thinBorder("E2E8F0");
      });

      const lineCount = Math.max(
        Math.ceil(pilihanText.length / 42),
        noteText.split(/\r?\n/).reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / 48)), 0)
      );
      r.height = Math.max(22, Math.min(84, lineCount * 14 + 6));
    });

    guideSheet.getColumn(1).width = 6;
    guideSheet.getColumn(2).width = 24;
    guideSheet.getColumn(3).width = 12;
    guideSheet.getColumn(4).width = 44;
    guideSheet.getColumn(5).width = 52;
    guideSheet.views = [{ state: "frozen", ySplit: gHeaderRowIdx }];

    // Sheet 3: "Daftar Pilihan" — menyimpan seluruh pilihan valid untuk dropdown dataValidation di Sheet 1
    const dropdownCols = colSpecs
      .map((spec, idx) => ({ spec, idx, options: cleanOptionsByCol[idx] }))
      .filter((item) => item.options.length > 0);

    if (dropdownCols.length > 0) {
      const optSheetName = "Daftar Pilihan";
      const optSheet = wb.addWorksheet(optSheetName);
      const optHeaderRow = optSheet.getRow(1);
      optHeaderRow.height = 24;

      const totalValidationRows = Math.max(opts.rows.length + blankCount, 50);
      const lastDataRowIdx = dataStartRowIdx + totalValidationRows - 1;

      dropdownCols.forEach((item, listColIdx) => {
        const colNumber = listColIdx + 1;
        const colLet = excelColLetter(colNumber);

        // Header di sheet Daftar Pilihan
        const hCell = optHeaderRow.getCell(colNumber);
        hCell.value = item.spec.header;
        hCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        hCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerArgb } };
        hCell.alignment = { vertical: "middle", horizontal: "left" };
        hCell.border = thinBorder("0A213D");

        let maxOptLen = item.spec.header.length + 2;
        item.options.forEach((optVal, oIdx) => {
          const oCell = optSheet.getRow(oIdx + 2).getCell(colNumber);
          oCell.value = optVal;
          oCell.numFmt = "@";
          oCell.font = { name: "Calibri", size: 9.5, color: { argb: "FF0F172A" } };
          oCell.border = thinBorder("E2E8F0");
          if (optVal.length > maxOptLen) maxOptLen = optVal.length;
        });
        optSheet.getColumn(colNumber).width = Math.min(44, Math.max(16, maxOptLen + 4));

        // Pasang Excel dropdown list + prompt hint pada sel-sel data Sheet 1
        const formulaRef = `'${optSheetName}'!$${colLet}$2:$${colLet}$${item.options.length + 1}`;
        const promptTitle = `${item.spec.required ? "WAJIB" : "OPSIONAL"}: ${item.spec.header}`.slice(0, 32);
        const promptBody = (
          item.spec.note ||
          `Pilih dari daftar: ${item.options.slice(0, 6).join(", ")}`
        ).slice(0, 245);

        for (let rNum = dataStartRowIdx; rNum <= lastDataRowIdx; rNum++) {
          sheet.getRow(rNum).getCell(item.idx + 1).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [formulaRef],
            showInputMessage: true,
            promptTitle,
            prompt: promptBody,
            showErrorMessage: false,
          };
        }
      });

      optSheet.views = [{ state: "frozen", ySplit: 1 }];
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(buffer, normalizeFilename(opts.filename));
}

function cellValueToCleanString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "";
    // Hindari 3.20401E+15 saat membaca kolom angka panjang dari Excel
    if (Number.isInteger(val)) {
      try {
        return BigInt(val).toString();
      } catch {
        return val.toLocaleString("en-US", { useGrouping: false });
      }
    }
    return String(val);
  }
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    // Formula cell
    if ("result" in obj) return cellValueToCleanString(obj.result);
    // RichText cell
    if (Array.isArray(obj.richText)) {
      return (obj.richText as { text?: string }[]).map((p) => p.text || "").join("").trim();
    }
    // Hyperlink cell
    if ("text" in obj) return cellValueToCleanString(obj.text);
  }
  return String(val).trim();
}

export interface ParsedExcelSheet {
  headers: string[];
  rows: Record<string, string>[];
}

/**
 * Baca file Excel (.xlsx) di browser menjadi array objek per baris
 * dengan header huruf kecil yang dinormalisasi serta konversi angka panjang aman (tanpa E+15).
 */
export async function readExcelFile(file: File): Promise<ParsedExcelSheet> {
  const ExcelJS = await loadExcelJS();
  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);

  const sheet = wb.worksheets[0];
  if (!sheet) {
    throw new Error("File Excel tidak memiliki worksheet.");
  }

  // Cari baris header pertama yang tidak kosong
  let headerRowNum = 0;
  let maxCol = 0;
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (headerRowNum !== 0) return;
    const vals: string[] = [];
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const s = cellValueToCleanString(cell.value);
      if (s) {
        vals.push(s);
        if (colNumber > maxCol) maxCol = colNumber;
      }
    });
    if (vals.length >= 2) {
      headerRowNum = rowNumber;
    }
  });

  if (headerRowNum === 0) {
    throw new Error("Baris header kolom tidak ditemukan di file Excel.");
  }

  const headerRow = sheet.getRow(headerRowNum);
  const headers: string[] = [];
  for (let c = 1; c <= maxCol; c++) {
    const raw = cellValueToCleanString(headerRow.getCell(c).value);
    headers.push(raw.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""));
  }

  const rows: Record<string, string>[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= headerRowNum) return;
    const rec: Record<string, string> = {};
    const rawVals: string[] = [];
    let hasValue = false;
    for (let c = 1; c <= headers.length; c++) {
      const key = headers[c - 1];
      if (!key) continue;
      const val = cellValueToCleanString(row.getCell(c).value);
      rec[key] = val;
      rawVals.push(val);
      if (val) hasValue = true;
    }
    if (!hasValue) return;
    // Lewati otomatis baris catatan pengisian (baris ke-2 kuning bertanda [WAJIB]/[OPSIONAL])
    if (rowNumber === headerRowNum + 1 && isGuideNoteRow(rawVals)) {
      return;
    }
    rows.push(rec);
  });

  return { headers: headers.filter(Boolean), rows };
}

const MAX_RAW_IMAGE_BYTES = 25 * 1024 * 1024; // Terima foto kamera HP beresolusi tinggi hingga 25 MB lalu kompresi otomatis
const DEFAULT_MAX_PDF_BYTES = 5 * 1024 * 1024;

function loadImageElementFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Format gambar tidak didukung atau file rusak."));
    };
    el.src = objectUrl;
  });
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) return dataUrl.length;
  const b64Len = dataUrl.length - commaIdx - 1;
  return Math.max(1, Math.round((b64Len * 3) / 4));
}

export async function compressImageFileToDataUrl(
  file: File,
  options?: {
    maxDimension?: number;
    quality?: number;
    targetMaxBytes?: number;
  }
): Promise<{ dataUrl: string; size: number; mimeType: string; width: number; height: number }> {
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|bmp|gif)$/i.test(file.name)) {
    throw new Error("Pilih file gambar (JPG, PNG, atau WebP).");
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error("Ukuran foto mentah melebihi 25 MB. Silakan gunakan foto dengan ukuran lebih kecil.");
  }

  const maxDim = options?.maxDimension ?? 1280;
  const startQuality = options?.quality ?? 0.78;
  const targetMaxBytes = options?.targetMaxBytes ?? 240 * 1024;

  const img = await loadImageElementFromFile(file);
  const srcW = Math.max(1, img.naturalWidth || img.width || 1);
  const srcH = Math.max(1, img.naturalHeight || img.height || 1);
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia pada browser ini.");

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Kompresi progresif agar foto dari HP 5-20 MB tetap ringan (~80-220 KB) namun tetap jelas dibaca
  let quality = startQuality;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);
  let bytes = estimateDataUrlBytes(dataUrl);
  while (bytes > targetMaxBytes && quality > 0.56) {
    quality = Math.max(0.56, Number((quality - 0.08).toFixed(2)));
    dataUrl = canvas.toDataURL("image/jpeg", quality);
    bytes = estimateDataUrlBytes(dataUrl);
  }

  return {
    dataUrl,
    size: bytes,
    mimeType: "image/jpeg",
    width: targetW,
    height: targetH,
  };
}

export async function readAndCompressAvatar(file: File, maxSize = 256): Promise<string> {
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    throw new Error("Pilih file gambar (JPG, PNG, atau WebP).");
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error("Ukuran foto mentah melebihi 25 MB.");
  }

  const img = await loadImageElementFromFile(file);
  const canvas = document.createElement("canvas");
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia pada browser ini.");

  // Center-crop square so circular avatars look sharp without distortion
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const srcSide = Math.min(srcW, srcH);
  const sx = Math.max(0, Math.round((srcW - srcSide) / 2));
  const sy = Math.max(0, Math.round((srcH - srcSide) / 2));
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, maxSize, maxSize);
  ctx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, maxSize, maxSize);

  return canvas.toDataURL("image/jpeg", 0.8);
}

export function formatTenureId(joinIso: string, refIso: string): string {
  const start = new Date(`${joinIso}T00:00:00`);
  const end = new Date(`${refIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return "Kurang dari 1 hari";
  }

  let years = end.getFullYear() - start.getFullYear();
  let months = end.getMonth() - start.getMonth();
  let days = end.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(end.getFullYear(), end.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} Tahun`);
  if (months > 0) parts.push(`${months} Bulan`);
  if (days > 0 || parts.length === 0) parts.push(`${days} Hari`);
  return parts.join(", ");
}

export async function readPdfAsDataUrl(
  file: File,
  maxBytes = DEFAULT_MAX_PDF_BYTES
): Promise<{ fileName: string; dataUrl: string; size: number }> {
  const isPdfMime = file.type === "application/pdf";
  const isPdfExt = file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfMime && !isPdfExt) {
    throw new Error("Format file tidak valid. Dokumen CV wajib berformat PDF (.pdf).");
  }
  const effectiveMax = Math.max(maxBytes, DEFAULT_MAX_PDF_BYTES);
  if (file.size > effectiveMax) {
    const maxLabel =
      effectiveMax % (1024 * 1024) === 0 ? `${effectiveMax / (1024 * 1024)} MB` : formatFileSize(effectiveMax);
    throw new Error(
      `Ukuran file "${file.name}" (${formatFileSize(file.size)}) melebihi batas maksimal ${maxLabel}. Silakan pilih file PDF yang lebih kecil.`
    );
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file PDF."));
    reader.readAsDataURL(file);
  });
  return {
    fileName: file.name,
    dataUrl,
    size: file.size,
  };
}

export async function readKtpFileAsDataUrl(
  file: File,
  maxPdfBytes = DEFAULT_MAX_PDF_BYTES
): Promise<{ fileName: string; dataUrl: string; size: number; mimeType: string }> {
  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
  const isImage =
    file.type.startsWith("image/") ||
    [".jpg", ".jpeg", ".png", ".webp"].some((ext) => lowerName.endsWith(ext));

  if (!isPdf && !isImage) {
    throw new Error(
      "Format file tidak valid. Dokumen KTP wajib berupa foto (JPG, PNG, WebP) atau PDF (.pdf)."
    );
  }

  // Foto KTP (bahkan 5-25 MB dari kamera HP) otomatis dikompresi agar tetap tajam & hemat penyimpanan
  if (isImage) {
    const compressed = await compressImageFileToDataUrl(file, {
      maxDimension: 1400,
      quality: 0.78,
      targetMaxBytes: 240 * 1024,
    });
    return {
      fileName: file.name,
      dataUrl: compressed.dataUrl,
      size: compressed.size,
      mimeType: compressed.mimeType,
    };
  }

  const effectivePdfMax = Math.max(maxPdfBytes, DEFAULT_MAX_PDF_BYTES);
  if (file.size > effectivePdfMax) {
    const maxLabel =
      effectivePdfMax % (1024 * 1024) === 0
        ? `${effectivePdfMax / (1024 * 1024)} MB`
        : formatFileSize(effectivePdfMax);
    throw new Error(
      `Ukuran file PDF "${file.name}" (${formatFileSize(file.size)}) melebihi batas maksimal ${maxLabel}.`
    );
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file KTP."));
    reader.readAsDataURL(file);
  });

  return {
    fileName: file.name,
    dataUrl,
    size: file.size,
    mimeType: "application/pdf",
  };
}

export async function readReceiptFileAsDataUrl(
  file: File
): Promise<{ fileName: string; dataUrl: string; size: number; mimeType: string }> {
  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
  const isImage =
    file.type.startsWith("image/") ||
    [".jpg", ".jpeg", ".png", ".webp"].some((ext) => lowerName.endsWith(ext));

  if (!isPdf && !isImage) {
    throw new Error("Format lampiran wajib berupa foto (JPG/PNG/WebP) atau PDF.");
  }

  if (isImage) {
    const compressed = await compressImageFileToDataUrl(file, {
      maxDimension: 1400,
      quality: 0.78,
      targetMaxBytes: 240 * 1024,
    });
    return {
      fileName: file.name,
      dataUrl: compressed.dataUrl,
      size: compressed.size,
      mimeType: compressed.mimeType,
    };
  }

  if (file.size > DEFAULT_MAX_PDF_BYTES) {
    throw new Error(`Ukuran file PDF nota maksimal ${formatFileSize(DEFAULT_MAX_PDF_BYTES)}.`);
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file nota."));
    reader.readAsDataURL(file);
  });

  return {
    fileName: file.name,
    dataUrl,
    size: file.size,
    mimeType: "application/pdf",
  };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

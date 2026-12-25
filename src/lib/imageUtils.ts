export async function readAndCompressAvatar(file: File, maxSize = 256): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Pilih file gambar (JPG, PNG, atau WebP).");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Ukuran foto maksimal 5 MB.");
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Gagal membaca file foto."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Format gambar tidak didukung."));
    el.src = rawDataUrl;
  });

  const canvas = document.createElement("canvas");
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia pada browser ini.");

  // Center-crop square so circular avatars look sharp without distortion
  const srcSide = Math.min(img.width, img.height);
  const sx = Math.max(0, Math.round((img.width - srcSide) / 2));
  const sy = Math.max(0, Math.round((img.height - srcSide) / 2));
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, maxSize, maxSize);
  ctx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, maxSize, maxSize);

  return canvas.toDataURL("image/jpeg", 0.82);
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
  maxBytes = 2 * 1024 * 1024
): Promise<{ fileName: string; dataUrl: string; size: number }> {
  const isPdfMime = file.type === "application/pdf";
  const isPdfExt = file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfMime && !isPdfExt) {
    throw new Error("Format file tidak valid. Dokumen CV wajib berformat PDF (.pdf).");
  }
  if (file.size > maxBytes) {
    const maxLabel =
      maxBytes % (1024 * 1024) === 0 ? `${maxBytes / (1024 * 1024)} MB` : formatFileSize(maxBytes);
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
  maxBytes = 2 * 1024 * 1024
): Promise<{ fileName: string; dataUrl: string; size: number; mimeType: string }> {
  const lowerName = file.name.toLowerCase();
  const allowedMimes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  const allowedExts = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];
  const mimeMatch = allowedMimes.includes(file.type);
  const extMatch = allowedExts.some((ext) => lowerName.endsWith(ext));

  if (!mimeMatch && !extMatch) {
    throw new Error(
      "Format file tidak valid. Dokumen KTP wajib berupa foto (JPG, PNG, WebP) atau PDF (.pdf)."
    );
  }
  if (file.size > maxBytes) {
    const maxLabel =
      maxBytes % (1024 * 1024) === 0 ? `${maxBytes / (1024 * 1024)} MB` : formatFileSize(maxBytes);
    throw new Error(
      `Ukuran file "${file.name}" (${formatFileSize(file.size)}) melebihi batas maksimal ${maxLabel}. Silakan pilih file yang lebih kecil.`
    );
  }

  let resolvedMime = file.type;
  if (!resolvedMime) {
    if (lowerName.endsWith(".pdf")) resolvedMime = "application/pdf";
    else if (lowerName.endsWith(".png")) resolvedMime = "image/png";
    else if (lowerName.endsWith(".webp")) resolvedMime = "image/webp";
    else resolvedMime = "image/jpeg";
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
    mimeType: resolvedMime,
  };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

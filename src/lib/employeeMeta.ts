import type {
  BpjsKesStatus,
  BpjsTkSegment,
  ContractType,
  EmployeeStatus,
  GenderCode,
  PtkpStatus,
  ReligionType,
  ShirtSize,
} from "./types";

export const EDUCATION_OPTIONS = ["SD", "SMP", "SMA/SMK", "D3", "S1", "S2"] as const;

export const RELIGION_OPTIONS: ReligionType[] = [
  "Islam",
  "Kristen",
  "Katolik",
  "Hindu",
  "Buddha",
  "Konghucu",
];

export const GENDER_OPTIONS: { value: GenderCode; label: string }[] = [
  { value: "L", label: "Laki-laki (L)" },
  { value: "P", label: "Perempuan (P)" },
];

export const PTKP_OPTIONS: PtkpStatus[] = [
  "TK/0",
  "TK/1",
  "TK/2",
  "TK/3",
  "K/0",
  "K/1",
  "K/2",
  "K/3",
];

export const SHIRT_SIZE_OPTIONS: ShirtSize[] = ["S", "M", "L", "XL", "XXL", "XXXL"];

export const BPJS_TK_OPTIONS: { value: BpjsTkSegment; label: string; desc: string }[] = [
  { value: "none", label: "Belum Terdaftar", desc: "Belum ikut BPJS Ketenagakerjaan" },
  { value: "PU", label: "PU (Penerima Upah)", desc: "Wajib PKWT/PKWTT: JKK, JKM, JHT & JP" },
  { value: "BPU", label: "BPU (Bukan Penerima Upah)", desc: "Harian lepas: JKK & JKM (Rp 16.800/bln)" },
];

export const BPJS_KES_OPTIONS: { value: BpjsKesStatus; label: string; desc: string }[] = [
  { value: "none", label: "Belum Terdaftar", desc: "Belum tercatat BPJS Kesehatan" },
  { value: "PPU", label: "PPU (Perusahaan)", desc: "4% perusahaan + 1% potong karyawan" },
  { value: "Mandiri/PBI", label: "Mandiri / PBI", desc: "Tidak dipotong melalui payroll" },
];

export const EMPLOYEE_STATUS_OPTIONS: EmployeeStatus[] = ["Aktif", "Cuti", "Nonaktif", "Resign"];

export const CONTRACT_TYPE_OPTIONS: { value: ContractType; label: string }[] = [
  { value: "PKWT", label: "PKWT (Kontrak)" },
  { value: "PKWTT", label: "PKWTT (Tetap)" },
  { value: "Harian", label: "Harian Lepas" },
];

export function formatBpjsTkLabel(seg?: BpjsTkSegment): string {
  if (seg === "PU") return "PU (JKK, JKM, JHT, JP)";
  if (seg === "BPU") return "BPU (JKK & JKM)";
  return "Belum Terdaftar";
}

export function formatBpjsKesLabel(status?: BpjsKesStatus): string {
  if (status === "PPU") return "PPU (Perusahaan)";
  if (status === "Mandiri/PBI") return "Mandiri / PBI";
  return "Belum Terdaftar";
}

/** Parse YYYY-MM-DD safely into UTC date to prevent timezone drift. */
function parseYmd(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

/** Auto-calculate age in full years from date of birth. */
export function computeAgeYears(tglLahir?: string, refDate?: string): string {
  const dob = parseYmd(tglLahir);
  const ref = parseYmd(refDate) || new Date();
  if (!dob) return "-";
  let years = ref.getUTCFullYear() - dob.getUTCFullYear();
  const mDiff = ref.getUTCMonth() - dob.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && ref.getUTCDate() < dob.getUTCDate())) {
    years -= 1;
  }
  if (years < 0 || years > 120) return "-";
  return `${years} tahun`;
}

/** Auto-calculate tenure label ("2 thn 3 bln" / "5 bln" / "< 1 bln") from join date to exitDate or refDate. */
export function computeTenureLabel(tglJoin?: string, exitDate?: string, refDate?: string): string {
  const start = parseYmd(tglJoin);
  const end = parseYmd(exitDate) || parseYmd(refDate) || new Date();
  if (!start) return "-";
  let months =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - start.getUTCMonth());
  if (end.getUTCDate() < start.getUTCDate()) {
    months -= 1;
  }
  if (months < 0) return "-";
  if (months === 0) return "< 1 bulan";
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  if (years > 0 && remMonths > 0) return `${years} thn ${remMonths} bln`;
  if (years > 0) return `${years} tahun`;
  return `${remMonths} bulan`;
}

export function normalizeGender(raw?: string): GenderCode | undefined {
  const v = (raw || "").trim().toLowerCase();
  if (!v) return undefined;
  if (v === "l" || v.startsWith("laki") || v === "m" || v === "pria") return "L";
  if (v === "p" || v.startsWith("perem") || v === "f" || v === "wanita") return "P";
  return undefined;
}

export function normalizeReligion(raw?: string): ReligionType | undefined {
  const v = (raw || "").trim().toLowerCase();
  if (!v) return undefined;
  const hit = RELIGION_OPTIONS.find((r) => r.toLowerCase() === v || v.includes(r.toLowerCase()));
  if (hit) return hit;
  if (v.includes("protestan")) return "Kristen";
  if (v.includes("budha") || v.includes("buddha")) return "Buddha";
  if (v.includes("konghucu") || v.includes("khonghucu")) return "Konghucu";
  return undefined;
}

export function normalizePtkp(raw?: string): PtkpStatus | undefined {
  const v = (raw || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!v) return undefined;
  const hit = PTKP_OPTIONS.find((p) => p === v);
  if (hit) return hit;
  const cleaned = v.replace(/[^TK0123]/g, "");
  if (/^(TK|K)[0-3]$/.test(cleaned)) {
    const formatted = `${cleaned.slice(0, -1)}/${cleaned.slice(-1)}` as PtkpStatus;
    return PTKP_OPTIONS.includes(formatted) ? formatted : undefined;
  }
  return undefined;
}

export function normalizeBoolSudah(raw?: string): boolean | undefined {
  const v = (raw || "").trim().toLowerCase();
  if (!v) return undefined;
  if (["sudah", "ya", "yes", "1", "terima", "diterima", "ada", "ok", "v", "✓", "true"].some((k) => v === k || v.includes("sudah") || v.includes("terima"))) {
    return true;
  }
  if (["belum", "tidak", "no", "0", "-", "blm", "false"].some((k) => v === k || v.includes("belum"))) {
    return false;
  }
  return undefined;
}

export function normalizeBpjsTkSegment(raw?: string): BpjsTkSegment | undefined {
  const v = (raw || "").trim().toUpperCase();
  if (!v) return undefined;
  if (v === "PU" || (v.includes("PENERIMA UPAH") && !v.includes("BUKAN"))) return "PU";
  if (v === "BPU" || v.includes("BUKAN PENERIMA") || v.includes("JKK") || v.includes("JKM")) return "BPU";
  if (v.includes("BELUM") || v === "-" || v === "TIDAK" || v === "NONE") return "none";
  return undefined;
}

export function normalizeBpjsKesStatus(raw?: string): BpjsKesStatus | undefined {
  const v = (raw || "").trim().toUpperCase();
  if (!v) return undefined;
  if (v === "PPU" || v.includes("PERUSAHAAN")) return "PPU";
  if (v.includes("MANDIRI") || v.includes("PBI") || v.includes("PRIBADI")) return "Mandiri/PBI";
  if (v.includes("BELUM") || v === "-" || v === "TIDAK" || v === "NONE") return "none";
  return undefined;
}

export function normalizeShirtSize(raw?: string): ShirtSize | undefined {
  const v = (raw || "").trim().toUpperCase();
  if (!v) return undefined;
  if (v === "2XL") return "XXL";
  if (v === "3XL") return "XXXL";
  return SHIRT_SIZE_OPTIONS.find((s) => s === v);
}

export function normalizeContractType(raw?: string): ContractType | undefined {
  const v = (raw || "").trim().toUpperCase();
  if (!v) return undefined;
  if (v.includes("PKWTT") || v.includes("TETAP")) return "PKWTT";
  if (v.includes("PKWT") || v.includes("KONTRAK")) return "PKWT";
  if (v.includes("HARIAN") || v.includes("LEPAS") || v.includes("FREELANCE")) return "Harian";
  return undefined;
}

export function normalizeEmployeeStatus(raw?: string): EmployeeStatus | undefined {
  const v = (raw || "").trim().toLowerCase();
  if (!v) return undefined;
  if (v === "aktif" || v === "active" || v === "on") return "Aktif";
  if (v === "cuti") return "Cuti";
  if (v === "resign" || v === "keluar" || v === "off") return "Resign";
  if (v === "nonaktif" || v === "non-aktif" || v === "inactive") return "Nonaktif";
  return undefined;
}

export function formatBankDisplay(bank?: string, noRek?: string, namaRek?: string): string {
  const cleanBank = (bank || "").trim();
  const cleanNo = (noRek || "").trim();
  const hasBank = Boolean(cleanBank && cleanBank !== "-");
  const hasNo = Boolean(cleanNo && cleanNo !== "-");
  if (!hasBank && !hasNo) return "Belum ada rekening";
  const parts = [hasBank ? cleanBank : "", hasNo ? cleanNo : ""].filter(Boolean).join(" ");
  if (namaRek && namaRek.trim()) return `${parts} a.n. ${namaRek.trim()}`;
  return parts || "Belum ada rekening";
}

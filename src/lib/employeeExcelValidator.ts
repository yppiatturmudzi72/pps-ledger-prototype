import type {
  BpjsKesStatus,
  BpjsTkSegment,
  ContractType,
  Employee,
  EmployeeStatus,
  GenderCode,
  LocationItem,
  PtkpStatus,
  ReligionType,
  SalaryStructure,
  ShiftDefinition,
  ShirtSize,
  WorkRule,
} from "./types";
import {
  normalizeBoolSudah,
  normalizeBpjsKesStatus,
  normalizeBpjsTkSegment,
  normalizeContractType,
  normalizeEmployeeStatus,
  normalizeGender,
  normalizePtkp,
  normalizeReligion,
  normalizeShirtSize,
} from "./employeeMeta";
import { TODAY_DATE } from "./seed";
import { getShiftsForLocation } from "./workRules";

export interface EmployeeExcelImportRowInput {
  noId?: string;
  nik: string;
  noKk?: string;
  nama: string;
  status?: string;
  lokasi?: string;
  contractType?: string;
  bagian?: string;
  jabatan?: string;
  bank?: string;
  noRek?: string;
  namaRek?: string;
  noHp?: string;
  email?: string;
  tglJoin?: string;
  tglKeluar?: string;
  statusReason?: string;
  tempatLahir?: string;
  tglLahir?: string;
  alamat?: string;
  pendidikan?: string;
  agama?: string;
  jenisKelamin?: string;
  ibuKandung?: string;
  ptkpStatus?: string;
  ukuranBaju?: string;
  seragam?: string;
  nameTag?: string;
  bpjsTkSegment?: string;
  bpjsTkNumber?: string;
  bpjsKesStatus?: string;
  bpjsKesNumber?: string;
  salaryStructure?: string;
  workRule?: string;
  defaultShift?: string;
  contractNumber?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  annualLeaveQuota?: string;
}

export interface ExcelFieldIssue {
  field: string;
  label: string;
  rawValue: string;
  reason: string;
}

export interface SanitizedEmployeeImportPayload {
  noId?: string;
  nik: string;
  noKk: string;
  nama: string;
  bagian?: string;
  jabatan?: string;
  tempatLahir: string;
  tglLahir: string;
  alamat: string;
  noHp: string;
  email?: string;
  pendidikan: string;
  agama?: ReligionType;
  jenisKelamin?: GenderCode;
  ibuKandung: string;
  ptkpStatus: PtkpStatus;
  tglJoin: string;
  tglKeluar?: string;
  statusReason?: string;
  lokasiId: string;
  lokasiLabel: string;
  salaryStructureId?: string;
  workRuleId?: string;
  defaultShiftId?: string;
  bank: string;
  noRek: string;
  namaRek?: string;
  ukuranBaju?: ShirtSize;
  seragamSudah?: boolean;
  nameTagSudah?: boolean;
  bpjsTkSegment: BpjsTkSegment;
  bpjsTkNumber?: string;
  bpjsKesStatus: BpjsKesStatus;
  bpjsKesNumber?: string;
  contractType?: ContractType;
  contractNumber?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  annualLeaveQuota?: number;
  status: EmployeeStatus;
}

export interface ValidatedEmployeeImportRow {
  index: number;
  /** 1-based data row index for display (Baris Data #1, #2, ...) */
  rowNumber: number;
  raw: EmployeeExcelImportRowInput;
  valid: boolean;
  issues: ExcelFieldIssue[];
  invalidFields: string[];
  sanitized: SanitizedEmployeeImportPayload;
}

export interface EmployeeExcelValidationContext {
  mode: "cepat" | "lengkap";
  existingEmployees: Employee[];
  availableLocations: LocationItem[];
  allLocations: LocationItem[];
  defaultLocId: string;
  banks: string[];
  salaryStructures: SalaryStructure[];
  workRules: WorkRule[];
  shifts: ShiftDefinition[];
}

function isValidIsoCalendarDate(iso: string): boolean {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1920 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === mo - 1 &&
    dt.getUTCDate() === d
  );
}

export function normalizeExcelDateStrict(raw?: string): string | null {
  const s = (raw || "").trim();
  if (!s) return null;
  let candidate: string | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    candidate = s;
  } else {
    const ymdSlash = s.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
    if (ymdSlash) {
      candidate = `${ymdSlash[1]}-${ymdSlash[2].padStart(2, "0")}-${ymdSlash[3].padStart(2, "0")}`;
    } else {
      const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
      if (dmy) {
        candidate = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
      }
    }
  }
  if (!candidate || !isValidIsoCalendarDate(candidate)) return null;
  return candidate;
}

export function normalizePendidikanStrict(raw?: string): string | null {
  const s = (raw || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!s) return null;
  if (s === "SD") return "SD";
  if (s === "SMP" || s === "SLTP") return "SMP";
  if (s === "SMA" || s === "SMK" || s === "SMA/SMK" || s === "SLTA" || s === "MA") return "SMA/SMK";
  if (s === "D3" || s === "D1" || s === "D2" || s.includes("DIPLOMA")) return "D3";
  if (s === "S1" || s === "D4" || s.includes("SARJANA")) return "S1";
  if (s === "S2" || s === "S3" || s.includes("MAGISTER")) return "S2";
  return null;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmployeeExcelRows(
  rows: EmployeeExcelImportRowInput[],
  ctx: EmployeeExcelValidationContext
): ValidatedEmployeeImportRow[] {
  const isFull = ctx.mode === "lengkap";
  const existingNiks = new Set(
    ctx.existingEmployees
      .map((e) => e.nik.trim())
      .filter((v) => v.length > 0)
  );
  const seenFileNiks = new Set<string>();

  return rows.map((raw, index) => {
    const issues: ExcelFieldIssue[] = [];
    const addIssue = (field: string, label: string, rawValue: string, reason: string) => {
      issues.push({ field, label, rawValue, reason });
    };

    const noId = (raw.noId || "").trim() || undefined;
    const rawNama = (raw.nama || "").trim();
    const nama = rawNama;
    if (!nama) {
      addIssue("nama", "Nama", "", "Nama wajib diisi.");
    }

    // NIK validation (16 digits & unique)
    const rawNikTrim = (raw.nik || "").trim();
    const nikDigits = rawNikTrim.replace(/\D/g, "");
    let nik = "";
    if (!rawNikTrim) {
      addIssue("nik", "NIK", "", "NIK wajib diisi (tepat 16 digit angka).");
    } else if (nikDigits.length !== 16 || /[^\d\s.-]/.test(rawNikTrim)) {
      addIssue(
        "nik",
        "NIK",
        rawNikTrim,
        `NIK harus tepat 16 digit angka (terbaca ${nikDigits.length} digit).`
      );
    } else if (existingNiks.has(nikDigits)) {
      addIssue(
        "nik",
        "NIK",
        rawNikTrim,
        `NIK ${nikDigits} sudah terdaftar di sistem.`
      );
    } else if (seenFileNiks.has(nikDigits)) {
      addIssue(
        "nik",
        "NIK",
        rawNikTrim,
        `NIK ${nikDigits} duplikat dengan baris sebelumnya di file ini.`
      );
    } else {
      nik = nikDigits;
      seenFileNiks.add(nikDigits);
    }

    // No KK validation
    const rawKkTrim = (raw.noKk || "").trim();
    const kkDigits = rawKkTrim.replace(/\D/g, "");
    let noKk = "";
    if (rawKkTrim) {
      if (kkDigits.length !== 16 || /[^\d\s.-]/.test(rawKkTrim)) {
        addIssue(
          "noKk",
          "No. KK",
          rawKkTrim,
          `No. KK harus tepat 16 digit angka (terbaca ${kkDigits.length} digit).`
        );
      } else {
        noKk = kkDigits;
      }
    } else if (isFull) {
      addIssue("noKk", "No. KK", "", "No. KK (16 digit) wajib diisi pada Template Lengkap.");
    } else {
      // Template Cepat: kosong berarti otomatis mengikuti NIK (jika NIK valid)
      noKk = nik;
    }

    // Status karyawan
    const rawStatus = (raw.status || "").trim();
    let statusVal: EmployeeStatus = "Aktif";
    if (rawStatus) {
      const parsedStatus = normalizeEmployeeStatus(rawStatus);
      if (!parsedStatus) {
        addIssue(
          "status",
          "Status",
          rawStatus,
          `Status "${rawStatus}" tidak dikenal. Pilih: Aktif, Cuti, Nonaktif, atau Resign.`
        );
      } else {
        statusVal = parsedStatus;
      }
    }

    // Lokasi / Unit Penempatan
    const rawLokasi = (raw.lokasi || "").trim();
    let lokasiId = ctx.defaultLocId;
    let lokasiLabel =
      ctx.allLocations.find((l) => l.id === ctx.defaultLocId)?.nama || "Default";
    if (rawLokasi) {
      const needle = rawLokasi.toLowerCase();
      const matched = ctx.availableLocations.find(
        (l) =>
          l.id.toLowerCase() === needle ||
          l.kode.toLowerCase() === needle ||
          l.nama.toLowerCase() === needle ||
          l.nama.toLowerCase().includes(needle)
      );
      if (!matched) {
        addIssue(
          "lokasi",
          "Lokasi / Unit",
          rawLokasi,
          `Lokasi "${rawLokasi}" tidak ditemukan atau di luar cakupan Anda.`
        );
        lokasiId = "";
        lokasiLabel = "";
      } else {
        lokasiId = matched.id;
        lokasiLabel = matched.nama;
      }
    }
    const chosenLoc = lokasiId
      ? ctx.allLocations.find((l) => l.id === lokasiId)
      : undefined;

    // Status Pekerja (Contract Type)
    const rawContractType = (raw.contractType || "").trim();
    let contractType: ContractType | undefined;
    if (rawContractType) {
      const parsed = normalizeContractType(rawContractType);
      if (!parsed) {
        addIssue(
          "contractType",
          "Status Pekerja",
          rawContractType,
          `Status pekerja "${rawContractType}" tidak sesuai. Pilih: PKWT, PKWTT, atau Harian.`
        );
      } else {
        contractType = parsed;
      }
    }

    const bagian = (raw.bagian || "").trim() || undefined;
    const jabatan = (raw.jabatan || "").trim() || undefined;
    const statusReason = (raw.statusReason || "").trim() || undefined;

    // Tanggal Join
    const rawTglJoin = (raw.tglJoin || "").trim();
    let tglJoin = TODAY_DATE;
    if (rawTglJoin) {
      const parsed = normalizeExcelDateStrict(rawTglJoin);
      if (!parsed) {
        addIssue(
          "tglJoin",
          "Tanggal Join",
          rawTglJoin,
          `Format tanggal "${rawTglJoin}" tidak valid. Gunakan YYYY-MM-DD atau DD/MM/YYYY.`
        );
        tglJoin = "";
      } else {
        tglJoin = parsed;
      }
    }

    // Tanggal Keluar
    const rawTglKeluar = (raw.tglKeluar || "").trim();
    let tglKeluar: string | undefined;
    if (rawTglKeluar) {
      const parsed = normalizeExcelDateStrict(rawTglKeluar);
      if (!parsed) {
        addIssue(
          "tglKeluar",
          "Tanggal Keluar",
          rawTglKeluar,
          `Format tanggal keluar "${rawTglKeluar}" tidak valid (gunakan YYYY-MM-DD atau DD/MM/YYYY).`
        );
      } else {
        tglKeluar = parsed;
      }
    }

    // Tempat & Tanggal Lahir
    const tempatLahir = (raw.tempatLahir || "").trim();
    if (isFull && !tempatLahir) {
      addIssue("tempatLahir", "Tempat Lahir", "", "Tempat lahir wajib diisi pada Template Lengkap.");
    }

    const rawTglLahir = (raw.tglLahir || "").trim();
    let tglLahir = "";
    if (rawTglLahir) {
      const parsed = normalizeExcelDateStrict(rawTglLahir);
      if (!parsed) {
        addIssue(
          "tglLahir",
          "Tanggal Lahir",
          rawTglLahir,
          `Format tanggal lahir "${rawTglLahir}" tidak valid (gunakan YYYY-MM-DD atau DD/MM/YYYY).`
        );
      } else {
        tglLahir = parsed;
      }
    } else if (isFull) {
      addIssue("tglLahir", "Tanggal Lahir", "", "Tanggal lahir wajib diisi pada Template Lengkap.");
    }

    // Pendidikan
    const rawPendidikan = (raw.pendidikan || "").trim();
    let pendidikan = isFull ? "" : "SMA/SMK";
    if (rawPendidikan) {
      const parsed = normalizePendidikanStrict(rawPendidikan);
      if (!parsed) {
        addIssue(
          "pendidikan",
          "Pendidikan",
          rawPendidikan,
          `Pendidikan "${rawPendidikan}" tidak sesuai. Pilih: SD, SMP, SMA/SMK, D3, S1, atau S2.`
        );
        pendidikan = "";
      } else {
        pendidikan = parsed;
      }
    } else if (!isFull) {
      pendidikan = "SMA/SMK";
    }

    // Agama
    const rawAgama = (raw.agama || "").trim();
    let agama: ReligionType | undefined;
    if (rawAgama) {
      const parsed = normalizeReligion(rawAgama);
      if (!parsed) {
        addIssue(
          "agama",
          "Agama",
          rawAgama,
          `Agama "${rawAgama}" tidak sesuai. Pilih: Islam, Kristen, Katolik, Hindu, Buddha, atau Konghucu.`
        );
      } else {
        agama = parsed;
      }
    }

    // Jenis Kelamin
    const rawGender = (raw.jenisKelamin || "").trim();
    let jenisKelamin: GenderCode | undefined;
    if (rawGender) {
      const parsed = normalizeGender(rawGender);
      if (!parsed) {
        addIssue(
          "jenisKelamin",
          "Jenis Kelamin",
          rawGender,
          `Jenis kelamin "${rawGender}" tidak sesuai. Isi: L atau P.`
        );
      } else {
        jenisKelamin = parsed;
      }
    }

    // Alamat
    const alamat = (raw.alamat || "").trim();
    if (isFull && !alamat) {
      addIssue("alamat", "Alamat", "", "Alamat wajib diisi pada Template Lengkap.");
    }

    // No HP
    const rawHpTrim = (raw.noHp || "").trim();
    const hpDigits = rawHpTrim.replace(/\D/g, "");
    let noHp = "";
    if (rawHpTrim) {
      if (hpDigits.length < 10 || hpDigits.length > 15 || /[^\d\s+()-]/.test(rawHpTrim)) {
        addIssue(
          "noHp",
          "No. HP / WA",
          rawHpTrim,
          `No. HP harus 10–15 digit angka (terbaca ${hpDigits.length} digit).`
        );
      } else {
        noHp = hpDigits;
      }
    } else if (isFull) {
      addIssue("noHp", "No. HP / WA", "", "No. HP wajib diisi (10–15 digit) pada Template Lengkap.");
    }

    // Email
    const rawEmail = (raw.email || "").trim();
    let email: string | undefined;
    if (rawEmail) {
      if (!SIMPLE_EMAIL_RE.test(rawEmail)) {
        addIssue("email", "Email", rawEmail, `Format email "${rawEmail}" tidak valid.`);
      } else {
        email = rawEmail;
      }
    }

    // Ibu Kandung
    const ibuKandung = (raw.ibuKandung || "").trim();
    if (isFull && !ibuKandung) {
      addIssue("ibuKandung", "Ibu Kandung", "", "Nama ibu kandung wajib diisi pada Template Lengkap.");
    }

    // PTKP
    const rawPtkp = (raw.ptkpStatus || "").trim();
    let ptkpStatus: PtkpStatus = "TK/0";
    if (rawPtkp) {
      const parsed = normalizePtkp(rawPtkp);
      if (!parsed) {
        addIssue(
          "ptkpStatus",
          "PTKP",
          rawPtkp,
          `Status PTKP "${rawPtkp}" tidak sesuai. Pilih: TK/0–TK/3 atau K/0–K/3.`
        );
      } else {
        ptkpStatus = parsed;
      }
    }

    // Bank & No Rekening
    const rawBank = (raw.bank || "").trim();
    const matchedBank = rawBank
      ? ctx.banks.find((b) => b.toLowerCase() === rawBank.toLowerCase()) || rawBank
      : "";
    const rawRekTrim = (raw.noRek || "").trim();
    const rekDigits = rawRekTrim.replace(/\D/g, "");
    let noRek = "";
    if (rawRekTrim) {
      if (rekDigits.length < 6 || rekDigits.length > 20 || /[^\d\s.-]/.test(rawRekTrim)) {
        addIssue(
          "noRek",
          "No. Rekening",
          rawRekTrim,
          `No. Rekening harus 6–20 digit angka (terbaca ${rekDigits.length} digit).`
        );
      } else {
        noRek = rekDigits;
      }
    }
    const namaRek = (raw.namaRek || "").trim() || undefined;

    // Ukuran Baju, Seragam, Name Tag
    const rawBaju = (raw.ukuranBaju || "").trim();
    let ukuranBaju: ShirtSize | undefined;
    if (rawBaju) {
      const parsed = normalizeShirtSize(rawBaju);
      if (!parsed) {
        addIssue(
          "ukuranBaju",
          "Ukuran Baju",
          rawBaju,
          `Ukuran baju "${rawBaju}" tidak sesuai. Pilih: S, M, L, XL, XXL, atau XXXL.`
        );
      } else {
        ukuranBaju = parsed;
      }
    }

    const rawSeragam = (raw.seragam || "").trim();
    let seragamSudah: boolean | undefined;
    if (rawSeragam) {
      const parsed = normalizeBoolSudah(rawSeragam);
      if (parsed === undefined) {
        addIssue(
          "seragam",
          "Seragam",
          rawSeragam,
          `Isian seragam "${rawSeragam}" tidak sesuai. Pilih: Sudah atau Belum.`
        );
      } else {
        seragamSudah = parsed;
      }
    }

    const rawNameTag = (raw.nameTag || "").trim();
    let nameTagSudah: boolean | undefined;
    if (rawNameTag) {
      const parsed = normalizeBoolSudah(rawNameTag);
      if (parsed === undefined) {
        addIssue(
          "nameTag",
          "Name Tag",
          rawNameTag,
          `Isian name tag "${rawNameTag}" tidak sesuai. Pilih: Sudah atau Belum.`
        );
      } else {
        nameTagSudah = parsed;
      }
    }

    // BPJS TK & Kesehatan
    const rawBpjsTk = (raw.bpjsTkSegment || "").trim();
    let bpjsTkSegment: BpjsTkSegment = "none";
    if (rawBpjsTk) {
      const parsed = normalizeBpjsTkSegment(rawBpjsTk);
      if (!parsed) {
        addIssue(
          "bpjsTkSegment",
          "BPJS TK",
          rawBpjsTk,
          `Segmen BPJS TK "${rawBpjsTk}" tidak sesuai. Pilih: Belum Terdaftar, PU, atau BPU.`
        );
      } else {
        bpjsTkSegment = parsed;
      }
    }
    const bpjsTkNumber = (raw.bpjsTkNumber || "").trim() || undefined;

    const rawBpjsKes = (raw.bpjsKesStatus || "").trim();
    let bpjsKesStatus: BpjsKesStatus = "none";
    if (rawBpjsKes) {
      const parsed = normalizeBpjsKesStatus(rawBpjsKes);
      if (!parsed) {
        addIssue(
          "bpjsKesStatus",
          "BPJS Kesehatan",
          rawBpjsKes,
          `Status BPJS Kes "${rawBpjsKes}" tidak sesuai. Pilih: Belum Terdaftar, PPU, atau Mandiri/PBI.`
        );
      } else {
        bpjsKesStatus = parsed;
      }
    }
    const bpjsKesNumber = (raw.bpjsKesNumber || "").trim() || undefined;

    // Struktur Gaji
    const rawStruct = (raw.salaryStructure || "").trim();
    let salaryStructureId: string | undefined;
    if (rawStruct) {
      const needle = rawStruct.toLowerCase();
      if (!["default", "-", "ikutilokasi", "ikuti default"].includes(needle.replace(/\s+/g, ""))) {
        const locStructures = (ctx.salaryStructures || []).filter(
          (s) => s.active && (!s.lokasiId || s.lokasiId === lokasiId)
        );
        const matchedStruct =
          locStructures.find(
            (s) =>
              s.id.toLowerCase() === needle ||
              s.nama.toLowerCase() === needle ||
              s.nama.toLowerCase().includes(needle)
          ) ||
          (ctx.salaryStructures || []).find(
            (s) =>
              s.active &&
              (s.id.toLowerCase() === needle ||
                s.nama.toLowerCase() === needle ||
                s.nama.toLowerCase().includes(needle))
          );
        if (!matchedStruct) {
          addIssue(
            "salaryStructure",
            "Struktur Gaji",
            rawStruct,
            `Struktur gaji "${rawStruct}" tidak ditemukan di sistem.`
          );
        } else {
          salaryStructureId = matchedStruct.id;
        }
      }
    }

    // Skema Kerja
    const rawWorkRule = (raw.workRule || "").trim();
    let workRuleId: string | undefined;
    if (rawWorkRule) {
      const needle = rawWorkRule.toLowerCase();
      if (!["default", "-", "ikuti default"].includes(needle)) {
        const matchedRule = ctx.workRules.find(
          (wr) =>
            wr.id.toLowerCase() === needle ||
            wr.nama.toLowerCase() === needle ||
            wr.nama.toLowerCase().includes(needle)
        );
        if (!matchedRule) {
          addIssue(
            "workRule",
            "Skema Kerja",
            rawWorkRule,
            `Skema kerja "${rawWorkRule}" tidak ditemukan di sistem.`
          );
        } else {
          workRuleId = matchedRule.id;
        }
      }
    }

    // Shift Default
    const locShifts = getShiftsForLocation(ctx.shifts, chosenLoc);
    const rawShift = (raw.defaultShift || "").trim();
    let defaultShiftId: string | undefined = isFull
      ? locShifts[0]?.id || ctx.shifts[0]?.id
      : undefined;
    if (rawShift) {
      const needle = rawShift.toLowerCase();
      if (!["default", "-"].includes(needle)) {
        const matchedShift =
          locShifts.find(
            (sh) =>
              sh.id.toLowerCase() === needle ||
              sh.nama.toLowerCase() === needle ||
              sh.nama.toLowerCase().includes(needle)
          ) ||
          ctx.shifts.find(
            (sh) =>
              sh.id.toLowerCase() === needle ||
              sh.nama.toLowerCase() === needle ||
              sh.nama.toLowerCase().includes(needle)
          );
        if (!matchedShift) {
          addIssue(
            "defaultShift",
            "Shift Default",
            rawShift,
            `Shift default "${rawShift}" tidak ditemukan di sistem.`
          );
          defaultShiftId = undefined;
        } else {
          defaultShiftId = matchedShift.id;
        }
      }
    }

    // Kontrak & Kuota Cuti
    const contractNumber = (raw.contractNumber || "").trim() || undefined;
    const rawContractStart = (raw.contractStartDate || "").trim();
    let contractStartDate: string | undefined;
    if (rawContractStart) {
      const parsed = normalizeExcelDateStrict(rawContractStart);
      if (!parsed) {
        addIssue(
          "contractStartDate",
          "Mulai Kontrak",
          rawContractStart,
          `Format tanggal mulai kontrak "${rawContractStart}" tidak valid.`
        );
      } else {
        contractStartDate = parsed;
      }
    }

    const rawContractEnd = (raw.contractEndDate || "").trim();
    let contractEndDate: string | undefined;
    if (rawContractEnd) {
      const parsed = normalizeExcelDateStrict(rawContractEnd);
      if (!parsed) {
        addIssue(
          "contractEndDate",
          "Berakhir Kontrak",
          rawContractEnd,
          `Format tanggal berakhir kontrak "${rawContractEnd}" tidak valid.`
        );
      } else {
        contractEndDate = parsed;
      }
    }

    const rawQuotaStr = (raw.annualLeaveQuota || "").trim();
    let annualLeaveQuota: number | undefined;
    if (rawQuotaStr) {
      const cleaned = rawQuotaStr.replace(/,/g, ".");
      const num = Number(cleaned);
      if (!Number.isFinite(num) || num < 0 || num > 60) {
        addIssue(
          "annualLeaveQuota",
          "Kuota Cuti",
          rawQuotaStr,
          `Kuota cuti "${rawQuotaStr}" harus berupa angka 0–60.`
        );
      } else {
        annualLeaveQuota = Math.round(num);
      }
    }

    return {
      index,
      rowNumber: index + 1,
      raw,
      valid: issues.length === 0,
      issues,
      invalidFields: issues.map((i) => i.field),
      sanitized: {
        noId,
        nik,
        noKk,
        nama,
        bagian,
        jabatan,
        tempatLahir,
        tglLahir,
        alamat,
        noHp,
        email,
        pendidikan,
        agama,
        jenisKelamin,
        ibuKandung,
        ptkpStatus,
        tglJoin,
        tglKeluar: statusVal === "Resign" || statusVal === "Nonaktif" ? tglKeluar : undefined,
        statusReason: statusVal === "Aktif" ? undefined : statusReason,
        lokasiId,
        lokasiLabel,
        salaryStructureId,
        workRuleId,
        defaultShiftId,
        bank: matchedBank,
        noRek,
        namaRek,
        ukuranBaju,
        seragamSudah,
        nameTagSudah,
        bpjsTkSegment,
        bpjsTkNumber,
        bpjsKesStatus,
        bpjsKesNumber,
        contractType,
        contractNumber,
        contractStartDate,
        contractEndDate,
        annualLeaveQuota,
        status: statusVal,
      },
    };
  });
}

/** Return human-readable list of key profile fields still empty on an employee record (e.g. after force-import). */
export function getMissingEmployeeFields(emp: Employee): string[] {
  const missing: string[] = [];
  if (!emp.nama?.trim()) missing.push("Nama");
  if (!emp.nik?.trim() || emp.nik.trim().length !== 16) missing.push("NIK");
  if (!emp.lokasiId?.trim()) missing.push("Lokasi / Unit");
  if (!emp.noKk?.trim() || emp.noKk.trim().length !== 16) missing.push("No. KK");
  if (!emp.noHp?.trim() || emp.noHp.trim().length < 10) missing.push("No. HP");
  if (!emp.tglJoin?.trim()) missing.push("Tanggal Join");
  return missing;
}

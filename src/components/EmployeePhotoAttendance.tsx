"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CalendarPlus,
  Crosshair,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Lock,
  Image as ImageIcon,
  ChevronRight,
  Loader2,
  X,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, TODAY_DATE, calcAutoShiftDuration, fmtDateId, fmtMonthId, fmtRp, haversineMeters } from "@/lib/seed";
import type { AttendanceGpsMode, AttendanceRecord, Employee, LocationItem } from "@/lib/types";
import {
  calcDailyWageByRule,
  calcLateMinutes,
  formatLatePenaltySummary,
  resolveEmployeeShiftForDate,
  resolveEmployeeWorkRule,
} from "@/lib/workRules";
import { resolveEmployeeSalaryStructure } from "@/lib/payrollConfig";
import { ATTENDANCE_GPS_MODE_LABELS } from "@/lib/staffConfig";
import { StatusBadge } from "./ui";

interface GpsFix {
  lat: number;
  lng: number;
  accuracy: number;
  distanceMeters: number;
  isSimulated: boolean;
}

function formatLiveClock(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/** Tambahkan stempel waktu, nama karyawan, pabrik & koordinat GPS ke foto selfie. */
function drawWatermark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  empName: string,
  locName: string,
  fix: GpsFix | null
) {
  const barH = Math.max(76, Math.round(h * 0.22));
  const grad = ctx.createLinearGradient(0, h - barH - 24, 0, h);
  grad.addColorStop(0, "rgba(15, 45, 82, 0)");
  grad.addColorStop(0.28, "rgba(15, 45, 82, 0.78)");
  grad.addColorStop(1, "rgba(15, 45, 82, 0.94)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, h - barH - 24, w, barH + 24);

  const now = new Date();
  const timeTxt = `${fmtDateId(TODAY_DATE)} • ${formatLiveClock(now)} WIB`;
  const gpsTxt = fix
    ? `GPS ${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)} • Jarak ${fix.distanceMeters} m`
    : "Lokasi GPS belum terverifikasi";

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `600 ${Math.max(13, Math.round(w * 0.028))}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(`${empName} — ${locName}`, 14, h - barH + 24);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = `500 ${Math.max(11, Math.round(w * 0.022))}px monospace`;
  ctx.fillText(timeTxt, 14, h - barH + 44);
  ctx.fillText(gpsTxt, 14, h - barH + 62);
}

export function EmployeePhotoAttendance({
  emp,
  loc,
  todayRec,
  onOpenPhoto,
  onGoDashboard,
  onOpenLeaveModal,
  mobileCameraTrigger = 0,
}: {
  emp: Employee;
  loc: LocationItem;
  todayRec: AttendanceRecord | undefined;
  onOpenPhoto: (rec: AttendanceRecord) => void;
  onGoDashboard: () => void;
  onOpenLeaveModal?: () => void;
  mobileCameraTrigger?: number;
}) {
  const { data, submitPhotoAttendance, showToast } = useApp();
  const locked = data.settings.payrollLocked;
  const overrideLocked = Boolean(todayRec?.manualOverrideLocked);
  const effectiveLocked = locked || overrideLocked;
  const companyRuleNote = data.settings.attendanceRuleNote?.trim() || "";
  const locRuleNote = loc.attendanceRuleNote?.trim() || "";
  const hasCustomRule = Boolean(companyRuleNote || locRuleNote);
  const hasArchivedTodayPhoto = Boolean(
    todayRec?.archivedEvidence?.photoIn || todayRec?.archivedEvidence?.photoOut
  );

  const locLat = Number.isFinite(loc.lat) ? loc.lat : -6.99325;
  const locLng = Number.isFinite(loc.lng) ? loc.lng : 107.56214;
  const locRadius = loc.radiusMeters > 0 ? loc.radiusMeters : 150;

  const [now, setNow] = useState<Date>(() => new Date());
  const [gps, setGps] = useState<GpsFix | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [mobileCamOpen, setMobileCamOpen] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [catatan, setCatatan] = useState("");
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [reopenMode, setReopenMode] = useState<"in" | "out" | null>(null);

  // Pisahkan ref <video> antara HP (layar penuh) & Laptop/Tablet (inline) agar tidak pernah saling menimpa
  const mobileVideoRef = useRef<HTMLVideoElement | null>(null);
  const desktopVideoRef = useRef<HTMLVideoElement | null>(null);
  const rawPhotoRef = useRef<HTMLCanvasElement | null>(null);
  const activeTargetRef = useRef<"mobile" | "desktop">("desktop");
  const streamRef = useRef<MediaStream | null>(null);
  const lastTriggerRef = useRef<number>(mobileCameraTrigger);

  const hasPhotoIn = Boolean(todayRec?.photoIn);
  const hasPhotoOut = Boolean(todayRec?.photoOut);
  const baseStage: "in" | "out" | "done" = !hasPhotoIn ? "in" : !hasPhotoOut ? "out" : "done";
  const attendanceStage: "in" | "out" | "done" = reopenMode ?? baseStage;

  // Resolusi Shift aktif hari ini (dari Roster Mingguan atau default) & Skema Kerja karyawan
  const shiftInfo = resolveEmployeeShiftForDate(data, emp, TODAY_DATE);
  const activeShift = shiftInfo.shift;
  const workRule = resolveEmployeeWorkRule(data.workRules, data.locations, emp);

  // Hitung durasi shift otomatis + aturan gaji blok / proporsional + estimasi denda keterlambatan
  const firstInTime =
    todayRec?.jamMasuk && todayRec.jamMasuk !== "-" ? todayRec.jamMasuk : activeShift.jamMasuk;
  const autoShift = calcAutoShiftDuration(firstInTime, now);
  const lateMinEstimate =
    todayRec?.lateMinutes ?? calcLateMinutes(activeShift.jamMasuk, firstInTime);
  const liveRuleCalc = calcDailyWageByRule({
    rule: workRule,
    workedMinutes: autoShift.elapsedMinutes,
    lateMinutes: lateMinEstimate,
    approvedOvertimeHours: todayRec?.overtimeHours || 0,
  });
  const autoUpahEstimasi = liveRuleCalc.nominalUpah;

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setGps((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        distanceMeters: haversineMeters(prev.lat, prev.lng, locLat, locLng),
      };
    });
  }, [locLat, locLng]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (mobileVideoRef.current) {
      mobileVideoRef.current.pause();
      mobileVideoRef.current.srcObject = null;
    }
    if (desktopVideoRef.current) {
      desktopVideoRef.current.pause();
      desktopVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraReady(false);
    setCameraLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Sinkronkan stream ke elemen <video> aktif (baik layar penuh HP maupun kotak Laptop/Tablet)
  useEffect(() => {
    if (!cameraActive || !streamRef.current) return;
    const video = activeTargetRef.current === "mobile" ? mobileVideoRef.current : desktopVideoRef.current;
    if (!video) return;
    if (video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
    }
    video.muted = true;
    video.playsInline = true;
    void video.play().catch(() => {});
  }, [cameraActive, mobileCamOpen]);

  const detectRealGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Perangkat/browser tidak mendukung GPS.");
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const dist = haversineMeters(lat, lng, locLat, locLng);
        setGps({
          lat,
          lng,
          accuracy: Math.round(pos.coords.accuracy || 15),
          distanceMeters: dist,
          isSimulated: false,
        });
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setGpsError("Akses GPS ditolak atau sinyal tidak ditemukan. Aktifkan izin lokasi browser.");
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
    );
  }, [locLat, locLng]);

  const simulateGps = (inside: boolean) => {
    setGpsError(null);
    const offsetLat = inside ? 0.00016 : 0.0058;
    const offsetLng = inside ? 0.00011 : 0.0021;
    const lat = Number((locLat + offsetLat).toFixed(6));
    const lng = Number((locLng + offsetLng).toFixed(6));
    const dist = haversineMeters(lat, lng, locLat, locLng);
    setGps({
      lat,
      lng,
      accuracy: 8,
      distanceMeters: dist,
      isSimulated: true,
    });
    showToast(
      inside
        ? `Lokasi uji diset di dalam area ${loc.nama} (${dist} m).`
        : `Lokasi uji diset di luar radius pabrik (${dist} m).`
    );
  };

  /** Mulai kamera selfie depan langsung (KHUSUS SELFIE, tanpa galeri/file picker). */
  const startSelfieCamera = useCallback(
    async (target: "mobile" | "desktop") => {
      activeTargetRef.current = target;
      setCameraError(null);
      setSubmitErr(null);
      setPhotoDataUrl(null);
      rawPhotoRef.current = null;
      stopCamera();

      if (target === "mobile") {
        setMobileCamOpen(true);
      }

      if (!gps) {
        detectRealGps();
      }

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Browser ini tidak mendukung kamera selfie langsung. Gunakan Chrome/Safari versi terbaru pada koneksi HTTPS."
        );
        return;
      }

      setCameraLoading(true);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: "user" },
              width: { ideal: target === "mobile" ? 720 : 640 },
              height: { ideal: target === "mobile" ? 960 : 480 },
            },
            audio: false,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: "user" },
              audio: false,
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          }
        }

        streamRef.current = stream;
        setCameraLoading(false);
        setCameraActive(true);

        const video = target === "mobile" ? mobileVideoRef.current : desktopVideoRef.current;
        if (video) {
          video.srcObject = stream;
          video.muted = true;
          video.playsInline = true;
          try {
            await video.play();
          } catch {
            // Ditangani oleh useEffect & onLoadedMetadata
          }
          if (video.videoWidth > 0 || video.readyState >= 2) {
            setCameraReady(true);
          }
        }
      } catch (err) {
        setCameraLoading(false);
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
          setCameraError(
            "Izin kamera selfie ditolak oleh browser. Aktifkan izin Kamera pada pengaturan browser lalu klik Coba Lagi."
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCameraError("Kamera depan / webcam tidak ditemukan pada perangkat ini.");
        } else {
          setCameraError("Kamera selfie gagal dibuka. Pastikan kamera tidak sedang digunakan aplikasi lain.");
        }
      }
    },
    [detectRealGps, gps, stopCamera]
  );

  // Jika pengguna mengetuk tombol kamera tengah di HP saat sudah di halaman Absen -> langsung buka layar penuh kamera selfie
  useEffect(() => {
    if (mobileCameraTrigger === lastTriggerRef.current) return;
    lastTriggerRef.current = mobileCameraTrigger;
    if (typeof window !== "undefined" && window.innerWidth < 768 && !locked) {
      if (baseStage === "done") {
        setReopenMode("out");
      }
      void startSelfieCamera("mobile");
    }
  }, [mobileCameraTrigger, locked, baseStage, startSelfieCamera]);

  const closeMobileCamera = () => {
    stopCamera();
    setPhotoDataUrl(null);
    rawPhotoRef.current = null;
    setCameraError(null);
    setSubmitErr(null);
    setMobileCamOpen(false);
    if (baseStage === "done") {
      setReopenMode(null);
    }
  };

  const captureSelfie = (target: "mobile" | "desktop") => {
    const video = target === "mobile" ? mobileVideoRef.current : desktopVideoRef.current;
    if (!video || !streamRef.current) {
      showToast("Kamera selfie belum aktif. Ketuk Buka Kamera Selfie terlebih dahulu.");
      return;
    }
    const vw = video.videoWidth || video.clientWidth || 640;
    const vh = video.videoHeight || video.clientHeight || 480;
    if (video.readyState < 2 && video.videoWidth === 0) {
      showToast("Kamera masih menyiapkan gambar, tunggu sebentar lalu jepret lagi.");
      return;
    }

    const rawCanvas = document.createElement("canvas");
    const targetW = 560;
    const targetH = Math.max(320, Math.round((vh / vw) * targetW));
    rawCanvas.width = targetW;
    rawCanvas.height = targetH;
    const rawCtx = rawCanvas.getContext("2d");
    if (!rawCtx) return;

    rawCtx.translate(targetW, 0);
    rawCtx.scale(-1, 1);
    rawCtx.drawImage(video, 0, 0, targetW, targetH);
    rawCtx.setTransform(1, 0, 0, 1, 0, 0);
    rawPhotoRef.current = rawCanvas;

    const stamped = document.createElement("canvas");
    stamped.width = targetW;
    stamped.height = targetH;
    const ctx = stamped.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(rawCanvas, 0, 0);
    drawWatermark(ctx, targetW, targetH, emp.nama, loc.nama, gps);

    setPhotoDataUrl(stamped.toDataURL("image/jpeg", 0.74));
    stopCamera();
    showToast("Foto selfie kehadiran berhasil diambil.");
  };

  // Perbarui stempel GPS pada pratinjau selfie bila koordinat baru terdeteksi setelah jepret
  useEffect(() => {
    const raw = rawPhotoRef.current;
    if (!raw || !photoDataUrl || !gps) return;
    const stamped = document.createElement("canvas");
    stamped.width = raw.width;
    stamped.height = raw.height;
    const ctx = stamped.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(raw, 0, 0);
    drawWatermark(ctx, raw.width, raw.height, emp.nama, loc.nama, gps);
    setPhotoDataUrl(stamped.toDataURL("image/jpeg", 0.74));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gps]);

  const gpsMode: AttendanceGpsMode = emp.attendanceGpsMode || "locked";
  const empStructure = resolveEmployeeSalaryStructure(data, emp);
  const isMonthlySalary = Boolean(emp.isInternalStaff) || empStructure?.salaryType === "monthly_fixed";

  const multiEvaluation = (() => {
    if (!gps || gpsMode !== "multi") return null;
    const allowedIds = Array.from(new Set([emp.lokasiId, ...(emp.allowedAttendanceLokasiIds || [])]));
    const candidates = data.locations.filter((l) => allowedIds.includes(l.id));
    const evaluated = candidates.map((c) => {
      const dist =
        c.id === loc.id && gps.isSimulated
          ? gps.distanceMeters
          : haversineMeters(gps.lat, gps.lng, c.lat, c.lng);
      return { loc: c, dist, inside: dist <= c.radiusMeters };
    });
    const insideHit = evaluated.filter((x) => x.inside).sort((a, b) => a.dist - b.dist)[0];
    const nearest = evaluated.sort((a, b) => a.dist - b.dist)[0];
    return { insideHit, nearest, count: candidates.length };
  })();

  const isInsideRadius =
    gps !== null &&
    (gpsMode === "mobile"
      ? true
      : gpsMode === "multi"
        ? Boolean(multiEvaluation?.insideHit)
        : gps.distanceMeters <= locRadius);

  const gpsStatusLabel = (() => {
    if (!gps) return null;
    if (gpsMode === "mobile") {
      return `Mode Mobile / Dinas Luar (${gps.distanceMeters.toLocaleString("id-ID")} m)`;
    }
    if (gpsMode === "multi" && multiEvaluation?.insideHit) {
      return `Dalam radius: ${multiEvaluation.insideHit.loc.nama} (${multiEvaluation.insideHit.dist} m)`;
    }
    if (gpsMode === "multi" && multiEvaluation?.nearest) {
      return `Luar radius (${multiEvaluation.nearest.dist.toLocaleString("id-ID")} m dari ${multiEvaluation.nearest.loc.nama})`;
    }
    if (isInsideRadius) {
      return `Dalam radius (${gps.distanceMeters} m)`;
    }
    return `Luar radius (${gps.distanceMeters.toLocaleString("id-ID")} m / maks ${locRadius} m)`;
  })();

  const canSubmit = !effectiveLocked && isInsideRadius && !!photoDataUrl && attendanceStage !== "done";

  const handleSubmitAttendance = () => {
    if (effectiveLocked || !gps || !photoDataUrl || attendanceStage === "done") return;
    setSubmitErr(null);
    const res = submitPhotoAttendance({
      karyawanId: emp.id,
      type: attendanceStage,
      photoDataUrl,
      lat: gps.lat,
      lng: gps.lng,
      distanceMeters: gps.distanceMeters,
      isSimulatedGps: gps.isSimulated,
      catatan,
    });
    if (!res.ok) {
      setSubmitErr(res.error || "Gagal menyimpan absensi.");
      return;
    }
    setPhotoDataUrl(null);
    rawPhotoRef.current = null;
    setCatatan("");
    setReopenMode(null);
    setMobileCamOpen(false);
    stopCamera();
  };

  const openMobileForStage = (overrideStage?: "in" | "out") => {
    if (effectiveLocked) return;
    if (overrideStage) setReopenMode(overrideStage);
    void startSelfieCamera("mobile");
  };

  return (
    <div className="space-y-4">
      {/* KARTU UTAMA HARI INI + KOTAK ABSEN MASUK & ABSEN PULANG */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3.5 border-b border-slate-100">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 tabular">
              {fmtDateId(TODAY_DATE)} &middot;{" "}
              {shiftInfo.isOff
                ? "Jadwal Roster: LIBUR"
                : `${activeShift.nama} (${activeShift.jamMasuk}–${activeShift.jamPulang} WIB${activeShift.crossDay ? " · Lintas Hari" : ""})`}
            </div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 truncate mt-0.5">{loc.nama}</h2>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {isMonthlySalary
                ? emp.isInternalStaff
                  ? "Gaji Bulanan Tetap (Paket Individual)"
                  : `Gaji Bulanan Tetap (${empStructure?.nama || "Staff Internal"})`
                : workRule.wageMode === "block"
                  ? `Gaji Blok ${workRule.standardHours}j (<${workRule.halfDayMinHours}j=0 · ${workRule.halfDayMinHours}–${workRule.fullDayMinHours - 1}j=50% · ≥${workRule.fullDayMinHours}j=100%)`
                  : `Proporsional ${workRule.standardHours}j (${fmtRp(workRule.dailyRate)}/hari)`}{" "}
              &middot; {formatLatePenaltySummary(workRule)}
              {gpsMode !== "locked" ? ` · GPS: ${ATTENDANCE_GPS_MODE_LABELS[gpsMode].shortLabel}` : ""}
            </p>
          </div>
          <div className="flex items-center justify-between sm:flex-col sm:items-end gap-1.5 shrink-0">
            <div className="text-xl sm:text-2xl font-bold tabular text-brand tracking-tight">{formatLiveClock(now)} WIB</div>
            <div className="flex items-center gap-2.5">
              <StatusBadge
                status={
                  attendanceStage === "in"
                    ? "Menunggu"
                    : attendanceStage === "out"
                      ? "Masuk"
                      : todayRec?.status || "12"
                }
              />
              <button
                type="button"
                onClick={onGoDashboard}
                className="text-[13px] font-medium text-brand hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              >
                Dashboard <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* PENGINGAT ATURAN ABSENSI FOTO DARI ADMIN (NON-BLOKIR) */}
        {hasCustomRule && (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 space-y-1.5 text-xs">
            <div className="font-semibold text-amber-900 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              Pengingat Aturan Absensi Foto
            </div>
            {locRuleNote && (
              <div className="leading-relaxed">
                <span className="font-semibold text-amber-900">Khusus {loc.nama}:</span> {locRuleNote}
              </div>
            )}
            {companyRuleNote && (
              <div className="leading-relaxed">
                {locRuleNote ? <span className="font-semibold text-amber-900">Aturan Umum: </span> : null}
                {companyRuleNote}
              </div>
            )}
            <div className="text-[11px] text-amber-800/90 pt-1 border-t border-amber-200/70">
              Ada halangan di lapangan (hujan, gerbang terkunci, renovasi, atau pindah area)? Tetap absen di titik aman terdekat lalu tulis alasannya di kolom <strong>Catatan</strong>.
            </div>
          </div>
        )}

        {/* BANNER KUNCI OVERRIDE MANUAL ADMIN */}
        {overrideLocked && todayRec && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 space-y-2 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <Lock className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-red-800">
                    Absensi Hari Ini Ditetapkan &amp; Dikunci Admin ({todayRec.status})
                  </div>
                  <div className="text-red-700 leading-relaxed">
                    Status diubah manual oleh <strong>{todayRec.manualOverrideBy || "Admin"}</strong>
                    {todayRec.manualOverrideAt ? ` pada ${todayRec.manualOverrideAt}` : ""}.
                    {todayRec.manualOverrideReason ? ` Alasan: ${todayRec.manualOverrideReason}.` : ""}
                  </div>
                  <div className="text-[11px] text-red-700/90">
                    Absen foto hari ini dinonaktifkan agar keputusan verifikasi tidak tertimpa. Jika ada kekeliruan atau kendala di lapangan, ajukan <strong>Koreksi Absensi</strong> di tab Riwayat atau hubungi Admin/Korlap.
                  </div>
                </div>
              </div>
              {hasArchivedTodayPhoto && (
                <button
                  type="button"
                  onClick={() => onOpenPhoto(todayRec)}
                  className="px-2.5 py-1.5 rounded-md border border-red-300 bg-white text-red-800 text-[11px] font-semibold hover:bg-red-50 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Arsip Bukti
                </button>
              )}
            </div>
          </div>
        )}

        {/* KOTAK KETERANGAN ABSEN MASUK & ABSEN PULANG */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
          {/* Kotak Absen Masuk */}
          <div
            className={`p-4 rounded-lg border flex items-center justify-between gap-3 ${
              hasPhotoIn ? "bg-teal-50/50 border-teal-200" : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-slate-800">Absen Masuk</span>
                {hasPhotoIn ? (
                  <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Tercatat
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">Belum masuk</span>
                )}
              </div>
              <div className="text-lg font-bold tabular text-slate-900">
                {hasPhotoIn && todayRec?.jamMasuk && todayRec.jamMasuk !== "-"
                  ? `${todayRec.jamMasuk} WIB`
                  : "--:-- WIB"}
              </div>
              {hasPhotoIn && todayRec ? (
                <div className="text-xs text-slate-600 tabular space-y-0.5">
                  <div>
                    Lokasi: <strong className="text-slate-800">{loc.nama}</strong>
                    {todayRec.distanceIn !== undefined ? ` (${todayRec.distanceIn} m)` : ""}
                  </div>
                  {todayRec.catatan && <div className="text-slate-500 truncate">{todayRec.catatan}</div>}
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  Ambil foto selfie untuk mencatat kehadiran masuk.
                </div>
              )}
            </div>
            {todayRec?.photoIn && (
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="w-16 h-16 rounded-md overflow-hidden border border-teal-300 shrink-0 cursor-pointer hover:opacity-90 bg-slate-100"
                title="Lihat foto selfie masuk"
              >
                <img src={todayRec.photoIn} alt="Foto Selfie Masuk" className="w-full h-full object-cover" />
              </button>
            )}
          </div>

          {/* Kotak Absen Pulang */}
          <div
            className={`p-4 rounded-lg border flex items-center justify-between gap-3 ${
              hasPhotoOut ? "bg-teal-50/50 border-teal-200" : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-slate-800">Absen Pulang</span>
                {hasPhotoOut ? (
                  <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Selesai
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">Belum pulang</span>
                )}
              </div>
              <div className="text-lg font-bold tabular text-slate-900">
                {hasPhotoOut && todayRec?.jamPulang && todayRec.jamPulang !== "-"
                  ? `${todayRec.jamPulang} WIB`
                  : "--:-- WIB"}
              </div>
              {hasPhotoOut && todayRec ? (
                <div className="text-xs text-slate-600 tabular space-y-0.5">
                  <div className="font-semibold text-brand">
                    {isMonthlySalary
                      ? `${todayRec.durasiJam} Jam • Gaji Bulanan Tetap`
                      : `${todayRec.durasiJam} Jam • ${fmtRp(todayRec.nominalUpah)}`}
                  </div>
                  <div>Jarak GPS: {todayRec.distanceOut ?? todayRec.distanceIn ?? 0} m</div>
                </div>
              ) : hasPhotoIn ? (
                <div className="text-xs text-slate-600 tabular space-y-0.5">
                  <div>
                    Durasi berjalan: <strong className="text-brand">{autoShift.elapsedLabel}</strong>
                  </div>
                  <div className="text-slate-500">Dihitung otomatis dari masuk ({firstInTime} WIB)</div>
                </div>
              ) : (
                <div className="text-xs text-slate-500">Tersedia setelah Absen Masuk tercatat.</div>
              )}
            </div>
            {todayRec?.photoOut && (
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="w-16 h-16 rounded-md overflow-hidden border border-teal-300 shrink-0 cursor-pointer hover:opacity-90 bg-slate-100"
                title="Lihat foto selfie pulang"
              >
                <img src={todayRec.photoOut} alt="Foto Selfie Pulang" className="w-full h-full object-cover" />
              </button>
            )}
          </div>
        </div>

        {/* KHUSUS HP (< md): TOMBOL LANGSUNG BUKA KAMERA SELFIE LAYAR PENUH + PENGAJUAN DI BAWAHNYA */}
        <div className="md:hidden pt-1 space-y-2.5">
          {!effectiveLocked && attendanceStage !== "done" && (
            <button
              type="button"
              onClick={() => openMobileForStage()}
              className="w-full min-h-[48px] py-3 px-4 rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-hover active:opacity-95 inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
            >
              <Camera className="w-5 h-5" />
              {attendanceStage === "in" ? "Ambil Foto Selfie Masuk" : "Ambil Foto Selfie Pulang"}
            </button>
          )}

          {attendanceStage === "done" && todayRec && (
            <div className="grid grid-cols-2 gap-2.5 text-sm">
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" /> Lihat Foto
              </button>
              {!effectiveLocked && (
                <button
                  type="button"
                  onClick={() => openMobileForStage("out")}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-brand text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" /> Selfie Ulang
                </button>
              )}
            </div>
          )}

          {onOpenLeaveModal && (
            <button
              type="button"
              onClick={onOpenLeaveModal}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-lg border border-slate-300 bg-white text-brand text-sm font-semibold hover:bg-slate-50 active:bg-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <CalendarPlus className="w-4 h-4" />
              Pengajuan Izin, Lembur &amp; Shift
            </button>
          )}
        </div>
      </div>

      {locked && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          Periode {fmtMonthId(CURRENT_PERIOD)} sudah dikunci oleh Admin. Input absen selfie dinonaktifkan sementara.
        </div>
      )}

      {/* BANNER SELESAI KHUSUS LAPTOP / TABLET (>= md) */}
      {attendanceStage === "done" && todayRec && (
        <div className="hidden md:block bg-white border border-slate-200 rounded-lg p-6 text-center space-y-3.5 text-sm">
          <div className="w-12 h-12 rounded-full bg-teal-50 border border-teal-200 text-teal-700 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">Absensi Hari Ini Lengkap</h3>
            <p className="text-[13px] text-slate-500 max-w-md mx-auto">
              Kehadiran Anda di <strong>{loc.nama}</strong> ({todayRec.jamMasuk}–{todayRec.jamPulang} WIB, {todayRec.durasiJam} jam) sudah tercatat dengan estimasi upah <strong className="tabular text-slate-900">{fmtRp(todayRec.nominalUpah)}</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onOpenPhoto(todayRec)}
              className="px-4 py-2 rounded-md border border-slate-300 text-[13px] font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" /> Lihat Bukti Foto &amp; GPS
            </button>
            {!effectiveLocked && (
              <button
                type="button"
                onClick={() => setReopenMode("out")}
                className="px-4 py-2 rounded-md border border-brand text-brand text-[13px] font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" /> Buka Kamera / Selfie Ulang
              </button>
            )}
            {onOpenLeaveModal && (
              <button
                type="button"
                onClick={onOpenLeaveModal}
                className="px-4 py-2 rounded-md border border-slate-300 bg-white text-brand text-[13px] font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" /> Pengajuan Izin, Lembur &amp; Shift
              </button>
            )}
            <button
              type="button"
              onClick={onGoDashboard}
              className="px-4 py-2 rounded-md bg-brand text-white text-[13px] font-semibold hover:bg-brand-hover cursor-pointer"
            >
              Buka Dashboard Interaktif
            </button>
          </div>
        </div>
      )}

      {/* PANEL KAMERA SELFIE LAPTOP & TABLET (>= md) — TANPA KOTAK VERIFIKASI GPS TERPISAH, STATUS GPS MENYATU DI LAYAR KAMERA */}
      <div className={attendanceStage === "done" || effectiveLocked ? "hidden" : "hidden md:block"}>
        <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4 text-sm">
          {/* Header Kamera + Status GPS Ringkas */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-semibold text-base text-slate-900 tracking-tight">
                Selfie {attendanceStage === "in" ? "Absen Masuk" : "Absen Pulang"}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Wajib ambil foto selfie langsung dari kamera depan (tidak bisa dari galeri).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium tabular ${
                  gpsLoading
                    ? "bg-amber-50 border-amber-200 text-amber-800"
                    : gps && isInsideRadius
                      ? "bg-teal-50 border-teal-200 text-teal-700"
                      : gps
                        ? "bg-red-50 border-red-200 text-red-700"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                {gpsLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Mencari GPS...
                  </>
                ) : gps && isInsideRadius ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> {gpsStatusLabel}
                  </>
                ) : gps ? (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" /> {gpsStatusLabel}
                  </>
                ) : (
                  <>GPS otomatis saat kamera dibuka</>
                )}
              </span>
              <button
                type="button"
                disabled={gpsLoading}
                onClick={detectRealGps}
                title="Segarkan lokasi GPS"
                aria-label="Segarkan GPS"
                className="w-9 h-9 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 inline-flex items-center justify-center cursor-pointer"
              >
                <Crosshair className={`w-4 h-4 ${gpsLoading ? "animate-spin text-brand" : ""}`} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-start">
            {/* Kiri: Bingkai Kamera Bersih */}
            <div className="lg:col-span-3 space-y-2.5">
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                <div className="relative rounded-md overflow-hidden border border-slate-200 bg-white aspect-[4/3] flex items-center justify-center">
                  <video
                    ref={desktopVideoRef}
                    playsInline
                    muted
                    autoPlay
                    onLoadedMetadata={(e) => {
                      setCameraReady(true);
                      void e.currentTarget.play().catch(() => {});
                    }}
                    onCanPlay={() => setCameraReady(true)}
                    onPlaying={() => setCameraReady(true)}
                    className={`absolute inset-0 w-full h-full object-cover -scale-x-100 ${
                      cameraActive && !mobileCamOpen && !photoDataUrl ? "opacity-100 z-10" : "opacity-0 pointer-events-none"
                    }`}
                  />

                  {photoDataUrl && !mobileCamOpen ? (
                    <img
                      src={photoDataUrl}
                      alt="Pratinjau foto selfie"
                      className="relative z-20 w-full h-full object-cover"
                    />
                  ) : cameraActive && !mobileCamOpen ? (
                    <>
                      <div className="pointer-events-none absolute inset-3 z-20">
                        <span className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-white/90 rounded-tl-sm" />
                        <span className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-white/90 rounded-tr-sm" />
                        <span className="absolute bottom-8 left-0 w-5 h-5 border-b-2 border-l-2 border-white/90 rounded-bl-sm" />
                        <span className="absolute bottom-8 right-0 w-5 h-5 border-b-2 border-r-2 border-white/90 rounded-br-sm" />
                      </div>
                      {!cameraReady && (
                        <div className="absolute inset-0 z-20 bg-slate-50/90 flex flex-col items-center justify-center gap-2 text-slate-700 text-xs">
                          <Loader2 className="w-5 h-5 animate-spin text-brand" />
                          <span className="font-medium">Menyiapkan kamera selfie...</span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 z-20 px-3 py-1.5 bg-white/92 backdrop-blur-xs border-t border-slate-200 text-slate-800 flex items-center justify-between text-[11px]">
                        <span className="truncate font-medium">{loc.nama}</span>
                        <span className="tabular font-semibold text-brand shrink-0">{formatLiveClock(now)} WIB</span>
                      </div>
                    </>
                  ) : cameraLoading && !mobileCamOpen ? (
                    <div className="relative z-20 p-5 text-center space-y-2 text-slate-700">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-brand" />
                      <div className="text-xs font-medium">Meminta akses kamera selfie...</div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startSelfieCamera("desktop")}
                      className="relative z-20 w-full h-full p-5 text-center flex flex-col items-center justify-center space-y-2.5 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-full bg-brand/10 border border-brand/20 flex items-center justify-center">
                        <Camera className="w-6 h-6 text-brand" />
                      </div>
                      <div className="text-slate-900 font-semibold text-sm">Klik untuk Buka Kamera Selfie</div>
                      <p className="text-xs text-slate-500 max-w-xs">
                        GPS pabrik otomatis diverifikasi saat kamera dibuka.
                      </p>
                    </button>
                  )}
                </div>
              </div>

              {cameraError && !mobileCamOpen && (
                <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-[13px] text-amber-900 leading-relaxed">
                  {cameraError}
                </div>
              )}

              <div>
                {!cameraActive && !photoDataUrl && (
                  <button
                    type="button"
                    disabled={cameraLoading}
                    onClick={() => void startSelfieCamera("desktop")}
                    className="w-full py-2.5 px-4 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" /> {cameraLoading ? "Membuka Kamera..." : "Buka Kamera Selfie"}
                  </button>
                )}

                {cameraActive && !mobileCamOpen && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => captureSelfie("desktop")}
                      className="flex-1 py-2.5 px-4 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" /> Jepret Selfie Sekarang
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="py-2.5 px-4 rounded-md border border-slate-300 bg-white text-sm text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                )}

                {photoDataUrl && !mobileCamOpen && (
                  <button
                    type="button"
                    onClick={() => void startSelfieCamera("desktop")}
                    className="w-full py-2.5 px-4 rounded-md border border-slate-300 bg-white text-sm text-slate-700 font-medium hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" /> Ambil Selfie Ulang
                  </button>
                )}

                {onOpenLeaveModal && (
                  <button
                    type="button"
                    onClick={onOpenLeaveModal}
                    className="mt-2.5 w-full py-2.5 px-4 rounded-md border border-slate-300 bg-white text-brand text-sm font-semibold hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <CalendarPlus className="w-4 h-4" /> Pengajuan Izin, Lembur &amp; Shift
                  </button>
                )}
              </div>
            </div>

            {/* Kanan: Detail Otomatis, Catatan & Kirim */}
            <div className="lg:col-span-2 flex flex-col justify-between space-y-3.5 h-full">
              <div className="space-y-3.5">
                {attendanceStage === "out" && (
                  <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-brand" /> Estimasi Upah ({liveRuleCalc.blockLabel || `${liveRuleCalc.payableHours} Jam`})
                      </span>
                      <span className="font-bold tabular text-brand">{fmtRp(autoUpahEstimasi)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600 tabular">
                      <span>
                        Masuk {firstInTime} WIB &rarr; {formatLiveClock(now).slice(0, 5)} WIB
                      </span>
                      <strong className="text-slate-900">{autoShift.elapsedLabel}</strong>
                    </div>
                    {liveRuleCalc.nominalDendaTelat > 0 && (
                      <div className="text-xs text-red-700 tabular">
                        Estimasi denda telat ({lateMinEstimate} mnt): -{fmtRp(liveRuleCalc.nominalDendaTelat)}
                      </div>
                    )}
                    {liveRuleCalc.potentialOvertimeHours > 0 && (
                      <div className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-1">
                        Durasi melewati jam standar (+{liveRuleCalc.potentialOvertimeHours}j). Gunakan menu <strong>Pengajuan Lembur</strong> agar disetujui Korlap.
                      </div>
                    )}
                  </div>
                )}

                {!isInsideRadius && (gps || gpsError || photoDataUrl) && (
                  <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-[13px] text-amber-900 space-y-2.5">
                    <div className="leading-relaxed">
                      {!gps
                        ? gpsError || "Lokasi GPS pabrik belum terdeteksi."
                        : `Posisi Anda ${gps.distanceMeters.toLocaleString("id-ID")} m dari ${loc.nama} (maks ${locRadius} m).`}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={detectRealGps}
                        className="flex-1 py-2 px-3 rounded-md border border-amber-300 bg-white text-[13px] text-amber-900 font-medium cursor-pointer"
                      >
                        Deteksi Ulang
                      </button>
                      <button
                        type="button"
                        onClick={() => simulateGps(true)}
                        className="flex-1 py-2 px-3 rounded-md bg-brand text-white text-[13px] font-semibold cursor-pointer"
                      >
                        Uji Di Pabrik
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Catatan Kehadiran / Kendala Lapangan (Opsional)</label>
                  <input
                    type="text"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Misal: Shift Pagi Jalur B, atau tulis kendala jika tidak bisa foto di spot biasa..."
                    className="w-full px-3 py-2 rounded-md border border-slate-300 bg-white"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2.5 border-t border-slate-100">
                {submitErr && !mobileCamOpen && (
                  <div className="p-3 rounded-md bg-red-50 border border-red-200 text-[13px] text-red-700">{submitErr}</div>
                )}

                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={handleSubmitAttendance}
                  className="w-full min-h-[46px] py-2.5 px-4 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
                >
                  {attendanceStage === "in" ? "Kirim Absen Masuk" : "Kirim Absen Pulang"}
                </button>

                {!canSubmit && !locked && (
                  <p className="text-xs text-slate-500 text-center">
                    {!photoDataUrl
                      ? "Ambil foto selfie terlebih dahulu untuk mengaktifkan tombol kirim."
                      : !gps
                        ? "Menunggu lokasi GPS pabrik terverifikasi."
                        : `Absen terkunci: posisi Anda di luar radius ${locRadius} m dari ${loc.nama}.`}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* OVERLAY KAMERA SELFIE LAYAR PENUH TEMA BERSIH — KHUSUS HP (< md) */}
      {mobileCamOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-canvas flex flex-col text-slate-900">
          <div aria-hidden="true" className="shrink-0 bg-brand safe-top-strip" />
          {/* Header Bersih Sesuai Tema Aplikasi */}
          <div className="shrink-0 bg-white border-b border-slate-200 py-3 safe-px-edge flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-base font-bold text-slate-900 truncate">
                Selfie {attendanceStage === "in" ? "Absen Masuk" : "Absen Pulang"}
              </div>
              <div className="text-xs text-slate-500 tabular flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span className="truncate font-medium text-slate-700">{loc.nama}</span>
                <span>&middot;</span>
                {gpsLoading ? (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Mencari GPS...
                  </span>
                ) : gps && isInsideRadius ? (
                  <span className="text-teal-700 font-semibold">{gpsStatusLabel}</span>
                ) : gps ? (
                  <span className="text-red-700 font-semibold">{gpsStatusLabel}</span>
                ) : (
                  <span className="text-amber-700 font-medium">GPS belum aktif</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={detectRealGps}
                aria-label="Segarkan GPS"
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
              >
                <Crosshair className={`w-4 h-4 ${gpsLoading ? "animate-spin text-brand" : ""}`} />
              </button>
              <button
                type="button"
                onClick={closeMobileCamera}
                aria-label="Tutup"
                className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {hasCustomRule && (
            <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-4 py-2 text-[11px] text-amber-900 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span className="truncate">
                <strong>Aturan Foto:</strong> {locRuleNote || companyRuleNote}
              </span>
            </div>
          )}

          {/* Bingkai Viewfinder Kamera Tema Bersih */}
          <div className="flex-1 min-h-0 p-3 flex flex-col">
            <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-xl p-2 flex flex-col shadow-xs">
              <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                <video
                  ref={mobileVideoRef}
                  playsInline
                  muted
                  autoPlay
                  onLoadedMetadata={(e) => {
                    setCameraReady(true);
                    void e.currentTarget.play().catch(() => {});
                  }}
                  onCanPlay={() => setCameraReady(true)}
                  onPlaying={() => setCameraReady(true)}
                  className={`absolute inset-0 w-full h-full object-cover -scale-x-100 ${
                    cameraActive && !photoDataUrl ? "opacity-100 z-10" : "opacity-0 pointer-events-none"
                  }`}
                />

                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt="Hasil foto selfie"
                    className="relative z-20 w-full h-full object-cover"
                  />
                ) : cameraError ? (
                  <div className="relative z-20 px-6 text-center space-y-3.5 max-w-sm">
                    <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 mx-auto flex items-center justify-center">
                      <AlertTriangle className="w-6 h-6 text-amber-600" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900">Kamera Selfie Tidak Dapat Dibuka</div>
                      <p className="text-xs text-slate-600 leading-relaxed">{cameraError}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void startSelfieCamera("mobile")}
                      className="px-4 py-2.5 rounded-lg bg-brand text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" /> Coba Buka Kamera Lagi
                    </button>
                  </div>
                ) : cameraLoading || !cameraReady ? (
                  <div className="relative z-20 text-center space-y-2.5 text-slate-700">
                    <Loader2 className="w-7 h-7 animate-spin mx-auto text-brand" />
                    <div className="text-xs font-medium">Membuka kamera selfie depan...</div>
                  </div>
                ) : (
                  <>
                    {/* Bingkai sudut bersih + panduan wajah oval */}
                    <div className="pointer-events-none absolute inset-4 z-20">
                      <span className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-white/95 rounded-tl-md" />
                      <span className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-white/95 rounded-tr-md" />
                      <span className="absolute bottom-10 left-0 w-6 h-6 border-b-2 border-l-2 border-white/95 rounded-bl-md" />
                      <span className="absolute bottom-10 right-0 w-6 h-6 border-b-2 border-r-2 border-white/95 rounded-br-md" />
                    </div>
                    <div className="pointer-events-none relative z-20 w-52 h-68 rounded-full border-2 border-dashed border-white/80" />
                    {/* Bilah info waktu bersih di bawah viewfinder */}
                    <div className="absolute inset-x-0 bottom-0 z-20 px-3 py-2 bg-white/92 backdrop-blur-xs border-t border-slate-200 text-slate-800 flex items-center justify-between text-[11px]">
                      <span className="truncate font-medium">{emp.nama}</span>
                      <span className="tabular font-bold text-brand shrink-0">{formatLiveClock(now)} WIB</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

            <div className="shrink-0 bg-white border-t border-slate-200 pt-3 safe-px-edge safe-pb-lg space-y-3">
            {!photoDataUrl ? (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  disabled={!cameraActive || cameraLoading}
                  onClick={() => captureSelfie("mobile")}
                  aria-label="Jepret Foto Selfie"
                  className="w-16 h-16 rounded-full bg-brand text-white ring-4 ring-brand/15 hover:bg-brand-hover active:scale-95 disabled:opacity-40 flex items-center justify-center transition cursor-pointer shadow-sm"
                >
                  <Camera className="w-7 h-7" />
                </button>
                <span className="text-xs font-medium text-slate-500">
                  Ketuk untuk ambil foto selfie langsung
                </span>
              </div>
            ) : (
              <div className="space-y-3 text-[13px]">
                {!isInsideRadius && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                    <div className="leading-relaxed">
                      {!gps
                        ? gpsError || "Lokasi GPS pabrik belum terdeteksi."
                        : `Posisi Anda ${gps.distanceMeters.toLocaleString("id-ID")} m dari ${loc.nama} (maks ${locRadius} m).`}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={detectRealGps}
                        className="flex-1 py-2 px-2.5 rounded-md border border-amber-300 bg-white text-amber-900 font-medium cursor-pointer"
                      >
                        Deteksi Ulang GPS
                      </button>
                      <button
                        type="button"
                        onClick={() => simulateGps(true)}
                        className="flex-1 py-2 px-2.5 rounded-md bg-brand text-white font-semibold cursor-pointer"
                      >
                        Uji Di Area Pabrik
                      </button>
                    </div>
                  </div>
                )}

                {/* Durasi otomatis saat Absen Pulang (tanpa dropdown pilihan) */}
                {attendanceStage === "out" && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-brand" /> Durasi Otomatis ({autoShift.elapsedLabel})
                      </div>
                      <div className="text-xs text-slate-500 tabular mt-0.5">
                        Masuk {firstInTime} WIB &rarr; {formatLiveClock(now).slice(0, 5)} WIB ({autoShift.payableHours} Jam)
                      </div>
                    </div>
                    <span className="font-bold tabular text-sm text-brand shrink-0">{fmtRp(autoUpahEstimasi)}</span>
                  </div>
                )}

                <input
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Catatan / kendala lapangan jika ada (opsional)..."
                  className="w-full px-3 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 text-sm"
                />

                {submitErr && (
                  <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700">{submitErr}</div>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-0.5 text-sm">
                  <button
                    type="button"
                    onClick={() => void startSelfieCamera("mobile")}
                    className="min-h-[44px] py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" /> Foto Ulang
                  </button>
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={handleSubmitAttendance}
                    className="min-h-[44px] py-2 px-3 rounded-lg bg-brand text-white font-semibold disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {attendanceStage === "in" ? "Kirim Masuk" : "Kirim Pulang"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

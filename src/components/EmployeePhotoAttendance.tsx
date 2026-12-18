"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  MapPin,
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
import { TODAY_DATE, calcUpah, fmtDateId, fmtRp, haversineMeters } from "@/lib/seed";
import type { AttendanceRecord, Employee, LocationItem } from "@/lib/types";
import { StatusBadge } from "./ui";
import Select from "./Select";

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
  grad.addColorStop(0, "rgba(15, 23, 42, 0)");
  grad.addColorStop(0.28, "rgba(15, 23, 42, 0.78)");
  grad.addColorStop(1, "rgba(15, 23, 42, 0.94)");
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
  mobileCameraTrigger = 0,
}: {
  emp: Employee;
  loc: LocationItem;
  todayRec: AttendanceRecord | undefined;
  onOpenPhoto: (rec: AttendanceRecord) => void;
  onGoDashboard: () => void;
  mobileCameraTrigger?: number;
}) {
  const { data, submitPhotoAttendance, showToast } = useApp();
  const locked = data.settings.payrollLocked;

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
  const [durasiJamOut, setDurasiJamOut] = useState<string>("12");
  const [catatan, setCatatan] = useState("");
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [reopenMode, setReopenMode] = useState<"in" | "out" | null>(null);

  // Pisahkan ref <video> antara HP (layar penuh) & Laptop/Tablet (inline) agar tidak pernah saling menimpa
  const mobileVideoRef = useRef<HTMLVideoElement | null>(null);
  const desktopVideoRef = useRef<HTMLVideoElement | null>(null);
  const activeTargetRef = useRef<"mobile" | "desktop">("desktop");
  const streamRef = useRef<MediaStream | null>(null);
  const lastTriggerRef = useRef<number>(mobileCameraTrigger);

  const hasPhotoIn = Boolean(todayRec?.photoIn);
  const hasPhotoOut = Boolean(todayRec?.photoOut);
  const baseStage: "in" | "out" | "done" = !hasPhotoIn ? "in" : !hasPhotoOut ? "out" : "done";
  const attendanceStage: "in" | "out" | "done" = reopenMode ?? baseStage;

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
      stopCamera();

      if (target === "mobile") {
        setMobileCamOpen(true);
      }

      // Jalankan deteksi GPS otomatis di latar belakang bila belum ada koordinat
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

    const canvas = document.createElement("canvas");
    const targetW = 560;
    const targetH = Math.max(320, Math.round((vh / vw) * targetW));
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Cermin horizontal karena selalu kamera selfie depan
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, targetW, targetH);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawWatermark(ctx, targetW, targetH, emp.nama, loc.nama, gps);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.74);
    setPhotoDataUrl(dataUrl);
    stopCamera();
    showToast("Foto selfie kehadiran berhasil diambil.");
  };

  const isInsideRadius = gps !== null && gps.distanceMeters <= locRadius;
  const canSubmit = !locked && isInsideRadius && !!photoDataUrl && attendanceStage !== "done";

  const handleSubmitAttendance = () => {
    if (!gps || !photoDataUrl || attendanceStage === "done") return;
    setSubmitErr(null);
    const res = submitPhotoAttendance({
      karyawanId: emp.id,
      type: attendanceStage,
      photoDataUrl,
      lat: gps.lat,
      lng: gps.lng,
      distanceMeters: gps.distanceMeters,
      isSimulatedGps: gps.isSimulated,
      durasiJamOut: attendanceStage === "out" ? Number(durasiJamOut) : undefined,
      catatan,
    });
    if (!res.ok) {
      setSubmitErr(res.error || "Gagal menyimpan absensi.");
      return;
    }
    setPhotoDataUrl(null);
    setCatatan("");
    setReopenMode(null);
    setMobileCamOpen(false);
    stopCamera();
  };

  const radarDotOffset = (() => {
    if (!gps) return { x: 60, y: 60 };
    const ratio = Math.min(1.45, gps.distanceMeters / Math.max(1, locRadius));
    const r = ratio * 34;
    return {
      x: 60 + Math.round(r * 0.78),
      y: 60 - Math.round(r * 0.62),
    };
  })();

  const openMobileForStage = (overrideStage?: "in" | "out") => {
    if (locked) return;
    if (overrideStage) setReopenMode(overrideStage);
    void startSelfieCamera("mobile");
  };

  return (
    <div className="space-y-4">
      {/* KARTU UTAMA HARI INI + KOTAK ABSEN MASUK & ABSEN PULANG */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 tabular">
              {fmtDateId(TODAY_DATE)} &middot; Shift {loc.jamMasuk}–{loc.jamPulang} WIB
            </div>
            <h2 className="text-base font-bold text-slate-900 truncate mt-0.5">{loc.nama}</h2>
            <p className="text-xs text-slate-500 truncate">{loc.alamat}</p>
          </div>
          <div className="flex items-center justify-between sm:flex-col sm:items-end gap-1 shrink-0">
            <div className="text-xl font-bold tabular text-brand tracking-tight">{formatLiveClock(now)} WIB</div>
            <div className="flex items-center gap-2">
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
                className="text-xs font-medium text-brand hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              >
                Dashboard <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* KOTAK KETERANGAN ABSEN MASUK & ABSEN PULANG */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Kotak Absen Masuk */}
          <div
            className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 ${
              hasPhotoIn
                ? "bg-teal-50/50 border-teal-200"
                : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">Absen Masuk</span>
                {hasPhotoIn ? (
                  <span className="text-[11px] font-semibold text-teal-700 inline-flex items-center gap-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Tercatat
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">Belum masuk</span>
                )}
              </div>
              <div className="text-base font-bold tabular text-slate-900">
                {hasPhotoIn && todayRec?.jamMasuk && todayRec.jamMasuk !== "-"
                  ? `${todayRec.jamMasuk} WIB`
                  : "--:-- WIB"}
              </div>
              {hasPhotoIn && todayRec ? (
                <div className="text-[11px] text-slate-600 tabular space-y-0.5">
                  <div>
                    Lokasi: <strong className="text-slate-800">{loc.nama}</strong>
                    {todayRec.distanceIn !== undefined ? ` (${todayRec.distanceIn} m)` : ""}
                  </div>
                  {todayRec.catatan && (
                    <div className="text-slate-500 truncate">{todayRec.catatan}</div>
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-slate-500">
                  Ambil foto selfie untuk mencatat kehadiran masuk.
                </div>
              )}
            </div>
            {todayRec?.photoIn && (
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="w-14 h-14 rounded-md overflow-hidden border border-teal-300 shrink-0 cursor-pointer hover:opacity-90 bg-slate-900"
                title="Lihat foto selfie masuk"
              >
                <img src={todayRec.photoIn} alt="Foto Selfie Masuk" className="w-full h-full object-cover" />
              </button>
            )}
          </div>

          {/* Kotak Absen Pulang */}
          <div
            className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 ${
              hasPhotoOut
                ? "bg-teal-50/50 border-teal-200"
                : "bg-slate-50 border-slate-200"
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">Absen Pulang</span>
                {hasPhotoOut ? (
                  <span className="text-[11px] font-semibold text-teal-700 inline-flex items-center gap-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Selesai
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">Belum pulang</span>
                )}
              </div>
              <div className="text-base font-bold tabular text-slate-900">
                {hasPhotoOut && todayRec?.jamPulang && todayRec.jamPulang !== "-"
                  ? `${todayRec.jamPulang} WIB`
                  : "--:-- WIB"}
              </div>
              {hasPhotoOut && todayRec ? (
                <div className="text-[11px] text-slate-600 tabular space-y-0.5">
                  <div className="font-semibold text-brand">
                    {todayRec.durasiJam} Jam &bull; {fmtRp(todayRec.nominalUpah)}
                  </div>
                  <div>
                    Jarak GPS: {todayRec.distanceOut ?? todayRec.distanceIn ?? 0} m dari pabrik
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-slate-500">
                  {hasPhotoIn
                    ? "Siap ambil foto selfie saat selesai shift."
                    : "Tersedia setelah Absen Masuk tercatat."}
                </div>
              )}
            </div>
            {todayRec?.photoOut && (
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="w-14 h-14 rounded-md overflow-hidden border border-teal-300 shrink-0 cursor-pointer hover:opacity-90 bg-slate-900"
                title="Lihat foto selfie pulang"
              >
                <img src={todayRec.photoOut} alt="Foto Selfie Pulang" className="w-full h-full object-cover" />
              </button>
            )}
          </div>
        </div>

        {/* KHUSUS HP (< md): TOMBOL LANGSUNG BUKA KAMERA SELFIE LAYAR PENUH (TANPA KOTAK VERIFIKASI & KOTAK KAMERA) */}
        <div className="md:hidden pt-1 space-y-2">
          {!locked && attendanceStage !== "done" && (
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
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" /> Lihat Foto
              </button>
              {!locked && (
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
        </div>
      </div>

      {locked && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          Periode Desember 2026 sudah dikunci oleh Admin. Input absen selfie dinonaktifkan sementara.
        </div>
      )}

      {/* BANNER SELESAI KHUSUS LAPTOP / TABLET (>= md) */}
      {attendanceStage === "done" && todayRec && (
        <div className="hidden md:block bg-white border border-slate-200 rounded-lg p-5 text-center space-y-3 text-xs">
          <div className="w-11 h-11 rounded-full bg-teal-50 border border-teal-200 text-teal-700 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900">Absensi Hari Ini Lengkap</h3>
            <p className="text-slate-500 max-w-md mx-auto">
              Kehadiran Anda di <strong>{loc.nama}</strong> ({todayRec.jamMasuk}–{todayRec.jamPulang} WIB, {todayRec.durasiJam} jam) sudah tercatat dengan estimasi upah <strong className="tabular text-slate-900">{fmtRp(todayRec.nominalUpah)}</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenPhoto(todayRec)}
              className="px-3.5 py-2 rounded-md border border-slate-300 font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" /> Lihat Bukti Foto &amp; GPS
            </button>
            {!locked && (
              <button
                type="button"
                onClick={() => setReopenMode("out")}
                className="px-3.5 py-2 rounded-md border border-brand text-brand font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" /> Buka Kamera / Selfie Ulang
              </button>
            )}
            <button
              type="button"
              onClick={onGoDashboard}
              className="px-4 py-2 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover cursor-pointer"
            >
              Buka Dashboard Interaktif
            </button>
          </div>
        </div>
      )}

      {/* PANEL LAPTOP & TABLET (>= md) — PERTAHANKAN VERIFIKASI LOKASI PABRIK & KOTAK KAMERA (KHUSUS SELFIE SAJA) */}
      <div className={attendanceStage === "done" ? "hidden" : "hidden md:grid md:grid-cols-2 gap-4"}>
        {/* LANGKAH 1: VERIFIKASI LOKASI PABRIK */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5 text-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm text-slate-900">1. Verifikasi Lokasi Pabrik</h3>
                <p className="text-slate-500 mt-0.5">
                  Batas radius dari titik <strong>{loc.nama}</strong>:{" "}
                  <span className="tabular font-semibold text-slate-800">{locRadius} m</span>
                </p>
              </div>
              <button
                type="button"
                disabled={gpsLoading}
                onClick={detectRealGps}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-brand text-white font-medium hover:bg-brand-hover cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
              >
                <Crosshair className={`w-3.5 h-3.5 ${gpsLoading ? "animate-spin" : ""}`} />
                {gpsLoading ? "Mencari..." : "Deteksi GPS"}
              </button>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3.5">
              <svg width="96" height="96" viewBox="0 0 120 120" className="shrink-0" aria-label="Visualisasi radius lokasi pabrik">
                <circle cx="60" cy="60" r="54" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
                <circle
                  cx="60"
                  cy="60"
                  r="34"
                  fill={gps ? (isInsideRadius ? "rgba(13,148,136,0.12)" : "rgba(220,38,38,0.10)") : "rgba(15,45,82,0.06)"}
                  stroke={gps ? (isInsideRadius ? "#0D9488" : "#DC2626") : "#94A3B8"}
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <line x1="60" y1="8" x2="60" y2="112" stroke="#E2E8F0" strokeWidth="1" />
                <line x1="8" y1="60" x2="112" y2="60" stroke="#E2E8F0" strokeWidth="1" />
                <circle cx="60" cy="60" r="5" fill="#0F2D52" />
                {gps && (
                  <g>
                    <line x1="60" y1="60" x2={radarDotOffset.x} y2={radarDotOffset.y} stroke={isInsideRadius ? "#0D9488" : "#DC2626"} strokeWidth="1.5" />
                    <circle cx={radarDotOffset.x} cy={radarDotOffset.y} r="6" fill={isInsideRadius ? "#0D9488" : "#DC2626"} stroke="#FFFFFF" strokeWidth="2" />
                  </g>
                )}
              </svg>

              <div className="min-w-0 flex-1 space-y-1.5">
                {!gps ? (
                  <>
                    <div className="font-semibold text-slate-900">Lokasi GPS Belum Terdeteksi</div>
                    <p className="text-slate-500 leading-relaxed">
                      Klik <strong>Deteksi GPS</strong> untuk mencocokkan posisi Anda dengan koordinat pabrik ({locLat.toFixed(4)}, {locLng.toFixed(4)}).
                    </p>
                  </>
                ) : isInsideRadius ? (
                  <>
                    <div className="font-semibold text-teal-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4 shrink-0" /> Di Dalam Area Pabrik
                    </div>
                    <div className="text-slate-700 tabular">
                      Jarak ke pusat pabrik: <strong className="text-slate-900">{gps.distanceMeters} m</strong> (maks {locRadius} m)
                    </div>
                    <div className="text-[11px] text-slate-500 tabular">
                      GPS Anda: {gps.lat.toFixed(5)}, {gps.lng.toFixed(5)}
                      {gps.isSimulated ? " · Simulasi Uji" : ` · Akurasi ±${gps.accuracy}m`}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="font-semibold text-red-700 inline-flex items-center gap-1">
                      <AlertTriangle className="w-4 h-4 shrink-0" /> Di Luar Radius Pabrik
                    </div>
                    <div className="text-red-700 tabular">
                      Jarak Anda <strong>{gps.distanceMeters.toLocaleString("id-ID")} m</strong> dari {loc.nama} (batas {locRadius} m).
                    </div>
                    <div className="text-[11px] text-slate-500 tabular">
                      Mendekat ke area pabrik agar tombol absen aktif.
                    </div>
                  </>
                )}
              </div>
            </div>

            {gpsError && (
              <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 leading-relaxed">
                {gpsError}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                <MapPin className="w-3.5 h-3.5" /> Uji Lokasi Pabrik (Simulasi Desktop)
              </span>
              <span className="tabular">{loc.kode}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => simulateGps(true)}
                className="py-2 px-2.5 rounded-md border border-slate-200 bg-white text-slate-700 font-medium hover:border-teal-600 hover:text-teal-700 cursor-pointer"
              >
                Simulasi Di Pabrik
              </button>
              <button
                type="button"
                onClick={() => simulateGps(false)}
                className="py-2 px-2.5 rounded-md border border-slate-200 bg-white text-slate-700 font-medium hover:border-red-400 hover:text-red-700 cursor-pointer"
              >
                Simulasi Di Luar Radius
              </button>
            </div>
          </div>
        </div>

        {/* LANGKAH 2: KAMERA SELFIE (LAPTOP/TABLET — KHUSUS SELFIE LANGSUNG, TANPA GALERI) */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5 text-xs flex flex-col justify-between">
          <div className="space-y-3">
            <div>
              <h3 className="font-semibold text-sm text-slate-900">
                2. Selfie {attendanceStage === "in" ? "Absen Masuk" : "Absen Pulang"}
              </h3>
              <p className="text-slate-500 mt-0.5">
                Wajib ambil foto selfie langsung dari kamera depan (tidak bisa dari galeri).
              </p>
            </div>

            <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 aspect-[4/3] flex items-center justify-center">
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
                  {!cameraReady && (
                    <div className="absolute inset-0 z-20 bg-slate-900/75 flex flex-col items-center justify-center gap-2 text-white text-xs">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Menyiapkan kamera selfie...</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 z-20 p-2.5 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white flex items-center justify-between text-[11px]">
                    <span className="truncate">{loc.nama}</span>
                    <span className="tabular font-medium shrink-0">{formatLiveClock(now)} WIB</span>
                  </div>
                </>
              ) : cameraLoading && !mobileCamOpen ? (
                <div className="relative z-20 p-5 text-center space-y-2 text-white">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto" />
                  <div className="text-xs font-medium">Meminta akses kamera selfie...</div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void startSelfieCamera("desktop")}
                  className="relative z-20 w-full h-full p-5 text-center flex flex-col items-center justify-center space-y-2.5 text-slate-300 hover:bg-slate-800/60 transition cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-white/15 flex items-center justify-center">
                    <Camera className="w-6 h-6 text-white" />
                  </div>
                  <div className="text-white font-semibold text-xs">Klik untuk Buka Kamera Selfie</div>
                  <p className="text-[11px] text-slate-300 max-w-xs">
                    Foto otomatis dibubuhi stempel waktu &amp; titik koordinat pabrik.
                  </p>
                </button>
              )}
            </div>

            {cameraError && !mobileCamOpen && (
              <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 leading-relaxed">
                {cameraError}
              </div>
            )}

            {/* Tombol Kontrol Kamera Selfie — HANYA SELFIE LANGSUNG */}
            <div>
              {!cameraActive && !photoDataUrl && (
                <button
                  type="button"
                  disabled={cameraLoading}
                  onClick={() => void startSelfieCamera("desktop")}
                  className="w-full py-2.5 px-3 rounded-md bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" /> {cameraLoading ? "Membuka Kamera..." : "Buka Kamera Selfie"}
                </button>
              )}

              {cameraActive && !mobileCamOpen && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => captureSelfie("desktop")}
                    className="flex-1 py-2.5 px-3 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" /> Jepret Selfie Sekarang
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="py-2.5 px-3 rounded-md border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              )}

              {photoDataUrl && !mobileCamOpen && (
                <button
                  type="button"
                  onClick={() => void startSelfieCamera("desktop")}
                  className="w-full py-2 px-3 rounded-md border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Ambil Selfie Ulang
                </button>
              )}
            </div>

            {attendanceStage === "out" && (
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-medium text-slate-700 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Total Durasi Shift Hari Ini
                  </label>
                  <span className="font-bold tabular text-brand">
                    {fmtRp(calcUpah(data.locations, loc.id, durasiJamOut))}
                  </span>
                </div>
                <Select
                  value={durasiJamOut}
                  onChange={(e) => setDurasiJamOut(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 bg-white tabular"
                >
                  {["12", "11", "10", "9", "8", "7", "6"].map((h) => (
                    <option key={h} value={h}>
                      {h} Jam ({fmtRp(calcUpah(data.locations, loc.id, h))})
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div>
              <input
                type="text"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Catatan kehadiran (opsional, misal: Shift Pagi Jalur B)..."
                className="w-full px-3 py-2 rounded-md border border-slate-300"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            {submitErr && !mobileCamOpen && (
              <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700">
                {submitErr}
              </div>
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
              <p className="text-[11px] text-slate-500 text-center">
                {!gps
                  ? "Deteksi lokasi GPS pabrik terlebih dahulu (atau klik Simulasi Di Pabrik)."
                  : !isInsideRadius
                    ? `Absen terkunci: posisi Anda di luar radius ${locRadius} m dari ${loc.nama}.`
                    : "Ambil foto selfie terlebih dahulu untuk mengaktifkan tombol kirim."}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* OVERLAY KAMERA SELFIE LAYAR PENUH — KHUSUS HP (< md) */}
      {mobileCamOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black flex flex-col text-white">
          {/* Bilah Atas Transparan (Nama Pabrik, Jam, Status GPS Otomatis, Tombol Tutup) */}
          <div className="relative z-30 flex items-center justify-between gap-2 px-4 pt-4 pb-3 bg-gradient-to-b from-black/85 via-black/50 to-transparent">
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">
                Selfie {attendanceStage === "in" ? "Absen Masuk" : "Absen Pulang"} &bull; {loc.nama}
              </div>
              <div className="text-[11px] text-white/80 tabular flex items-center gap-1.5 mt-0.5">
                <span>{formatLiveClock(now)} WIB</span>
                <span>&middot;</span>
                {gpsLoading ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Loader2 className="w-3 h-3 animate-spin" /> Mencari GPS...
                  </span>
                ) : gps && isInsideRadius ? (
                  <span className="text-emerald-300 font-medium">
                    Dalam radius ({gps.distanceMeters} m)
                  </span>
                ) : gps ? (
                  <span className="text-red-300 font-medium">
                    Luar radius ({gps.distanceMeters.toLocaleString("id-ID")} m)
                  </span>
                ) : (
                  <span className="text-amber-300">GPS belum aktif</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={detectRealGps}
                aria-label="Segarkan GPS"
                className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xs flex items-center justify-center text-white active:bg-white/25 cursor-pointer"
              >
                <Crosshair className={`w-4 h-4 ${gpsLoading ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                onClick={closeMobileCamera}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xs flex items-center justify-center text-white active:bg-white/25 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Area Viewfinder Layar Penuh */}
          <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center">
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
                className="relative z-20 w-full h-full object-contain bg-black"
              />
            ) : cameraError ? (
              <div className="relative z-20 px-6 text-center space-y-4 max-w-sm">
                <div className="w-14 h-14 rounded-full bg-red-500/20 border border-red-400/40 mx-auto flex items-center justify-center">
                  <AlertTriangle className="w-7 h-7 text-red-300" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">Kamera Selfie Tidak Dapat Dibuka</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void startSelfieCamera("mobile")}
                  className="px-5 py-2.5 rounded-lg bg-white text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" /> Coba Buka Kamera Lagi
                </button>
              </div>
            ) : (cameraLoading || !cameraReady) ? (
              <div className="relative z-20 text-center space-y-2.5">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-white" />
                <div className="text-xs font-medium text-white/90">Membuka kamera selfie depan...</div>
              </div>
            ) : (
              /* Panduan oval wajah selfie yang halus */
              <div className="pointer-events-none relative z-20 w-56 h-72 rounded-full border-2 border-dashed border-white/50" />
            )}
          </div>

          {/* Bilah Kontrol Bawah Layar Penuh */}
          <div className="relative z-30 px-4 pt-3 pb-6 safe-pb bg-gradient-to-t from-black via-black/95 to-black/75 space-y-3">
            {!photoDataUrl ? (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  disabled={!cameraActive || cameraLoading}
                  onClick={() => captureSelfie("mobile")}
                  aria-label="Jepret Foto Selfie"
                  className="w-18 h-18 rounded-full border-4 border-white p-1 flex items-center justify-center disabled:opacity-40 active:scale-95 transition cursor-pointer"
                >
                  <span className="w-full h-full rounded-full bg-white block" />
                </button>
                <span className="text-[11px] text-white/75">
                  Ketuk tombol untuk ambil foto selfie langsung
                </span>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                {/* Peringatan GPS otomatis bila di luar radius / izin ditolak */}
                {!isInsideRadius && (
                  <div className="p-2.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-100 space-y-2">
                    <div className="leading-relaxed">
                      {!gps
                        ? gpsError || "Lokasi GPS pabrik belum terdeteksi."
                        : `Posisi Anda ${gps.distanceMeters.toLocaleString("id-ID")} m dari ${loc.nama} (maks ${locRadius} m).`}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={detectRealGps}
                        className="flex-1 py-1.5 px-2.5 rounded bg-white/15 text-white font-medium cursor-pointer"
                      >
                        Deteksi Ulang GPS
                      </button>
                      <button
                        type="button"
                        onClick={() => simulateGps(true)}
                        className="flex-1 py-1.5 px-2.5 rounded bg-teal-600 text-white font-semibold cursor-pointer"
                      >
                        Uji Di Area Pabrik
                      </button>
                    </div>
                  </div>
                )}

                {attendanceStage === "out" && (
                  <div className="flex items-center justify-between gap-2 bg-white/10 rounded-lg px-3 py-2">
                    <span className="text-white/85 font-medium shrink-0">Durasi Shift</span>
                    <select
                      value={durasiJamOut}
                      onChange={(e) => setDurasiJamOut(e.target.value)}
                      className="bg-slate-900 text-white border border-white/25 rounded-md px-2.5 py-1.5 text-xs tabular"
                    >
                      {["12", "11", "10", "9", "8", "7", "6"].map((h) => (
                        <option key={h} value={h}>
                          {h} Jam ({fmtRp(calcUpah(data.locations, loc.id, h))})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <input
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Catatan singkat (opsional)..."
                  className="w-full px-3 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/50 text-xs"
                />

                {submitErr && (
                  <div className="p-2 rounded bg-red-500/25 border border-red-400/40 text-red-100">
                    {submitErr}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void startSelfieCamera("mobile")}
                    className="min-h-[46px] py-2.5 px-3 rounded-lg bg-white/15 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" /> Foto Ulang
                  </button>
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={handleSubmitAttendance}
                    className="min-h-[46px] py-2.5 px-3 rounded-lg bg-teal-600 text-white font-semibold disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer"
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

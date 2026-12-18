"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  MapPin,
  Crosshair,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  SwitchCamera,
  Upload,
  Clock,
  Lock,
  Image as ImageIcon,
  ChevronRight,
  Loader2,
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

/** Tambahkan stempel waktu, nama karyawan, pabrik & koordinat ke gambar pada canvas. */
function drawWatermark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  empName: string,
  locName: string,
  fix: GpsFix | null
) {
  const barH = Math.max(76, Math.round(h * 0.22));
  const grad = ctx.createLinearGradient(0, h - barH - 20, 0, h);
  grad.addColorStop(0, "rgba(15, 23, 42, 0)");
  grad.addColorStop(0.28, "rgba(15, 23, 42, 0.78)");
  grad.addColorStop(1, "rgba(15, 23, 42, 0.94)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, h - barH - 20, w, barH + 20);

  const now = new Date();
  const timeTxt = `${fmtDateId(TODAY_DATE)} • ${formatLiveClock(now)} WIB`;
  const gpsTxt = fix
    ? `GPS ${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)} • Jarak ${fix.distanceMeters} m`
    : "Lokasi belum terverifikasi";

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `600 ${Math.max(14, Math.round(w * 0.028))}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(`${empName} — ${locName}`, 16, h - barH + 24);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = `500 ${Math.max(12, Math.round(w * 0.022))}px monospace`;
  ctx.fillText(timeTxt, 16, h - barH + 46);
  ctx.fillText(gpsTxt, 16, h - barH + 64);
}

export function EmployeePhotoAttendance({
  emp,
  loc,
  todayRec,
  onOpenPhoto,
  onGoDashboard,
}: {
  emp: Employee;
  loc: LocationItem;
  todayRec: AttendanceRecord | undefined;
  onOpenPhoto: (rec: AttendanceRecord) => void;
  onGoDashboard: () => void;
}) {
  const { data, submitPhotoAttendance, showToast } = useApp();
  const locked = data.settings.payrollLocked;

  const [now, setNow] = useState<Date>(() => new Date());
  const [gps, setGps] = useState<GpsFix | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [streamVersion, setStreamVersion] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [durasiJamOut, setDurasiJamOut] = useState<string>("12");
  const [catatan, setCatatan] = useState("");
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Tentukan mode: belum absen masuk -> "in"; sudah masuk (status "Masuk" / belum photoOut) -> "out"; sudah selesai -> "done"
  const attendanceStage: "in" | "out" | "done" = !todayRec
    ? "in"
    : todayRec.status === "Masuk" || (todayRec.checkInMethod === "photo_gps" && !todayRec.photoOut && todayRec.durasiJam === 0)
      ? "out"
      : "done";

  // Live clock tick
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Recalculate distance whenever factory location settings change in Admin
  useEffect(() => {
    setGps((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        distanceMeters: haversineMeters(prev.lat, prev.lng, loc.lat, loc.lng),
      };
    });
  }, [loc.lat, loc.lng]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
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

  // Bind MediaStream ke elemen <video> SETELAH React me-mount <video> ke DOM
  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    video.srcObject = stream;

    const markReady = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setCameraReady(true);
      }
    };

    video.addEventListener("loadedmetadata", markReady);
    video.addEventListener("canplay", markReady);
    video.addEventListener("playing", markReady);

    video
      .play()
      .then(() => {
        markReady();
      })
      .catch(() => {
        // Autoplay fallback: user masih bisa tap video atau jepret
        setCameraReady(true);
      });

    return () => {
      video.removeEventListener("loadedmetadata", markReady);
      video.removeEventListener("canplay", markReady);
      video.removeEventListener("playing", markReady);
    };
  }, [cameraActive, streamVersion]);

  const detectRealGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Perangkat/browser tidak mendukung GPS. Gunakan tombol simulasi lokasi di bawah untuk uji coba.");
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const dist = haversineMeters(lat, lng, loc.lat, loc.lng);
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
        setGpsError("Akses GPS ditolak atau sinyal tidak ditemukan. Aktifkan izin lokasi atau gunakan tombol uji lokasi pabrik.");
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
    );
  }, [loc.lat, loc.lng]);

  const simulateGps = (inside: boolean) => {
    setGpsError(null);
    const offsetLat = inside ? 0.00016 : 0.0058;
    const offsetLng = inside ? 0.00011 : 0.0021;
    const lat = Number((loc.lat + offsetLat).toFixed(6));
    const lng = Number((loc.lng + offsetLng).toFixed(6));
    const dist = haversineMeters(lat, lng, loc.lat, loc.lng);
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

  const startCamera = async (mode: "user" | "environment" = facingMode) => {
    setCameraError(null);
    setPhotoDataUrl(null);
    stopCamera();

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Kamera langsung tidak didukung di browser ini. Gunakan tombol Pilih Foto atau Foto Uji di bawah.");
      return;
    }

    setCameraLoading(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 960 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        // Fallback jika kamera tidak mendukung facingMode/resolusi tertentu (mis. webcam desktop)
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      setCameraLoading(false);
      setCameraReady(false);
      setCameraActive(true);
      setStreamVersion((v) => v + 1);
    } catch (err) {
      setCameraLoading(false);
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
        setCameraError("Izin kamera ditolak oleh browser/perangkat. Izinkan akses kamera, unggah foto, atau gunakan Foto Uji.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setCameraError("Kamera tidak ditemukan pada perangkat ini. Anda bisa unggah foto atau gunakan Foto Uji.");
      } else {
        setCameraError("Kamera gagal dibuka. Anda tetap bisa unggah foto dari galeri/HP atau gunakan Foto Uji.");
      }
    }
  };

  const flipCamera = () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    if (cameraActive) {
      void startCamera(next);
    }
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video) {
      showToast("Kamera belum aktif. Klik Buka Kamera terlebih dahulu.");
      return;
    }
    const vw = video.videoWidth || video.clientWidth;
    const vh = video.videoHeight || video.clientHeight;
    if (!vw || !vh || video.readyState < 2) {
      showToast("Kamera masih memuat gambar, tunggu sebentar lalu klik Jepret lagi.");
      return;
    }
    const canvas = document.createElement("canvas");
    const targetW = 640;
    const targetH = Math.max(360, Math.round((vh / vw) * targetW));
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, targetW, targetH);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawWatermark(ctx, targetW, targetH, emp.nama, loc.nama, gps);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    setPhotoDataUrl(dataUrl);
    stopCamera();
    showToast("Foto kehadiran berhasil diambil.");
  };

  const handleFilePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => {
      setCameraError("Gagal membaca berkas foto yang dipilih. Coba pilih foto lain.");
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        setCameraError("Format gambar tidak dapat diproses. Gunakan format JPG atau PNG.");
      };
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const targetW = 640;
        const targetH = Math.max(360, Math.round((img.height / img.width) * targetW));
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, targetW, targetH);
        drawWatermark(ctx, targetW, targetH, emp.nama, loc.nama, gps);
        setPhotoDataUrl(canvas.toDataURL("image/jpeg", 0.78));
        setCameraError(null);
        stopCamera();
        showToast("Foto berhasil dimuat dan diberi stempel lokasi.");
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  /** Fallback foto kanvas lokal apabila perangkat pengujian tidak memiliki webcam/izin kamera. */
  const captureDemoSnapshot = () => {
    const canvas = document.createElement("canvas");
    const w = 640;
    const h = 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#1E293B");
    bg.addColorStop(1, "#0F2D52");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    for (let x = 40; x < w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 40; y < h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(226, 232, 240, 0.22)";
    ctx.beginPath();
    ctx.arc(w / 2, 168, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w / 2, 330, 118, 92, 0, Math.PI, 0, false);
    ctx.fill();

    ctx.fillStyle = "rgba(13, 148, 136, 0.9)";
    ctx.fillRect(w - 196, 18, 178, 30);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "600 13px monospace";
    ctx.fillText("VERIFIKASI KAMERA", w - 182, 38);

    drawWatermark(ctx, w, h, emp.nama, loc.nama, gps);
    setPhotoDataUrl(canvas.toDataURL("image/jpeg", 0.8));
    setCameraError(null);
    stopCamera();
    showToast("Foto uji stempel GPS berhasil dibuat.");
  };

  const isInsideRadius = gps !== null && gps.distanceMeters <= loc.radiusMeters;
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
  };

  const radarDotOffset = (() => {
    if (!gps) return { x: 60, y: 60 };
    const ratio = Math.min(1.45, gps.distanceMeters / Math.max(1, loc.radiusMeters));
    const r = ratio * 34;
    return {
      x: 60 + Math.round(r * 0.78),
      y: 60 - Math.round(r * 0.62),
    };
  })();

  return (
    <div className="space-y-4">
      {/* HERO STATUS CARD HARI INI */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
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

        {/* Ringkasan Masuk & Pulang Hari Ini */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-slate-500">Absen Masuk</div>
              <div className="text-sm font-bold tabular text-slate-900 mt-0.5">
                {todayRec?.jamMasuk && todayRec.jamMasuk !== "-" ? `${todayRec.jamMasuk} WIB` : "--:--"}
              </div>
              {todayRec?.distanceIn !== undefined && (
                <div className="text-[11px] text-teal-700 tabular">Jarak {todayRec.distanceIn} m</div>
              )}
            </div>
            {todayRec?.photoIn && (
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="w-11 h-11 rounded-md overflow-hidden border border-slate-300 shrink-0 cursor-pointer hover:opacity-90"
                title="Lihat foto masuk"
              >
                <img src={todayRec.photoIn} alt="Foto Masuk" className="w-full h-full object-cover" />
              </button>
            )}
          </div>

          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-slate-500">Absen Pulang</div>
              <div className="text-sm font-bold tabular text-slate-900 mt-0.5">
                {todayRec?.jamPulang && todayRec.jamPulang !== "-" ? `${todayRec.jamPulang} WIB` : "--:--"}
              </div>
              {todayRec?.durasiJam ? (
                <div className="text-[11px] text-brand tabular font-medium">
                  {todayRec.durasiJam} Jam &bull; {fmtRp(todayRec.nominalUpah)}
                </div>
              ) : (
                <div className="text-[11px] text-slate-400">Belum pulang</div>
              )}
            </div>
            {todayRec?.photoOut && (
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="w-11 h-11 rounded-md overflow-hidden border border-slate-300 shrink-0 cursor-pointer hover:opacity-90"
                title="Lihat foto pulang"
              >
                <img src={todayRec.photoOut} alt="Foto Pulang" className="w-full h-full object-cover" />
              </button>
            )}
          </div>
        </div>
      </div>

      {locked && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          Periode Desember 2026 sudah dikunci oleh Admin. Input absen foto dinonaktifkan sementara.
        </div>
      )}

      {attendanceStage === "done" && todayRec ? (
        <div className="bg-white border border-slate-200 rounded-lg p-5 text-center space-y-3 text-xs">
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
            {(todayRec.photoIn || todayRec.photoOut) && (
              <button
                type="button"
                onClick={() => onOpenPhoto(todayRec)}
                className="px-3.5 py-2 rounded-md border border-slate-300 font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" /> Lihat Bukti Foto &amp; GPS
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
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* LANGKAH 1: VERIFIKASI LOKASI PABRIK (GEOFENCE GPS) */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5 text-xs flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">1. Verifikasi Lokasi Pabrik</h3>
                  <p className="text-slate-500 mt-0.5">
                    Batas radius dari titik <strong>{loc.nama}</strong>: <span className="tabular font-semibold text-slate-800">{loc.radiusMeters} m</span>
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

              {/* Radar Geofence Visual + Info */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3.5">
                <svg width="96" height="96" viewBox="0 0 120 120" className="shrink-0" aria-label="Visualisasi radius lokasi pabrik">
                  <circle cx="60" cy="60" r="54" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
                  <circle cx="60" cy="60" r="34" fill={gps ? (isInsideRadius ? "rgba(13,148,136,0.12)" : "rgba(220,38,38,0.10)") : "rgba(15,45,82,0.06)"} stroke={gps ? (isInsideRadius ? "#0D9488" : "#DC2626") : "#94A3B8"} strokeWidth="1.5" strokeDasharray="4 3" />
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
                        Ketuk <strong>Deteksi GPS</strong> untuk mencocokkan posisi Anda dengan koordinat pabrik ({loc.lat.toFixed(4)}, {loc.lng.toFixed(4)}).
                      </p>
                    </>
                  ) : isInsideRadius ? (
                    <>
                      <div className="font-semibold text-teal-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4 shrink-0" /> Di Dalam Area Pabrik
                      </div>
                      <div className="text-slate-700 tabular">
                        Jarak ke pusat pabrik: <strong className="text-slate-900">{gps.distanceMeters} m</strong> (maks {loc.radiusMeters} m)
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
                        Jarak Anda <strong>{gps.distanceMeters.toLocaleString("id-ID")} m</strong> dari {loc.nama} (batas {loc.radiusMeters} m).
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

            {/* Kontrol Uji Lokasi untuk Demo / Desktop */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                  <MapPin className="w-3.5 h-3.5" /> Uji Lokasi Pabrik (Simulasi Pengujian)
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

          {/* LANGKAH 2: AMBIL FOTO KEHADIRAN + KIRIM */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5 text-xs flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-sm text-slate-900">
                    2. Ambil Foto {attendanceStage === "in" ? "Absen Masuk" : "Absen Pulang"}
                  </h3>
                  <p className="text-slate-500 mt-0.5">Foto otomatis dibubuhi stempel waktu &amp; koordinat pabrik.</p>
                </div>
                {cameraActive && (
                  <button
                    type="button"
                    onClick={flipCamera}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <SwitchCamera className="w-3.5 h-3.5" /> Balik
                  </button>
                )}
              </div>

              {/* Camera / Photo Preview Area */}
              <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-900 aspect-[4/3] flex items-center justify-center">
                {photoDataUrl ? (
                  <img
                    src={photoDataUrl}
                    alt="Pratinjau foto kehadiran"
                    className="w-full h-full object-cover"
                  />
                ) : cameraActive ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className={`w-full h-full object-cover ${facingMode === "user" ? "-scale-x-100" : ""}`}
                    />
                    {!cameraReady && (
                      <div className="absolute inset-0 bg-slate-900/75 flex flex-col items-center justify-center gap-2 text-white text-xs">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Menyiapkan pratinjau kamera...</span>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white flex items-center justify-between text-[11px]">
                      <span className="truncate">{loc.nama}</span>
                      <span className="tabular font-medium shrink-0">{formatLiveClock(now)} WIB</span>
                    </div>
                  </>
                ) : cameraLoading ? (
                  <div className="p-5 text-center space-y-2 text-white">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto" />
                    <div className="text-xs font-medium">Meminta akses kamera perangkat...</div>
                  </div>
                ) : (
                  <div className="p-5 text-center space-y-2.5 text-slate-300">
                    <div className="w-12 h-12 rounded-full bg-white/10 mx-auto flex items-center justify-center">
                      <Camera className="w-6 h-6 text-white" />
                    </div>
                    <div className="text-white font-medium text-xs">Kamera Siap Diaktifkan</div>
                    <p className="text-[11px] text-slate-300 max-w-xs mx-auto">
                      Ambil foto wajah di area pabrik sebagai bukti kehadiran sah hari ini.
                    </p>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 leading-relaxed">
                  {cameraError}
                </div>
              )}

              {/* Tombol Kontrol Kamera */}
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {!cameraActive && !photoDataUrl && (
                    <>
                      <button
                        type="button"
                        disabled={cameraLoading}
                        onClick={() => void startCamera(facingMode)}
                        className="flex-1 py-2.5 px-3 rounded-md bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" /> {cameraLoading ? "Membuka..." : "Buka Kamera"}
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-md border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" /> Pilih Foto
                      </button>
                    </>
                  )}

                  {cameraActive && (
                    <>
                      <button
                        type="button"
                        onClick={captureFromVideo}
                        className="flex-1 py-2.5 px-3 rounded-md bg-brand text-white font-semibold hover:bg-brand-hover inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="w-4 h-4" /> Jepret Foto Sekarang
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="py-2.5 px-3 rounded-md border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 cursor-pointer"
                      >
                        Batal
                      </button>
                    </>
                  )}

                  {photoDataUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoDataUrl(null);
                          void startCamera(facingMode);
                        }}
                        className="flex-1 py-2 px-3 rounded-md border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Foto Ulang
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="py-2 px-3 rounded-md border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" /> Ganti Foto
                      </button>
                    </>
                  )}
                </div>

                {!cameraActive && !photoDataUrl && (
                  <button
                    type="button"
                    onClick={captureDemoSnapshot}
                    className="w-full py-2 px-3 rounded-md border border-dashed border-slate-300 text-slate-600 font-medium hover:border-brand hover:text-brand hover:bg-slate-50 cursor-pointer transition"
                  >
                    Ambil Foto Uji (Jika Perangkat Tanpa Kamera)
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFilePhoto}
                  className="hidden"
                />
              </div>

              {/* Pilihan Jam Shift saat Absen Pulang + Catatan */}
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
              {submitErr && (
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
                    ? "Deteksi lokasi GPS pabrik terlebih dahulu."
                    : !isInsideRadius
                      ? `Absen terkunci: posisi Anda di luar radius ${loc.radiusMeters} m dari ${loc.nama}.`
                      : "Ambil foto kehadiran terlebih dahulu untuk mengaktifkan tombol kirim."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

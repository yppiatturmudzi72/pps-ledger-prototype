"use client";

import React, { useRef, useState } from "react";
import { Camera, LogOut, Trash2 } from "lucide-react";
import { useApp } from "@/lib/store";
import { readAndCompressAvatar } from "@/lib/imageUtils";

export function AccountProfileView() {
  const { data, updateAccountPhoto, changeAccountPassword, logout, showToast } = useApp();
  const profilePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const session = data.session;
  if (!session) return null;

  const isMitra = session.role === "mitra";
  const mitraAcc = isMitra
    ? (data.mitraAccounts || []).find((m) => m.id === session.id)
    : undefined;
  const loc = session.lokasiId
    ? data.locations.find((l) => l.id === session.lokasiId)
    : undefined;

  const photo = isMitra
    ? mitraAcc?.photo
    : data.settings.accountPhotos?.[session.id];
  const initial = (session.name.trim()[0] || "U").toUpperCase();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start text-sm">
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-slate-100">
          <div className="relative w-20 h-20 rounded-full shrink-0">
            {photo ? (
              <img
                src={photo}
                alt={`Foto profil ${session.name}`}
                width={80}
                height={80}
                className="w-20 h-20 rounded-full object-cover border-2 border-slate-200 bg-slate-100"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-brand text-white font-bold text-2xl flex items-center justify-center border-2 border-slate-200">
                {initial}
              </div>
            )}
            <button
              type="button"
              onClick={() => profilePhotoInputRef.current?.click()}
              title="Upload / ganti foto profil"
              aria-label="Upload foto profil"
              className="absolute -bottom-0.5 -right-0.5 w-8 h-8 rounded-full bg-brand text-white border-2 border-white flex items-center justify-center hover:bg-brand-hover cursor-pointer shadow-xs"
            >
              <Camera className="w-4 h-4" />
            </button>
            <input
              ref={profilePhotoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  const compressed = await readAndCompressAvatar(file);
                  updateAccountPhoto(compressed);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : "Gagal mengunggah foto profil.");
                }
              }}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="font-bold text-base sm:text-lg tracking-tight text-slate-900 truncate">
              {session.name}
            </h2>
            <div className="text-xs text-slate-500 tabular truncate">
              {session.roleLabel} &bull; {session.scopeLabel}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => profilePhotoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-brand" />
                {photo ? "Ganti Foto" : "Upload Foto"}
              </button>
              {photo && (
                <button
                  type="button"
                  onClick={() => updateAccountPhoto(undefined)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                </button>
              )}
              <span className="text-[11px] text-slate-400">JPG/PNG/WebP maks. 5 MB</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          <div className="space-y-0.5 pb-2 border-b border-slate-100">
            <div className="text-xs text-slate-500">Nama Lengkap</div>
            <div className="font-semibold text-slate-900">{session.name}</div>
          </div>
          <div className="space-y-0.5 pb-2 border-b border-slate-100">
            <div className="text-xs text-slate-500">{isMitra ? "Username Login" : "NIK Login"}</div>
            <div className="tabular font-medium text-slate-800">{session.username}</div>
          </div>
          <div className="space-y-0.5 pb-2 border-b border-slate-100">
            <div className="text-xs text-slate-500">Peran Akun</div>
            <div className="font-medium text-slate-800">{session.roleLabel}</div>
          </div>
          <div className="space-y-0.5 pb-2 border-b border-slate-100">
            <div className="text-xs text-slate-500">Cakupan Akses</div>
            <div className="font-medium text-slate-800">{session.scopeLabel}</div>
          </div>
          {isMitra && (
            <div className="space-y-0.5 pb-2 border-b border-slate-100">
              <div className="text-xs text-slate-500">Jabatan PIC</div>
              <div className="font-medium text-slate-800">{mitraAcc?.jabatan || "-"}</div>
            </div>
          )}
          <div className="space-y-0.5 pb-2 border-b border-slate-100">
            <div className="text-xs text-slate-500">Perusahaan</div>
            <div className="font-medium text-slate-800">{data.settings.companyName}</div>
          </div>
          {loc && (
            <>
              <div className="space-y-0.5 pb-2 border-b border-slate-100">
                <div className="text-xs text-slate-500">Kode Lokasi</div>
                <div className="tabular font-medium text-slate-800">{loc.kode}</div>
              </div>
              <div className="space-y-0.5 pb-2 sm:pb-0 sm:border-b-0 border-b border-slate-100">
                <div className="text-xs text-slate-500">Radius Geofence</div>
                <div className="tabular text-slate-800">{loc.radiusMeters} meter</div>
              </div>
            </>
          )}
          {!loc && (
            <div className="space-y-0.5 pb-2 sm:pb-0 sm:border-b-0 border-b border-slate-100">
              <div className="text-xs text-slate-500">Kontak Perusahaan</div>
              <div className="tabular text-slate-800">{data.settings.companyPhone || "-"}</div>
            </div>
          )}
          <div className="space-y-0.5">
            <div className="text-xs text-slate-500">Status Akun</div>
            <div className="font-medium text-emerald-700">Aktif</div>
          </div>
        </div>

        {!isMitra && (data.settings.attendanceRuleNote?.trim() || loc?.attendanceRuleNote?.trim()) && (
          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 space-y-1.5 text-xs">
            <div className="font-semibold text-amber-900 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              Aturan &amp; Panduan Absensi Foto
            </div>
            {loc?.attendanceRuleNote?.trim() && (
              <div className="leading-relaxed">
                <span className="font-semibold text-amber-900">Khusus {loc.nama}:</span>{" "}
                {loc.attendanceRuleNote.trim()}
              </div>
            )}
            {data.settings.attendanceRuleNote?.trim() && (
              <div className="leading-relaxed">
                {loc?.attendanceRuleNote?.trim() ? (
                  <span className="font-semibold text-amber-900">Aturan Umum: </span>
                ) : null}
                {data.settings.attendanceRuleNote.trim()}
              </div>
            )}
            <div className="text-[11px] text-amber-800/90 pt-1 border-t border-amber-200/70">
              Jika ada kendala di lapangan, tetap absen di area aman terdekat dan tulis alasannya di kolom Catatan.
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPwErr(null);
            const fd = new FormData(e.currentTarget);
            const res = changeAccountPassword(String(fd.get("oldPw")), String(fd.get("newPw")));
            if (!res.ok) setPwErr(res.error || "Gagal");
            else e.currentTarget.reset();
          }}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
        >
          <h3 className="font-semibold text-base tracking-tight text-slate-900">Ubah Password</h3>
          {pwErr && (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-[13px]">
              {pwErr}
            </div>
          )}
          <input
            name="oldPw"
            type="password"
            required
            aria-label="Password saat ini"
            placeholder="Password saat ini"
            className="w-full px-3 py-2.5 rounded-md border border-slate-300"
          />
          <input
            name="newPw"
            type="password"
            required
            minLength={5}
            aria-label="Password baru (min. 5 karakter)"
            placeholder="Password baru (min. 5 karakter)"
            className="w-full px-3 py-2.5 rounded-md border border-slate-300"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover cursor-pointer"
          >
            Simpan Password
          </button>
        </form>

        <button
          type="button"
          onClick={logout}
          className="w-full py-2.5 rounded-md border border-red-200 bg-white text-red-700 text-sm font-semibold hover:bg-red-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-4 h-4" /> Keluar dari Akun
        </button>
      </div>
    </div>
  );
}

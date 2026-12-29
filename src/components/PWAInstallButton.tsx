"use client";

import React, { useState } from "react";
import { Download, Share, PlusSquare, X, Smartphone, ChevronRight } from "lucide-react";
import { createPortal } from "react-dom";
import { usePWAInstall } from "@/lib/usePWAInstall";
import { useApp } from "@/lib/store";
import { DEFAULT_COMPANY_LOGO, resolveCompanyLogo } from "@/lib/seed";

interface PWAInstallButtonProps {
  variant?: "card" | "sidebar" | "menu" | "sheet";
  compact?: boolean;
  onAfterAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "sidebar",
  compact = false,
  onAfterAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { data } = useApp();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Hide completely when already running as an installed standalone PWA
  if (isInstalled) return null;

  // Only show when directly installable (Chromium/Android/Desktop) or on iOS Safari
  if (!isInstallable && !isIOS) return null;

  const logoSrc = resolveCompanyLogo(data.settings.companyLogo);

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onAfterAction?.();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const iosGuideModal =
    showIOSGuide && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-title"
            className="fixed inset-0 z-[100] bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowIOSGuide(false);
                onAfterAction?.();
              }
            }}
          >
            <div className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-xl p-5 space-y-4 safe-pb-lg">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shrink-0">
                    <img
                      src={logoSrc}
                      onError={(e) => {
                        e.currentTarget.src = DEFAULT_COMPANY_LOGO;
                      }}
                      alt="Logo Aplikasi"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 id="ios-pwa-title" className="font-bold text-[15px] text-slate-900 leading-tight">
                      Install di iPhone / iPad
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Tambahkan ke Layar Utama Safari
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => {
                    setShowIOSGuide(false);
                    onAfterAction?.();
                  }}
                  className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-3 text-[13px] text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span className="leading-relaxed">
                    Ketuk ikon{" "}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-xs align-middle">
                      <Share className="w-3.5 h-3.5 text-brand" />
                      Bagikan
                    </span>{" "}
                    di bilah menu Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span className="leading-relaxed">
                    Gulir ke bawah lalu pilih{" "}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-900 font-semibold text-xs align-middle">
                      <PlusSquare className="w-3.5 h-3.5 text-brand" />
                      Tambahkan ke Layar Utama
                    </span>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span className="leading-relaxed">
                    Ketuk <strong>Tambah</strong> di pojok kanan atas layar. Aplikasi akan muncul dengan logo perusahaan.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => {
                  setShowIOSGuide(false);
                  onAfterAction?.();
                }}
                className="w-full py-2.5 rounded-md bg-brand text-white text-sm font-semibold hover:bg-brand-hover cursor-pointer transition"
              >
                Mengerti
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === "card") {
    return (
      <>
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg border border-slate-200 bg-white p-1.5 flex items-center justify-center shrink-0">
              <img
                src={logoSrc}
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_COMPANY_LOGO;
                }}
                alt="Logo Aplikasi"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-slate-900 truncate">
                Install Aplikasi HRIS
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {isIOS
                  ? "Pasang ke Layar Utama iPhone/iPad"
                  : "Akses cepat seperti aplikasi HP & PC"}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer transition shrink-0"
          >
            {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            Install
          </button>
        </div>
        {iosGuideModal}
      </>
    );
  }

  if (variant === "menu") {
    return (
      <>
        <button
          type="button"
          role="menuitem"
          onClick={handleClick}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-brand hover:bg-slate-50 transition cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 text-brand shrink-0" />
          <span>{isIOS ? "Install di iOS" : "Install Aplikasi"}</span>
        </button>
        {iosGuideModal}
      </>
    );
  }

  if (variant === "sheet") {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center gap-3 px-3 py-3 rounded-md text-sm font-medium text-brand bg-brand/[0.04] border border-brand/20 hover:bg-brand/[0.08] cursor-pointer transition"
        >
          <Download className="w-[18px] h-[18px] text-brand shrink-0" />
          <span className="flex-1 text-left">
            {isIOS ? "Install Aplikasi (iOS)" : "Install Aplikasi ke Perangkat"}
          </span>
          <ChevronRight className="w-4 h-4 text-brand/70" />
        </button>
        {iosGuideModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={isIOS ? "Install di iOS" : "Install Aplikasi"}
        aria-label={isIOS ? "Install di iOS" : "Install Aplikasi"}
        className={`w-full flex items-center justify-center gap-2 rounded-md bg-brand text-white text-xs font-semibold hover:bg-brand-hover transition cursor-pointer ${
          compact ? "h-9 px-0" : "px-3 py-2"
        }`}
      >
        {isIOS ? <Smartphone className="w-4 h-4 shrink-0" /> : <Download className="w-4 h-4 shrink-0" />}
        {!compact && <span>{isIOS ? "Install di iOS" : "Install Aplikasi"}</span>}
      </button>
      {iosGuideModal}
    </>
  );
};

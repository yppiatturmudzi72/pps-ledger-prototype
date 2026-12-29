"use client";

import React, { useEffect } from "react";
import { WifiOff } from "lucide-react";
import { useApp } from "@/lib/store";
import { useOnlineStatus } from "@/lib/usePWAInstall";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

function setHeadLink(rel: string, href: string, type?: string) {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement("link");
    link.rel = rel;
    document.head.appendChild(link);
  }
  link.href = href;
  if (type) link.type = type;
  else link.removeAttribute("type");
}

export const PWAManager: React.FC = () => {
  const { data } = useApp();
  const isOnline = useOnlineStatus();

  // Register Service Worker safely for both root domain and GitHub Pages subpath
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const swUrl = `${BASE_PATH}/sw.js`;
    const scope = BASE_PATH ? `${BASE_PATH}/` : "/";

    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    const onControllerChange = () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    const register = () => {
      navigator.serviceWorker
        .register(swUrl, { scope, updateViaCache: "none" })
        .then((reg) => {
          reg.update().catch(() => undefined);
        })
        .catch(() => {
          // Silently ignore in restricted preview iframes or non-HTTPS origins
        });
    };

    if (document.readyState === "complete") {
      register();
      return () => {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      };
    } else {
      window.addEventListener("load", register, { once: true });
      return () => {
        window.removeEventListener("load", register);
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      };
    }
  }, []);

  // Keep browser favicon & iOS touch icon synced when a custom company logo is uploaded in Settings
  useEffect(() => {
    if (typeof document === "undefined") return;
    const customLogo = data.settings.companyLogo?.trim();
    if (!customLogo && !document.head.dataset.customLogoIcons) return;

    if (customLogo) {
      document.head.dataset.customLogoIcons = "1";
      document
        .querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]')
        .forEach((el) => el.remove());
      setHeadLink("icon", customLogo);
      setHeadLink("apple-touch-icon", customLogo);
    } else {
      delete document.head.dataset.customLogoIcons;
      document
        .querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]')
        .forEach((el) => el.remove());
      setHeadLink("icon", `${BASE_PATH}/favicon-32x32.png`, "image/png");
      setHeadLink("apple-touch-icon", `${BASE_PATH}/apple-touch-icon.png`, "image/png");
    }
  }, [data.settings.companyLogo]);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-3 right-3 sm:left-4 sm:right-auto z-50 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg border border-amber-500/40 safe-offline-pos no-print"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline — Menampilkan data tersimpan di perangkat.</span>
    </div>
  );
};

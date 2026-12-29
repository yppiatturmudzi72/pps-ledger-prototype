"use client";

import { useEffect, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

// Keep prompt reference at module scope so switching between LoginView & AppShell never loses it.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersAttached = false;
let isStandaloneInstalled = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

function attachGlobalListeners() {
  if (typeof window === "undefined" || listenersAttached) return;
  listenersAttached = true;

  isStandaloneInstalled =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    cachedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener("appinstalled", () => {
    isStandaloneInstalled = true;
    cachedDeferredPrompt = null;
    notifySubscribers();
  });
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    attachGlobalListeners();

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (ua.includes("macintosh") && "ontouchend" in document);
    setIsIOS(isIOSDevice);

    const onChange = () => setTick((t) => t + 1);
    subscribers.add(onChange);

    // Sync initial standalone check after hydration
    const currentStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (currentStandalone !== isStandaloneInstalled) {
      isStandaloneInstalled = currentStandalone;
      onChange();
    }

    return () => {
      subscribers.delete(onChange);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!cachedDeferredPrompt) return false;
    try {
      await cachedDeferredPrompt.prompt();
      const { outcome } = await cachedDeferredPrompt.userChoice;
      if (outcome === "accepted") {
        isStandaloneInstalled = true;
        cachedDeferredPrompt = null;
        notifySubscribers();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  return {
    isInstallable: !!cachedDeferredPrompt,
    isInstalled: isStandaloneInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsOnline(navigator.onLine);
    }
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}

"use client";

import type { AppDataState, SessionUser } from "./types";

declare global {
  interface Window {
    __HRIS_HOSTING_API__?: string;
  }
}

export const SERVER_REDACTED_PASSWORD = "__HRIS_HASHED_ON_SERVER__";

/**
 * Bearer token disimpan strictly di memori JS (tidak pernah ke localStorage/sessionStorage)
 * dan hanya aktif jika hosting-config.js memuat window.__HRIS_HOSTING_API__.
 */
let memoryAuthToken: string | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let latestPendingState: AppDataState | null = null;

export function getHostingApiBase(): string | null {
  if (typeof window === "undefined") return null;
  const raw = window.__HRIS_HOSTING_API__;
  if (typeof raw !== "string" || !raw.trim()) return null;
  return raw.trim().replace(/\/+$/, "");
}

export function isHostingApiEnabled(): boolean {
  return getHostingApiBase() !== null;
}

export function hasHostingToken(): boolean {
  return memoryAuthToken !== null;
}

export function clearHostingToken(): void {
  memoryAuthToken = null;
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  latestPendingState = null;
}

export interface HostingHealthResult {
  connected: boolean;
  initialized: boolean;
  hasSnapshot: boolean;
}

export async function checkHostingHealth(): Promise<HostingHealthResult> {
  const base = getHostingApiBase();
  if (!base) {
    return { connected: false, initialized: false, hasSnapshot: false };
  }
  try {
    const res = await fetch(`${base}/health.php`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) {
      return { connected: false, initialized: false, hasSnapshot: false };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      initialized?: boolean;
      hasSnapshot?: boolean;
    };
    return {
      connected: Boolean(json?.ok),
      initialized: Boolean(json?.initialized),
      hasSnapshot: Boolean(json?.hasSnapshot),
    };
  } catch {
    return { connected: false, initialized: false, hasSnapshot: false };
  }
}

export interface HostingAuthResult {
  ok: boolean;
  user?: SessionUser;
  bootstrapped?: boolean;
  fallbackLocal?: boolean;
  error?: string;
}

export async function hostingAuthenticate(
  username: string,
  password: string,
  mode: "nik" | "mitra" = "nik"
): Promise<HostingAuthResult> {
  const base = getHostingApiBase();
  if (!base) {
    return { ok: false, fallbackLocal: true };
  }

  const health = await checkHostingHealth();
  if (!health.connected) {
    // Jika file website diupload tanpa api/config.php (mode statis), tetap bisa dipakai via storage browser.
    return { ok: false, fallbackLocal: true };
  }

  const action = !health.initialized && mode === "nik" ? "bootstrap" : "login";
  try {
    const res = await fetch(`${base}/auth.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(
        action === "bootstrap"
          ? { action: "bootstrap", username: username.trim(), password: password.trim(), nama: "Admin Perusahaan" }
          : { action: "login", username: username.trim(), password: password.trim(), mode }
      ),
    });

    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      user?: SessionUser;
      error?: string;
    };

    if (!res.ok || !json.ok || !json.token || !json.user) {
      return {
        ok: false,
        error: json.error || "NIK/Username atau password tidak sesuai.",
      };
    }

    memoryAuthToken = json.token;
    return {
      ok: true,
      user: json.user,
      bootstrapped: action === "bootstrap",
    };
  } catch {
    return {
      ok: false,
      error: "Tidak dapat menghubungi server API hosting. Periksa koneksi internet atau konfigurasi server.",
    };
  }
}

export async function hostingFetchState(): Promise<{
  ok: boolean;
  state: Partial<AppDataState> | null;
}> {
  const base = getHostingApiBase();
  if (!base || !memoryAuthToken) {
    return { ok: false, state: null };
  }
  try {
    const res = await fetch(`${base}/state.php`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${memoryAuthToken}`,
      },
      cache: "no-store",
    });
    if (res.status === 401) {
      clearHostingToken();
      return { ok: false, state: null };
    }
    if (!res.ok) {
      return { ok: false, state: null };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      state?: Partial<AppDataState> | null;
    };
    return {
      ok: Boolean(json?.ok),
      state: json?.state ?? null,
    };
  } catch {
    return { ok: false, state: null };
  }
}

async function flushHostingStatePush(): Promise<void> {
  const base = getHostingApiBase();
  const token = memoryAuthToken;
  const state = latestPendingState;
  latestPendingState = null;

  if (!base || !token || !state) return;

  const { session: _omitSession, ...stateWithoutSession } = state;
  try {
    const res = await fetch(`${base}/state.php`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ state: stateWithoutSession }),
    });
    if (res.status === 401) {
      clearHostingToken();
    }
  } catch {
    // Tetap aman tanpa mengganggu UI; perubahan tetap tersimpan di state lokal.
  }
}

export function scheduleHostingStatePush(state: AppDataState): void {
  if (!isHostingApiEnabled() || !memoryAuthToken) return;
  latestPendingState = state;
  if (pushTimer) {
    clearTimeout(pushTimer);
  }
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void flushHostingStatePush();
  }, 600);
}

export async function hostingLogout(): Promise<void> {
  const base = getHostingApiBase();
  const token = memoryAuthToken;
  clearHostingToken();
  if (!base || !token) return;
  try {
    await fetch(`${base}/auth.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action: "logout" }),
    });
  } catch {
    // ignore network error on logout
  }
}

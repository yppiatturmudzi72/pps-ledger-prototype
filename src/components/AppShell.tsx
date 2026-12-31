"use client";

import React, { useEffect, useRef, useState } from "react";
import { useA11yEnhancements } from "@/lib/a11y";
import {
  LayoutGrid,
  Users,
  Calendar,
  Wallet,
  Receipt,
  Settings,
  Shield,
  MoreHorizontal,
  LogOut,
  Check,
  FileText,
  User,
  Lock,
  Unlock,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Camera,
  FileCheck2,
  MessageSquareWarning,
  ClipboardCheck,
  BookOpen,
  Landmark,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useApp, type ToastState } from "@/lib/store";
import { CURRENT_PERIOD, DEFAULT_COMPANY_LOGO, fmtMonthId, resolveCompanyLogo } from "@/lib/seed";
import { LoginView } from "./LoginView";
import type { UccTabId } from "./UccInvoiceView";
import { SlipGajiModal } from "./ui";
import { PWAInstallButton } from "./PWAInstallButton";
import { getSessionScopedLocationIds, hasModuleAccess } from "@/lib/staffConfig";
import type { AppModulePermission } from "@/lib/types";

const ViewLoadingFallback = () => (
  <div className="flex items-center justify-center py-20 text-sm text-slate-400">
    Memuat halaman...
  </div>
);

const DashboardView = dynamic(() => import("./DashboardView").then((m) => m.DashboardView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const EmployeesView = dynamic(() => import("./EmployeesView").then((m) => m.EmployeesView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const AbsensiView = dynamic(() => import("./AbsensiView").then((m) => m.AbsensiView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const KoperasiView = dynamic(() => import("./KoperasiView").then((m) => m.KoperasiView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const PayrollView = dynamic(() => import("./PayrollView").then((m) => m.PayrollView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const FinanceView = dynamic(() => import("./FinanceView").then((m) => m.FinanceView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const AuditLogView = dynamic(() => import("./SettingsAuditView").then((m) => m.AuditLogView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const SettingsView = dynamic(() => import("./SettingsAuditView").then((m) => m.SettingsView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const EmployeePortalView = dynamic(() => import("./EmployeePortalView").then((m) => m.EmployeePortalView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const UccInvoiceView = dynamic(() => import("./UccInvoiceView").then((m) => m.UccInvoiceView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const GuideDocsView = dynamic(() => import("./GuideDocsView").then((m) => m.GuideDocsView), {
  ssr: false,
  loading: ViewLoadingFallback,
});
const AccountProfileView = dynamic(() => import("./AccountProfileView").then((m) => m.AccountProfileView), {
  ssr: false,
  loading: ViewLoadingFallback,
});

const PAGE_TITLES: Record<string, string> = {
  overview: "Dashboard",
  employees: "Data Karyawan",
  absensi: "Absensi & Shift",
  ucc: "UCC & Invoice Mitra",
  koperasi: "Koperasi Kasbon",
  payroll: "Payroll & Gaji",
  finance: "Keuangan",
  settings: "Pengaturan",
  audit: "Audit Log",
  self_service: "Absen & Slip Saya",
  panduan: "Panduan & Dokumen",
  profil: "Profil & Akun",
};

const MITRA_TITLES: Record<UccTabId, string> = {
  ringkasan: "Portal PIC Mitra",
  kehadiran: "Verifikasi Kehadiran Mitra",
  ucc: "Validasi UCC & Man-Days",
  sanggahan: "Sanggahan & Revisi",
  dokumen: "Berita Acara & Invoice",
};

type EmpTabId = "beranda" | "absen" | "riwayat" | "gaji" | "slip" | "kasbon" | "profil";

const EMP_TITLES: Record<EmpTabId, string> = {
  beranda: "Dashboard Karyawan",
  absen: "Absen Foto & Kehadiran",
  riwayat: "Riwayat Absensi",
  gaji: "Gaji & Kasbon",
  slip: "Slip Gaji",
  kasbon: "Koperasi Kasbon",
  profil: "Profil & Akun",
};

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
const MENU_ICONS = {
  dashboard: `${BASE_PATH}/assets/aistudio/dashboard-colored-transparent-512px_2971dc98.png`,
  employees: `${BASE_PATH}/assets/aistudio/data-karyawan-colored-transparent-512px_c26bf01c.png`,
  absensi: `${BASE_PATH}/assets/aistudio/absensi-shift-colored-transparent-512px_bdc18106.png`,
  ucc: `${BASE_PATH}/assets/aistudio/ucc-invoice-mitra-colored-transparent-512px_1cc73715.png`,
  koperasi: `${BASE_PATH}/assets/aistudio/koperasi-kasbon-colored-transparent-512px_fe04635b.png`,
  payroll: `${BASE_PATH}/assets/aistudio/payroll-gaji-colored-transparent-512px_d5c61443.png`,
  finance: `${BASE_PATH}/assets/aistudio/keuangan-colored-transparent-512px_e06f58e4.png`,
  settings: `${BASE_PATH}/assets/aistudio/pengaturan-colored-transparent-512px_f280b832.png`,
  audit: `${BASE_PATH}/assets/aistudio/audit-log-colored-transparent-512px_41feea37.png`,
  panduan: `${BASE_PATH}/assets/aistudio/panduan-dokumen-colored-transparent-512px_e1d30a86.png`,
} as const;

type NavIconComponent = React.ComponentType<{ className?: string }>;

interface NavItem {
  id: string;
  label: string;
  icon: NavIconComponent;
  iconImg?: string;
  badge?: number;
  active: boolean;
  onClick: () => void;
}

function NavIcon({
  icon: Icon,
  iconImg,
  className,
  imgClassName,
  active,
}: {
  icon: NavIconComponent;
  iconImg?: string;
  className: string;
  imgClassName: string;
  active?: boolean;
}) {
  if (iconImg) {
    return (
      <img
        src={iconImg}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${imgClassName} object-contain shrink-0 select-none transition ${
          active === false ? "opacity-80 group-hover:opacity-100" : "opacity-100"
        }`}
      />
    );
  }
  return <Icon className={className} />;
}

const ROUTE_STORAGE_KEY = "pps_active_route_v1";
const VALID_ADMIN_PAGES = new Set([
  "overview",
  "employees",
  "absensi",
  "ucc",
  "koperasi",
  "payroll",
  "finance",
  "settings",
  "audit",
  "self_service",
  "panduan",
  "profil",
]);
const VALID_EMP_TABS = new Set<EmpTabId>(["beranda", "absen", "riwayat", "gaji", "slip", "kasbon", "profil"]);
const VALID_MITRA_TABS = new Set<UccTabId>(["ringkasan", "kehadiran", "ucc", "sanggahan", "dokumen"]);

interface PersistedRouteState {
  userId: string;
  page: string;
  empTab: EmpTabId;
  mitraTab: UccTabId;
  portalGuideOpen: boolean;
  portalProfileOpen: boolean;
  subCtx?: { subTab?: string; date?: string; lokasiId?: string; loanStatus?: string };
}

function readPersistedRoute(userId: string): PersistedRouteState | null {
  if (typeof window === "undefined") return null;
  try {
    const rawHash = window.location.hash.replace(/^#\/?/, "").trim();
    const rawSaved = sessionStorage.getItem(ROUTE_STORAGE_KEY);
    const saved: PersistedRouteState | null = rawSaved ? (JSON.parse(rawSaved) as PersistedRouteState) : null;
    const matchedSaved = saved && saved.userId === userId ? saved : null;

    if (rawHash) {
      if (rawHash.startsWith("emp/")) {
        const t = rawHash.slice(4) as EmpTabId;
        if (VALID_EMP_TABS.has(t)) {
          return {
            userId,
            page: "overview",
            empTab: t,
            mitraTab: matchedSaved?.mitraTab || "ringkasan",
            portalGuideOpen: false,
            portalProfileOpen: false,
          };
        }
      } else if (rawHash.startsWith("mitra/")) {
        const t = rawHash.slice(6) as UccTabId;
        if (VALID_MITRA_TABS.has(t)) {
          return {
            userId,
            page: "overview",
            empTab: matchedSaved?.empTab || "absen",
            mitraTab: t,
            portalGuideOpen: false,
            portalProfileOpen: false,
          };
        }
      } else if (VALID_ADMIN_PAGES.has(rawHash)) {
        return {
          userId,
          page: rawHash,
          empTab: matchedSaved?.empTab || "absen",
          mitraTab: matchedSaved?.mitraTab || "ringkasan",
          portalGuideOpen: rawHash === "panduan",
          portalProfileOpen: rawHash === "profil",
          subCtx: matchedSaved?.page === rawHash ? matchedSaved.subCtx : {},
        };
      }
    }

    return matchedSaved;
  } catch {
    return null;
  }
}

export function AppShell() {
  const { data, hydrated, toast, dismissToast, navIntent, clearNavIntent, logout, resetDemoData } = useApp();
  const [page, setPage] = useState<string>("overview");
  const [empTab, setEmpTab] = useState<EmpTabId>("absen");
  const [mitraTab, setMitraTab] = useState<UccTabId>("ringkasan");
  const [absenCameraTick, setAbsenCameraTick] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [portalGuideOpen, setPortalGuideOpen] = useState(false);
  const [portalProfileOpen, setPortalProfileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const restoredForUserRef = useRef<string | null>(null);

  // Drill-down sub-state passed from Dashboard clicks
  const [subCtx, setSubCtx] = useState<{ subTab?: string; date?: string; lokasiId?: string; loanStatus?: string }>({});

  useEffect(() => {
    try {
      if (localStorage.getItem("pps-sidebar-collapsed") === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("pps-sidebar-collapsed", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useA11yEnhancements();

  // Escape menutup menu profil atau dialog/panel teratas (tombol "Tutup" paling akhir di DOM)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (profileMenuOpen) {
        setProfileMenuOpen(false);
        return;
      }
      const btns = document.querySelectorAll<HTMLButtonElement>('button[aria-label="Tutup"]');
      btns[btns.length - 1]?.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [profileMenuOpen]);

  // Tutup dropdown profil saat klik di luar
  useEffect(() => {
    if (!profileMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!navIntent) return;
    setPage(navIntent.page);
    setSubCtx({
      subTab: navIntent.subTab,
      date: navIntent.date,
      lokasiId: navIntent.lokasiId,
      loanStatus: navIntent.loanStatus,
    });
    setMoreOpen(false);
    setProfileMenuOpen(false);
    clearNavIntent();
  }, [navIntent, clearNavIntent]);

  // Pertahankan halaman aktif saat refresh browser; reset ke default hanya saat ganti akun / login baru
  useEffect(() => {
    if (!hydrated) return;
    if (!data.session) {
      if (restoredForUserRef.current !== null) {
        restoredForUserRef.current = null;
        try {
          sessionStorage.removeItem(ROUTE_STORAGE_KEY);
          if (window.location.hash) {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
          }
        } catch {
          // ignore storage/history errors
        }
      }
      return;
    }

    const currentUserId = data.session.id;
    if (restoredForUserRef.current === currentUserId) return;
    restoredForUserRef.current = currentUserId;

    const restored = readPersistedRoute(currentUserId);
    if (restored) {
      setPage(VALID_ADMIN_PAGES.has(restored.page) ? restored.page : "overview");
      setEmpTab(VALID_EMP_TABS.has(restored.empTab) ? restored.empTab : "absen");
      setMitraTab(VALID_MITRA_TABS.has(restored.mitraTab) ? restored.mitraTab : "ringkasan");
      setPortalGuideOpen(Boolean(restored.portalGuideOpen));
      setPortalProfileOpen(Boolean(restored.portalProfileOpen));
      setSubCtx(restored.subCtx || {});
    } else {
      setPage("overview");
      setEmpTab("absen");
      setMitraTab("ringkasan");
      setPortalGuideOpen(false);
      setPortalProfileOpen(false);
      setSubCtx({});
    }
    setMoreOpen(false);
    setProfileMenuOpen(false);
  }, [hydrated, data.session]);

  // Simpan halaman aktif ke sessionStorage & URL hash setiap kali berpindah halaman
  useEffect(() => {
    if (!hydrated || !data.session) return;
    if (restoredForUserRef.current !== data.session.id) return;

    const payload: PersistedRouteState = {
      userId: data.session.id,
      page,
      empTab,
      mitraTab,
      portalGuideOpen,
      portalProfileOpen,
      subCtx,
    };
    try {
      sessionStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify(payload));
      const hashTarget =
        data.session.role === "employee"
          ? portalGuideOpen
            ? "panduan"
            : `emp/${empTab}`
          : data.session.role === "mitra"
            ? portalGuideOpen
              ? "panduan"
              : portalProfileOpen
                ? "profil"
                : `mitra/${mitraTab}`
            : page;
      const nextHash = `#${hashTarget}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`);
      }
    } catch {
      // ignore storage/history errors
    }
  }, [hydrated, data.session, page, empTab, mitraTab, portalGuideOpen, portalProfileOpen, subCtx]);

  if (!hydrated) {
    return (
      <div className="min-h-dvh bg-canvas flex items-center justify-center text-sm text-slate-500">
        Memuat aplikasi…
      </div>
    );
  }

  if (!data.session) {
    return (
      <>
        <LoginView />
        <FloatingToast toast={toast} onDismiss={dismissToast} />
      </>
    );
  }

  const session = data.session;
  const isEmployee = session.role === "employee";
  const isMitra = session.role === "mitra";
  const businessMode = data.settings.businessMode || "hybrid";
  const outsourcingEnabled = businessMode !== "direct";
  const canSelfService = !isEmployee && !isMitra && Boolean(session.karyawanId);

  const canAccess = (mod: AppModulePermission) => hasModuleAccess(session, mod, businessMode);

  const effectivePage = (() => {
    if (isEmployee || isMitra) return page;
    if (page === "panduan" || page === "profil") return page;
    if (page === "self_service") return canSelfService ? "self_service" : "overview";
    if (!outsourcingEnabled && page === "ucc") return "overview";
    const modPages: AppModulePermission[] = [
      "overview",
      "employees",
      "absensi",
      "ucc",
      "koperasi",
      "payroll",
      "finance",
      "settings",
      "audit",
    ];
    if (modPages.includes(page as AppModulePermission) && !canAccess(page as AppModulePermission)) {
      return "overview";
    }
    return page;
  })();

  const scopedLocIds = getSessionScopedLocationIds(session);
  const inLocScope = (locId: string) => !scopedLocIds || scopedLocIds.includes(locId);
  const empLocById = new Map(data.employees.map((e) => [e.id, e.lokasiId]));

  const pendingLoans = data.loans.filter((l) => {
    if (l.status !== "Menunggu" && l.status !== "Diproses") return false;
    const locId = empLocById.get(l.karyawanId);
    return !locId || inLocScope(locId);
  }).length;
  const pendingEmpCount = data.employees.filter(
    (e) => e.status === "Menunggu ACC" && inLocScope(e.lokasiId)
  ).length;
  const pendingCor =
    data.corrections.filter((c) => c.status === "Menunggu" && inLocScope(c.lokasiId)).length +
    (data.leaveRequests || []).filter(
      (r) => (r.status === "Menunggu" || r.status === "Diproses") && inLocScope(r.lokasiId)
    ).length;

  const pendingUccCount = (data.uccRecords || []).filter(
    (r) =>
      (r.status === "Perlu Revisi" || r.status === "Menunggu Mitra") && inLocScope(r.lokasiId)
  ).length;
  const pendingFinanceApprovals = (data.financeTransactions || []).filter(
    (t) => t.status === "Menunggu Approval"
  ).length;
  const mitraOpenDisputes = isMitra
    ? (data.uccRecords || [])
        .filter((r) => r.lokasiId === session.lokasiId)
        .reduce((s, r) => s + r.disputes.filter((d) => !d.resolved).length, 0)
    : 0;

  const openEmpAbsen = () => {
    setPortalGuideOpen(false);
    if (empTab === "absen" && !portalGuideOpen) {
      setAbsenCameraTick((n) => n + 1);
    } else {
      setEmpTab("absen");
    }
  };

  const selectEmpTab = (next: EmpTabId) => {
    setPortalGuideOpen(false);
    setEmpTab(next);
  };

  const selectMitraTab = (next: UccTabId) => {
    setPortalGuideOpen(false);
    setPortalProfileOpen(false);
    setMitraTab(next);
  };

  const openGuidePage = () => {
    setMoreOpen(false);
    if (isEmployee || isMitra) {
      setPortalProfileOpen(false);
      setPortalGuideOpen((prev) => !prev);
    } else {
      setPage("panduan");
      setSubCtx({});
    }
  };

  const isGuideActive = isEmployee || isMitra ? portalGuideOpen : effectivePage === "panduan";
  const isAccountProfileActive = isMitra ? portalProfileOpen && !portalGuideOpen : !isEmployee && effectivePage === "profil";

  // Desktop Sidebar Items
  const desktopNav: NavItem[] = isEmployee
    ? [
        { id: "absen", label: "Absen Foto & GPS", icon: Camera, active: !portalGuideOpen && (empTab === "absen" || empTab === "riwayat"), onClick: openEmpAbsen },
        { id: "beranda", label: "Dashboard Interaktif", icon: LayoutGrid, iconImg: MENU_ICONS.dashboard, active: !portalGuideOpen && empTab === "beranda", onClick: () => selectEmpTab("beranda") },
        { id: "slip", label: "Slip Gaji", icon: Receipt, iconImg: MENU_ICONS.payroll, active: !portalGuideOpen && (empTab === "slip" || empTab === "gaji"), onClick: () => selectEmpTab("slip") },
        { id: "kasbon", label: "Koperasi Kasbon", icon: Wallet, iconImg: MENU_ICONS.koperasi, active: !portalGuideOpen && empTab === "kasbon", onClick: () => selectEmpTab("kasbon") },
        { id: "panduan", label: "Panduan Penggunaan", icon: BookOpen, iconImg: MENU_ICONS.panduan, active: portalGuideOpen, onClick: () => setPortalGuideOpen(true) },
      ]
    : isMitra
      ? [
          { id: "ringkasan", label: "Ringkasan Mitra", icon: LayoutGrid, iconImg: MENU_ICONS.dashboard, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "ringkasan", onClick: () => selectMitraTab("ringkasan") },
          { id: "kehadiran", label: "Verifikasi Kehadiran", icon: Calendar, iconImg: MENU_ICONS.absensi, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "kehadiran", onClick: () => selectMitraTab("kehadiran") },
          { id: "ucc", label: "Validasi UCC", icon: ClipboardCheck, iconImg: MENU_ICONS.ucc, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "ucc", onClick: () => selectMitraTab("ucc") },
          { id: "sanggahan", label: "Sanggahan", icon: MessageSquareWarning, badge: mitraOpenDisputes || undefined, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "sanggahan", onClick: () => selectMitraTab("sanggahan") },
          { id: "dokumen", label: "Dokumen & Invoice", icon: FileCheck2, iconImg: MENU_ICONS.ucc, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "dokumen", onClick: () => selectMitraTab("dokumen") },
          { id: "panduan", label: "Panduan Penggunaan", icon: BookOpen, iconImg: MENU_ICONS.panduan, active: portalGuideOpen, onClick: () => { setPortalProfileOpen(false); setPortalGuideOpen(true); } },
        ]
      : [
          ...(canAccess("overview")
            ? [{ id: "overview", label: "Dashboard", icon: LayoutGrid, iconImg: MENU_ICONS.dashboard, active: effectivePage === "overview", onClick: () => { setPage("overview"); setSubCtx({}); } }]
            : []),
          ...(canSelfService
            ? [{ id: "self_service", label: "Absen & Slip Saya", icon: Camera, active: effectivePage === "self_service", onClick: () => { setPage("self_service"); setEmpTab("absen"); setSubCtx({}); } }]
            : []),
          ...(canAccess("employees")
            ? [{ id: "employees", label: "Data Karyawan", icon: Users, iconImg: MENU_ICONS.employees, badge: (session.role === "super_admin" || session.role === "hr_admin" || session.role === "korlap") ? (pendingEmpCount || undefined) : undefined, active: effectivePage === "employees", onClick: () => { setPage("employees"); setSubCtx({}); } }]
            : []),
          ...(canAccess("absensi")
            ? [{ id: "absensi", label: "Absensi & Shift", icon: Calendar, iconImg: MENU_ICONS.absensi, badge: pendingCor || undefined, active: effectivePage === "absensi", onClick: () => { setPage("absensi"); setSubCtx({}); } }]
            : []),
          ...(outsourcingEnabled && canAccess("ucc")
            ? [{ id: "ucc", label: "UCC & Invoice Mitra", icon: FileCheck2, iconImg: MENU_ICONS.ucc, badge: pendingUccCount || undefined, active: effectivePage === "ucc", onClick: () => { setPage("ucc"); setSubCtx({}); } }]
            : []),
          ...(canAccess("koperasi")
            ? [{ id: "koperasi", label: "Koperasi Kasbon", icon: Wallet, iconImg: MENU_ICONS.koperasi, badge: pendingLoans || undefined, active: effectivePage === "koperasi", onClick: () => { setPage("koperasi"); setSubCtx({}); } }]
            : []),
          ...(canAccess("payroll")
            ? [{ id: "payroll", label: "Payroll & Gaji", icon: Receipt, iconImg: MENU_ICONS.payroll, active: effectivePage === "payroll", onClick: () => { setPage("payroll"); setSubCtx({}); } }]
            : []),
          ...(canAccess("finance")
            ? [{ id: "finance", label: session.role === "korlap" ? "Reimbursement" : "Keuangan", icon: Landmark, iconImg: MENU_ICONS.finance, badge: session.role !== "korlap" ? (pendingFinanceApprovals || undefined) : undefined, active: effectivePage === "finance", onClick: () => { setPage("finance"); setSubCtx({}); } }]
            : []),
          ...(canAccess("settings")
            ? [{ id: "settings", label: "Pengaturan", icon: Settings, iconImg: MENU_ICONS.settings, active: effectivePage === "settings", onClick: () => { setPage("settings"); setSubCtx({}); } }]
            : []),
          ...(canAccess("audit")
            ? [{ id: "audit", label: "Audit Log", icon: Shield, iconImg: MENU_ICONS.audit, active: effectivePage === "audit", onClick: () => { setPage("audit"); setSubCtx({}); } }]
            : []),
          {
            id: "panduan",
            label: session.role === "super_admin" ? "Panduan & Dokumen" : "Panduan Penggunaan",
            icon: BookOpen,
            iconImg: MENU_ICONS.panduan,
            active: effectivePage === "panduan",
            onClick: () => {
              setPage("panduan");
              setSubCtx({});
            },
          },
        ];

  // Mobile Fixed Bottom Nav (Always 5 crisp tabs)
  const mobileBottomNav: {
    id: string;
    label: string;
    icon: NavIconComponent;
    iconImg?: string;
    active: boolean;
    onClick: () => void;
    badge?: number;
    isCenterAction?: boolean;
  }[] = (() => {
    if (isEmployee) {
      return [
        { id: "beranda", label: "Beranda", icon: LayoutGrid, iconImg: MENU_ICONS.dashboard, active: !portalGuideOpen && empTab === "beranda", onClick: () => selectEmpTab("beranda") },
        { id: "slip", label: "Slip", icon: Receipt, iconImg: MENU_ICONS.payroll, active: !portalGuideOpen && (empTab === "slip" || empTab === "gaji"), onClick: () => selectEmpTab("slip") },
        { id: "absen", label: "Absen", icon: Camera, active: !portalGuideOpen && (empTab === "absen" || empTab === "riwayat"), onClick: openEmpAbsen, isCenterAction: true },
        { id: "kasbon", label: "Kasbon", icon: Wallet, iconImg: MENU_ICONS.koperasi, active: !portalGuideOpen && empTab === "kasbon", onClick: () => selectEmpTab("kasbon") },
        { id: "panduan", label: "Panduan", icon: BookOpen, iconImg: MENU_ICONS.panduan, active: portalGuideOpen, onClick: () => setPortalGuideOpen(true) },
      ];
    }
    if (isMitra) {
      return [
        { id: "ringkasan", label: "Ringkasan", icon: LayoutGrid, iconImg: MENU_ICONS.dashboard, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "ringkasan", onClick: () => selectMitraTab("ringkasan") },
        { id: "kehadiran", label: "Kehadiran", icon: Calendar, iconImg: MENU_ICONS.absensi, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "kehadiran", onClick: () => selectMitraTab("kehadiran") },
        { id: "ucc", label: "UCC", icon: ClipboardCheck, iconImg: MENU_ICONS.ucc, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "ucc", onClick: () => selectMitraTab("ucc") },
        { id: "sanggahan", label: "Sanggah", icon: MessageSquareWarning, badge: mitraOpenDisputes || undefined, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "sanggahan", onClick: () => selectMitraTab("sanggahan") },
        { id: "dokumen", label: "Dokumen", icon: FileCheck2, iconImg: MENU_ICONS.ucc, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "dokumen", onClick: () => selectMitraTab("dokumen") },
      ];
    }
    if (session.role === "korlap") {
      return [
        { id: "overview", label: "Beranda", icon: LayoutGrid, iconImg: MENU_ICONS.dashboard, active: effectivePage === "overview" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("overview"); setSubCtx({}); } },
        { id: "employees", label: "Karyawan", icon: Users, iconImg: MENU_ICONS.employees, badge: pendingEmpCount || undefined, active: effectivePage === "employees" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("employees"); setSubCtx({}); } },
        canSelfService
          ? { id: "self_service", label: "Absen Saya", icon: Camera, active: effectivePage === "self_service" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("self_service"); setEmpTab("absen"); } }
          : { id: "absen_in", label: "Absen", icon: Calendar, iconImg: MENU_ICONS.absensi, active: effectivePage === "absensi" && (subCtx.subTab || "input") === "input", onClick: () => { setPage("absensi"); setSubCtx({ subTab: "input" }); } },
        { id: "absensi", label: "Absen Tim", icon: Calendar, iconImg: MENU_ICONS.absensi, badge: pendingCor || undefined, active: effectivePage === "absensi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("absensi"); setSubCtx({}); } },
        { id: "more", label: "Lainnya", icon: MoreHorizontal, active: moreOpen || effectivePage === "ucc" || effectivePage === "panduan", onClick: () => setMoreOpen((v) => !v) },
      ];
    }
    if (session.role === "finance") {
      return [
        { id: "overview", label: "Beranda", icon: LayoutGrid, iconImg: MENU_ICONS.dashboard, active: effectivePage === "overview" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("overview"); setSubCtx({}); } },
        { id: "finance", label: "Keuangan", icon: Landmark, iconImg: MENU_ICONS.finance, badge: pendingFinanceApprovals || undefined, active: effectivePage === "finance" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("finance"); setSubCtx({}); } },
        { id: "payroll", label: "Payroll", icon: Receipt, iconImg: MENU_ICONS.payroll, active: effectivePage === "payroll" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("payroll"); setSubCtx({ subTab: "rekap" }); } },
        { id: "koperasi", label: "Kasbon", icon: Wallet, iconImg: MENU_ICONS.koperasi, badge: pendingLoans || undefined, active: effectivePage === "koperasi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("koperasi"); setSubCtx({}); } },
        { id: "more", label: "Lainnya", icon: MoreHorizontal, active: moreOpen || effectivePage === "ucc" || effectivePage === "audit" || effectivePage === "employees" || effectivePage === "self_service", onClick: () => setMoreOpen((v) => !v) },
      ];
    }
    // Admin Perusahaan & Admin HR / Operasional
    const isMoreActive = ["payroll", "finance", "ucc", "settings", "audit", "panduan", "self_service"].includes(effectivePage) || moreOpen;
    return [
      { id: "overview", label: "Beranda", icon: LayoutGrid, iconImg: MENU_ICONS.dashboard, active: effectivePage === "overview" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("overview"); setSubCtx({}); } },
      { id: "employees", label: "Karyawan", icon: Users, iconImg: MENU_ICONS.employees, badge: pendingEmpCount || undefined, active: effectivePage === "employees" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("employees"); setSubCtx({}); } },
      { id: "absensi", label: "Absensi", icon: Calendar, iconImg: MENU_ICONS.absensi, badge: pendingCor || undefined, active: effectivePage === "absensi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("absensi"); setSubCtx({}); } },
      canAccess("koperasi")
        ? { id: "koperasi", label: "Kasbon", icon: Wallet, iconImg: MENU_ICONS.koperasi, badge: pendingLoans || undefined, active: effectivePage === "koperasi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("koperasi"); setSubCtx({}); } }
        : canSelfService
          ? { id: "self_service", label: "Absen Saya", icon: Camera, active: effectivePage === "self_service" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("self_service"); setEmpTab("absen"); } }
          : { id: "ucc", label: "UCC", icon: FileCheck2, iconImg: MENU_ICONS.ucc, badge: pendingUccCount || undefined, active: effectivePage === "ucc" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("ucc"); setSubCtx({}); } },
      { id: "more", label: "Lainnya", icon: MoreHorizontal, active: isMoreActive, onClick: () => setMoreOpen((v) => !v) },
    ];
  })();

  const currentTitle = isGuideActive
    ? session.role === "super_admin"
      ? "Panduan & Dokumen"
      : "Panduan Penggunaan"
    : isAccountProfileActive
      ? "Profil & Akun"
      : isEmployee
        ? EMP_TITLES[empTab]
        : isMitra
          ? MITRA_TITLES[mitraTab]
          : PAGE_TITLES[effectivePage] || "HRIS";

  const logoSrc = resolveCompanyLogo(data.settings.companyLogo);
  const accountAvatar = isEmployee
    ? data.employees.find((e) => e.id === session.karyawanId)?.photo
    : isMitra
      ? (data.mitraAccounts || []).find((m) => m.id === session.id)?.photo
      : data.settings.accountPhotos?.[session.id];
  const sessionInitial = (session.name.trim()[0] || "U").toUpperCase();

  return (
    <div className="fixed inset-0 w-full max-w-full flex flex-col lg:flex-row overflow-hidden bg-canvas">
      {/* DESKTOP / TABLET-LANDSCAPE COLLAPSIBLE SIDEBAR */}
      <aside
        className={`relative hidden lg:flex lg:flex-col shrink-0 h-full bg-white border-r border-slate-200 safe-sidebar transition-[width] duration-200 ease-out z-30 no-print ${
          sidebarCollapsed ? "w-[74px]" : "w-64"
        }`}
      >
        {/* Collapse / Expand Toggle Button */}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? "Perluas sidebar" : "Persempit sidebar"}
          aria-expanded={!sidebarCollapsed}
          title={sidebarCollapsed ? "Perluas sidebar" : "Persempit sidebar"}
          className="hidden lg:flex items-center justify-center absolute -right-3 top-6 z-40 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-sm text-slate-500 hover:text-brand hover:border-brand/40 transition cursor-pointer"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>

        {/* Sidebar Header — Logo only when collapsed */}
        <div
          className={`border-b border-slate-200 flex items-center shrink-0 transition-all duration-200 ${
            sidebarCollapsed ? "p-3 justify-center" : "p-4 gap-3"
          }`}
        >
          <button
            type="button"
            onClick={sidebarCollapsed ? toggleSidebar : undefined}
            title={sidebarCollapsed ? "Klik untuk memperluas sidebar" : undefined}
            aria-label={sidebarCollapsed ? "Perluas sidebar" : "Logo perusahaan"}
            className={`shrink-0 flex items-center justify-center rounded-md ${
              sidebarCollapsed ? "cursor-pointer hover:bg-slate-50 p-1" : "cursor-default"
            }`}
          >
            <img
              src={logoSrc}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_COMPANY_LOGO;
              }}
              alt="Logo"
              width={40}
              height={40}
              className={`object-contain shrink-0 select-none transition-all duration-200 ${
                sidebarCollapsed ? "w-9 h-9" : "w-10 h-10"
              }`}
            />
          </button>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="font-bold text-[15px] text-slate-900 truncate leading-tight">HRIS</div>
              <div className="text-xs text-slate-500 truncate mt-0.5">{data.settings.companyName}</div>
            </div>
          )}
        </div>

        <nav className={`flex-1 space-y-1 overflow-y-auto overflow-x-hidden ${sidebarCollapsed ? "p-2" : "p-3"}`}>
          {desktopNav.map((item) => (
            <button
              key={item.id}
              onClick={item.onClick}
              aria-current={item.active ? "page" : undefined}
              aria-label={item.label}
              title={sidebarCollapsed ? item.label : undefined}
              className={`group relative w-full flex items-center rounded-md text-sm font-medium transition cursor-pointer ${
                sidebarCollapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2"
              } ${
                item.active
                  ? "bg-slate-100 text-brand font-semibold border border-slate-200"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent"
              }`}
            >
              <NavIcon
                icon={item.icon}
                iconImg={item.iconImg}
                active={item.active}
                className={sidebarCollapsed ? "w-5 h-5 shrink-0" : "w-[18px] h-[18px] shrink-0"}
                imgClassName={sidebarCollapsed ? "w-6 h-6" : "w-[22px] h-[22px]"}
              />
              {!sidebarCollapsed && (
                <span className="flex-1 text-left truncate">{item.label}</span>
              )}
              {item.badge ? (
                sidebarCollapsed ? (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center leading-none tabular">
                    {item.badge}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 tabular">
                    {item.badge}
                  </span>
                )
              ) : null}
            </button>
          ))}
        </nav>

        <div
          className={`border-t border-slate-200 bg-slate-50/60 space-y-2.5 ${
            sidebarCollapsed ? "p-2.5" : "p-3.5"
          }`}
        >
          <PWAInstallButton variant="sidebar" compact={sidebarCollapsed} />
          {sidebarCollapsed ? (
            <div
              title={`${session.roleLabel} • ${session.scopeLabel}`}
              className="flex items-center justify-center"
            >
              <span className="w-8 h-8 rounded-full bg-brand/10 border border-brand/20 text-brand text-xs font-bold flex items-center justify-center">
                {sessionInitial}
              </span>
            </div>
          ) : (
            <div className="px-1">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Sesi Aktif</div>
              <div className="font-semibold text-sm text-slate-900 truncate mt-0.5">{session.roleLabel}</div>
              <div className="text-xs text-slate-500 truncate mt-0.5">{session.scopeLabel}</div>
            </div>
          )}
        </div>
      </aside>

      {/* MAIN COLUMN (Fixed Header + Independently Scrolling Content) */}
      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full h-full overflow-hidden">
        {/* TOP APP BAR — Edge-to-edge behind notch/Dynamic Island on mobile & pinned at top */}
        <header className="relative shrink-0 w-full max-w-full min-w-0 z-20 no-print bg-brand text-white lg:bg-white lg:text-slate-900 border-b border-slate-200 safe-header flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="lg:hidden w-9 h-9 rounded-md bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={logoSrc}
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_COMPANY_LOGO;
                }}
                alt="Logo"
                width={28}
                height={28}
                className="w-full h-full object-contain select-none"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] sm:text-base lg:text-lg font-bold tracking-tight truncate leading-tight">
                {currentTitle}
              </h1>
              <div className="text-[11px] sm:text-xs lg:text-[13px] text-white/80 lg:text-slate-500 truncate mt-0.5">
                {session.roleLabel} &bull; {session.scopeLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

            {!isMitra ? (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                  data.settings.payrollLocked
                    ? "bg-red-500/20 text-white border-red-300/40 lg:bg-red-50 lg:text-red-700 lg:border-red-200"
                    : "bg-emerald-500/20 text-white border-emerald-300/40 lg:bg-emerald-50 lg:text-emerald-700 lg:border-emerald-200"
                }`}
              >
                {data.settings.payrollLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">
                  {data.settings.payrollLocked ? "Periode Terkunci" : fmtMonthId(CURRENT_PERIOD)}
                </span>
                <span className="sm:hidden">
                  {data.settings.payrollLocked
                    ? "Kunci"
                    : `${fmtMonthId(CURRENT_PERIOD).slice(0, 3)} ${CURRENT_PERIOD.slice(2, 4)}`}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border bg-white/15 text-white border-white/30 lg:bg-slate-100 lg:text-slate-700 lg:border-slate-200">
                <FileCheck2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  Portal Mitra &middot; {fmtMonthId(CURRENT_PERIOD)}
                </span>
                <span className="sm:hidden">
                  {fmtMonthId(CURRENT_PERIOD).slice(0, 3)} {CURRENT_PERIOD.slice(2, 4)}
                </span>
              </span>
            )}

            {/* Quick Panduan Button on Mobile Top Bar (non-karyawan; karyawan sudah di navigasi bawah) */}
            {!isEmployee && (
              <button
                type="button"
                onClick={openGuidePage}
                title={session.role === "super_admin" ? "Panduan & Dokumen" : "Panduan Penggunaan"}
                className={`lg:hidden p-2 rounded-md cursor-pointer transition ${
                  isGuideActive
                    ? "bg-white text-brand"
                    : "bg-white/15 hover:bg-white/25 text-white"
                }`}
                aria-label="Panduan"
              >
                <BookOpen className="w-4 h-4" />
              </button>
            )}

            {/* Header Profile Box & Dropdown (Desktop: foto + nama, dropdown selebar kotak; Mobile: foto saja) */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-label="Menu Profil"
                className="flex items-center justify-center lg:justify-between gap-2 lg:min-w-[196px] lg:max-w-[260px] rounded-full lg:rounded-lg p-0.5 lg:pl-1.5 lg:pr-2.5 lg:py-1 border border-white/40 lg:border-slate-200 bg-white/10 hover:bg-white/20 lg:bg-white lg:hover:bg-slate-50 transition cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  {accountAvatar ? (
                    <img
                      src={accountAvatar}
                      alt={session.name}
                      width={32}
                      height={32}
                      className="w-8 h-8 lg:w-7 lg:h-7 rounded-full object-cover border border-white/40 lg:border-slate-200 shrink-0"
                    />
                  ) : (
                    <span className="w-8 h-8 lg:w-7 lg:h-7 rounded-full bg-white text-brand lg:bg-brand lg:text-white flex items-center justify-center text-xs font-bold shrink-0">
                      {sessionInitial}
                    </span>
                  )}
                  <span className="hidden lg:inline text-[13px] font-semibold text-slate-800 truncate whitespace-nowrap">
                    {session.name}
                  </span>
                </span>
                <ChevronDown
                  className={`hidden lg:block w-3.5 h-3.5 text-slate-500 transition-transform shrink-0 ${
                    profileMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-52 max-w-[calc(100vw-1rem)] lg:w-full lg:min-w-full lg:max-w-none bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-50 text-slate-800"
                >
                  <div className="px-3.5 py-2 border-b border-slate-100 lg:hidden">
                    <div className="text-[13px] font-semibold text-slate-900 truncate">{session.name}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {session.roleLabel} &bull; {session.scopeLabel}
                    </div>
                  </div>
                  <div className="py-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        if (isEmployee) {
                          selectEmpTab("profil");
                        } else if (isMitra) {
                          setPortalGuideOpen(false);
                          setPortalProfileOpen(true);
                        } else {
                          setPage("profil");
                          setSubCtx({});
                        }
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer whitespace-nowrap"
                    >
                      <User className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Profil Saya</span>
                    </button>
                    <PWAInstallButton
                      variant="menu"
                      onAfterAction={() => setProfileMenuOpen(false)}
                    />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium text-red-700 hover:bg-red-50 transition cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="w-4 h-4 text-red-600 shrink-0" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* SCROLLABLE WORKSPACE BODY — Only this scrolls; bottom padding clears fixed bottom nav + home indicator */}
        <main className="flex-1 w-full max-w-full min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y safe-main">
          <div className="max-w-[1400px] mx-auto w-full min-w-0">
            {isGuideActive ? (
              <GuideDocsView />
            ) : isAccountProfileActive ? (
              <AccountProfileView />
            ) : isEmployee ? (
              <EmployeePortalView tab={empTab} onChangeTab={selectEmpTab} absenCameraTick={absenCameraTick} />
            ) : isMitra ? (
              <UccInvoiceView activeTab={mitraTab} onChangeTab={selectMitraTab} />
            ) : effectivePage === "overview" ? (
              <DashboardView />
            ) : effectivePage === "self_service" && canSelfService ? (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Layanan Mandiri Staff Internal — {session.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {session.jabatan || session.roleLabel} &middot; Absen foto GPS &amp; slip gaji bulanan pribadi
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {[
                      { id: "absen" as EmpTabId, label: "Absen Foto & GPS" },
                      { id: "beranda" as EmpTabId, label: "Ringkasan Saya" },
                      { id: "slip" as EmpTabId, label: "Slip Gaji" },
                      { id: "kasbon" as EmpTabId, label: "Kasbon" },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setEmpTab(st.id)}
                        className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition ${
                          empTab === st.id
                            ? "bg-brand text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
                <EmployeePortalView tab={empTab} onChangeTab={selectEmpTab} absenCameraTick={absenCameraTick} />
              </div>
            ) : effectivePage === "employees" ? (
              <EmployeesView initialLokasi={subCtx.lokasiId} />
            ) : effectivePage === "absensi" ? (
              <AbsensiView initialTab={subCtx.subTab} initialDate={subCtx.date} initialLokasi={subCtx.lokasiId} />
            ) : effectivePage === "ucc" ? (
              <UccInvoiceView />
            ) : effectivePage === "koperasi" ? (
              <KoperasiView initialStatus={subCtx.loanStatus} initialLokasi={subCtx.lokasiId} />
            ) : effectivePage === "payroll" ? (
              <PayrollView initialTab={subCtx.subTab} />
            ) : effectivePage === "finance" ? (
              <FinanceView initialTab={subCtx.subTab} />
            ) : effectivePage === "settings" ? (
              <SettingsView />
            ) : (
              <AuditLogView />
            )}
          </div>
        </main>
      </div>

      {/* STAFF MOBILE "LAINNYA" BOTTOM SHEET */}
      {moreOpen && !isEmployee && !isMitra && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 flex flex-col justify-end no-print"
          onClick={(e) => e.target === e.currentTarget && setMoreOpen(false)}
        >
          <div className="bg-white rounded-t-xl border-t border-slate-200 p-4 space-y-2 safe-sheet-pb max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <div className="font-semibold text-base text-slate-900">Menu Lainnya</div>
                <div className="text-xs text-slate-500 mt-0.5">{session.name} ({session.roleLabel})</div>
              </div>
              <button onClick={() => setMoreOpen(false)} className="p-2 rounded-md border border-slate-200 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {([
              ...(canSelfService
                ? [{ label: "Absen & Slip Saya", icon: Camera, onClick: () => { setPage("self_service"); setEmpTab("absen"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("employees")
                ? [{ label: "Data Karyawan", icon: Users, iconImg: MENU_ICONS.employees, onClick: () => { setPage("employees"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("absensi")
                ? [{ label: "Absensi & Shift", icon: Calendar, iconImg: MENU_ICONS.absensi, onClick: () => { setPage("absensi"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(outsourcingEnabled && canAccess("ucc")
                ? [{ label: "UCC & Invoice Mitra", icon: FileCheck2, iconImg: MENU_ICONS.ucc, onClick: () => { setPage("ucc"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("koperasi")
                ? [{ label: "Koperasi Kasbon", icon: Wallet, iconImg: MENU_ICONS.koperasi, onClick: () => { setPage("koperasi"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("payroll")
                ? [{ label: "Payroll & Gaji", icon: Receipt, iconImg: MENU_ICONS.payroll, onClick: () => { setPage("payroll"); setSubCtx({ subTab: "rekap" }); setMoreOpen(false); } }]
                : []),
              ...(canAccess("finance")
                ? [{ label: session.role === "korlap" ? "Reimbursement" : "Keuangan", icon: Landmark, iconImg: MENU_ICONS.finance, onClick: () => { setPage("finance"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("settings")
                ? [{ label: "Pengaturan", icon: Settings, iconImg: MENU_ICONS.settings, onClick: () => { setPage("settings"); setMoreOpen(false); } }]
                : []),
              ...(canAccess("audit")
                ? [{ label: "Audit Log", icon: Shield, iconImg: MENU_ICONS.audit, onClick: () => { setPage("audit"); setMoreOpen(false); } }]
                : []),
              {
                label: session.role === "super_admin" ? "Panduan & Dokumen" : "Panduan Penggunaan",
                icon: BookOpen,
                iconImg: MENU_ICONS.panduan,
                onClick: () => { setPage("panduan"); setMoreOpen(false); },
              },
            ] as { label: string; icon: NavIconComponent; iconImg?: string; onClick: () => void }[]).map((m) => (
              <button
                key={m.label}
                onClick={m.onClick}
                className="group w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <NavIcon
                  icon={m.icon}
                  iconImg={m.iconImg}
                  className="w-[18px] h-[18px] text-slate-500 shrink-0"
                  imgClassName="w-[22px] h-[22px]"
                />
                <span className="flex-1 text-left">{m.label}</span>
                <ChevronRight className="w-4 h-4 text-slate-500" />
              </button>
            ))}

            <PWAInstallButton
              variant="sheet"
              onAfterAction={() => setMoreOpen(false)}
            />

            <div className="pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2.5">
              {session.role === "super_admin" ? (
                <button
                  onClick={() => { resetDemoData(); setMoreOpen(false); }}
                  className="py-2.5 rounded-md border border-slate-200 text-[13px] font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" /> Reset Data
                </button>
              ) : (
                <button
                  onClick={() => { setPage("profil"); setMoreOpen(false); }}
                  className="py-2.5 rounded-md border border-slate-200 text-[13px] font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <User className="w-4 h-4" /> Profil Saya
                </button>
              )}
              <button
                onClick={logout}
                className="py-2.5 rounded-md border border-red-200 text-[13px] font-medium text-red-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRULY FIXED MOBILE BOTTOM NAVIGATION BAR — Always pinned at viewport bottom! */}
      <nav
        aria-label="Navigasi Utama"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 items-end safe-nav-bottom no-print"
      >
        {mobileBottomNav.map((tab) => {
          const Icon = tab.icon;
          if (tab.isCenterAction) {
            return (
              <button
                key={tab.id}
                onClick={tab.onClick}
                aria-current={tab.active ? "page" : undefined}
                className="relative pb-2 pt-1 flex flex-col items-center justify-end gap-1 text-[11px] font-semibold cursor-pointer transition"
              >
                <span
                  className={`-mt-5 w-12 h-12 rounded-2xl flex items-center justify-center border-2 border-white shadow-md transition ${
                    tab.active
                      ? "bg-brand text-white ring-2 ring-brand/25"
                      : "bg-slate-800 text-white hover:bg-brand"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className={`truncate max-w-full px-1 ${tab.active ? "text-brand" : "text-slate-600"}`}>
                  {tab.label}
                </span>
              </button>
            );
          }
          return (
            <button
              key={tab.id}
              onClick={tab.onClick}
              aria-current={tab.active ? "page" : undefined}
              className={`relative py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer border-t-2 transition ${
                tab.active
                  ? "border-brand text-brand font-semibold"
                  : "border-transparent text-slate-500"
              }`}
            >
              <span className="relative flex items-center justify-center">
                <NavIcon
                  icon={Icon}
                  iconImg={tab.iconImg}
                  active={tab.active}
                  className="w-5 h-5"
                  imgClassName="w-5 h-5"
                />
                {tab.badge ? (
                  <span className="absolute -top-1.5 -right-2.5 px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold leading-3.5 tabular">
                    {tab.badge}
                  </span>
                ) : null}
              </span>
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Slip Gaji PDF Modal */}
      <SlipGajiModal />

      {/* Floating Toast Notification (Top on Mobile above keyboard/modals, Top-Right on Desktop) */}
      <FloatingToast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}

function FloatingToast({
  toast,
  onDismiss,
}: {
  toast: ToastState | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;

  const isError = toast.type === "error";
  const isWarning = toast.type === "warning";
  const isInfo = toast.type === "info";

  const wrapperCls = isError
    ? "bg-white text-slate-900 border border-red-200 border-l-4 border-l-red-600 shadow-xl"
    : isWarning
      ? "bg-white text-slate-900 border border-amber-200 border-l-4 border-l-amber-500 shadow-xl"
      : isInfo
        ? "bg-slate-900 text-white border border-slate-700 border-l-4 border-l-sky-400 shadow-xl"
        : "bg-white text-slate-900 border border-emerald-200 border-l-4 border-l-emerald-600 shadow-xl";

  const icon = isError ? (
    <AlertCircle className="w-4.5 h-4.5 text-red-600 shrink-0 mt-0.5" />
  ) : isWarning ? (
    <AlertTriangle className="w-4.5 h-4.5 text-amber-500 shrink-0 mt-0.5" />
  ) : isInfo ? (
    <Info className="w-4.5 h-4.5 text-sky-400 shrink-0 mt-0.5" />
  ) : (
    <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0 mt-0.5" />
  );

  const heading = isError
    ? "Perlu Diperbaiki"
    : isWarning
      ? "Perhatian"
      : isInfo
        ? "Informasi"
        : "Berhasil";

  const headingCls = isError
    ? "text-red-700"
    : isWarning
      ? "text-amber-700"
      : isInfo
        ? "text-sky-300"
        : "text-emerald-700";

  return (
    <div
      key={toast.id}
      role={isError || isWarning ? "alert" : "status"}
      aria-live={isError || isWarning ? "assertive" : "polite"}
      className={`fixed left-3 right-3 sm:left-auto sm:right-4 lg:right-5 sm:w-[370px] max-w-[calc(100vw-1.5rem)] z-[80] rounded-xl px-3.5 py-3 flex items-start gap-2.5 safe-toast-pos animate-toast-in no-print ${wrapperCls}`}
    >
      {icon}
      <div className="flex-1 min-w-0">
        <div className={`text-[11px] font-bold uppercase tracking-wide leading-tight ${headingCls}`}>
          {heading}
        </div>
        <div className={`text-[13px] leading-snug mt-0.5 break-words ${isInfo ? "text-slate-100" : "text-slate-700"}`}>
          {toast.message}
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Tutup notifikasi"
        className={`p-1 -m-0.5 rounded-md cursor-pointer shrink-0 transition ${
          isInfo
            ? "text-slate-400 hover:text-white hover:bg-slate-800"
            : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
        }`}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

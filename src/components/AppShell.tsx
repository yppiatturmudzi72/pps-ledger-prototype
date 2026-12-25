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
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Camera,
  FileCheck2,
  MessageSquareWarning,
  ClipboardCheck,
  BookOpen,
  Landmark,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, DEFAULT_COMPANY_LOGO, fmtMonthId, resolveCompanyLogo } from "@/lib/seed";
import { LoginView } from "./LoginView";
import { DashboardView } from "./DashboardView";
import { EmployeesView } from "./EmployeesView";
import { AbsensiView } from "./AbsensiView";
import { KoperasiView } from "./KoperasiView";
import { PayrollView } from "./PayrollView";
import { FinanceView } from "./FinanceView";
import { AuditLogView, SettingsView } from "./SettingsAuditView";
import { EmployeePortalView } from "./EmployeePortalView";
import { UccInvoiceView, type UccTabId } from "./UccInvoiceView";
import { GuideDocsView } from "./GuideDocsView";
import { AccountProfileView } from "./AccountProfileView";
import { SlipGajiModal } from "./ui";
import { getSessionScopedLocationIds, hasModuleAccess } from "@/lib/staffConfig";
import type { AppModulePermission } from "@/lib/types";

const PAGE_TITLES: Record<string, string> = {
  overview: "Dashboard Interaktif",
  employees: "Data Master Karyawan",
  absensi: "Absensi & Manajemen Shift",
  ucc: "UCC & Invoice Mitra",
  koperasi: "Koperasi Kasbon",
  payroll: "Payroll & Struktur Gaji",
  finance: "Keuangan & Laba Rugi",
  settings: "Pengaturan Sistem",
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

export function AppShell() {
  const { data, hydrated, toast, navIntent, clearNavIntent, logout, resetDemoData } = useApp();
  const [page, setPage] = useState<string>("overview");
  const [empTab, setEmpTab] = useState<EmpTabId>("absen");
  const [mitraTab, setMitraTab] = useState<UccTabId>("ringkasan");
  const [absenCameraTick, setAbsenCameraTick] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [portalGuideOpen, setPortalGuideOpen] = useState(false);
  const [portalProfileOpen, setPortalProfileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  // Drill-down sub-state passed from Dashboard clicks
  const [subCtx, setSubCtx] = useState<{ subTab?: string; date?: string; lokasiId?: string; loanStatus?: string }>({});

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

  // Reset landing page when switching login session (karyawan langsung ke Absen Foto tengah)
  useEffect(() => {
    if (data.session) {
      setPage("overview");
      setEmpTab("absen");
      setMitraTab("ringkasan");
      setMoreOpen(false);
      setPortalGuideOpen(false);
      setPortalProfileOpen(false);
      setProfileMenuOpen(false);
      setSubCtx({});
    }
  }, [data.session?.id]);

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
        {toast && (
          <div className="fixed bottom-5 right-3 left-3 sm:left-auto z-50 max-w-[calc(100vw-1.5rem)] px-4 py-2.5 rounded-lg bg-slate-900 text-white text-[13px] shadow-lg border border-slate-700 break-words">
            {toast}
          </div>
        )}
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
  const desktopNav = isEmployee
    ? [
        { id: "absen", label: "Absen Foto & GPS", icon: Camera, active: !portalGuideOpen && (empTab === "absen" || empTab === "riwayat"), onClick: openEmpAbsen },
        { id: "beranda", label: "Dashboard Interaktif", icon: LayoutGrid, active: !portalGuideOpen && empTab === "beranda", onClick: () => selectEmpTab("beranda") },
        { id: "slip", label: "Slip Gaji", icon: Receipt, active: !portalGuideOpen && (empTab === "slip" || empTab === "gaji"), onClick: () => selectEmpTab("slip") },
        { id: "kasbon", label: "Koperasi Kasbon", icon: Wallet, active: !portalGuideOpen && empTab === "kasbon", onClick: () => selectEmpTab("kasbon") },
        { id: "panduan", label: "Panduan Penggunaan", icon: BookOpen, active: portalGuideOpen, onClick: () => setPortalGuideOpen(true) },
      ]
    : isMitra
      ? [
          { id: "ringkasan", label: "Ringkasan Mitra", icon: LayoutGrid, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "ringkasan", onClick: () => selectMitraTab("ringkasan") },
          { id: "kehadiran", label: "Verifikasi Kehadiran", icon: Calendar, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "kehadiran", onClick: () => selectMitraTab("kehadiran") },
          { id: "ucc", label: "Validasi UCC", icon: ClipboardCheck, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "ucc", onClick: () => selectMitraTab("ucc") },
          { id: "sanggahan", label: "Sanggahan", icon: MessageSquareWarning, badge: mitraOpenDisputes || undefined, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "sanggahan", onClick: () => selectMitraTab("sanggahan") },
          { id: "dokumen", label: "Dokumen & Invoice", icon: FileCheck2, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "dokumen", onClick: () => selectMitraTab("dokumen") },
          { id: "panduan", label: "Panduan Penggunaan", icon: BookOpen, active: portalGuideOpen, onClick: () => { setPortalProfileOpen(false); setPortalGuideOpen(true); } },
        ]
      : [
          ...(canAccess("overview")
            ? [{ id: "overview", label: "Dashboard", icon: LayoutGrid, active: effectivePage === "overview", onClick: () => { setPage("overview"); setSubCtx({}); } }]
            : []),
          ...(canSelfService
            ? [{ id: "self_service", label: "Absen & Slip Saya", icon: Camera, active: effectivePage === "self_service", onClick: () => { setPage("self_service"); setEmpTab("absen"); setSubCtx({}); } }]
            : []),
          ...(canAccess("employees")
            ? [{ id: "employees", label: "Data Karyawan", icon: Users, badge: (session.role === "super_admin" || session.role === "hr_admin" || session.role === "korlap") ? (pendingEmpCount || undefined) : undefined, active: effectivePage === "employees", onClick: () => { setPage("employees"); setSubCtx({}); } }]
            : []),
          ...(canAccess("absensi")
            ? [{ id: "absensi", label: "Absensi & Shift", icon: Calendar, badge: pendingCor || undefined, active: effectivePage === "absensi", onClick: () => { setPage("absensi"); setSubCtx({}); } }]
            : []),
          ...(outsourcingEnabled && canAccess("ucc")
            ? [{ id: "ucc", label: "UCC & Invoice Mitra", icon: FileCheck2, badge: pendingUccCount || undefined, active: effectivePage === "ucc", onClick: () => { setPage("ucc"); setSubCtx({}); } }]
            : []),
          ...(canAccess("koperasi")
            ? [{ id: "koperasi", label: "Koperasi Kasbon", icon: Wallet, badge: pendingLoans || undefined, active: effectivePage === "koperasi", onClick: () => { setPage("koperasi"); setSubCtx({}); } }]
            : []),
          ...(canAccess("payroll")
            ? [{ id: "payroll", label: "Payroll & Gaji", icon: Receipt, active: effectivePage === "payroll", onClick: () => { setPage("payroll"); setSubCtx({}); } }]
            : []),
          ...(canAccess("finance")
            ? [{ id: "finance", label: session.role === "korlap" ? "Reimbursement" : "Keuangan", icon: Landmark, badge: session.role !== "korlap" ? (pendingFinanceApprovals || undefined) : undefined, active: effectivePage === "finance", onClick: () => { setPage("finance"); setSubCtx({}); } }]
            : []),
          ...(canAccess("settings")
            ? [{ id: "settings", label: "Pengaturan", icon: Settings, active: effectivePage === "settings", onClick: () => { setPage("settings"); setSubCtx({}); } }]
            : []),
          ...(canAccess("audit")
            ? [{ id: "audit", label: "Audit Log", icon: Shield, active: effectivePage === "audit", onClick: () => { setPage("audit"); setSubCtx({}); } }]
            : []),
          {
            id: "panduan",
            label: session.role === "super_admin" ? "Panduan & Dokumen" : "Panduan Penggunaan",
            icon: BookOpen,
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
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    onClick: () => void;
    badge?: number;
    isCenterAction?: boolean;
  }[] = (() => {
    if (isEmployee) {
      return [
        { id: "beranda", label: "Beranda", icon: LayoutGrid, active: !portalGuideOpen && empTab === "beranda", onClick: () => selectEmpTab("beranda") },
        { id: "slip", label: "Slip", icon: Receipt, active: !portalGuideOpen && (empTab === "slip" || empTab === "gaji"), onClick: () => selectEmpTab("slip") },
        { id: "absen", label: "Absen", icon: Camera, active: !portalGuideOpen && (empTab === "absen" || empTab === "riwayat"), onClick: openEmpAbsen, isCenterAction: true },
        { id: "kasbon", label: "Kasbon", icon: Wallet, active: !portalGuideOpen && empTab === "kasbon", onClick: () => selectEmpTab("kasbon") },
        { id: "panduan", label: "Panduan", icon: BookOpen, active: portalGuideOpen, onClick: () => setPortalGuideOpen(true) },
      ];
    }
    if (isMitra) {
      return [
        { id: "ringkasan", label: "Ringkasan", icon: LayoutGrid, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "ringkasan", onClick: () => selectMitraTab("ringkasan") },
        { id: "kehadiran", label: "Kehadiran", icon: Calendar, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "kehadiran", onClick: () => selectMitraTab("kehadiran") },
        { id: "ucc", label: "UCC", icon: ClipboardCheck, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "ucc", onClick: () => selectMitraTab("ucc") },
        { id: "sanggahan", label: "Sanggah", icon: MessageSquareWarning, badge: mitraOpenDisputes || undefined, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "sanggahan", onClick: () => selectMitraTab("sanggahan") },
        { id: "dokumen", label: "Dokumen", icon: FileCheck2, active: !portalGuideOpen && !portalProfileOpen && mitraTab === "dokumen", onClick: () => selectMitraTab("dokumen") },
      ];
    }
    if (session.role === "korlap") {
      return [
        { id: "overview", label: "Beranda", icon: LayoutGrid, active: effectivePage === "overview" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("overview"); setSubCtx({}); } },
        { id: "employees", label: "Karyawan", icon: Users, badge: pendingEmpCount || undefined, active: effectivePage === "employees" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("employees"); setSubCtx({}); } },
        canSelfService
          ? { id: "self_service", label: "Absen Saya", icon: Camera, active: effectivePage === "self_service" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("self_service"); setEmpTab("absen"); } }
          : { id: "absen_in", label: "Absen", icon: Calendar, active: effectivePage === "absensi" && (subCtx.subTab || "input") === "input", onClick: () => { setPage("absensi"); setSubCtx({ subTab: "input" }); } },
        { id: "absensi", label: "Absen Tim", icon: Calendar, badge: pendingCor || undefined, active: effectivePage === "absensi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("absensi"); setSubCtx({}); } },
        { id: "more", label: "Lainnya", icon: MoreHorizontal, active: moreOpen || effectivePage === "ucc" || effectivePage === "panduan", onClick: () => setMoreOpen((v) => !v) },
      ];
    }
    if (session.role === "finance") {
      return [
        { id: "overview", label: "Beranda", icon: LayoutGrid, active: effectivePage === "overview" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("overview"); setSubCtx({}); } },
        { id: "finance", label: "Keuangan", icon: Landmark, badge: pendingFinanceApprovals || undefined, active: effectivePage === "finance" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("finance"); setSubCtx({}); } },
        { id: "payroll", label: "Payroll", icon: Receipt, active: effectivePage === "payroll" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("payroll"); setSubCtx({ subTab: "rekap" }); } },
        { id: "koperasi", label: "Kasbon", icon: Wallet, badge: pendingLoans || undefined, active: effectivePage === "koperasi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("koperasi"); setSubCtx({}); } },
        { id: "more", label: "Lainnya", icon: MoreHorizontal, active: moreOpen || effectivePage === "ucc" || effectivePage === "audit" || effectivePage === "employees" || effectivePage === "self_service", onClick: () => setMoreOpen((v) => !v) },
      ];
    }
    // Admin Perusahaan & Admin HR / Operasional
    const isMoreActive = ["payroll", "finance", "ucc", "settings", "audit", "panduan", "self_service"].includes(effectivePage) || moreOpen;
    return [
      { id: "overview", label: "Beranda", icon: LayoutGrid, active: effectivePage === "overview" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("overview"); setSubCtx({}); } },
      { id: "employees", label: "Karyawan", icon: Users, badge: pendingEmpCount || undefined, active: effectivePage === "employees" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("employees"); setSubCtx({}); } },
      { id: "absensi", label: "Absensi", icon: Calendar, badge: pendingCor || undefined, active: effectivePage === "absensi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("absensi"); setSubCtx({}); } },
      canAccess("koperasi")
        ? { id: "koperasi", label: "Kasbon", icon: Wallet, badge: pendingLoans || undefined, active: effectivePage === "koperasi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("koperasi"); setSubCtx({}); } }
        : canSelfService
          ? { id: "self_service", label: "Absen Saya", icon: Camera, active: effectivePage === "self_service" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("self_service"); setEmpTab("absen"); } }
          : { id: "ucc", label: "UCC", icon: FileCheck2, badge: pendingUccCount || undefined, active: effectivePage === "ucc" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("ucc"); setSubCtx({}); } },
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
    <div className="h-dvh w-full max-w-full flex flex-col lg:flex-row overflow-hidden bg-canvas">
      {/* DESKTOP FIXED SIDEBAR */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 h-dvh bg-white border-r border-slate-200 no-print">
        <div className="p-4 border-b border-slate-200 flex items-center gap-3">
          <img
            src={logoSrc}
            onError={(e) => {
              e.currentTarget.src = DEFAULT_COMPANY_LOGO;
            }}
            alt="Logo"
            width={40}
            height={40}
            className="w-10 h-10 object-contain shrink-0 select-none"
          />
          <div className="min-w-0">
            <div className="font-bold text-[15px] text-slate-900 truncate leading-tight">HRIS</div>
            <div className="text-xs text-slate-500 truncate mt-0.5">{data.settings.companyName}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {desktopNav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={item.onClick}
                aria-current={item.active ? "page" : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-md text-sm font-medium transition cursor-pointer ${
                  item.active
                    ? "bg-slate-100 text-brand font-semibold border border-slate-200"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent"
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="flex-1 text-left truncate">{item.label}</span>
                {"badge" in item && item.badge ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 tabular">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-slate-200 bg-slate-50/60">
          <div className="px-1">
            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Sesi Aktif</div>
            <div className="font-semibold text-sm text-slate-900 truncate mt-0.5">{session.roleLabel}</div>
            <div className="text-xs text-slate-500 truncate mt-0.5">{session.scopeLabel}</div>
          </div>
        </div>
      </aside>

      {/* MAIN COLUMN (Fixed Header + Independently Scrolling Content) */}
      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full h-dvh overflow-hidden">
        {/* TOP APP BAR — Pinned at top on both Mobile & Desktop */}
        <header className="relative shrink-0 w-full max-w-full min-w-0 z-20 no-print bg-brand text-white lg:bg-white lg:text-slate-900 border-b border-slate-200 px-3 sm:px-4 lg:px-6 py-3 lg:py-3.5 flex items-center justify-between gap-2 sm:gap-3">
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

        {/* SCROLLABLE WORKSPACE BODY — Only this scrolls; bottom padding clears fixed bottom nav on mobile */}
        <main className="flex-1 w-full max-w-full min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y px-3.5 sm:px-4 py-4 lg:p-6 pb-24 lg:pb-8">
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
          <div className="bg-white rounded-t-xl border-t border-slate-200 p-4 pb-20 space-y-2 safe-pb max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <div className="font-semibold text-base text-slate-900">Menu Lainnya</div>
                <div className="text-xs text-slate-500 mt-0.5">{session.name} ({session.roleLabel})</div>
              </div>
              <button onClick={() => setMoreOpen(false)} className="p-2 rounded-md border border-slate-200 text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {[
              ...(canSelfService
                ? [{ label: "Absen & Slip Saya (Staff Internal)", icon: Camera, onClick: () => { setPage("self_service"); setEmpTab("absen"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("employees")
                ? [{ label: "Data Master Karyawan", icon: Users, onClick: () => { setPage("employees"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("absensi")
                ? [{ label: "Absensi & Manajemen Shift", icon: Calendar, onClick: () => { setPage("absensi"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(outsourcingEnabled && canAccess("ucc")
                ? [{ label: "UCC & Proforma Invoice Mitra", icon: FileCheck2, onClick: () => { setPage("ucc"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("payroll")
                ? [
                    { label: "Rekap Payroll & Slip PDF", icon: Receipt, onClick: () => { setPage("payroll"); setSubCtx({ subTab: "rekap" }); setMoreOpen(false); } },
                    { label: "Potongan Gaji (Massal & Koreksi)", icon: Wallet, onClick: () => { setPage("payroll"); setSubCtx({ subTab: "potongan" }); setMoreOpen(false); } },
                  ]
                : []),
              ...(canAccess("finance")
                ? [{ label: session.role === "korlap" ? "Reimbursement Lapangan" : "Keuangan & Laporan Laba Rugi", icon: Landmark, onClick: () => { setPage("finance"); setSubCtx({}); setMoreOpen(false); } }]
                : []),
              ...(canAccess("settings")
                ? [{ label: "Pengaturan, Staff Internal & UCC", icon: Settings, onClick: () => { setPage("settings"); setMoreOpen(false); } }]
                : []),
              ...(canAccess("audit")
                ? [{ label: "Audit Log Aktivitas", icon: Shield, onClick: () => { setPage("audit"); setMoreOpen(false); } }]
                : []),
              { label: "Panduan & Dokumen Sistem", icon: BookOpen, onClick: () => { setPage("panduan"); setMoreOpen(false); } },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.label}
                  onClick={m.onClick}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-md text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Icon className="w-[18px] h-[18px] text-slate-500" />
                  <span className="flex-1 text-left">{m.label}</span>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              );
            })}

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
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 items-end safe-pb no-print"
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
              <span className="relative">
                <Icon className="w-5 h-5" />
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

      {/* Floating Toast Notification */}
      {toast && (
        <div role="status" aria-live="polite" className="fixed top-16 right-3 left-3 sm:left-auto lg:top-auto lg:bottom-5 lg:right-5 z-50 max-w-[calc(100vw-1.5rem)] px-4 py-2.5 rounded-lg bg-slate-900 text-white text-[13px] shadow-lg border border-slate-700 break-words no-print">
          {toast}
        </div>
      )}
    </div>
  );
}

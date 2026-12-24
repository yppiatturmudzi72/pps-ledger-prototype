"use client";

import React, { useEffect, useState } from "react";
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
  RefreshCw,
  Camera,
  FileCheck2,
  MessageSquareWarning,
  ClipboardCheck,
  BookOpen,
} from "lucide-react";
import { useApp } from "@/lib/store";
import { CURRENT_PERIOD, DEFAULT_COMPANY_LOGO, fmtMonthId, resolveCompanyLogo } from "@/lib/seed";
import { LoginView } from "./LoginView";
import { DashboardView } from "./DashboardView";
import { EmployeesView } from "./EmployeesView";
import { AbsensiView } from "./AbsensiView";
import { KoperasiView } from "./KoperasiView";
import { PayrollView } from "./PayrollView";
import { AuditLogView, SettingsView } from "./SettingsAuditView";
import { EmployeePortalView } from "./EmployeePortalView";
import { UccInvoiceView, type UccTabId } from "./UccInvoiceView";
import { GuideDocsView } from "./GuideDocsView";
import { SlipGajiModal } from "./ui";

const PAGE_TITLES: Record<string, string> = {
  overview: "Dashboard Interaktif",
  employees: "Data Master Karyawan",
  absensi: "Absensi & Manajemen Shift",
  ucc: "UCC & Invoice Mitra",
  koperasi: "Koperasi Kasbon",
  payroll: "Payroll & Struktur Gaji",
  settings: "Pengaturan Sistem",
  audit: "Audit Log",
  panduan: "Panduan & Dokumen",
};

const MITRA_TITLES: Record<UccTabId, string> = {
  ringkasan: "Portal PIC Mitra",
  kehadiran: "Verifikasi Kehadiran Mitra",
  ucc: "Validasi UCC & Man-Days",
  sanggahan: "Sanggahan & Revisi",
  dokumen: "Berita Acara & Invoice",
};

const EMP_TITLES: Record<string, string> = {
  beranda: "Dashboard Karyawan",
  absen: "Absen Foto & Kehadiran",
  slip: "Slip Gaji",
  kasbon: "Koperasi Kasbon",
  profil: "Profil & Akun",
};

export function AppShell() {
  const { data, hydrated, toast, navIntent, clearNavIntent, logout, resetDemoData } = useApp();
  const [page, setPage] = useState<string>("overview");
  const [empTab, setEmpTab] = useState<"beranda" | "absen" | "slip" | "kasbon" | "profil">("absen");
  const [mitraTab, setMitraTab] = useState<UccTabId>("ringkasan");
  const [absenCameraTick, setAbsenCameraTick] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [portalGuideOpen, setPortalGuideOpen] = useState(false);

  // Drill-down sub-state passed from Dashboard clicks
  const [subCtx, setSubCtx] = useState<{ subTab?: string; date?: string; lokasiId?: string; loanStatus?: string }>({});

  useA11yEnhancements();

  // Escape menutup dialog/panel teratas (tombol "Tutup" paling akhir di DOM)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const btns = document.querySelectorAll<HTMLButtonElement>('button[aria-label="Tutup"]');
      btns[btns.length - 1]?.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
          <div className="fixed bottom-5 right-4 z-50 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-[13px] shadow-lg border border-slate-700">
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
  const effectivePage = !outsourcingEnabled && page === "ucc" ? "overview" : page;

  const pendingLoans = data.loans.filter((l) => l.status === "Menunggu" || l.status === "Diproses").length;
  const pendingCor =
    data.corrections.filter(
      (c) => c.status === "Menunggu" && (session.role !== "korlap" || c.lokasiId === session.lokasiId)
    ).length +
    (data.leaveRequests || []).filter(
      (r) =>
        (r.status === "Menunggu" || r.status === "Diproses") &&
        (session.role !== "korlap" || r.lokasiId === session.lokasiId)
    ).length;

  const pendingUccCount = (data.uccRecords || []).filter(
    (r) =>
      (r.status === "Perlu Revisi" || r.status === "Menunggu Mitra") &&
      (session.role !== "korlap" || r.lokasiId === session.lokasiId)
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

  const selectEmpTab = (next: "beranda" | "absen" | "slip" | "kasbon" | "profil") => {
    setPortalGuideOpen(false);
    setEmpTab(next);
  };

  const selectMitraTab = (next: UccTabId) => {
    setPortalGuideOpen(false);
    setMitraTab(next);
  };

  const openGuidePage = () => {
    setMoreOpen(false);
    if (isEmployee || isMitra) {
      setPortalGuideOpen((prev) => !prev);
    } else {
      setPage("panduan");
      setSubCtx({});
    }
  };

  const isGuideActive = isEmployee || isMitra ? portalGuideOpen : effectivePage === "panduan";

  // Desktop Sidebar Items
  const desktopNav = isEmployee
    ? [
        { id: "absen", label: "Absen Foto & GPS", icon: Camera, active: !portalGuideOpen && empTab === "absen", onClick: openEmpAbsen },
        { id: "beranda", label: "Dashboard Interaktif", icon: LayoutGrid, active: !portalGuideOpen && empTab === "beranda", onClick: () => selectEmpTab("beranda") },
        { id: "slip", label: "Slip Gaji", icon: Receipt, active: !portalGuideOpen && empTab === "slip", onClick: () => selectEmpTab("slip") },
        { id: "kasbon", label: "Koperasi Kasbon", icon: Wallet, active: !portalGuideOpen && empTab === "kasbon", onClick: () => selectEmpTab("kasbon") },
        { id: "profil", label: "Profil & Akun", icon: User, active: !portalGuideOpen && empTab === "profil", onClick: () => selectEmpTab("profil") },
        { id: "panduan", label: "Panduan Penggunaan", icon: BookOpen, active: portalGuideOpen, onClick: () => setPortalGuideOpen(true) },
      ]
    : isMitra
      ? [
          { id: "ringkasan", label: "Ringkasan Mitra", icon: LayoutGrid, active: !portalGuideOpen && mitraTab === "ringkasan", onClick: () => selectMitraTab("ringkasan") },
          { id: "kehadiran", label: "Verifikasi Kehadiran", icon: Calendar, active: !portalGuideOpen && mitraTab === "kehadiran", onClick: () => selectMitraTab("kehadiran") },
          { id: "ucc", label: "Validasi UCC", icon: ClipboardCheck, active: !portalGuideOpen && mitraTab === "ucc", onClick: () => selectMitraTab("ucc") },
          { id: "sanggahan", label: "Sanggahan", icon: MessageSquareWarning, badge: mitraOpenDisputes || undefined, active: !portalGuideOpen && mitraTab === "sanggahan", onClick: () => selectMitraTab("sanggahan") },
          { id: "dokumen", label: "Dokumen & Invoice", icon: FileCheck2, active: !portalGuideOpen && mitraTab === "dokumen", onClick: () => selectMitraTab("dokumen") },
          { id: "panduan", label: "Panduan Penggunaan", icon: BookOpen, active: portalGuideOpen, onClick: () => setPortalGuideOpen(true) },
        ]
      : [
          { id: "overview", label: "Dashboard", icon: LayoutGrid, roles: ["super_admin", "korlap", "finance"], active: effectivePage === "overview", onClick: () => { setPage("overview"); setSubCtx({}); } },
          { id: "employees", label: "Data Karyawan", icon: Users, roles: ["super_admin", "korlap", "finance"], active: effectivePage === "employees", onClick: () => { setPage("employees"); setSubCtx({}); } },
          { id: "absensi", label: "Absensi & Shift", icon: Calendar, badge: pendingCor || undefined, roles: ["super_admin", "korlap", "finance"], active: effectivePage === "absensi", onClick: () => { setPage("absensi"); setSubCtx({}); } },
          ...(outsourcingEnabled
            ? [
                {
                  id: "ucc",
                  label: "UCC & Invoice Mitra",
                  icon: FileCheck2,
                  badge: pendingUccCount || undefined,
                  roles: ["super_admin", "korlap", "finance"],
                  active: effectivePage === "ucc",
                  onClick: () => {
                    setPage("ucc");
                    setSubCtx({});
                  },
                },
              ]
            : []),
          { id: "koperasi", label: "Koperasi Kasbon", icon: Wallet, badge: pendingLoans || undefined, roles: ["super_admin", "finance"], active: effectivePage === "koperasi", onClick: () => { setPage("koperasi"); setSubCtx({}); } },
          { id: "payroll", label: "Payroll & Gaji", icon: Receipt, roles: ["super_admin", "finance"], active: effectivePage === "payroll", onClick: () => { setPage("payroll"); setSubCtx({}); } },
          { id: "settings", label: "Pengaturan", icon: Settings, roles: ["super_admin"], active: effectivePage === "settings", onClick: () => { setPage("settings"); setSubCtx({}); } },
          { id: "audit", label: "Audit Log", icon: Shield, roles: ["super_admin", "finance"], active: effectivePage === "audit", onClick: () => { setPage("audit"); setSubCtx({}); } },
          {
            id: "panduan",
            label: session.role === "super_admin" ? "Panduan & Dokumen" : "Panduan Penggunaan",
            icon: BookOpen,
            roles: ["super_admin", "korlap", "finance"],
            active: effectivePage === "panduan",
            onClick: () => {
              setPage("panduan");
              setSubCtx({});
            },
          },
        ].filter((item) => item.roles.includes(session.role));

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
        { id: "beranda", label: "Dashboard", icon: LayoutGrid, active: !portalGuideOpen && empTab === "beranda", onClick: () => selectEmpTab("beranda") },
        { id: "slip", label: "Slip", icon: Receipt, active: !portalGuideOpen && empTab === "slip", onClick: () => selectEmpTab("slip") },
        { id: "absen", label: "Absen", icon: Camera, active: !portalGuideOpen && empTab === "absen", onClick: openEmpAbsen, isCenterAction: true },
        { id: "kasbon", label: "Kasbon", icon: Wallet, active: !portalGuideOpen && empTab === "kasbon", onClick: () => selectEmpTab("kasbon") },
        { id: "profil", label: "Profil", icon: User, active: !portalGuideOpen && empTab === "profil", onClick: () => selectEmpTab("profil") },
      ];
    }
    if (isMitra) {
      return [
        { id: "ringkasan", label: "Ringkasan", icon: LayoutGrid, active: !portalGuideOpen && mitraTab === "ringkasan", onClick: () => selectMitraTab("ringkasan") },
        { id: "kehadiran", label: "Kehadiran", icon: Calendar, active: !portalGuideOpen && mitraTab === "kehadiran", onClick: () => selectMitraTab("kehadiran") },
        { id: "ucc", label: "UCC", icon: ClipboardCheck, active: !portalGuideOpen && mitraTab === "ucc", onClick: () => selectMitraTab("ucc") },
        { id: "sanggahan", label: "Sanggah", icon: MessageSquareWarning, badge: mitraOpenDisputes || undefined, active: !portalGuideOpen && mitraTab === "sanggahan", onClick: () => selectMitraTab("sanggahan") },
        { id: "dokumen", label: "Dokumen", icon: FileCheck2, active: !portalGuideOpen && mitraTab === "dokumen", onClick: () => selectMitraTab("dokumen") },
      ];
    }
    if (session.role === "korlap") {
      return [
        { id: "overview", label: "Beranda", icon: LayoutGrid, active: effectivePage === "overview", onClick: () => { setPage("overview"); setSubCtx({}); } },
        { id: "employees", label: "Karyawan", icon: Users, active: effectivePage === "employees", onClick: () => { setPage("employees"); setSubCtx({}); } },
        { id: "absen_in", label: "Absen", icon: Calendar, active: effectivePage === "absensi" && (subCtx.subTab || "input") === "input", onClick: () => { setPage("absensi"); setSubCtx({ subTab: "input" }); } },
        { id: "absen_kor", label: "Koreksi", icon: Check, badge: pendingCor || undefined, active: effectivePage === "absensi" && subCtx.subTab === "koreksi", onClick: () => { setPage("absensi"); setSubCtx({ subTab: "koreksi" }); } },
        outsourcingEnabled
          ? { id: "ucc", label: "UCC Mitra", icon: FileCheck2, badge: pendingUccCount || undefined, active: effectivePage === "ucc", onClick: () => { setPage("ucc"); setSubCtx({}); } }
          : { id: "absen_lap", label: "Laporan", icon: FileText, active: effectivePage === "absensi" && subCtx.subTab === "laporan", onClick: () => { setPage("absensi"); setSubCtx({ subTab: "laporan" }); } },
      ];
    }
    if (session.role === "finance") {
      return [
        { id: "overview", label: "Beranda", icon: LayoutGrid, active: effectivePage === "overview", onClick: () => { setPage("overview"); setSubCtx({}); } },
        { id: "koperasi", label: "Kasbon", icon: Wallet, badge: pendingLoans || undefined, active: effectivePage === "koperasi", onClick: () => { setPage("koperasi"); setSubCtx({}); } },
        { id: "payroll", label: "Payroll", icon: Receipt, active: effectivePage === "payroll", onClick: () => { setPage("payroll"); setSubCtx({ subTab: "rekap" }); } },
        outsourcingEnabled
          ? { id: "ucc", label: "UCC/Inv", icon: FileCheck2, badge: pendingUccCount || undefined, active: effectivePage === "ucc", onClick: () => { setPage("ucc"); setSubCtx({}); } }
          : { id: "potongan", label: "Potongan", icon: FileText, active: effectivePage === "payroll" && subCtx.subTab === "potongan", onClick: () => { setPage("payroll"); setSubCtx({ subTab: "potongan" }); } },
        { id: "audit", label: "Log", icon: Shield, active: effectivePage === "audit", onClick: () => { setPage("audit"); setSubCtx({}); } },
      ];
    }
    // Admin Perusahaan
    const isMoreActive = ["payroll", "ucc", "settings", "audit", "panduan"].includes(effectivePage) || moreOpen;
    return [
      { id: "overview", label: "Beranda", icon: LayoutGrid, active: effectivePage === "overview" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("overview"); setSubCtx({}); } },
      { id: "employees", label: "Karyawan", icon: Users, active: effectivePage === "employees" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("employees"); setSubCtx({}); } },
      { id: "absensi", label: "Absensi", icon: Calendar, badge: pendingCor || undefined, active: effectivePage === "absensi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("absensi"); setSubCtx({}); } },
      { id: "koperasi", label: "Kasbon", icon: Wallet, badge: pendingLoans || undefined, active: effectivePage === "koperasi" && !moreOpen, onClick: () => { setMoreOpen(false); setPage("koperasi"); setSubCtx({}); } },
      { id: "more", label: "Lainnya", icon: MoreHorizontal, active: isMoreActive, onClick: () => setMoreOpen((v) => !v) },
    ];
  })();

  const currentTitle = isGuideActive
    ? session.role === "super_admin"
      ? "Panduan & Dokumen"
      : "Panduan Penggunaan"
    : isEmployee
      ? EMP_TITLES[empTab]
      : isMitra
        ? MITRA_TITLES[mitraTab]
        : PAGE_TITLES[effectivePage] || "HRIS";

  const logoSrc = resolveCompanyLogo(data.settings.companyLogo);

  return (
    <div className="h-dvh w-full flex flex-col lg:flex-row overflow-hidden bg-canvas">
      {/* DESKTOP FIXED SIDEBAR */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 h-dvh bg-white border-r border-slate-200 no-print">
        <div className="p-4 border-b border-slate-200 flex items-center gap-3">
          <img
            src={logoSrc}
            onError={(e) => {
              e.currentTarget.src = DEFAULT_COMPANY_LOGO;
            }}
            alt="Logo"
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

        <div className="p-3.5 border-t border-slate-200 space-y-2.5">
          <div className="px-1">
            <div className="font-semibold text-sm text-slate-900 truncate">{session.name}</div>
            <div className="text-xs text-slate-500 truncate mt-0.5">{session.roleLabel} &bull; {session.scopeLabel}</div>
          </div>
          <button
            onClick={logout}
            className="w-full py-2 px-3 rounded-md border border-slate-200 text-[13px] text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>
      </aside>

      {/* MAIN COLUMN (Fixed Header + Independently Scrolling Content) */}
      <div className="flex-1 flex flex-col min-w-0 h-dvh overflow-hidden">
        {/* TOP APP BAR — Pinned at top on both Mobile & Desktop */}
        <header className="shrink-0 z-20 no-print bg-brand text-white lg:bg-white lg:text-slate-900 border-b border-slate-200 px-4 lg:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden w-9 h-9 rounded-md bg-white p-1 flex items-center justify-center shrink-0">
              <img
                src={logoSrc}
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_COMPANY_LOGO;
                }}
                alt="Logo"
                className="w-full h-full object-contain select-none"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-base lg:text-lg font-bold tracking-tight truncate leading-tight">{currentTitle}</h1>
              <div className="text-xs lg:text-[13px] text-white/80 lg:text-slate-500 truncate mt-0.5">
                {session.roleLabel} &bull; {session.scopeLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isEmployee && (portalGuideOpen || empTab !== "absen") && (
              <button
                type="button"
                onClick={openEmpAbsen}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white/15 hover:bg-white/25 text-white lg:bg-brand lg:hover:bg-brand-hover lg:text-white text-[13px] font-semibold cursor-pointer whitespace-nowrap transition"
              >
                <Camera className="w-4 h-4" /> Absen Kamera
              </button>
            )}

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

            {/* Quick Panduan Button on Mobile Top Bar (for all roles) */}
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

            {/* Quick Logout Button on Mobile Top Bar */}
            <button
              onClick={logout}
              title="Keluar / Ganti Akun"
              className="lg:hidden p-2 rounded-md bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* SCROLLABLE WORKSPACE BODY — Only this scrolls; bottom padding clears fixed bottom nav on mobile */}
        <main className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 lg:p-6 pb-24 lg:pb-8">
          <div className="max-w-[1400px] mx-auto">
            {isGuideActive ? (
              <GuideDocsView />
            ) : isEmployee ? (
              <EmployeePortalView tab={empTab} onChangeTab={selectEmpTab} absenCameraTick={absenCameraTick} />
            ) : isMitra ? (
              <UccInvoiceView activeTab={mitraTab} onChangeTab={selectMitraTab} />
            ) : effectivePage === "overview" ? (
              <DashboardView />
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
            ) : effectivePage === "settings" ? (
              <SettingsView />
            ) : (
              <AuditLogView />
            )}
          </div>
        </main>
      </div>

      {/* SUPER ADMIN MOBILE "LAINNYA" BOTTOM SHEET */}
      {moreOpen && session.role === "super_admin" && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/50 flex flex-col justify-end no-print"
          onClick={(e) => e.target === e.currentTarget && setMoreOpen(false)}
        >
          <div className="bg-white rounded-t-xl border-t border-slate-200 p-4 pb-20 space-y-2 safe-pb">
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
              ...(outsourcingEnabled
                ? [
                    {
                      label: "UCC & Proforma Invoice Mitra",
                      icon: FileCheck2,
                      onClick: () => {
                        setPage("ucc");
                        setSubCtx({});
                        setMoreOpen(false);
                      },
                    },
                  ]
                : []),
              { label: "Rekap Payroll & Slip PDF", icon: Receipt, onClick: () => { setPage("payroll"); setSubCtx({ subTab: "rekap" }); setMoreOpen(false); } },
              { label: "Potongan Gaji (Massal & Koreksi)", icon: Wallet, onClick: () => { setPage("payroll"); setSubCtx({ subTab: "potongan" }); setMoreOpen(false); } },
              { label: "Pengaturan Mode, Logo & UCC", icon: Settings, onClick: () => { setPage("settings"); setMoreOpen(false); } },
              { label: "Audit Log Aktivitas", icon: Shield, onClick: () => { setPage("audit"); setMoreOpen(false); } },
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
              <button
                onClick={() => { resetDemoData(); setMoreOpen(false); }}
                className="py-2.5 rounded-md border border-slate-200 text-[13px] font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" /> Reset Data
              </button>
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
        <div role="status" aria-live="polite" className="fixed top-16 right-3 lg:top-auto lg:bottom-5 lg:right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-[13px] shadow-lg border border-slate-700 no-print">
          {toast}
        </div>
      )}
    </div>
  );
}

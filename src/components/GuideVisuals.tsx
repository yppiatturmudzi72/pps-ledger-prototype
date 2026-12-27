"use client";

import React from "react";
import { DEFAULT_COMPANY_LOGO, resolveCompanyLogo } from "@/lib/seed";

export type WireframeScreenId =
  | "login"
  | "dashboard"
  | "absen_hp"
  | "karyawan"
  | "shift"
  | "payroll"
  | "kasbon"
  | "ucc_mitra";

interface ErdColumn {
  key?: "PK" | "FK";
  name: string;
}

interface ErdTableProps {
  x: number;
  y: number;
  w: number;
  title: string;
  cols: ErdColumn[];
  isRef?: boolean;
}

const ROW_H = 16;
const HEADER_H = 22;

function ErdTable({ x, y, w, title, cols, isRef }: ErdTableProps) {
  const h = HEADER_H + cols.length * ROW_H + 8;
  const headerFill = isRef ? "#64748b" : "#0f2d52";
  const borderStroke = isRef ? "#94a3b8" : "#0f2d52";
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={3} fill="#ffffff" stroke={borderStroke} strokeWidth={1.1} />
      <rect x={x} y={y} width={w} height={HEADER_H} rx={2} fill={headerFill} />
      <rect x={x} y={y + HEADER_H - 3} width={w} height={3} fill={headerFill} />
      <text
        x={x + w / 2}
        y={y + 14.5}
        textAnchor="middle"
        fill="#ffffff"
        fontSize={10.5}
        fontWeight={700}
        fontFamily="Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
      >
        {title}
      </text>
      {cols.map((col, idx) => {
        const cy = y + HEADER_H + 13 + idx * ROW_H;
        return (
          <g key={`${title}-${col.name}-${idx}`}>
            {col.key && (
              <text
                x={x + 7}
                y={cy}
                fill={col.key === "PK" ? "#b91c1c" : "#0f766e"}
                fontSize={9}
                fontWeight={700}
                fontFamily="Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
              >
                {col.key}
              </text>
            )}
            <text
              x={x + 27}
              y={cy}
              fill="#1e293b"
              fontSize={9.5}
              fontFamily="Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
            >
              {col.name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

interface ErdEdgeProps {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  startLabel?: string;
  endLabel?: string;
}

function ErdEdge({ x1, y1, x2, y2, startLabel = "1", endLabel = "N" }: ErdEdgeProps) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const sx = x1 + ux * 12;
  const sy = y1 + uy * 12;
  const ex = x2 - ux * 12;
  const ey = y2 - uy * 12;

  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#475569" strokeWidth={1.15} />
      {startLabel && (
        <text
          x={sx - uy * 8}
          y={sy + ux * 8 + 3}
          textAnchor="middle"
          fill="#991b1b"
          fontSize={9.5}
          fontWeight={700}
          fontFamily="Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
        >
          {startLabel}
        </text>
      )}
      {endLabel && (
        <text
          x={ex - uy * 8}
          y={ey + ux * 8 + 3}
          textAnchor="middle"
          fill="#991b1b"
          fontSize={9.5}
          fontWeight={700}
          fontFamily="Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif"
        >
          {endLabel}
        </text>
      )}
    </g>
  );
}

export function ErdDiagram({ variant }: { variant: 1 | 2 | 3 | 4 }) {
  if (variant === 1) {
    return (
      <div className="border border-slate-200 rounded-md bg-white p-3 overflow-x-auto print:overflow-visible">
        <svg viewBox="0 0 760 405" className="w-full min-w-[600px] h-auto block" role="img" aria-label="ERD 1 Profil Perusahaan, Akun dan Audit Log">
          {/* Edges */}
          <ErdEdge x1={195} y1={52} x2={280} y2={52} startLabel="1" endLabel="N" />
          <ErdEdge x1={105} y1={118} x2={105} y2={164} startLabel="1" endLabel="N" />
          <ErdEdge x1={280} y1={108} x2={195} y2={195} startLabel="1" endLabel="N" />
          <ErdEdge x1={470} y1={104} x2={565} y2={192} startLabel="1" endLabel="N" />
          <ErdEdge x1={375} y1={148} x2={375} y2={176} startLabel="1" endLabel="N" />
          <ErdEdge x1={565} y1={226} x2={470} y2={226} startLabel="1" endLabel="N" />
          <ErdEdge x1={375} y1={296} x2={375} y2={318} startLabel="1" endLabel="N" />
          <ErdEdge x1={470} y1={48} x2={565} y2={48} startLabel="1" endLabel="N" />

          {/* Tables */}
          <ErdTable
            x={15}
            y={16}
            w={180}
            title="plans"
            cols={[
              { key: "PK", name: "id" },
              { name: "nama_paket" },
              { name: "batas_karyawan" },
              { name: "harga_bulanan" },
              { name: "fitur_outsourcing" },
            ]}
          />
          <ErdTable
            x={280}
            y={16}
            w={190}
            title="tenants (perusahaan)"
            cols={[
              { key: "PK", name: "id" },
              { name: "kode_perusahaan (unik)" },
              { name: "nama_perusahaan" },
              { name: "logo_url / kop_surat" },
              { name: "mode_bisnis" },
              { key: "FK", name: "plan_id" },
              { name: "status_langganan" },
            ]}
          />
          <ErdTable
            x={565}
            y={16}
            w={180}
            title="company_settings"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { name: "npwp / is_pkp" },
              { name: "rekening_invoice" },
              { name: "limit_kasbon_persen" },
              { name: "jadwal_koperasi" },
            ]}
          />
          <ErdTable
            x={15}
            y={164}
            w={180}
            title="subscriptions"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "plan_id" },
              { name: "periode_aktif" },
              { name: "status_bayar" },
              { name: "berlaku_sampai" },
            ]}
          />
          <ErdTable
            x={280}
            y={176}
            w={190}
            title="users"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "role_id" },
              { name: "username / nik" },
              { name: "password_hash" },
              { name: "aktif" },
            ]}
          />
          <ErdTable
            x={565}
            y={176}
            w={180}
            title="roles"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { name: "kode_peran" },
              { name: "nama_tampil" },
              { name: "izin_modul (JSON)" },
            ]}
          />
          <ErdTable
            x={280}
            y={318}
            w={190}
            title="audit_logs"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "user_id" },
              { name: "modul / aksi / target" },
            ]}
          />
        </svg>
      </div>
    );
  }

  if (variant === 2) {
    return (
      <div className="border border-slate-200 rounded-md bg-white p-3 overflow-x-auto print:overflow-visible">
        <svg viewBox="0 0 760 390" className="w-full min-w-[600px] h-auto block" role="img" aria-label="ERD 2 Lokasi, Karyawan, Mitra dan Struktur Gaji">
          <ErdEdge x1={195} y1={52} x2={275} y2={115} startLabel="1" endLabel="N" />
          <ErdEdge x1={565} y1={52} x2={485} y2={115} startLabel="1" endLabel="1" />
          <ErdEdge x1={195} y1={170} x2={275} y2={170} startLabel="1" endLabel="N" />
          <ErdEdge x1={195} y1={285} x2={275} y2={235} startLabel="1" endLabel="N" />
          <ErdEdge x1={485} y1={190} x2={565} y2={190} startLabel="N" endLabel="1" />
          <ErdEdge x1={655} y1={250} x2={655} y2={282} startLabel="1" endLabel="N" />
          <ErdEdge x1={105} y1={222} x2={105} y2={256} startLabel="1" endLabel="N" />

          <ErdTable
            x={15}
            y={16}
            w={180}
            title="tenants (ref)"
            isRef
            cols={[
              { key: "PK", name: "id" },
              { name: "kode_perusahaan" },
            ]}
          />
          <ErdTable
            x={565}
            y={16}
            w={180}
            title="users (ref)"
            isRef
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
            ]}
          />
          <ErdTable
            x={15}
            y={104}
            w={180}
            title="locations (unit / mitra)"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { name: "kode / nama" },
              { name: "unit_type (internal/mitra)" },
              { name: "lat / lng / radius_m" },
              { name: "ucc_config (JSON SLA)" },
            ]}
          />
          <ErdTable
            x={15}
            y={256}
            w={180}
            title="mitra_accounts"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "lokasi_id" },
              { name: "nama_pic / jabatan" },
              { name: "username / aktif" },
            ]}
          />
          <ErdTable
            x={275}
            y={84}
            w={210}
            title="employees"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "user_id" },
              { key: "FK", name: "lokasi_id" },
              { key: "FK", name: "salary_structure_id" },
              { name: "nik (16 digit, unik)" },
              { name: "nama / jabatan" },
              { name: "bank / no_rekening" },
              { name: "status (Aktif/Resign)" },
              { name: "override_tarif_opsional" },
            ]}
          />
          <ErdTable
            x={565}
            y={114}
            w={180}
            title="salary_structures"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "lokasi_id" },
              { name: "daily_rate / lembur_jam" },
              { name: "grace_telat / denda" },
              { name: "komponen_bpjs (JSON)" },
            ]}
          />
          <ErdTable
            x={565}
            y={282}
            w={180}
            title="salary_components"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { name: "kode / nama" },
              { name: "kategori (earning/deduct)" },
              { name: "calc_type / default_val" },
            ]}
          />
        </svg>
      </div>
    );
  }

  if (variant === 3) {
    return (
      <div className="border border-slate-200 rounded-md bg-white p-3 overflow-x-auto print:overflow-visible">
        <svg viewBox="0 0 760 400" className="w-full min-w-[600px] h-auto block" role="img" aria-label="ERD 3 Shift, Absensi GPS, Koreksi dan Izin">
          <ErdEdge x1={195} y1={52} x2={275} y2={155} startLabel="1" endLabel="N" />
          <ErdEdge x1={105} y1={82} x2={105} y2={132} startLabel="1" endLabel="N" />
          <ErdEdge x1={195} y1={172} x2={275} y2={105} startLabel="N" endLabel="1" />
          <ErdEdge x1={380} y1={126} x2={380} y2={156} startLabel="1" endLabel="N" />
          <ErdEdge x1={565} y1={58} x2={485} y2={185} startLabel="1" endLabel="N" />
          <ErdEdge x1={485} y1={248} x2={565} y2={248} startLabel="1" endLabel="N" />
          <ErdEdge x1={105} y1={242} x2={105} y2={276} startLabel="1" endLabel="N" />

          <ErdTable
            x={15}
            y={16}
            w={180}
            title="employees (ref)"
            isRef
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { name: "nama_lengkap" },
            ]}
          />
          <ErdTable
            x={275}
            y={16}
            w={210}
            title="shifts & work_rules"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { name: "kode / nama_shift" },
              { name: "jam_masuk / jam_pulang" },
              { name: "lintas_hari / wage_mode" },
            ]}
          />
          <ErdTable
            x={565}
            y={16}
            w={180}
            title="locations (ref)"
            isRef
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { name: "lat / lng / radius_m" },
            ]}
          />
          <ErdTable
            x={15}
            y={132}
            w={180}
            title="shift_schedules"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "employee_id" },
              { key: "FK", name: "shift_id" },
              { name: "tanggal" },
            ]}
          />
          <ErdTable
            x={275}
            y={156}
            w={210}
            title="attendances"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "employee_id" },
              { key: "FK", name: "location_id" },
              { key: "FK", name: "shift_id" },
              { name: "tanggal / status" },
              { name: "jam_in / jam_out" },
              { name: "foto_in / foto_out (URL)" },
              { name: "lat_in / lng_in / jarak_m" },
              { name: "telat_mnt / lembur_jam" },
              { name: "nominal_pokok / denda" },
            ]}
          />
          <ErdTable
            x={565}
            y={196}
            w={180}
            title="attendance_corrections"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "attendance_id" },
              { name: "status_lama / baru" },
              { name: "alasan / status_acc" },
            ]}
          />
          <ErdTable
            x={15}
            y={276}
            w={180}
            title="leave_requests"
            cols={[
              { key: "PK", name: "id" },
              { key: "FK", name: "tenant_id" },
              { key: "FK", name: "employee_id" },
              { name: "jenis (Izin/Cuti/Lembur)" },
              { name: "tgl_mulai / selesai" },
              { name: "status_persetujuan" },
            ]}
          />
        </svg>
      </div>
    );
  }

  return (
    <div className="border border-slate-200 rounded-md bg-white p-3 overflow-x-auto print:overflow-visible">
      <svg viewBox="0 0 760 390" className="w-full min-w-[600px] print:min-w-0 h-auto block" role="img" aria-label="ERD 4 Payroll, Potongan, Koperasi Kasbon dan UCC Invoice">
        <ErdEdge x1={195} y1={52} x2={275} y2={175} startLabel="1" endLabel="N" />
        <ErdEdge x1={105} y1={82} x2={105} y2={136} startLabel="1" endLabel="N" />
        <ErdEdge x1={195} y1={210} x2={275} y2={210} startLabel="1" endLabel="1" />
        <ErdEdge x1={380} y1={110} x2={380} y2={148} startLabel="1" endLabel="N" />
        <ErdEdge x1={655} y1={82} x2={655} y2={130} startLabel="1" endLabel="N" />
        <ErdEdge x1={655} y1={260} x2={655} y2={288} startLabel="1" endLabel="N" />

        <ErdTable
          x={15}
          y={16}
          w={180}
          title="employees (ref)"
          isRef
          cols={[
            { key: "PK", name: "id" },
            { key: "FK", name: "tenant_id" },
            { name: "nama_lengkap" },
          ]}
        />
        <ErdTable
          x={275}
          y={16}
          w={210}
          title="payroll_periods"
          cols={[
            { key: "PK", name: "id" },
            { key: "FK", name: "tenant_id" },
            { name: "periode_bulan / cycle" },
            { name: "start_date / end_date" },
            { name: "status (Draft/Terkunci)" },
          ]}
        />
        <ErdTable
          x={565}
          y={16}
          w={180}
          title="locations (ref)"
          isRef
          cols={[
            { key: "PK", name: "id" },
            { key: "FK", name: "tenant_id" },
            { name: "nama_mitra / sla" },
          ]}
        />
        <ErdTable
          x={15}
          y={136}
          w={180}
          title="loan_requests (kasbon)"
          cols={[
            { key: "PK", name: "id" },
            { key: "FK", name: "tenant_id" },
            { key: "FK", name: "employee_id" },
            { name: "kode / periode" },
            { name: "nominal / admin_fee" },
            { name: "bukti_tf / status" },
          ]}
        />
        <ErdTable
          x={275}
          y={148}
          w={210}
          title="deductions (potongan)"
          cols={[
            { key: "PK", name: "id" },
            { key: "FK", name: "tenant_id" },
            { key: "FK", name: "employee_id" },
            { key: "FK", name: "loan_id (auto-sync)" },
            { name: "periode / jenis" },
            { name: "nominal" },
            { name: "is_system_kasbon" },
          ]}
        />
        <ErdTable
          x={565}
          y={130}
          w={180}
          title="ucc_documents"
          cols={[
            { key: "PK", name: "id" },
            { key: "FK", name: "tenant_id" },
            { key: "FK", name: "lokasi_id" },
            { name: "nomor_ucc / invoice_no" },
            { name: "status (Draft/ACC)" },
            { name: "snapshot_billing (JSON)" },
          ]}
        />
        <ErdTable
          x={565}
          y={288}
          w={180}
          title="ucc_disputes"
          cols={[
            { key: "PK", name: "id" },
            { key: "FK", name: "ucc_document_id" },
            { name: "catatan_mitra" },
            { name: "tanggapan_vendor / status" },
          ]}
        />
      </svg>
    </div>
  );
}

interface WireframeScreenPreviewProps {
  screenId: WireframeScreenId;
  companyName: string;
  companyLogo?: string;
}

function BrowserFrame({
  url,
  companyName,
  companyLogo,
  activeMenu,
  roleLabel,
  children,
}: {
  url: string;
  companyName: string;
  companyLogo?: string;
  activeMenu: string;
  roleLabel: string;
  children: React.ReactNode;
}) {
  const logoSrc = resolveCompanyLogo(companyLogo);
  const menus = [
    "Dashboard",
    "Karyawan",
    "Absensi",
    "Shift & Roster",
    "Payroll",
    "Koperasi",
    "UCC & Invoice",
    "Pengaturan",
  ];
  return (
    <div className="border border-slate-300 rounded-lg overflow-hidden bg-white text-[11px] leading-snug select-none">
      {/* Top browser chrome */}
      <div className="bg-slate-100 border-b border-slate-200 px-3 py-1.5 flex items-center gap-2">
        <div className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-slate-300 inline-block" />
          <span className="w-2 h-2 rounded-full bg-slate-300 inline-block" />
          <span className="w-2 h-2 rounded-full bg-slate-300 inline-block" />
        </div>
        <div className="flex-1 bg-white border border-slate-200 rounded px-2.5 py-0.5 text-[10px] text-slate-500 truncate">
          {url}
        </div>
      </div>

      {/* App layout */}
      <div className="grid grid-cols-12 min-h-[235px]">
        <div className="col-span-3 sm:col-span-2 bg-slate-50 border-r border-slate-200 p-2 space-y-1">
          <div className="flex items-center gap-1.5 pb-1.5 mb-1 border-b border-slate-200">
            <img
              src={logoSrc}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_COMPANY_LOGO;
              }}
              alt="Logo"
              className="w-4 h-4 object-contain shrink-0"
            />
            <span className="font-bold text-[10px] text-brand truncate">HRIS</span>
          </div>
          {menus.map((m) => (
            <div
              key={m}
              className={`px-1.5 py-1 rounded text-[9.5px] truncate ${
                m === activeMenu ? "bg-brand text-white font-semibold" : "text-slate-600"
              }`}
            >
              {m}
            </div>
          ))}
        </div>

        <div className="col-span-9 sm:col-span-10 flex flex-col">
          <div className="px-3 py-1.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
            <span className="font-semibold text-slate-800 truncate">{companyName}</span>
            <span className="text-[10px] text-slate-500 shrink-0">{roleLabel} · Keluar</span>
          </div>
          <div className="p-3 bg-canvas/50 flex-1 space-y-2.5">{children}</div>
        </div>
      </div>
    </div>
  );
}

function PhoneFrame({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="w-full max-w-[270px] mx-auto border-2 border-slate-700 rounded-2xl overflow-hidden bg-white text-[11px] leading-snug select-none">
      <div className="bg-slate-50 pt-2 pb-1.5 px-3 border-b border-slate-200 flex flex-col items-center gap-1">
        <div className="w-12 h-1 rounded-full bg-slate-400" />
        {title && <div className="text-[10px] font-semibold text-slate-600">{title}</div>}
      </div>
      <div className="p-3 space-y-2.5">{children}</div>
    </div>
  );
}

export function WireframeScreenPreview({
  screenId,
  companyName,
  companyLogo,
}: WireframeScreenPreviewProps) {
  const logoSrc = resolveCompanyLogo(companyLogo);

  if (screenId === "login") {
    return (
      <div className="py-2">
        <PhoneFrame title="Halaman Masuk">
          <div className="flex flex-col items-center text-center space-y-1 pt-1">
            <img
              src={logoSrc}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_COMPANY_LOGO;
              }}
              alt="Logo Perusahaan"
              className="w-10 h-10 object-contain"
            />
            <div className="font-bold text-xs text-slate-900 leading-tight">{companyName}</div>
            <div className="text-[9.5px] text-slate-500">Sistem HRIS (Human Resource Information System)</div>
          </div>
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded border border-slate-200 text-center text-[10px]">
            <div className="bg-white text-brand font-semibold py-1 rounded">Karyawan &amp; Staff (NIK)</div>
            <div className="text-slate-500 py-1">PIC Mitra</div>
          </div>
          <div className="space-y-1.5">
            <div>
              <div className="text-[9.5px] text-slate-600 mb-0.5">NIK Karyawan / Staff Pusat (16 Digit)</div>
              <div className="px-2 py-1.5 rounded border border-slate-300 bg-slate-50 text-slate-700 tabular">
                3204011205960001
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-600 mb-0.5">Kata Sandi</div>
              <div className="px-2 py-1.5 rounded border border-slate-300 bg-slate-50 text-slate-500 flex justify-between">
                <span>••••••••</span>
                <span className="text-brand font-medium">Lihat</span>
              </div>
            </div>
          </div>
          <div className="w-full py-1.5 rounded bg-brand text-white text-center font-semibold text-[11px]">
            Masuk ke Sistem
          </div>
          <div className="text-center text-[9px] text-slate-400">
            Logo &amp; Nama Perusahaan otomatis mengikuti Pengaturan
          </div>
        </PhoneFrame>
      </div>
    );
  }

  if (screenId === "dashboard") {
    return (
      <BrowserFrame
        url="app.perusahaan.co.id/dashboard"
        companyName={companyName}
        companyLogo={companyLogo}
        activeMenu="Dashboard"
        roleLabel="Yudi Pratama (Admin Perusahaan)"
      >
        <div className="font-bold text-slate-900 text-xs">Dashboard — Rabu, 16 Desember 2026</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: "Hadir Hari Ini", val: "10 / 11", tone: "bg-emerald-50 border-emerald-200 text-emerald-900" },
            { label: "Terlambat", val: "1", tone: "bg-amber-50 border-amber-200 text-amber-900" },
            { label: "Izin / Cuti", val: "2", tone: "bg-blue-50 border-blue-200 text-blue-900" },
            { label: "Antrean Kasbon", val: "2 Ajuan", tone: "bg-slate-50 border-slate-200 text-slate-900" },
          ].map((k) => (
            <div key={k.label} className={`p-2 rounded border ${k.tone}`}>
              <div className="text-[9.5px] opacity-80">{k.label}</div>
              <div className="font-bold text-sm tabular mt-0.5">{k.val}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-7 bg-white border border-slate-200 rounded p-2.5">
            <div className="font-semibold text-[10px] text-slate-800 mb-2">Tren Kehadiran 7 Hari Terakhir</div>
            <div className="flex items-end gap-2 h-16 px-1">
              {[72, 86, 82, 94, 90, 62, 78].map((pct, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div className="w-full bg-brand/80 rounded-t" style={{ height: `${Math.round((pct / 100) * 52)}px` }} />
                </div>
              ))}
            </div>
          </div>
          <div className="sm:col-span-5 bg-white border border-slate-200 rounded p-2.5 space-y-1.5">
            <div className="font-semibold text-[10px] text-slate-800">Antrean Persetujuan (3)</div>
            {[
              { name: "Budi Santoso · Lembur 2j", btn: "Setujui" },
              { name: "Rendra P. · Kasbon Rp 250rb", btn: "Proses" },
              { name: "DC JNT · UCC Des 2026", btn: "Pantau" },
            ].map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-1 text-[9.5px] border-b border-slate-100 pb-1 last:border-0 last:pb-0">
                <span className="text-slate-700 truncate">{item.name}</span>
                <span className="px-1.5 py-0.5 rounded bg-brand text-white font-medium shrink-0">{item.btn}</span>
              </div>
            ))}
          </div>
        </div>
      </BrowserFrame>
    );
  }

  if (screenId === "absen_hp") {
    return (
      <div className="py-2">
        <PhoneFrame title="Portal Karyawan — Absen GPS">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-bold text-slate-900">Halo, Budi Santoso</div>
              <div className="text-[9.5px] text-slate-500">Rab, 16 Des 2026 · Shift Pagi 08:00–16:00</div>
            </div>
          </div>
          <div className="text-center py-1">
            <div className="text-2xl font-bold text-brand tabular tracking-tight">07:54</div>
            <div className="text-[10px] font-medium text-emerald-700 mt-0.5">
              Dalam radius DC JNT KATAPANG (32 m / maks 150 m)
            </div>
          </div>
          <div className="h-24 rounded-md border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-500 text-[10px]">
            <span>Pratinjau Kamera Depan (Selfie)</span>
            <span className="text-[9px] text-slate-400">Watermark koordinat &amp; waktu otomatis</span>
          </div>
          <div className="w-full py-2 rounded bg-brand text-white text-center font-bold text-xs tracking-wide">
            CHECK-IN SEKARANG
          </div>
          <div className="p-2 rounded border border-slate-200 bg-slate-50 flex justify-between text-[10px] tabular">
            <span>Masuk: 07:54 WIB</span>
            <span>Pulang: --:--</span>
          </div>
          <div className="grid grid-cols-5 border-t border-slate-200 pt-1.5 text-center text-[9px] text-slate-500">
            <span>Beranda</span>
            <span className="font-bold text-brand">Absen</span>
            <span>Slip</span>
            <span>Kasbon</span>
            <span>Profil</span>
          </div>
        </PhoneFrame>
      </div>
    );
  }

  if (screenId === "karyawan") {
    return (
      <BrowserFrame
        url="app.perusahaan.co.id/karyawan"
        companyName={companyName}
        companyLogo={companyLogo}
        activeMenu="Karyawan"
        roleLabel="Asep Supriatna (Korlap / HR)"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="font-bold text-slate-900 text-xs">Data Master Karyawan (11)</div>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 font-medium text-[10px]">
              Export Excel
            </span>
            <span className="px-2 py-1 rounded bg-brand text-white font-semibold text-[10px]">
              + Tambah Karyawan
            </span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-[10px] text-slate-500">
          <div className="bg-white border border-slate-200 rounded px-2 py-1">Cari nama atau NIK 16 digit...</div>
          <div className="bg-white border border-slate-200 rounded px-2 py-1">Lokasi: Semua (8)</div>
          <div className="bg-white border border-slate-200 rounded px-2 py-1">Status: Aktif</div>
        </div>
        <div className="bg-white border border-slate-200 rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-1.5 px-2">NIK</th>
                <th className="py-1.5 px-2">Nama Karyawan</th>
                <th className="py-1.5 px-2">Unit / Lokasi</th>
                <th className="py-1.5 px-2">Struktur Gaji</th>
                <th className="py-1.5 px-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                { nik: "3204011205960001", nama: "Budi Santoso", loc: "DC JNT KATAPANG", str: "Harian Gudang", st: "Aktif" },
                { nik: "3204012308940002", nama: "Hendra Wijaya", loc: "DC JNT KATAPANG", str: "Harian Gudang", st: "Aktif" },
                { nik: "3204011703980005", nama: "Siti Aminah", loc: "PT COMBIPHAR", str: "Operator Pabrik", st: "Aktif" },
                { nik: "3204010911920008", nama: "Dedi Kurniawan", loc: "KANTOR PUSAT", str: "Staf Bulanan", st: "Cuti" },
              ].map((r) => (
                <tr key={r.nik}>
                  <td className="py-1.5 px-2 tabular text-slate-500">{r.nik.slice(0, 10)}...</td>
                  <td className="py-1.5 px-2 font-medium text-slate-800">{r.nama}</td>
                  <td className="py-1.5 px-2 text-slate-600">{r.loc}</td>
                  <td className="py-1.5 px-2 text-slate-600">{r.str}</td>
                  <td className="py-1.5 px-2 font-semibold text-emerald-700">{r.st}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </BrowserFrame>
    );
  }

  if (screenId === "shift") {
    return (
      <BrowserFrame
        url="app.perusahaan.co.id/shift"
        companyName={companyName}
        companyLogo={companyLogo}
        activeMenu="Shift & Roster"
        roleLabel="Asep Supriatna (Korlap / HR)"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="font-bold text-slate-900 text-xs">Manajemen Shift, Roster &amp; Skema Upah</div>
          <span className="px-2 py-1 rounded bg-brand text-white font-semibold text-[10px]">
            + Tambah Jadwal Shift
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { name: "Shift Pagi (8 Jam)", time: "08:00 – 16:00", rule: "Toleransi 10 mnt · Blok Harian" },
            { name: "Shift Siang (8 Jam)", time: "14:00 – 22:00", rule: "Toleransi 10 mnt · Blok Harian" },
            { name: "Shift Malam (12 Jam)", time: "20:00 – 08:00 (+1)", rule: "Lintas Hari · Tarif 12 Jam" },
          ].map((sh) => (
            <div key={sh.name} className="bg-white border border-slate-200 rounded p-2">
              <div className="font-semibold text-slate-900 text-[10px]">{sh.name}</div>
              <div className="text-brand font-bold tabular text-[10.5px] mt-0.5">{sh.time}</div>
              <div className="text-[9px] text-slate-500 mt-0.5">{sh.rule}</div>
            </div>
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-1.5 px-2">Personel</th>
                <th className="py-1.5 px-2">Sen</th>
                <th className="py-1.5 px-2">Sel</th>
                <th className="py-1.5 px-2">Rab</th>
                <th className="py-1.5 px-2">Kam</th>
                <th className="py-1.5 px-2">Jum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-1.5 px-2 font-medium text-slate-800">Budi Santoso</td>
                <td className="py-1.5 px-2 text-brand font-medium">Pagi</td>
                <td className="py-1.5 px-2 text-brand font-medium">Pagi</td>
                <td className="py-1.5 px-2 text-brand font-medium">Pagi</td>
                <td className="py-1.5 px-2 text-brand font-medium">Pagi</td>
                <td className="py-1.5 px-2 text-slate-400">Libur</td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 font-medium text-slate-800">Rendra Pratama</td>
                <td className="py-1.5 px-2 text-slate-700">Siang</td>
                <td className="py-1.5 px-2 text-slate-700">Siang</td>
                <td className="py-1.5 px-2 text-slate-700">Malam</td>
                <td className="py-1.5 px-2 text-slate-700">Malam</td>
                <td className="py-1.5 px-2 text-slate-700">Malam</td>
              </tr>
            </tbody>
          </table>
        </div>
      </BrowserFrame>
    );
  }

  if (screenId === "payroll") {
    return (
      <BrowserFrame
        url="app.perusahaan.co.id/payroll"
        companyName={companyName}
        companyLogo={companyLogo}
        activeMenu="Payroll"
        roleLabel="Rina Marlina (Admin Keuangan)"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-bold text-slate-900 text-xs">Payroll &amp; Potongan — Desember 2026</div>
            <div className="text-[9.5px] text-slate-500">Proteksi Anti-Dobel BPJS Struktur &amp; Auto-Sync Kasbon Aktif</div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 text-[10px] font-medium">
              Export Excel
            </span>
            <span className="px-2 py-1 rounded bg-brand text-white text-[10px] font-semibold">
              Kunci &amp; Terbitkan Slip
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-[10px] tabular">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-1.5 px-2">Karyawan</th>
                <th className="py-1.5 px-2 text-right">Gaji Kotor</th>
                <th className="py-1.5 px-2 text-right">BPJS / Rutin</th>
                <th className="py-1.5 px-2 text-right">Kasbon</th>
                <th className="py-1.5 px-2 text-right">Gaji Bersih</th>
                <th className="py-1.5 px-2 text-right">Slip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                { nama: "Budi Santoso", kotor: "Rp 1.480.000", rutin: "Rp 42.300", kasbon: "Rp 300.000", bersih: "Rp 1.137.700" },
                { nama: "Hendra Wijaya", kotor: "Rp 1.350.000", rutin: "Rp 39.800", kasbon: "Rp 400.000", bersih: "Rp 910.200" },
                { nama: "Siti Aminah", kotor: "Rp 1.620.000", rutin: "Rp 48.000", kasbon: "Rp 0", bersih: "Rp 1.572.000" },
              ].map((r) => (
                <tr key={r.nama}>
                  <td className="py-1.5 px-2 font-medium text-slate-800">{r.nama}</td>
                  <td className="py-1.5 px-2 text-right">{r.kotor}</td>
                  <td className="py-1.5 px-2 text-right text-slate-600">{r.rutin}</td>
                  <td className="py-1.5 px-2 text-right text-amber-700">{r.kasbon}</td>
                  <td className="py-1.5 px-2 text-right font-bold text-slate-900">{r.bersih}</td>
                  <td className="py-1.5 px-2 text-right text-brand font-semibold">Cetak PDF</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </BrowserFrame>
    );
  }

  if (screenId === "kasbon") {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-2">
        <PhoneFrame title="Karyawan — Ajukan Kasbon">
          <div className="p-2 rounded bg-slate-50 border border-slate-200">
            <div className="text-[9.5px] text-slate-500">Sisa Limit Kasbon (60% Gaji Berjalan)</div>
            <div className="font-bold text-sm text-brand tabular">Rp 550.000</div>
          </div>
          <div className="space-y-1.5">
            <div>
              <div className="text-[9.5px] text-slate-600 mb-0.5">Nominal Pengajuan (Kelipatan Rp 50rb)</div>
              <div className="px-2 py-1.5 rounded border border-slate-300 bg-white font-semibold tabular">
                Rp 250.000
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-slate-600 mb-0.5">Rekening Tujuan</div>
              <div className="px-2 py-1.5 rounded border border-slate-200 bg-slate-50 text-slate-700 tabular">
                BRI · 0123-01-045890-53-1
              </div>
            </div>
          </div>
          <div className="w-full py-1.5 rounded bg-brand text-white text-center font-semibold">
            Kirim Pengajuan Kasbon
          </div>
          <div className="text-[9px] text-slate-500 text-center">
            Otomatis memotong slip gaji periode berjalan setelah dicairkan
          </div>
        </PhoneFrame>

        <PhoneFrame title="Keuangan — Verifikasi & Surat ACC">
          <div className="space-y-2">
            {[
              { kode: "KSB-2612-003", nama: "Rendra Pratama", nom: "Rp 250.000", st: "Diproses", act: "Cairkan + Bukti TF" },
              { kode: "KSB-2612-001", nama: "Budi Santoso", nom: "Rp 300.000", st: "Dicairkan", act: "Cetak Surat Perjanjian" },
            ].map((item) => (
              <div key={item.kode} className="p-2 rounded border border-slate-200 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-900">{item.nama}</span>
                  <span className="text-[9.5px] font-semibold text-brand tabular">{item.nom}</span>
                </div>
                <div className="text-[9px] text-slate-500">
                  {item.kode} · Status: {item.st}
                </div>
                <div className="pt-1 flex gap-1.5">
                  <span className="flex-1 py-1 rounded bg-brand text-white text-center text-[9.5px] font-medium">
                    {item.act}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </PhoneFrame>
      </div>
    );
  }

  return (
    <BrowserFrame
      url="app.perusahaan.co.id/ucc-invoice"
      companyName={companyName}
      companyLogo={companyLogo}
      activeMenu="UCC & Invoice"
      roleLabel="Rudi Hartono (PIC Mitra · DC JNT)"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900 text-xs">Berita Acara UCC, SLA &amp; Proforma Invoice</div>
          <div className="text-[9.5px] text-slate-500">DC JNT KATAPANG · Periode Desember 2026 · SLA Kontrak Fleksibel</div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 text-[10px]">
            Cetak BA / Invoice
          </span>
          <span className="px-2 py-1 rounded bg-emerald-700 text-white text-[10px] font-semibold">
            Setujui UCC (ACC)
          </span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 tabular">
        <div className="bg-white border border-slate-200 rounded p-2">
          <div className="text-[9.5px] text-slate-500">Personel &amp; Hari Efektif</div>
          <div className="font-bold text-slate-900 text-xs mt-0.5">4 Orang · 48,5 Hari</div>
        </div>
        <div className="bg-white border border-slate-200 rounded p-2">
          <div className="text-[9.5px] text-slate-500">Total Tagihan (Inc. PPN)</div>
          <div className="font-bold text-brand text-xs mt-0.5">Rp 7.440.859</div>
        </div>
        <div className="bg-white border border-slate-200 rounded p-2">
          <div className="text-[9.5px] text-slate-500">Sanggahan Mitra</div>
          <div className="font-bold text-emerald-700 text-xs mt-0.5">0 Terbuka · Siap ACC</div>
        </div>
      </div>
      <div className="bg-white border border-slate-200 rounded p-2 text-[9.5px] text-slate-600 flex items-center justify-between gap-2">
        <span>Dokumen resmi: Kop Surat otomatis · Ringkasan Tagihan · 4 Klausul SLA Kustom Mitra · Tanda Tangan</span>
        <span className="font-semibold text-brand shrink-0">PDF A4</span>
      </div>
    </BrowserFrame>
  );
}

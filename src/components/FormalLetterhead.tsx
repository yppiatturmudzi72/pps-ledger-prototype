"use client";

import React from "react";
import type { AppSettings } from "@/lib/types";
import { DEFAULT_COMPANY_LOGO, resolveCompanyLogo } from "@/lib/seed";

interface FormalLetterheadProps {
  settings: Pick<
    AppSettings,
    | "companyName"
    | "companyLogo"
    | "companyAddress"
    | "companyPhone"
    | "companyEmail"
    | "companyNpwp"
  >;
}

/**
 * Kop Surat Resmi Standar Korporasi Indonesia:
 * Logo di kiri, identitas perusahaan penuh, garis ganda di bawah.
 * Prinsip multi-tenant: Alamat, Telepon, Email, dan NPWP hanya dicetak jika diisi.
 */
export function FormalLetterhead({ settings }: FormalLetterheadProps) {
  const contactParts: string[] = [];
  if (settings.companyPhone?.trim()) contactParts.push(`Telp: ${settings.companyPhone.trim()}`);
  if (settings.companyEmail?.trim()) contactParts.push(`Email: ${settings.companyEmail.trim()}`);
  const logoSrc = resolveCompanyLogo(settings.companyLogo);

  return (
    <div className="flex items-center gap-4 pb-3.5 border-b-[3px] border-double border-slate-900">
      <img
        src={logoSrc}
        onError={(e) => {
          e.currentTarget.src = DEFAULT_COMPANY_LOGO;
        }}
        alt="Logo Perusahaan"
        className="w-14 h-14 object-contain shrink-0 select-none"
      />
      <div className="min-w-0 flex-1 text-left">
        <div className="font-bold text-base sm:text-lg text-slate-900 tracking-wide uppercase leading-tight">
          {settings.companyName}
        </div>
        {settings.companyAddress?.trim() && (
          <div className="text-xs text-slate-700 mt-0.5 leading-snug">
            {settings.companyAddress.trim()}
          </div>
        )}
        {(contactParts.length > 0 || settings.companyNpwp?.trim()) && (
          <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular">
            {contactParts.length > 0 && <span>{contactParts.join(" · ")}</span>}
            {settings.companyNpwp?.trim() && (
              <span>NPWP: {settings.companyNpwp.trim()}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface FormalMetaRowProps {
  label: string;
  value: React.ReactNode;
  labelWidthClass?: string;
}

/**
 * Baris metadata surat resmi rata kiri dengan titik dua sejajar (standar surat dinas/korporasi Indonesia).
 */
export function FormalMetaRow({
  label,
  value,
  labelWidthClass = "w-36 sm:w-44",
}: FormalMetaRowProps) {
  return (
    <tr className="align-top">
      <td className={`py-0.5 pr-2 text-slate-600 whitespace-nowrap ${labelWidthClass}`}>
        {label}
      </td>
      <td className="py-0.5 pr-2 text-slate-600 w-3">:</td>
      <td className="py-0.5 text-slate-900">{value}</td>
    </tr>
  );
}

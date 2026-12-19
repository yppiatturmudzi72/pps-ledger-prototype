"use client";

import React from "react";

interface NumericInputProps {
  id?: string;
  name?: string;
  value: string;
  onValueChange: (digits: string) => void;
  maxLength?: number;
  exactLength?: number;
  minLength?: number;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  formatThousands?: boolean;
  prefix?: string;
  showCounter?: boolean;
  onBlur?: () => void;
}

/**
 * Strict digits-only input engineered for mobile & desktop:
 * - Uses type="text" + inputMode="numeric" + pattern="[0-9]*" so Android/iOS
 *   automatically open the numeric keypad AND maxLength is strictly enforced.
 * - Strips all non-digit characters on keystroke & paste (blocks letters, e, +, -, .).
 * - Optional exactLength / showCounter for 16-digit NIK & No KK fields.
 * - Optional formatThousands for Rupiah nominal inputs.
 */
export function NumericInput({
  id,
  name,
  value,
  onValueChange,
  maxLength,
  exactLength,
  minLength,
  required,
  disabled,
  placeholder,
  className = "",
  formatThousands = false,
  prefix,
  showCounter = false,
  onBlur,
}: NumericInputProps) {
  const limit = exactLength ?? maxLength;
  const rawDigits = value.replace(/\D/g, "");
  const clamped = limit ? rawDigits.slice(0, limit) : rawDigits;

  const displayValue =
    formatThousands && clamped !== ""
      ? Number(clamped).toLocaleString("id-ID")
      : clamped;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const onlyDigits = e.target.value.replace(/\D/g, "");
    const next = limit ? onlyDigits.slice(0, limit) : onlyDigits;
    onValueChange(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const allowedNav = [
      "Backspace",
      "Delete",
      "Tab",
      "Escape",
      "Enter",
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "Home",
      "End",
    ];
    if (allowedNav.includes(e.key)) return;
    if (!/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      return;
    }
    // Prevent typing beyond limit unless text is selected
    const input = e.currentTarget;
    const hasSelection = (input.selectionEnd ?? 0) - (input.selectionStart ?? 0) > 0;
    if (limit && clamped.length >= limit && !hasSelection) {
      e.preventDefault();
    }
  };

  const isComplete = exactLength ? clamped.length === exactLength : false;
  const isPartialError =
    exactLength && clamped.length > 0 && clamped.length < exactLength;

  return (
    <div className="space-y-1">
      <div className="relative">
        {prefix && (
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-xs font-medium pointer-events-none select-none">
            {prefix}
          </span>
        )}
        <input
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          pattern={
            exactLength
              ? `[0-9]{${exactLength}}`
              : formatThousands
              ? "[0-9.]*"
              : "[0-9]*"
          }
          autoComplete="off"
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          value={displayValue}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={onBlur}
          minLength={formatThousands ? undefined : (minLength ?? exactLength)}
          maxLength={formatThousands ? undefined : limit}
          style={prefix ? { paddingLeft: "2.25rem" } : undefined}
          className={`tabular ${className} ${
            isPartialError ? "border-amber-400 focus:border-amber-500" : ""
          }`}
        />
      </div>
      {showCounter && limit && (
        <div className="flex items-center justify-between text-xs tabular">
          <span className={isPartialError ? "text-amber-700" : isComplete ? "text-emerald-700 font-medium" : "text-slate-500"}>
            {isComplete
              ? `Lengkap ${exactLength} digit`
              : exactLength
              ? `Wajib tepat ${exactLength} digit angka`
              : `Hanya angka (maks. ${limit} digit)`}
          </span>
          <span className={isComplete ? "text-emerald-700 font-semibold" : "text-slate-500"}>
            {clamped.length}/{limit}
          </span>
        </div>
      )}
    </div>
  );
}

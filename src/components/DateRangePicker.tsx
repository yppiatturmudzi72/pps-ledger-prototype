"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X, ArrowRight } from "lucide-react";
import { TODAY_DATE, addDaysIso, fmtDateId, getWeekMondayIso } from "@/lib/seed";

const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTHS_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const WEEKDAYS_ID = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function parseIso(iso: string): { year: number; month: number; day: number } {
  const parts = (iso || TODAY_DATE).split("-");
  const y = Number(parts[0]) || 2026;
  const m = (Number(parts[1]) || 1) - 1;
  const d = Number(parts[2]) || 1;
  return { year: y, month: Math.max(0, Math.min(11, m)), day: d };
}

function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function fmtShortDate(iso: string): string {
  if (!iso) return "-";
  const { year, month, day } = parseIso(iso);
  return `${String(day).padStart(2, "0")} ${MONTHS_SHORT_ID[month]} ${year}`;
}

function daysBetweenInclusive(a: string, b: string): number {
  if (!a || !b) return 0;
  const t1 = new Date(`${a}T00:00:00`).getTime();
  const t2 = new Date(`${b}T00:00:00`).getTime();
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
  return Math.round(Math.abs(t2 - t1) / 86400000) + 1;
}

function buildMonthGrid(year: number, month: number): { iso: string; day: number; inMonth: boolean }[] {
  const firstDay = new Date(year, month, 1);
  // Monday-first index (0 = Mon, ..., 6 = Sun)
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: { iso: string; day: number; inMonth: boolean }[] = [];

  for (let i = startOffset - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    const prevDate = new Date(year, month - 1, day);
    cells.push({
      iso: toIso(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
      day,
      inMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      iso: toIso(year, month, day),
      day,
      inMonth: true,
    });
  }

  const remaining = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
  for (let day = 1; day <= remaining; day++) {
    const nextDate = new Date(year, month + 1, day);
    cells.push({
      iso: toIso(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
      day,
      inMonth: false,
    });
  }

  return cells;
}

function getMonthBounds(year: number, month: number): { start: string; end: string } {
  const lastDay = new Date(year, month + 1, 0).getDate();
  return {
    start: toIso(year, month, 1),
    end: toIso(year, month, lastDay),
  };
}

interface RangePreset {
  id: string;
  label: string;
  getRange: () => { start: string; end: string };
}

const RANGE_PRESETS: RangePreset[] = [
  { id: "today", label: "Hari Ini", getRange: () => ({ start: TODAY_DATE, end: TODAY_DATE }) },
  {
    id: "yesterday",
    label: "Kemarin",
    getRange: () => {
      const y = addDaysIso(TODAY_DATE, -1);
      return { start: y, end: y };
    },
  },
  {
    id: "last7",
    label: "7 Hari Terakhir",
    getRange: () => ({ start: addDaysIso(TODAY_DATE, -6), end: TODAY_DATE }),
  },
  {
    id: "thisWeek",
    label: "Minggu Ini",
    getRange: () => ({ start: getWeekMondayIso(TODAY_DATE), end: TODAY_DATE }),
  },
  {
    id: "last30",
    label: "30 Hari Terakhir",
    getRange: () => ({ start: addDaysIso(TODAY_DATE, -29), end: TODAY_DATE }),
  },
  {
    id: "thisMonth",
    label: "Bulan Ini",
    getRange: () => {
      const { year, month } = parseIso(TODAY_DATE);
      return { start: toIso(year, month, 1), end: TODAY_DATE };
    },
  },
  {
    id: "lastMonth",
    label: "Bulan Lalu",
    getRange: () => {
      const { year, month } = parseIso(TODAY_DATE);
      const prev = new Date(year, month - 1, 1);
      return getMonthBounds(prev.getFullYear(), prev.getMonth());
    },
  },
];

function CalendarMonthHeader({
  viewYear,
  viewMonth,
  onPrev,
  onNext,
  onJump,
}: {
  viewYear: number;
  viewMonth: number;
  onPrev: () => void;
  onNext: () => void;
  onJump: (year: number, month: number) => void;
}) {
  const [pickerView, setPickerView] = useState<"none" | "month" | "year">("none");
  const currentYear = parseIso(TODAY_DATE).year;
  const minYear = 1940;
  const maxYear = currentYear + 20;
  const [decadeStart, setDecadeStart] = useState(() => Math.floor(viewYear / 12) * 12);

  useEffect(() => {
    setDecadeStart(Math.floor(viewYear / 12) * 12);
  }, [viewYear]);

  const yearGrid = useMemo(() => {
    const arr: number[] = [];
    for (let y = decadeStart; y < decadeStart + 12; y++) {
      arr.push(y);
    }
    return arr;
  }, [decadeStart]);

  const isOpen = pickerView !== "none";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Bulan sebelumnya"
          className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer transition shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setPickerView((v) => (v === "none" ? "month" : "none"))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-slate-100 text-sm font-semibold text-slate-900 cursor-pointer transition"
        >
          <span>
            {MONTHS_ID[viewMonth]} {viewYear}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label="Bulan berikutnya"
          className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer transition shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {pickerView === "month" && (
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => onJump(Math.max(minYear, viewYear - 1), viewMonth)}
              disabled={viewYear <= minYear}
              aria-label="Tahun sebelumnya"
              className="w-7 h-7 rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPickerView("year")}
              className="flex-1 py-1 px-2.5 rounded-md bg-white border border-slate-200 hover:border-brand/50 text-xs font-bold text-slate-800 tabular inline-flex items-center justify-center gap-1 cursor-pointer transition"
            >
              <span>Tahun {viewYear}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => onJump(Math.min(maxYear, viewYear + 1), viewMonth)}
              disabled={viewYear >= maxYear}
              aria-label="Tahun berikutnya"
              className="w-7 h-7 rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {MONTHS_SHORT_ID.map((mLabel, idx) => (
              <button
                key={mLabel}
                type="button"
                onClick={() => {
                  onJump(viewYear, idx);
                  setPickerView("none");
                }}
                className={`py-1.5 rounded-md text-xs font-medium cursor-pointer transition ${
                  idx === viewMonth
                    ? "bg-brand text-white font-semibold"
                    : "bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {mLabel}
              </button>
            ))}
          </div>
        </div>
      )}

      {pickerView === "year" && (
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setDecadeStart((d) => Math.max(minYear, d - 12))}
              disabled={decadeStart <= minYear}
              aria-label="12 tahun sebelumnya"
              className="w-7 h-7 rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPickerView("month")}
              className="text-xs font-bold text-slate-800 tabular px-2 py-1 rounded-md hover:bg-slate-200/70 cursor-pointer"
            >
              {yearGrid[0]} – {yearGrid[yearGrid.length - 1]}
            </button>
            <button
              type="button"
              onClick={() => setDecadeStart((d) => Math.min(maxYear - 11, d + 12))}
              disabled={decadeStart + 11 >= maxYear}
              aria-label="12 tahun berikutnya"
              className="w-7 h-7 rounded-md border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {yearGrid.map((y) => {
              const outOfRange = y < minYear || y > maxYear;
              return (
                <button
                  key={y}
                  type="button"
                  disabled={outOfRange}
                  onClick={() => {
                    onJump(y, viewMonth);
                    setPickerView("month");
                  }}
                  className={`py-1.5 rounded-md text-xs font-semibold tabular cursor-pointer transition disabled:opacity-30 ${
                    y === viewYear
                      ? "bg-brand text-white"
                      : "bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {y}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function DateRangePicker({
  startDate,
  endDate,
  onApply,
  defaultOpen = false,
}: {
  startDate: string;
  endDate: string;
  onApply: (start: string, end: string) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [hoverIso, setHoverIso] = useState<string | null>(null);
  const initialView = parseIso(endDate || startDate || TODAY_DATE);
  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setDraftStart(startDate);
      setDraftEnd(endDate);
      setHoverIso(null);
      const v = parseIso(endDate || startDate || TODAY_DATE);
      setViewYear(v.year);
      setViewMonth(v.month);
    }
  }, [open, startDate, endDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (
        window.innerWidth >= 640 &&
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  // Compute effective preview start/end while hovering second date
  const rangeA = draftStart;
  const rangeB = draftEnd || hoverIso || draftStart;
  const effStart = rangeA && rangeB ? (rangeA <= rangeB ? rangeA : rangeB) : "";
  const effEnd = rangeA && rangeB ? (rangeA <= rangeB ? rangeB : rangeA) : "";
  const confirmedDays = draftStart && draftEnd ? daysBetweenInclusive(draftStart, draftEnd) : 0;
  const activeDays = daysBetweenInclusive(startDate, endDate);

  const handleDayClick = (iso: string) => {
    if (!draftStart || draftEnd) {
      setDraftStart(iso);
      setDraftEnd("");
      setHoverIso(null);
    } else {
      if (iso < draftStart) {
        setDraftEnd(draftStart);
        setDraftStart(iso);
      } else {
        setDraftEnd(iso);
      }
      setHoverIso(null);
    }
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handlePreset = (p: RangePreset) => {
    const r = p.getRange();
    setDraftStart(r.start);
    setDraftEnd(r.end);
    setHoverIso(null);
    const v = parseIso(r.end);
    setViewYear(v.year);
    setViewMonth(v.month);
  };

  const handleConfirm = () => {
    const finalStart = draftStart || startDate;
    const finalEnd = draftEnd || draftStart || endDate;
    if (finalStart && finalEnd) {
      onApply(finalStart <= finalEnd ? finalStart : finalEnd, finalStart <= finalEnd ? finalEnd : finalStart);
    }
    setOpen(false);
  };

  const isSameDay = startDate === endDate;

  const panelContent = (
    <div className="bg-white sm:border sm:border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[82dvh] w-full sm:w-[540px] max-w-full">
      {/* Mobile drag handle + header */}
      <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
        <div className="w-10 h-1 rounded-full bg-slate-300" />
      </div>
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-900">Pilih Periode Kustom</div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular flex items-center gap-1.5 flex-wrap">
            {draftStart && !draftEnd ? (
              <span className="text-brand font-medium">
                Mulai {fmtShortDate(draftStart)} — ketuk tanggal selesai
              </span>
            ) : draftStart && draftEnd ? (
              <>
                <span className="font-medium text-slate-700">{fmtShortDate(draftStart)}</span>
                <ArrowRight className="w-3 h-3 text-slate-400" />
                <span className="font-medium text-slate-700">{fmtShortDate(draftEnd)}</span>
                <span className="px-1.5 py-0.5 rounded bg-brand/10 text-brand font-semibold text-[10px]">
                  {confirmedDays} hari
                </span>
              </>
            ) : (
              <span>Ketuk tanggal mulai &amp; selesai</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Tutup kalender"
          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body: Quick presets + Calendar grid */}
      <div className="flex flex-col sm:flex-row overflow-y-auto overscroll-contain min-h-0">
        {/* Presets rail (horizontal scroll on mobile, vertical rail on desktop) */}
        <div className="sm:w-[152px] shrink-0 border-b sm:border-b-0 sm:border-r border-slate-100 bg-slate-50/70 p-2.5 sm:p-3">
          <div className="hidden sm:block text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1.5">
            Pintasan Cepat
          </div>
          <div className="flex sm:flex-col gap-1.5 sm:gap-1 overflow-x-auto pb-0.5 sm:pb-0">
            {RANGE_PRESETS.map((p) => {
              const r = p.getRange();
              const isMatch = draftStart === r.start && draftEnd === r.end;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePreset(p)}
                  className={`px-2.5 py-1.5 sm:py-2 rounded-lg text-left text-xs font-medium whitespace-nowrap cursor-pointer transition shrink-0 ${
                    isMatch
                      ? "bg-brand text-white font-semibold shadow-xs"
                      : "bg-white sm:bg-transparent border border-slate-200/80 sm:border-transparent text-slate-700 hover:bg-white hover:text-brand"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Calendar grid */}
        <div className="flex-1 p-3.5 sm:p-4 space-y-3 min-w-0">
          <CalendarMonthHeader
            viewYear={viewYear}
            viewMonth={viewMonth}
            onPrev={handlePrevMonth}
            onNext={handleNextMonth}
            onJump={(y, m) => {
              setViewYear(y);
              setViewMonth(m);
            }}
          />

          <div className="grid grid-cols-7 text-center">
            {WEEKDAYS_ID.map((wd) => (
              <div key={wd} className="text-[11px] font-semibold text-slate-400 py-1.5">
                {wd}
              </div>
            ))}
          </div>

          <div
            className="grid grid-cols-7 gap-y-1"
            onMouseLeave={() => setHoverIso(null)}
          >
            {cells.map((cell) => {
              const isStart = Boolean(effStart && cell.iso === effStart);
              const isEnd = Boolean(effEnd && cell.iso === effEnd);
              const isSingle = isStart && isEnd;
              const isInRange = Boolean(effStart && effEnd && cell.iso > effStart && cell.iso < effEnd);
              const isToday = cell.iso === TODAY_DATE;
              const isSelectedEdge = isStart || isEnd;

              return (
                <div
                  key={cell.iso}
                  className={`relative h-10 sm:h-9 flex items-center justify-center ${
                    isInRange
                      ? "bg-brand/10"
                      : isStart && !isSingle
                        ? "bg-gradient-to-r from-transparent from-50% to-brand/10 to-50%"
                        : isEnd && !isSingle
                          ? "bg-gradient-to-l from-transparent from-50% to-brand/10 to-50%"
                          : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleDayClick(cell.iso)}
                    onMouseEnter={() => {
                      if (draftStart && !draftEnd) setHoverIso(cell.iso);
                    }}
                    aria-label={fmtDateId(cell.iso)}
                    className={`w-9 h-9 sm:w-8 sm:h-8 rounded-full text-[13px] tabular flex items-center justify-center cursor-pointer transition relative z-10 ${
                      isSelectedEdge
                        ? "bg-brand text-white font-bold shadow-xs"
                        : isInRange
                          ? "text-brand font-semibold hover:bg-brand/15"
                          : cell.inMonth
                            ? "text-slate-800 font-medium hover:bg-slate-100"
                            : "text-slate-300 font-normal hover:bg-slate-100"
                    }`}
                  >
                    {cell.day}
                    {isToday && !isSelectedEdge && (
                      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-brand" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <div className="px-4 py-3 border-t border-slate-100 bg-white flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            const { year, month } = parseIso(TODAY_DATE);
            setDraftStart(toIso(year, month, 1));
            setDraftEnd(TODAY_DATE);
            setViewYear(year);
            setViewMonth(month);
          }}
          className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          Reset
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!draftStart}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-lg bg-brand text-white text-xs font-semibold hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
          >
            Terapkan
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Pilih rentang tanggal kustom"
        className={`w-full h-[var(--field-h)] inline-flex items-center justify-between gap-2 px-3 rounded-md border bg-white text-[13px] cursor-pointer transition min-w-0 ${
          open
            ? "border-brand ring-2 ring-brand/15 text-slate-900"
            : "border-slate-300 hover:border-brand/60 text-slate-800"
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Calendar className="w-4 h-4 text-brand shrink-0" />
          <span className="font-medium tabular truncate">
            {isSameDay
              ? fmtShortDate(startDate)
              : `${fmtShortDate(startDate)} – ${fmtShortDate(endDate)}`}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold tabular">
            {activeDays} hr
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </span>
      </button>

      {open && (
        <>
          {/* Mobile bottom-sheet */}
          <div
            className="sm:hidden fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end justify-center overflow-hidden overscroll-none"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            {panelContent}
          </div>

          {/* Desktop floating popover */}
          <div className="hidden sm:block absolute left-0 top-full mt-2 z-40">
            {panelContent}
          </div>
        </>
      )}
    </div>
  );
}

export function SingleDatePicker({
  value,
  onChange,
  ariaLabel = "Pilih tanggal",
  placeholder = "Pilih Tanggal",
  allowClear = false,
  clearLabel,
  disabled = false,
  align = "left",
  title = "Pilih Tanggal",
  className = "w-full lg:w-48",
  heightClass = "h-[var(--field-h)]",
  borderClass,
}: {
  value: string;
  onChange: (iso: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  allowClear?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  align?: "left" | "right";
  title?: string;
  className?: string;
  heightClass?: string;
  borderClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const initialView = parseIso(value || TODAY_DATE);
  const [viewYear, setViewYear] = useState(initialView.year);
  const [viewMonth, setViewMonth] = useState(initialView.month);
  const [popPos, setPopPos] = useState<{ top: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  useEffect(() => {
    if (open) {
      const v = parseIso(value || TODAY_DATE);
      setViewYear(v.year);
      setViewMonth(v.month);
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const panelW = 320;
      const panelH = 395;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let left = align === "right" ? rect.right - panelW : rect.left;
      left = Math.max(8, Math.min(left, vw - panelW - 8));
      const spaceBelow = vh - rect.bottom;
      const top =
        spaceBelow < panelH && rect.top > spaceBelow
          ? Math.max(8, rect.top - panelH - 8)
          : Math.min(vh - panelH - 8, rect.bottom + 8);
      setPopPos({ top, left });
    };
    updatePosition();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        window.innerWidth >= 640 &&
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, align]);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const panelContent = (
    <div className="bg-white sm:border sm:border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden w-full sm:w-[320px] max-w-full">
      <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
        <div className="w-10 h-1 rounded-full bg-slate-300" />
      </div>
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 sm:hidden">
        <span className="text-sm font-semibold text-slate-900">{title}</span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Tutup kalender"
          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3.5 safe-pb-lg sm:p-4 space-y-3">
        <CalendarMonthHeader
          viewYear={viewYear}
          viewMonth={viewMonth}
          onPrev={handlePrevMonth}
          onNext={handleNextMonth}
          onJump={(y, m) => {
            setViewYear(y);
            setViewMonth(m);
          }}
        />
        <div className="grid grid-cols-7 text-center">
          {WEEKDAYS_ID.map((wd) => (
            <div key={wd} className="text-[11px] font-semibold text-slate-400 py-1">
              {wd}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {cells.map((cell) => {
            const isSelected = Boolean(value) && cell.iso === value;
            const isToday = cell.iso === TODAY_DATE;
            return (
              <div key={cell.iso} className="h-10 sm:h-9 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  aria-label={fmtDateId(cell.iso)}
                  className={`w-9 h-9 sm:w-8 sm:h-8 rounded-full text-[13px] tabular flex items-center justify-center cursor-pointer transition relative ${
                    isSelected
                      ? "bg-brand text-white font-bold shadow-xs"
                      : cell.inMonth
                        ? "text-slate-800 font-medium hover:bg-slate-100"
                        : "text-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {cell.day}
                  {isToday && !isSelected && (
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-brand" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          {allowClear ? (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              {clearLabel || "Kosongkan"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onChange(addDaysIso(TODAY_DATE, -1));
                setOpen(false);
              }}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Kemarin
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onChange(TODAY_DATE);
              setOpen(false);
            }}
            className="px-3 py-1.5 rounded-md bg-brand/10 text-brand text-xs font-semibold hover:bg-brand/15 cursor-pointer"
          >
            Hari Ini
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`${className} ${heightClass} inline-flex items-center justify-between gap-1.5 px-2.5 sm:px-3 rounded-md border text-xs sm:text-[13px] transition min-w-0 ${
          disabled
            ? "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed"
            : open
              ? "bg-white border-brand ring-2 ring-brand/15 text-slate-900 cursor-pointer"
              : `bg-white ${borderClass || "border-slate-300 hover:border-brand/60"} text-slate-800 cursor-pointer`
        }`}
      >
        <span className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0">
          <Calendar className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${disabled ? "text-slate-400" : "text-brand"}`} />
          <span
            className={`tabular truncate ${
              value && !disabled ? "font-medium text-slate-900" : "font-normal text-slate-500"
            }`}
          >
            {value ? fmtShortDate(value) : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open &&
        !disabled &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className="sm:hidden fixed inset-0 z-[90] bg-slate-900/45 backdrop-blur-[2px] flex items-end justify-center overflow-hidden overscroll-none"
              onClick={(e) => {
                if (e.target === e.currentTarget) setOpen(false);
              }}
            >
              {panelContent}
            </div>
            {popPos && (
              <div
                ref={popoverRef}
                style={{ top: popPos.top, left: popPos.left }}
                className="hidden sm:block fixed z-[90]"
              >
                {panelContent}
              </div>
            )}
          </>,
          document.body
        )}
    </div>
  );
}

export function MonthPicker({
  value,
  onChange,
  ariaLabel = "Pilih bulan dan tahun",
  placeholder = "Pilih Bulan",
  align = "left",
  title = "Pilih Periode Bulan",
  className = "w-full",
  heightClass = "h-9",
}: {
  value: string; // YYYY-MM
  onChange: (ym: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  align?: "left" | "right";
  title?: string;
  className?: string;
  heightClass?: string;
}) {
  const parseYm = (ym: string) => {
    const parts = (ym || TODAY_DATE.slice(0, 7)).split("-");
    const y = Number(parts[0]) || parseIso(TODAY_DATE).year;
    const m = (Number(parts[1]) || 1) - 1;
    return { year: y, month: Math.max(0, Math.min(11, m)) };
  };

  const selected = parseYm(value);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(selected.year);
  const [popPos, setPopPos] = useState<{ top: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setViewYear(parseYm(value).year);
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const panelW = 296;
      const panelH = 260;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let left = align === "right" ? rect.right - panelW : rect.left;
      left = Math.max(8, Math.min(left, vw - panelW - 8));
      const spaceBelow = vh - rect.bottom;
      const top =
        spaceBelow < panelH && rect.top > spaceBelow
          ? Math.max(8, rect.top - panelH - 8)
          : Math.min(vh - panelH - 8, rect.bottom + 8);
      setPopPos({ top, left });
    };
    updatePosition();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        window.innerWidth >= 640 &&
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, align]);

  const currentYm = parseYm(TODAY_DATE.slice(0, 7));

  const panelContent = (
    <div className="bg-white sm:border sm:border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden w-full sm:w-[296px] max-w-full">
      <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
        <div className="w-10 h-1 rounded-full bg-slate-300" />
      </div>
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 sm:hidden">
        <span className="text-sm font-semibold text-slate-900">{title}</span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Tutup pemilih bulan"
          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3.5 sm:p-4 safe-pb-lg sm:pb-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setViewYear((y) => y - 1)}
            aria-label="Tahun sebelumnya"
            className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer transition shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold tabular text-slate-900">{viewYear}</span>
          <button
            type="button"
            onClick={() => setViewYear((y) => y + 1)}
            aria-label="Tahun berikutnya"
            className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer transition shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {MONTHS_SHORT_ID.map((mLabel, idx) => {
            const isSelected = Boolean(value) && viewYear === selected.year && idx === selected.month;
            const isCurrent = viewYear === currentYm.year && idx === currentYm.month;
            return (
              <button
                key={mLabel}
                type="button"
                onClick={() => {
                  const ym = `${viewYear}-${String(idx + 1).padStart(2, "0")}`;
                  onChange(ym);
                  setOpen(false);
                }}
                className={`py-2.5 sm:py-2 rounded-lg text-xs cursor-pointer transition relative ${
                  isSelected
                    ? "bg-brand text-white font-bold shadow-xs"
                    : "bg-slate-50 border border-slate-200/80 text-slate-700 font-medium hover:bg-brand/5 hover:border-brand/40 hover:text-brand"
                }`}
              >
                {mLabel}
                {isCurrent && !isSelected && (
                  <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-brand" />
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            {value ? `${MONTHS_ID[selected.month]} ${selected.year}` : placeholder}
          </span>
          <button
            type="button"
            onClick={() => {
              onChange(TODAY_DATE.slice(0, 7));
              setOpen(false);
            }}
            className="px-3 py-1.5 rounded-md bg-brand/10 text-brand text-xs font-semibold hover:bg-brand/15 cursor-pointer"
          >
            Bulan Ini
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`${className} ${heightClass} inline-flex items-center justify-between gap-1.5 px-2.5 sm:px-3 rounded-md border bg-white text-xs sm:text-[13px] cursor-pointer transition min-w-0 ${
          open
            ? "border-brand ring-2 ring-brand/15 text-slate-900"
            : "border-slate-300 hover:border-brand/60 text-slate-800"
        }`}
      >
        <span className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0">
          <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand shrink-0" />
          <span
            className={`tabular truncate ${
              value ? "font-medium text-slate-900" : "font-normal text-slate-500"
            }`}
          >
            {value ? `${MONTHS_ID[selected.month]} ${selected.year}` : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className="sm:hidden fixed inset-0 z-[70] bg-slate-900/45 backdrop-blur-[2px] flex items-end justify-center overflow-hidden overscroll-none"
              onClick={(e) => {
                if (e.target === e.currentTarget) setOpen(false);
              }}
            >
              {panelContent}
            </div>
            {popPos && (
              <div
                ref={popoverRef}
                style={{ top: popPos.top, left: popPos.left }}
                className="hidden sm:block fixed z-[70]"
              >
                {panelContent}
              </div>
            )}
          </>,
          document.body
        )}
    </div>
  );
}

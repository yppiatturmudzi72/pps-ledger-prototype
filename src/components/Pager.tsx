"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import Select from "./Select";

export const PAGE_SIZES = [5, 10, 25, 50, 100];

/** Pagination sisi-klien: kembali ke halaman 1 saat jumlah data berubah. */
export function usePaged<T>(items: T[], initialSize = 10) {
  const [size, setSize] = useState(initialSize);
  const [page, setPage] = useState(1);
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  useEffect(() => setPage(1), [total, size]);
  const cur = Math.min(page, pages);
  const start = (cur - 1) * size;
  return {
    rows: items.slice(start, start + size),
    pager: { page: cur, pages, size, total, start, setPage, setSize },
  };
}

type PagerProps = ReturnType<typeof usePaged<unknown>>["pager"];

export default function Pager({ p, compact = false }: { p: PagerProps; compact?: boolean }) {
  if (p.total === 0) return null;
  const from = p.start + 1;
  const to = Math.min(p.total, p.start + p.size);
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= p.pages; i++) {
    if (i === 1 || i === p.pages || Math.abs(i - p.page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  const btn = compact
    ? "min-w-[30px] h-[30px] px-1.5 rounded border border-slate-300 bg-white inline-flex items-center justify-center text-xs font-medium tabular cursor-pointer hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
    : "min-w-[var(--pager-btn)] h-[var(--pager-btn)] px-2 rounded-md border border-slate-300 bg-white inline-flex items-center justify-center text-[13px] font-medium tabular cursor-pointer hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed";
  const ico = compact ? "w-3.5 h-3.5" : "w-4 h-4";
  return (
    <div className={`${compact ? "compact-controls text-xs gap-2" : "text-[13px] gap-2.5"} flex flex-col sm:flex-row sm:items-center sm:justify-between text-slate-600 py-0.5`}>
      <div className="flex items-center gap-2">
        <span>Tampilkan</span>
        <Select
          value={String(p.size)}
          onChange={(e) => p.setSize(Number(e.target.value))}
          className={`${compact ? "w-[68px]" : "w-20"} rounded-md border border-slate-300`}
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
        <span className="text-slate-500 tabular ml-0.5">
          {from}–{to} dari {p.total}
        </span>
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        <button type="button" className={btn} disabled={p.page === 1} onClick={() => p.setPage(1)} aria-label="Halaman pertama">
          <ChevronsLeft className={ico} />
        </button>
        <button type="button" className={btn} disabled={p.page === 1} onClick={() => p.setPage(p.page - 1)} aria-label="Sebelumnya">
          <ChevronLeft className={ico} />
        </button>
        {nums.map((n, i) =>
          n === "…" ? (
            <span key={"e" + i} className="px-1 text-slate-500">
              …
            </span>
          ) : (
            <button
              type="button"
              key={n}
              onClick={() => p.setPage(n)}
              className={`${btn} ${n === p.page ? "!bg-brand !text-white !border-brand" : ""}`}
            >
              {n}
            </button>
          )
        )}
        <button type="button" className={btn} disabled={p.page === p.pages} onClick={() => p.setPage(p.page + 1)} aria-label="Berikutnya">
          <ChevronRight className={ico} />
        </button>
        <button type="button" className={btn} disabled={p.page === p.pages} onClick={() => p.setPage(p.pages)} aria-label="Halaman terakhir">
          <ChevronsRight className={ico} />
        </button>
      </div>
    </div>
  );
}

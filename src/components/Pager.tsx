"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import Select from "./Select";

export const PAGE_SIZES = [10, 25, 50, 100];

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

export default function Pager({ p }: { p: PagerProps }) {
  if (p.total === 0) return null;
  const from = p.start + 1;
  const to = Math.min(p.total, p.start + p.size);
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= p.pages; i++) {
    if (i === 1 || i === p.pages || Math.abs(i - p.page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  const btn = "min-w-[var(--pager-btn)] h-[var(--pager-btn)] px-2 rounded-md border border-slate-300 bg-white inline-flex items-center justify-center font-medium tabular cursor-pointer hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed";
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs text-slate-600 py-1">
      <div className="flex items-center gap-2">
        <span>Tampilkan</span>
        <Select value={String(p.size)} onChange={(e) => p.setSize(Number(e.target.value))} className="w-20 rounded-md border border-slate-300">
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
        <span>baris</span>
        <span className="text-slate-500 tabular ml-1">{from}–{to} dari {p.total}</span>
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        <button className={btn} disabled={p.page === 1} onClick={() => p.setPage(1)} aria-label="Halaman pertama"><ChevronsLeft className="w-4 h-4" /></button>
        <button className={btn} disabled={p.page === 1} onClick={() => p.setPage(p.page - 1)} aria-label="Sebelumnya"><ChevronLeft className="w-4 h-4" /></button>
        {nums.map((n, i) =>
          n === "…" ? (
            <span key={"e" + i} className="px-1 text-slate-400">…</span>
          ) : (
            <button key={n} onClick={() => p.setPage(n)} className={`${btn} ${n === p.page ? "!bg-brand !text-white !border-brand" : ""}`}>{n}</button>
          )
        )}
        <button className={btn} disabled={p.page === p.pages} onClick={() => p.setPage(p.page + 1)} aria-label="Berikutnya"><ChevronRight className="w-4 h-4" /></button>
        <button className={btn} disabled={p.page === p.pages} onClick={() => p.setPage(p.pages)} aria-label="Halaman terakhir"><ChevronsRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
}

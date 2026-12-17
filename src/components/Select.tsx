"use client";

import { Children, isValidElement, ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

type Opt = { value: string; label: string; disabled?: boolean };

function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

function collect(children: ReactNode, out: Opt[] = []): Opt[] {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const p = c.props as { value?: string | number; children?: ReactNode; disabled?: boolean };
    if (c.type === "option") {
      const label = textOf(p.children);
      out.push({ value: p.value !== undefined ? String(p.value) : label, label, disabled: p.disabled });
    } else if (p.children) collect(p.children, out);
  });
  return out;
}

/**
 * Dropdown kustom: kotak pemicu memakai class yang sama dengan field input
 * (border, sudut, padding), sehingga bentuknya identik. Daftar pilihan mengikuti sudut yang sama.
 * API mirip <select>: value / defaultValue / onChange(e.target.value) / name / disabled.
 */
export default function Select({
  value,
  defaultValue,
  onChange,
  name,
  disabled,
  className = "",
  children,
}: {
  value?: string;
  defaultValue?: string;
  onChange?: (e: { target: { value: string } }) => void;
  name?: string;
  disabled?: boolean;
  className?: string;
  required?: boolean;
  children?: ReactNode;
}) {
  const options = useMemo(() => collect(children), [children]);
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value ?? "");
  const cur = value !== undefined ? value : inner;
  const selected = options.find((o) => o.value === cur) ?? options[0];
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const place = () => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const room = window.innerHeight - r.bottom;
    setRect({ left: r.left, top: room < 240 && r.top > room ? r.top : r.bottom, width: r.width, up: room < 240 && r.top > room });
  };

  useLayoutEffect(() => {
    if (open) place();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (list.current?.contains(e.target as Node) || box.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (list.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  const pick = (o: Opt) => {
    if (o.disabled) return;
    if (value === undefined) setInner(o.value);
    onChange?.({ target: { value: o.value } });
    setOpen(false);
  };

  const openList = () => {
    if (disabled) return;
    setHi(Math.max(0, options.findIndex((o) => o.value === cur)));
    setOpen(true);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openList();
    } else if (open) {
      if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(options.length - 1, h + 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
      else if (e.key === "Enter") { e.preventDefault(); pick(options[hi]); }
      else if (e.key === "Escape") setOpen(false);
    }
  };

  return (
    <div
      ref={box}
      className={`relative bg-white ${disabled ? "opacity-60 cursor-not-allowed bg-slate-100" : "cursor-pointer"} ${className} !py-0 !px-0 ${open ? "!border-brand shadow-[0_0_0_3px_rgb(15_45_82/0.12)]" : ""}`}
    >
      {name && <input type="hidden" name={name} value={cur} />}
      <button
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="w-full min-h-[2.25rem] flex items-center justify-between gap-2 px-2.5 py-2 text-left bg-transparent border-0 outline-none cursor-[inherit]"
      >
        <span className="truncate">{selected?.label ?? ""}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && rect &&
        createPortal(
          <div
            ref={list}
            role="listbox"
            style={{
              position: "fixed",
              left: rect.left,
              width: Math.max(rect.width, 150),
              ...(rect.up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.top + 4 }),
            }}
            className="z-[80] max-h-60 overflow-y-auto bg-white border border-slate-300 rounded-md shadow-lg py-1 text-xs"
          >
            {options.map((o, i) => (
              <div
                key={o.value + i}
                role="option"
                aria-selected={o.value === cur}
                onMouseEnter={() => setHi(i)}
                onClick={() => pick(o)}
                className={`px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer ${
                  o.disabled ? "text-slate-400 cursor-not-allowed" : ""
                } ${i === hi ? "bg-slate-100" : ""} ${o.value === cur ? "font-semibold text-brand" : "text-slate-800"}`}
              >
                <span className="truncate">{o.label}</span>
                {o.value === cur && <Check className="w-3.5 h-3.5 shrink-0" />}
              </div>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}

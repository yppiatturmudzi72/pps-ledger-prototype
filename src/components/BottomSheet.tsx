"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  sideWidthClass?: string;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = "max-w-2xl",
  sideWidthClass = "max-w-lg",
}: BottomSheetProps) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragDeltaY, setDragDeltaY] = useState(0); // negative = dragged up, positive = dragged down

  const dragStartYRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  // Detect PC/Laptop (>= 1024px) for right side-drawer vs mobile/tablet bottom-sheet
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Sync mount/unmount with smooth enter & exit transitions
  useEffect(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) {
      setMounted(true);
      setExpanded(false);
      setDragDeltaY(0);
      setDragging(false);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    } else if (mounted) {
      setVisible(false);
      closeTimerRef.current = window.setTimeout(() => {
        setMounted(false);
        setExpanded(false);
        setDragDeltaY(0);
      }, 280);
    }
  }, [open, mounted]);

  const requestClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, requestClose]);

  if (!mounted) return null;

  // PC / Laptop: Slide-over Side Drawer from the right
  if (isDesktop) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        className={`fixed inset-0 z-50 flex items-stretch justify-end transition-colors duration-300 ${
          visible ? "bg-slate-900/45 backdrop-blur-[1.5px]" : "bg-slate-900/0 pointer-events-none"
        }`}
        onClick={(e) => {
          if (e.target === e.currentTarget) requestClose();
        }}
      >
        <div
          style={{
            transform: visible ? "translateX(0)" : "translateX(100%)",
          }}
          className={`w-full ${sideWidthClass} h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col transition-transform duration-300 ease-out`}
        >
          {/* Drawer Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
                {title}
              </h3>
              {subtitle && (
                <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Tutup panel"
              className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-5 py-5 min-h-0">{children}</div>

          {/* Sticky Footer */}
          {footer && (
            <div className="px-5 py-4 border-t border-slate-200 bg-white shrink-0">
              {footer}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Mobile / Tablet: Draggable Bottom Sheet
  const baseVh = expanded ? 90 : 60;
  const vhPx = typeof window !== "undefined" ? window.innerHeight : 800;

  let liveHeightStyle: string = `${baseVh}dvh`;
  let liveTranslateY = 0;

  if (dragging) {
    if (dragDeltaY < 0) {
      const extraVh = (Math.abs(dragDeltaY) / vhPx) * 100;
      liveHeightStyle = `${Math.min(94, baseVh + extraVh)}dvh`;
    } else if (dragDeltaY > 0) {
      if (expanded) {
        const reducedVh = (dragDeltaY / vhPx) * 100;
        const targetVh = baseVh - reducedVh;
        if (targetVh >= 56) {
          liveHeightStyle = `${targetVh}dvh`;
        } else {
          liveHeightStyle = "56dvh";
          liveTranslateY = ((56 - targetVh) / 100) * vhPx;
        }
      } else {
        liveTranslateY = dragDeltaY;
      }
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    dragStartYRef.current = e.clientY;
    dragMovedRef.current = false;
    setDragging(true);
    setDragDeltaY(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture not supported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    if (Math.abs(delta) > 4) dragMovedRef.current = true;
    setDragDeltaY(delta);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    dragStartYRef.current = null;
    setDragging(false);
    setDragDeltaY(0);

    if (!dragMovedRef.current) {
      setExpanded((prev) => !prev);
      return;
    }

    if (delta < -48) {
      setExpanded(true);
    } else if (delta > 110 && !expanded) {
      requestClose();
    } else if (expanded && delta > 220) {
      requestClose();
    } else if (expanded && delta > 55) {
      setExpanded(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-end justify-center transition-colors duration-300 ${
        visible ? "bg-slate-900/45 backdrop-blur-[1.5px]" : "bg-slate-900/0 pointer-events-none"
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        style={{
          height: liveHeightStyle,
          transform: visible ? `translateY(${liveTranslateY}px)` : "translateY(100%)",
        }}
        className={`w-full ${maxWidthClass} bg-white rounded-t-2xl border-t border-x border-slate-200 shadow-2xl flex flex-col max-h-[94dvh] min-h-[340px] ${
          dragging ? "transition-none" : "transition-[transform,height] duration-300 ease-out"
        }`}
      >
        {/* Draggable Top Region (Handle + Header) */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{ touchAction: "none" }}
          className="cursor-grab active:cursor-grabbing select-none shrink-0"
        >
          {/* Drag Handle Pill */}
          <div
            title={expanded ? "Tarik ke bawah untuk memperkecil" : "Tarik ke atas untuk memperluas"}
            className="pt-3 pb-2 px-4 flex flex-col items-center justify-center gap-1"
          >
            <div className="w-12 h-1.5 rounded-full bg-slate-300 hover:bg-slate-400 transition" />
          </div>

          {/* Sheet Header */}
          <div className="px-5 pb-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-semibold text-[15px] text-slate-900 flex items-center gap-2">
                {title}
              </h3>
              {subtitle && (
                <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? "Perkecil tampilan" : "Tarik penuh ke atas"}
                title={expanded ? "Perkecil" : "Perluas ke atas"}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
              >
                {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Tutup panel"
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 min-h-0">{children}</div>

        {/* Optional Sticky Footer */}
        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-white shrink-0 safe-pb">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

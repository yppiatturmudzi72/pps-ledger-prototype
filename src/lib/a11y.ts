"use client";

import { useEffect } from "react";

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const DIALOG_SEL = '.fixed.inset-0[class*="z-50"]';

let uid = 0;

/** Hubungkan <label> ke kolom di sebelahnya (htmlFor / aria-labelledby) agar terbaca pembaca layar. */
function linkLabels(root: ParentNode) {
  root.querySelectorAll<HTMLLabelElement>("label:not([for])").forEach((label) => {
    if (label.querySelector("input,textarea,select")) return;
    if (!label.id) label.id = `lbl-${++uid}`;
    const scope = label.parentElement;
    let target: Element | null = null;
    let el: Element | null = label.nextElementSibling;
    while (el && !target) {
      target = el.matches("input,textarea") ? el : el.querySelector('input:not([type="hidden"]),textarea,button[aria-haspopup]');
      el = target ? null : el.nextElementSibling;
      if (!el) break;
    }
    if (!target && scope) target = scope.querySelector('input:not([type="hidden"]),textarea,button[aria-haspopup]');
    if (!target) return;
    if (target.matches("button")) {
      if (!target.getAttribute("aria-labelledby")) target.setAttribute("aria-labelledby", label.id);
    } else {
      if (!target.id) target.id = `fld-${++uid}`;
      label.htmlFor = target.id;
    }
  });
}

/** Dialog: role+aria-modal, fokus masuk saat dibuka, Tab terkunci di dalam, fokus kembali ke pemicu saat ditutup. */
export function useA11yEnhancements() {
  useEffect(() => {
    const openers = new Map<Element, Element | null>();

    const scan = () => {
      linkLabels(document);
      document.querySelectorAll(DIALOG_SEL).forEach((d) => {
        if (openers.has(d)) return;
        openers.set(d, document.activeElement);
        d.setAttribute("role", "dialog");
        d.setAttribute("aria-modal", "true");
        const first = d.querySelector<HTMLElement>('input:not([type="hidden"]):not([disabled]),textarea,select,button[aria-haspopup]');
        const fine = window.matchMedia("(pointer: fine)").matches;
        // Di HP jangan langsung memunculkan keyboard: fokus ke tombol pertama (Tutup), bukan kolom isian.
        const target = fine ? first ?? d.querySelector<HTMLElement>(FOCUSABLE) : d.querySelector<HTMLElement>(FOCUSABLE);
        setTimeout(() => target?.focus({ preventScroll: true }), 30);
      });
      openers.forEach((opener, d) => {
        if (!d.isConnected) {
          openers.delete(d);
          if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
        }
      });
    };

    const obs = new MutationObserver(scan);
    obs.observe(document.body, { childList: true, subtree: true });
    scan();

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const dialogs = document.querySelectorAll(DIALOG_SEL);
      const top = dialogs[dialogs.length - 1];
      if (!top) return;
      const items = Array.from(top.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!top.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      obs.disconnect();
      document.removeEventListener("keydown", onKey);
    };
  }, []);
}

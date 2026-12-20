"use client";

import Lenis from "lenis";
import { useEffect } from "react";

// One smooth-scroll instance for the whole page, so the calendar can glide to a month.
let lenis: Lenis | null = null;

/** Height of the sticky site header, read from the CSS variable it sets. */
function headerOffset() {
  const header = document.querySelector("header.site-header");
  return header ? header.getBoundingClientRect().height : 0;
}

/** Scroll so the section starts just under the sticky header. */
export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - headerOffset() - (document.querySelector(".month-bar")?.getBoundingClientRect().height ?? 0);
  if (lenis) lenis.scrollTo(top, { duration: 1.2 });
  else window.scrollTo({ top, behavior: "smooth" });
}

/**
 * Smooth, slightly weighted wheel scrolling (Lenis). Native scrolling is kept
 * on touch screens and for anyone who asks the system for reduced motion.
 */
export function SmoothScroll() {
  // Keep --header-h equal to the header's real height (it changes with the
  // notice, the two-row phone layout and the language), so anything pinned
  // under the header sits exactly against it.
  useEffect(() => {
    const header = document.querySelector("header.site-header");
    if (!header) return;
    const set = () => document.documentElement.style.setProperty("--header-h", `${header.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false });
    let frame = 0;
    const raf = (time: number) => {
      lenis?.raf(time);
      frame = requestAnimationFrame(raf);
    };
    frame = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(frame);
      lenis?.destroy();
      lenis = null;
    };
  }, []);
  return null;
}

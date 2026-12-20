"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** A sideways-scrolling row with previous/next buttons. It scrolls natively,
    so touch, trackpads and the keyboard all work without the buttons. */
export function SeasonRail({ title, action, prev, next, children }: {
  title: React.ReactNode;
  action?: React.ReactNode;
  prev: string;
  next: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setEdge({
      start: el.scrollLeft < 8,
      end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8,
    });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, []);

  const move = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: calm ? "auto" : "smooth" });
  };
  const button = "grid size-12 place-items-center rounded-lg bg-ink text-white transition hover:bg-brand disabled:bg-ink/10 disabled:text-ink/40";

  return (
    <>
      <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-6 gap-y-4 px-4 sm:px-6">
        {title}
        <div className="flex items-center gap-5">
          {action}
          <div className="hidden gap-2 sm:flex">
            <button type="button" className={button} aria-label={prev} disabled={edge.start} onClick={() => move(-1)}><ArrowLeft className="size-5" aria-hidden /></button>
            <button type="button" className={button} aria-label={next} disabled={edge.end} onClick={() => move(1)}><ArrowRight className="size-5" aria-hidden /></button>
          </div>
        </div>
      </div>
      <ul ref={ref} className="season-rail no-scrollbar">{children}</ul>
    </>
  );
}

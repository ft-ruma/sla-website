"use client";

import { Clock } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";

export type EventTab = {
  code: string; label: string; mark: string | null;
  /** Past results as heights, better upwards, for the small line. */
  spark: number[];
  /** Set when a mark in this event waits for a decision. */
  waiting?: string;
  panel: ReactNode;
};

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), span = Math.max(...values) - lo || 1;
  const at = (v: number, i: number) => `${(2 + (i / (values.length - 1)) * 56).toFixed(1)},${(20 - ((v - lo) / span) * 16).toFixed(1)}`;
  const [endX, endY] = at(values[values.length - 1], values.length - 1).split(",");
  return (
    <svg viewBox="0 0 64 24" className="ev-tab-spark" aria-hidden>
      <polyline points={values.map(at).join(" ")} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={endX} cy={endY} r={3.5} fill="currentColor" />
    </svg>
  );
}

/** One event at a time: pick it on top, see it below. Arrow keys move between events. */
export function EventTabs({ label, items }: { label: string; items: EventTab[] }) {
  const [current, setCurrent] = useState(0);
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const shown = Math.min(current, items.length - 1);

  const onKey = (e: React.KeyboardEvent) => {
    const to = { ArrowRight: shown + 1, ArrowDown: shown + 1, ArrowLeft: shown - 1, ArrowUp: shown - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = (to + items.length) % items.length;
    setCurrent(next);
    list.current?.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
  };

  return (
    <div className="flex flex-col gap-5">
      {items.length > 1 && (
        <div ref={list} role="tablist" aria-label={label} className="ev-tabs" onKeyDown={onKey}>
          {items.map((x, i) => (
            <button key={x.code} type="button" role="tab" id={`${id}t${i}`} aria-controls={`${id}p${i}`} aria-selected={i === shown}
              tabIndex={i === shown ? 0 : -1} className="ev-tab" onClick={() => setCurrent(i)}>
              <span className="ev-tab-name">{x.label}
                {x.waiting && <Clock className="size-3.5 text-amber-500" role="img" aria-label={x.waiting} />}
              </span>
              <span className="flex items-end justify-between gap-2">
                <span className="ev-tab-mark">{x.mark ?? "—"}</span>
                <Spark values={x.spark} />
              </span>
            </button>
          ))}
        </div>
      )}
      {items.map((x, i) => (
        <div key={x.code} role={items.length > 1 ? "tabpanel" : undefined} id={`${id}p${i}`}
          aria-labelledby={items.length > 1 ? `${id}t${i}` : undefined} hidden={i !== shown}>
          {x.panel}
        </div>
      ))}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

const UNITS = ["day", "hour", "minute", "second"] as const;

/** A stopwatch running down to the next meet. The server sends the days; the
    clock starts ticking once the page is live. Unit names come from the language. */
export function RaceClock({ start, days, lang }: { start: string; days: number; lang: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const target = new Date(`${start}T00:00:00+05:30`).getTime();
    const tick = () => setLeft(Math.max(0, target - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [start]);

  const s = left === null ? null : Math.floor(left / 1000);
  const values = s === null ? [days, null, null, null] : [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  const unit = (u: string, n: number) =>
    new Intl.NumberFormat(lang, { style: "unit", unit: u, unitDisplay: "long" }).formatToParts(n).find((p) => p.type === "unit")?.value ?? u;

  return (
    <div role="timer" aria-live="off" className="race-clock">
      {UNITS.map((u, i) => (
        <span key={u} className="flex flex-col items-center gap-1">
          <span className="num block text-4xl text-gold sm:text-5xl lg:text-6xl" suppressHydrationWarning>
            {values[i] === null ? "--" : String(values[i]).padStart(2, "0")}
          </span>
          <span className="text-xs font-semibold text-white/75" suppressHydrationWarning>{unit(u, values[i] ?? 2)}</span>
        </span>
      ))}
    </div>
  );
}

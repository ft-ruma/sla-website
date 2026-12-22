import type { Dict } from "@/lib/dict/en";
import { fill, type Lang } from "@/lib/i18n";
import { eventSeries, improvement, lowerIsBetter, type EventSeries, type Result } from "@/lib/marks";
import type { Dashboard } from "@/lib/member-dashboard";
import { eventLabel, withSpec } from "./mark-text";

/** 112.3 seconds → "1:52.3"; everything else as a plain number. */
function tick(code: string, v: number, range: number) {
  const digits = range < 0.8 ? 2 : range < 8 ? 1 : 0;
  if (!lowerIsBetter(code) || v < 60) return v.toFixed(digits);
  const rounded = Number(v.toFixed(digits));
  const h = Math.floor(rounded / 3600), m = Math.floor((rounded % 3600) / 60), s = (rounded % 60).toFixed(digits).padStart(digits ? digits + 3 : 2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** The results in order, evenly spaced, with "better" always upwards. `compact` is a narrower drawing for narrow cards. */
function ProgressChart({ code, points, label, compact = false }: { code: string; points: Result[]; label: string; compact?: boolean }) {
  const W = compact ? 222 : 440, H = compact ? 170 : 200, L = compact ? 40 : 48, R = compact ? 4 : 8, T = 28, B = 28;
  // keeps the first and last labels clear of the axis and the edge
  const inset = 20;
  const lower = lowerIsBetter(code);
  const values = points.map((p) => p.value);
  let min = Math.min(...values), max = Math.max(...values);
  const pad = (max - min || Math.abs(max) * 0.05 || 1) * 0.25;
  min = Math.max(0, min - pad); max += pad;
  const x = (i: number) => L + inset + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (W - L - R - 2 * inset);
  const y = (v: number) => T + ((lower ? v - min : max - v) / (max - min)) * (H - T - B);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  // long careers: write every 2nd, 3rd… point so the labels never touch, always including the latest
  const every = Math.ceil(points.length / (compact ? 3 : 7));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      {[0, 1, 2, 3].map((k) => {
        const v = min + (k / 3) * (max - min);
        return (
          <g key={k}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#e7eaf3" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="#6b7080">{tick(code, v, max - min)}</text>
          </g>
        );
      })}
      {points.length > 1 && <>
        <path d={`${line} L${x(points.length - 1)},${H - B} L${x(0)},${H - B} Z`} fill="var(--color-brand)" fillOpacity={0.08} className="draw-fade" />
        <path d={line} pathLength={1} className="draw-line" fill="none" stroke="var(--color-brand)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      </>}
      {points.map((p, i) => (
        <g key={p.key} style={{ "--i": i / Math.max(1, points.length - 1) } as React.CSSProperties}>
          <circle className="draw-dot" cx={x(i)} cy={y(p.value)} r={p.pb ? 6.5 : 4.5} fill={p.pb ? "var(--color-gold)" : "var(--color-brand)"}
            stroke={p.pb ? "var(--color-brand)" : "#fff"} strokeWidth={2}>
            <title>{[p.mark, p.year || null, p.competition].filter(Boolean).join(" · ")}</title>
          </circle>
          {(points.length - 1 - i) % every === 0 && <>
            <text x={x(i)} y={y(p.value) - 12} textAnchor="middle" className="draw-fade" fontSize={12} fontWeight={700} fill="#1f2937">{p.mark}</text>
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="#6b7080">{p.year || "—"}</text>
          </>}
        </g>
      ))}
    </svg>
  );
}

function ProgressCard({ lang, t, s, list }: { lang: Lang; t: Dict; s: EventSeries; list: boolean }) {
  const name = withSpec(eventLabel(lang, s.code), s.spec);
  const change = improvement(s.code, s.points, { dashImproved: t.progBetter, dashNotImproved: t.progWorse });
  const chart = { code: s.code, points: s.points, label: `${name}: ${s.points.map((p) => `${p.year || "—"} ${p.mark}`).join(", ")}` };
  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-line p-4" data-testid="event-progress">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 className="font-bold">{name}</h4>
        {s.points.length > 1 && <span className="text-xs text-muted">{fill(t.progCount, { count: String(s.points.length) })}</span>}
      </div>
      <p className={`mt-0.5 text-xs font-semibold ${!change ? "text-muted" : change.better ? "text-emerald-700" : "text-clay"}`}>
        {change ? `${change.better ? "↑" : "↓"} ${change.text}` : t.progOne}
      </p>
      <div className="@container mt-2">
        <div className="@sm:hidden"><ProgressChart {...chart} compact /></div>
        <div className="hidden @sm:block"><ProgressChart {...chart} /></div>
      </div>
      {list && (
        <ol className="mt-3 flex flex-col divide-y divide-line border-t border-line text-sm">
          {[...s.points].reverse().slice(0, 6).map((p) => (
            <li key={p.key} className="flex items-center gap-3 py-2">
              <span className="w-10 shrink-0 text-muted tabular-nums">{p.year || "—"}</span>
              <span className="min-w-0 flex-1 text-muted [overflow-wrap:anywhere]">{p.competition ?? (p.status === "registered" ? t.progRegistered : "—")}</span>
              {p.pb && <span role="img" aria-label={t.dashPb} title={t.dashPb} className="size-3 shrink-0 rounded-full border-2 border-brand bg-gold" />}
              <strong className="shrink-0 font-mono tabular-nums">{p.mark}</strong>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

/** One chart per event; throws and hurdles one per weight or height. `list` writes the past results under each chart. */
export function EventCharts({ lang, t, series, list = false }: { lang: Lang; t: Dict; series: EventSeries[]; list?: boolean }) {
  return (
    <div className={`grid items-start gap-4 ${series.length > 1 ? "md:max-lg:grid-cols-2 2xl:grid-cols-2" : ""}`}>
      {series.map((s) => <ProgressCard key={`${s.code}${s.spec ?? ""}`} lang={lang} t={t} s={s} list={list} />)}
    </div>
  );
}

/** Every event the member has something in, with what its tab shows. */
export function eventItems(lang: Lang, t: Dict, d: Dashboard) {
  const all = eventSeries(d.events, d.marks);
  const waiting = d.marks.filter((m) => m.status === "pending");
  const codes = [...new Set([
    ...[...d.events].sort((a, b) => a.priority - b.priority).map((e) => e.code), ...all.map((s) => s.code), ...waiting.map((m) => m.event),
  ])];
  return codes.map((code) => {
    const event = d.events.find((e) => e.code === code);
    const series = all.filter((s) => s.code === code);
    const main = series[0]?.points ?? [];
    return {
      code, event, series, label: eventLabel(lang, code),
      mark: event?.pb ?? main[main.length - 1]?.mark ?? null,
      spark: main.map((p) => (lowerIsBetter(code) ? -p.value : p.value)),
      waiting: waiting.some((m) => m.event === code) ? t.dashStatusWaiting : undefined,
    };
  });
}

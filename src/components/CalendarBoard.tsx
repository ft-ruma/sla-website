"use client";

import { ArrowRight, CalendarPlus, MapPin } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { scrollToSection } from "./ScrollFx";

export type CalendarItem = {
  id: string;
  href: string;
  name: string;
  start: string;
  end: string;
  /** In Sri Lanka, or overseas. This sets the colour everywhere on the page. */
  where: "home" | "away";
  days: string;
  weekdays: string;
  dates: string;
  place: string;
  category: string;
  categoryLabel: string;
  live: boolean;
  /** "in 7 weeks", in the page's language. */
  when?: string;
  entries?: { open: boolean; text: string };
};
/** "2027-01" and its names; every month of the season, with or without a meet. */
export type CalendarMonth = { key: string; short: string; long: string; narrow: string };
type Labels = {
  upcoming: string; past: string; all: string; live: string; filter: string; months: string;
  home: string; away: string; today: string; add: string; weekdays: string[];
};

const chip = "inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-4 text-sm font-bold transition";
const FILL = { home: "bg-brand text-white", away: "bg-gold text-ink" } as const;
const DAY = 86_400_000;
const at = (iso: string) => Date.parse(iso) / DAY;
const daysIn = (month: string) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
const iso = (month: string, day: number) => `${month}-${String(day).padStart(2, "0")}`;

/** Saves one competition as a calendar file that phones and computers can open. */
function addToCalendar(c: CalendarItem) {
  const text = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const date = (n: number) => new Date(n * DAY).toISOString().slice(0, 10).replaceAll("-", "");
  const url = new URL(c.href, location.origin).href;
  const file = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sri Lanka Athletics//Calendar//EN", "BEGIN:VEVENT",
    `UID:${c.id}@${location.hostname}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
    // all-day events end on the day after the last day
    `DTSTART;VALUE=DATE:${date(at(c.start))}`, `DTEND;VALUE=DATE:${date(at(c.end) + 1)}`,
    `SUMMARY:${text(c.name)}`, `LOCATION:${text(c.place)}`, `URL:${url}`, "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  const link = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([file], { type: "text/calendar" })), download: `${c.id}.ics`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** The whole season on one track: a lane for meets in Sri Lanka and a lane for
    meets overseas, each block at its real date and as long as the meet lasts. */
function SeasonTrack({ items, months, today, labels }: { items: CalendarItem[]; months: CalendarMonth[]; today: string; labels: Labels }) {
  const first = at(`${months[0].key}-01`), last = months[months.length - 1].key;
  const total = at(iso(last, daysIn(last))) + 1 - first;
  const pct = (n: number) => `${(n / total) * 100}%`;
  const now = at(today) - first;

  const lane = (where: "home" | "away") => {
    const ends: number[] = []; // where each row is free again, so close dates never overlap
    const blocks = items.filter((c) => c.where === where).sort((a, b) => a.start.localeCompare(b.start)).map((c) => {
      const from = at(c.start) - first, length = Math.max(at(c.end) - at(c.start) + 1, 4);
      let row = ends.findIndex((e) => e <= from);
      if (row < 0) row = ends.length;
      ends[row] = from + length + 1;
      return { c, from, length, row };
    });
    return { where, blocks, rows: ends.length };
  };

  return (
    <div className="season-track" aria-hidden>
      <div className="relative h-8">
        {months.map((m) => (
          <button key={m.key} type="button" tabIndex={-1} onClick={() => scrollToSection(`m-${m.key}`)}
            className="absolute inset-y-0 cursor-pointer rounded-none border-l border-white/20 pl-1.5 text-left text-xs font-bold text-white/80 hover:text-gold sm:pl-2.5 sm:text-sm"
            style={{ left: pct(at(`${m.key}-01`) - first), width: pct(daysIn(m.key)) }}>
            <span className="sm:hidden">{m.narrow}</span><span className="hidden sm:inline">{m.short}</span>
          </button>
        ))}
      </div>
      {[lane("home"), lane("away")].filter((l) => l.rows).map((l) => (
        <div key={l.where} className="track-lane">
          <p className="relative z-10 mb-2 w-fit bg-night pr-3 text-sm font-bold text-white">{labels[l.where]}</p>
          <div className="relative" style={{ height: `${l.rows * 1.65}rem` }}>
            {l.blocks.map(({ c, from, length, row }, i) => (
              <a key={c.id} href={`#e-${c.id}`} tabIndex={-1} title={`${c.name} · ${c.dates}`}
                onClick={(e) => { e.preventDefault(); scrollToSection(`e-${c.id}`); }}
                className={`track-block ${l.where === "home" ? "bg-[#5557ff]" : "bg-gold"}`}
                style={{ left: pct(from), width: pct(length), top: `${row * 1.65}rem`, animationDelay: `${0.15 + i * 0.03}s` }} />
            ))}
          </div>
        </div>
      ))}
      {now >= 0 && now < total && <span className="track-today" style={{ left: `calc(var(--pad) + (100% - 2 * var(--pad)) * ${now / total})` }}><span className={now / total > 0.85 ? "right-1.5" : "left-1.5"}>{labels.today}</span></span>}
    </div>
  );
}

/** One month as a wall calendar. Days with a meet are filled in and point to it. */
function MonthGrid({ month, items, today, hot, setHot, weekdays }: {
  month: string; items: CalendarItem[]; today: string; hot: string; setHot: (id: string) => void; weekdays: string[];
}) {
  const offset = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7; // weeks start on Monday
  return (
    <div className="month-grid" aria-hidden onMouseLeave={() => setHot("")}>
      {weekdays.map((d, i) => <span key={i} className="pb-1 text-xs font-semibold text-muted">{d}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={`b${i}`} />)}
      {Array.from({ length: daysIn(month) }, (_, i) => {
        const day = iso(month, i + 1);
        const here = items.filter((c) => c.start <= day && day <= c.end);
        const isToday = day === today ? "is-today" : "";
        if (!here.length) return <span key={day} className={`month-day ${isToday}`}>{i + 1}</span>;
        const c = here.find((x) => x.id === hot) ?? here[0];
        // a longer meet reads as one bar across its days
        const joins = `${here.some((x) => x.start < day) ? "from-before" : ""} ${here.some((x) => x.end > day) ? "goes-on" : ""}`;
        return (
          <a key={day} href={`#e-${c.id}`} tabIndex={-1} title={here.map((x) => x.name).join("\n")}
            onMouseEnter={() => setHot(c.id)} onClick={(e) => { e.preventDefault(); scrollToSection(`e-${c.id}`); }}
            className={`month-day has-meet ${FILL[c.where]} ${joins} ${isToday} ${hot && here.some((x) => x.id === hot) ? "is-hot" : ""}`}>{i + 1}</a>
        );
      })}
    </div>
  );
}

function Month({ month, items, all, today, labels }: { month: CalendarMonth; items: CalendarItem[]; all: CalendarItem[]; today: string; labels: Labels }) {
  const [hot, setHot] = useState("");
  return (
    <section id={`m-${month.key}`} className="month">
      <div className="month-head">
        <h2>
          <span className="display block text-2xl sm:text-3xl ta:text-xl sm:ta:text-2xl"><span className="sm:hidden">{month.short}</span><span className="hidden sm:inline">{month.long}</span></span>
          <span className="num mt-1 block text-xl text-muted">{month.key.slice(0, 4)}</span>
        </h2>
        <MonthGrid month={month.key} items={all} today={today} hot={hot} setHot={setHot} weekdays={labels.weekdays} />
      </div>
      <ul className="flex flex-col gap-3">
        {items.map((c) => (
          <li key={c.id} id={`e-${c.id}`} className={`meet ${hot === c.id ? "is-hot" : ""}`} onMouseEnter={() => setHot(c.id)} onMouseLeave={() => setHot("")}>
            <span aria-hidden className={`meet-edge ${c.where === "home" ? "bg-brand" : "bg-gold"}`} />
            <span className="meet-date">
              <span className="num block text-3xl text-ink sm:text-4xl">{c.days}</span>
              <span className="block text-sm font-semibold text-muted">{c.weekdays}</span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-semibold text-muted">
                <span>{c.categoryLabel}</span>
                {c.live && <span className="rounded bg-clay px-2 py-0.5 font-bold text-white">{labels.live}</span>}
                {c.when && <span className="text-brand">{c.when}</span>}
              </span>
              <Link href={c.href} className="meet-link mt-1 block text-lg leading-snug font-bold text-pretty text-ink sm:text-xl max-sm:ta:text-[0.95rem]">{c.name}</Link>
              <span className="mt-1.5 flex items-start gap-1.5 text-muted"><MapPin className="mt-1 size-4 shrink-0" aria-hidden />{c.place}</span>
              {c.entries && <span className={`mt-1 block text-sm font-semibold ${c.entries.open ? "text-emerald-700" : "text-muted"}`}>{c.entries.text}</span>}
            </span>
            {c.when !== undefined && (
              <button type="button" onClick={() => addToCalendar(c)} aria-label={`${labels.add}: ${c.name}`} title={labels.add} className="meet-add">
                <CalendarPlus className="size-5" aria-hidden />
              </button>
            )}
            <ArrowRight className="meet-arrow" aria-hidden />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The season: a picture of the year, filters, then month by month with a wall
    calendar beside the list. The month bar stays under the header. */
export function CalendarBoard({ upcoming, past, months, today, labels }: {
  upcoming: CalendarItem[]; past: CalendarItem[]; months: CalendarMonth[]; today: string; labels: Labels;
}) {
  const [view, setView] = useState<"upcoming" | "past">(upcoming.length ? "upcoming" : "past");
  const [filter, setFilter] = useState("all");
  const items = view === "upcoming" ? upcoming : past;

  // where first, then any category that says more than "national"
  const filters = useMemo(() => {
    const count = (test: (c: CalendarItem) => boolean) => items.filter(test).length;
    const kinds = new Map(items.filter((c) => c.category !== "national").map((c) => [c.category, c.categoryLabel]));
    return [
      { key: "all", label: labels.all, n: items.length, dot: "" },
      { key: "home", label: labels.home, n: count((c) => c.where === "home"), dot: "bg-brand" },
      { key: "away", label: labels.away, n: count((c) => c.where === "away"), dot: "bg-gold" },
      ...[...kinds].map(([key, label]) => ({ key, label, n: count((c) => c.category === key), dot: "" })),
    ].filter((f) => f.n > 0);
  }, [items, labels]);
  const shown = useMemo(
    () => (filter === "all" ? items : items.filter((c) => c.where === filter || c.category === filter)),
    [items, filter],
  );
  const groups = useMemo(() => {
    const by = new Map<string, CalendarItem[]>();
    for (const c of shown) by.set(c.start.slice(0, 7), [...(by.get(c.start.slice(0, 7)) ?? []), c]);
    return [...by].map(([key, list]) => ({ month: months.find((m) => m.key === key)!, list }));
  }, [shown, months]);
  const span = useMemo(() => {
    const keys = [...items.map((c) => c.start.slice(0, 7)), ...items.map((c) => c.end.slice(0, 7))].sort();
    const from = view === "upcoming" && today.slice(0, 7) < keys[0] ? today.slice(0, 7) : keys[0];
    return months.filter((m) => m.key >= from && m.key <= keys[keys.length - 1]).slice(0, 14);
  }, [items, months, view, today]);

  const [active, setActive] = useState("");
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = groups[0]?.month.key ?? "";
      for (const { month } of groups) {
        const el = document.getElementById(`m-${month.key}`);
        if (el && el.getBoundingClientRect().top < window.innerHeight * 0.4) current = month.key;
      }
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, [groups]);
  // keep the current month visible in the bar on phones, without moving the page
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-month="${active}"]`);
    const bar = el?.parentElement;
    if (el && bar) bar.scrollTo({ left: el.offsetLeft - bar.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [active]);

  const inSpan = shown.filter((c) => span.some((m) => m.key === c.start.slice(0, 7)));
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {upcoming.length > 0 && past.length > 0 && (
          <div className="flex rounded-xl bg-sand p-1">
            {(["upcoming", "past"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setFilter("all"); }}
                className={`${chip} text-ink/75 hover:text-ink aria-pressed:bg-ink aria-pressed:text-white`}>{labels[v]}</button>
            ))}
          </div>
        )}
        <div role="group" aria-label={labels.filter} className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}
              className={`${chip} bg-white text-ink ring-1 ring-ink/20 ring-inset hover:ring-ink aria-pressed:bg-ink aria-pressed:text-white`}>
              {f.dot && <span aria-hidden className={`h-4 w-2.5 -skew-x-12 ring-1 ring-white/60 ${f.dot}`} />}{f.label} <span className="tabular opacity-70">{f.n}</span>
            </button>
          ))}
        </div>
      </div>

      <SeasonTrack key={`t-${view}-${filter}`} items={inSpan} months={span} today={today} labels={labels} />

      {groups.length > 1 && (
        <nav aria-label={labels.months} className="month-bar">
          <div className="no-scrollbar relative flex overflow-x-auto">
            {groups.map(({ month: m, list }) => (
              <a key={m.key} href={`#m-${m.key}`} data-month={m.key} aria-current={active === m.key ? "true" : undefined} className="month-link"
                onClick={(e) => { e.preventDefault(); scrollToSection(`m-${m.key}`); }}>
                <span>{m.short}</span>
                <span aria-hidden className="flex h-2 gap-0.5">{list.map((c) => <span key={c.id} className={`h-2 w-1 -skew-x-12 ${c.where === "home" ? "bg-brand" : "bg-[#d9c900]"}`} />)}</span>
              </a>
            ))}
          </div>
        </nav>
      )}

      <div key={`${view}-${filter}`} className="page-enter">
        {groups.map(({ month, list }) => <Month key={month.key} month={month} items={list} all={shown} today={today} labels={labels} />)}
      </div>
    </>
  );
}

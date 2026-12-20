"use client";

import { ArrowRight, MapPin } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { scrollToSection } from "./ScrollFx";

export type CalendarItem = {
  id: string;
  href: string;
  name: string;
  /** "2027-01", and how that month is written in the page's language. */
  month: string;
  monthShort: string;
  monthLong: string;
  year: string;
  day: string;
  dates: string;
  place: string;
  category: string;
  categoryLabel: string;
  colour: string;
  live: boolean;
  note?: string;
};
type Labels = { upcoming: string; past: string; all: string; live: string; filter: string; months: string };

const chip = "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-bold transition";

/** The season, month by month, with a category filter and a month index that
    stays under the header and follows the page. */
export function CalendarBoard({ upcoming, past, labels }: { upcoming: CalendarItem[]; past: CalendarItem[]; labels: Labels }) {
  const [view, setView] = useState<"upcoming" | "past">(upcoming.length ? "upcoming" : "past");
  const [category, setCategory] = useState("all");
  const items = view === "upcoming" ? upcoming : past;

  const categories = useMemo(() => {
    const seen = new Map<string, { label: string; n: number }>();
    for (const i of items) seen.set(i.category, { label: i.categoryLabel, n: (seen.get(i.category)?.n ?? 0) + 1 });
    return [...seen];
  }, [items]);
  const months = useMemo(() => {
    const groups = new Map<string, CalendarItem[]>();
    for (const i of items) if (category === "all" || i.category === category) groups.set(i.month, [...(groups.get(i.month) ?? []), i]);
    return [...groups];
  }, [items, category]);

  const [active, setActive] = useState("");
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = months[0]?.[0] ?? "";
      for (const [m] of months) {
        const el = document.getElementById(`m-${m}`);
        if (el && el.getBoundingClientRect().top < window.innerHeight * 0.4) current = m;
      }
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, [months]);
  // keep the current month visible in the bar on phones, without moving the page
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-month="${active}"]`);
    const bar = el?.parentElement;
    if (el && bar) bar.scrollTo({ left: el.offsetLeft - bar.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [active]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {upcoming.length > 0 && past.length > 0 && (
          <div className="flex rounded-full bg-sand p-1">
            {(["upcoming", "past"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setCategory("all"); }}
                className={`${chip} text-ink/65 hover:text-ink aria-pressed:bg-ink aria-pressed:text-white`}>{labels[v]}</button>
            ))}
          </div>
        )}
        {categories.length > 1 && (
          <div role="group" aria-label={labels.filter} className="no-scrollbar -mx-4 flex max-w-[100vw] gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {[["all", { label: labels.all, n: items.length }] as const, ...categories].map(([key, c]) => (
              <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)}
                className={`${chip} bg-white text-ink ring-1 ring-ink/15 ring-inset hover:ring-ink/50 aria-pressed:bg-ink aria-pressed:text-white`}>
                {c.label} <span className="tabular opacity-55">{c.n}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {months.length > 1 && (
        <nav aria-label={labels.months} className="month-bar">
          <div className="no-scrollbar relative flex overflow-x-auto">
            {months.map(([m, list]) => (
              <a key={m} href={`#m-${m}`} data-month={m} aria-current={active === m ? "true" : undefined} className="month-link"
                onClick={(e) => { e.preventDefault(); scrollToSection(`m-${m}`); }}>{list[0].monthShort}</a>
            ))}
          </div>
        </nav>
      )}

      <div key={`${view}-${category}`} className="page-enter">
        {months.map(([m, list]) => (
          <section key={m} id={`m-${m}`} className="month">
            <h2 className="month-title">
              <span className="display block text-2xl sm:text-3xl ta:text-xl sm:ta:text-2xl">{list[0].monthLong}</span>
              <span className="num mt-1 block text-xl text-muted">{list[0].year}</span>
            </h2>
            <ul className="divide-y divide-line border-y border-line">
              {list.map((c) => (
                <li key={c.id} className="reveal">
                  <Link href={c.href} className="meet-row group">
                    <span className="num w-14 shrink-0 text-5xl text-ink transition group-hover:text-accent sm:w-20 sm:text-6xl">{c.day}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        <span className="inline-flex items-center gap-2 font-semibold text-ink/70"><span aria-hidden className={`size-2.5 rounded-full ${c.colour}`} />{c.categoryLabel}</span>
                        {c.live && <span className="rounded-full bg-clay px-2.5 py-0.5 font-bold text-white">{labels.live}</span>}
                        {c.note && <span className="rounded-full bg-accent/10 px-2.5 py-0.5 font-bold text-[#0405b8]">{c.note}</span>}
                      </span>
                      <span className="mt-1 block text-lg leading-snug font-bold text-pretty text-ink sm:text-xl max-sm:ta:text-[0.9rem]">{c.name}</span>
                      <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted">
                        <span>{c.dates}</span>
                        <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5 shrink-0" aria-hidden />{c.place}</span>
                      </span>
                    </span>
                    <ArrowRight className="hidden size-6 shrink-0 text-ink/30 transition group-hover:translate-x-1.5 group-hover:text-accent sm:block" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

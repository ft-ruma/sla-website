import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { CalendarBoard, type CalendarItem, type CalendarMonth } from "@/components/CalendarBoard";
import { Container, PageHero } from "@/components/PageHero";
import { RaceClock } from "@/components/RaceClock";
import type { Competition } from "@/content/types";
import { getCompetitions } from "@/lib/cms";
import { calendar, daysUntil, entriesOpen, statusOf } from "@/lib/competitions";
import type { Dict } from "@/lib/dict/en";
import { districtName, DISTRICTS } from "@/lib/districts";
import { fill, formatDate, formatDateRange, LOCALES, todayInColombo } from "@/lib/i18n";
import { pageLang, pageMeta, type LangParams } from "@/lib/page";

export const revalidate = 3600;

export async function generateMetadata({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  return pageMeta(lang, "/calendar", t.calendarTitle, t.calendarIntro);
}

/** Every month from the first to the last, as "2027-01". */
function monthsBetween(first: string, last: string) {
  const out: string[] = [];
  for (let y = +first.slice(0, 4), m = +first.slice(5, 7); ; m === 12 ? (y++, m = 1) : m++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key > last.slice(0, 7)) return out;
    out.push(key);
  }
}

export default async function CalendarPage({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  const competitions = await getCompetitions();
  const { live, upcoming, past } = calendar(competitions);
  const today = todayInColombo();
  const relative = new Intl.RelativeTimeFormat(LOCALES[lang], { numeric: "auto" });
  const away = (days: number) =>
    days < 14 ? relative.format(days, "day") : days < 91 ? relative.format(Math.round(days / 7), "week") : relative.format(Math.round(days / 30.4), "month");

  // for meets that run into the next month: "28 May – 2 Jun"
  const shortRange = (a: string, b: string) => [a, b].map((d) => formatDate(lang, d, { day: "numeric", month: "short" })).join(" – ");

  const toItem = (c: Competition): CalendarItem => {
    const status = statusOf(c);
    const where = (DISTRICTS as readonly string[]).includes(c.district) ? "home" : "away";
    const day = (d: string) => String(Number(d.slice(8)));
    const week = (d: string) => formatDate(lang, d, { weekday: "short" });
    const oneDay = c.start === c.end, sameMonth = c.start.slice(0, 7) === c.end.slice(0, 7);
    return {
      id: c.id,
      href: `/${lang}/competitions/${c.id}`,
      name: c.name[lang],
      start: c.start,
      end: c.end,
      where,
      days: oneDay ? day(c.start) : sameMonth ? `${day(c.start)}–${day(c.end)}` : day(c.start),
      weekdays: oneDay ? week(c.start) : sameMonth ? `${week(c.start)} – ${week(c.end)}` : shortRange(c.start, c.end),
      dates: formatDateRange(lang, c.start, c.end),
      place: `${c.venue}, ${districtName(lang, c.district)}`,
      category: c.category,
      // "National" says nothing useful about a meet in another country
      categoryLabel: where === "away" && c.category === "national" ? t.calAway : t[`cat_${c.category}` as keyof Dict],
      live: status === "live",
      when: status === "upcoming" ? away(daysUntil(c)) : status === "live" ? "" : undefined,
      entries: status === "upcoming" && c.entryDeadline ? {
        open: entriesOpen(c),
        text: entriesOpen(c) ? fill(t.entriesOpen, { date: formatDate(lang, c.entryDeadline, { day: "numeric", month: "long" }) }) : t.entriesClosed,
      } : undefined,
    };
  };

  const dates = [today, ...competitions.flatMap((c) => [c.start, c.end])].sort();
  const months = monthsBetween(dates[0], dates[dates.length - 1]).map((key): CalendarMonth => {
    const name = (month: "short" | "long" | "narrow") => formatDate(lang, `${key}-01`, { month });
    return { key, short: name("short"), long: name("long"), narrow: name("narrow") };
  });
  // 5 January 2026 is a Monday
  const weekdays = Array.from({ length: 7 }, (_, i) => formatDate(lang, `2026-01-${String(5 + i).padStart(2, "0")}`, { weekday: "narrow" }));
  const next = live[0] ?? upcoming[0];

  return (
    <>
      <PageHero kicker={t.navCompete} title={t.calendarTitle}>
        {next && (
          <Link href={`/${lang}/competitions/${next.id}`} className="group flex max-w-xl flex-col gap-5 rounded-lg bg-night p-5 text-white sm:p-6">
            <span className="flex items-end justify-between gap-5">
              <span className="min-w-0">
                <span className="text-sm font-semibold text-gold">{live.length ? t.liveNow : t.nextUp}</span>
                <span className="mt-1 block text-xl leading-snug font-bold text-balance">{next.name[lang]}</span>
                <span className="mt-1 block text-sm text-white/80">{formatDateRange(lang, next.start, next.end)}, {next.venue}, {districtName(lang, next.district)}</span>
              </span>
              <ArrowRight className="size-6 shrink-0 transition-transform group-hover:translate-x-1.5" aria-hidden />
            </span>
            {!live.length && daysUntil(next) > 0 && <RaceClock start={next.start} days={daysUntil(next)} lang={lang} />}
          </Link>
        )}
      </PageHero>
      <Container className="py-10 sm:py-14">
        {competitions.length ? (
          <CalendarBoard upcoming={[...live, ...upcoming].map(toItem)} past={past.map(toItem)} months={months} today={today}
            labels={{
              upcoming: t.upcoming, past: t.past, all: t.filterAll, live: t.statusLive, filter: t.category, months: t.dates,
              home: t.calHome, away: t.calAway, today: t.calToday, add: t.calAdd, weekdays,
            }} />
        ) : <p className="text-muted">{t.noUpcoming}</p>}
      </Container>
    </>
  );
}

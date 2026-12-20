import { CalendarBoard, type CalendarItem } from "@/components/CalendarBoard";
import { CATEGORY_COLOUR } from "@/components/CompetitionCard";
import { Container, PageHero } from "@/components/PageHero";
import type { Competition } from "@/content/types";
import { getCompetitions } from "@/lib/cms";
import { calendar, daysUntil, statusOf } from "@/lib/competitions";
import type { Dict } from "@/lib/dict/en";
import { districtName } from "@/lib/districts";
import { formatDate, formatDateRange } from "@/lib/i18n";
import { pageLang, pageMeta, type LangParams } from "@/lib/page";

export const revalidate = 3600;

export async function generateMetadata({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  return pageMeta(lang, "/calendar", t.calendarTitle, t.calendarIntro);
}

export default async function CalendarPage({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  const { live, upcoming, past } = calendar(await getCompetitions());
  const toItem = (c: Competition, i: number): CalendarItem => {
    const status = statusOf(c);
    return {
      id: c.id,
      href: `/${lang}/competitions/${c.id}`,
      name: c.name[lang],
      month: c.start.slice(0, 7),
      monthShort: formatDate(lang, c.start, { month: "short" }),
      monthLong: formatDate(lang, c.start, { month: "long" }),
      year: c.start.slice(0, 4),
      day: String(Number(c.start.slice(8))),
      dates: formatDateRange(lang, c.start, c.end),
      place: `${c.venue}, ${districtName(lang, c.district)}`,
      category: c.category,
      categoryLabel: t[`cat_${c.category}` as keyof Dict],
      colour: CATEGORY_COLOUR[c.category],
      live: status === "live",
      // only the very next meet counts down
      note: status === "upcoming" && i === live.length ? `${daysUntil(c)} ${t.daysToGo}` : undefined,
    };
  };
  return (
    <>
      <PageHero kicker={t.navCompete} title={t.calendarTitle} intro={t.calendarIntro} />
      <Container className="py-10 sm:py-14">
        {live.length + upcoming.length + past.length ? (
          <CalendarBoard upcoming={[...live, ...upcoming].map(toItem)} past={past.map(toItem)}
            labels={{ upcoming: t.upcoming, past: t.past, all: t.filterAll, live: t.statusLive, filter: t.category, months: t.dates }} />
        ) : <p className="text-muted">{t.noUpcoming}</p>}
      </Container>
    </>
  );
}

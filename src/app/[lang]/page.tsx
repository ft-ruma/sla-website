import { ArrowRight, LogIn } from "lucide-react";
import Link from "next/link";
import { ArrowLink } from "@/components/bits";
import { CATEGORY_COLOUR } from "@/components/CompetitionCard";
import { CountUp } from "@/components/CountUp";
import { SeasonRail } from "@/components/SeasonRail";
import { Lanes } from "@/components/Lanes";
import { NewsCard } from "@/components/NewsCard";
import { JsonLd } from "@/components/JsonLd";
import { Container } from "@/components/PageHero";
import { RaceClock } from "@/components/RaceClock";
import { VerifyIdForm } from "@/components/VerifyIdForm";
import type { NavKey } from "@/components/nav";
import { getCompetitions, getNews, getRankings, getRecords, getSettings } from "@/lib/cms";
import { recordMark, relayTeam } from "@/lib/records";
import { calendar, daysUntil } from "@/lib/competitions";
import { districtName } from "@/lib/districts";
import { formatMark, getEvent } from "@/lib/events";
import { formatDate, formatDateRange } from "@/lib/i18n";
import type { Dict } from "@/lib/dict/en";
import { pageLang, pageMeta, type LangParams } from "@/lib/page";
import { portal, SITE_URL } from "@/lib/portal";

export const revalidate = 300;

export async function generateMetadata({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  return pageMeta(lang, "", t.siteName);
}

const QUICK: [NavKey, string][] = [
  ["calendar", "/calendar"], ["results", "/results"], ["rankings", "/rankings"],
  ["records", "/records"], ["athletes", "/athletes"], ["clubs", "/clubs"],
];
const NAV_LABEL: Record<string, string> = {
  calendar: "navCalendar", results: "navResults", rankings: "navRankings", records: "navRecords",
  athletes: "navAthletes", clubs: "navClubs",
};

/** Oversized section title with an optional link beside it. */
function BigTitle({ title, action, tone = "light" }: { title: string; action?: React.ReactNode; tone?: "light" | "dark" }) {
  return (
    <div className="reveal mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mb-10">
      <h2 className={`display min-w-0 text-[2rem] sm:text-[2.75rem] lg:text-5xl ta:text-[1.4rem] sm:ta:text-3xl ${tone === "dark" ? "text-white" : "text-ink"}`}>{title}</h2>
      {action}
    </div>
  );
}

export default async function Home({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  const [competitions, news, rankings, allRecords, settings] = await Promise.all([
    getCompetitions(), getNews(), getRankings(), getRecords(), getSettings(),
  ]);
  const { live, upcoming } = calendar(competitions);
  const [lead, ...rest] = news;
  const leaders = rankings.filter((r) => r.rows.length).slice(0, 6);
  // the headline records: the sprints and the field events people know, men and women
  const records = ["100m", "400m", "LJ", "JT"].flatMap((e) => (["M", "F"] as const).map((g) => allRecords.find((r) => r.category === "senior" && r.event === e && r.gender === g)))
    .filter((r) => r !== undefined);
  const recordRows = (list: typeof records) => list.map((r) => ({ event: r.event, gender: r.gender, athlete: relayTeam(r.athlete).name, mark: recordMark(r), href: "/records" }));
  const markList = (rows: { event: string; gender: "M" | "F"; athlete: string; mark: string; href: string }[], gendered = true) => (
    <ul className="mb-8 divide-y divide-white/15 border-y border-white/15">
      {rows.slice(0, 5).map((r) => (
        <li key={`${r.event}-${r.gender}`} className="reveal">
          <Link href={`/${lang}${r.href}`} className="mark-row group">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white/70">{getEvent(r.event).name[lang]}{gendered && <> · {r.gender === "M" ? t.men : t.women}</>}</span>
              <span className="mt-0.5 block text-lg leading-snug font-bold">{r.athlete}</span>
            </span>
            <span className="num shrink-0 text-4xl text-gold sm:text-5xl">{r.mark}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
  // editors can override the hero text in /admin/settings
  const hero = {
    kicker: settings.heroKicker?.[lang] || t.heroKicker,
    title: settings.heroTitle?.[lang] || t.heroTitle,
    text: settings.heroText?.[lang] || t.heroText,
  };
  const next = upcoming[0];
  const days = next ? daysUntil(next) : 0;
  // once this year's meets are over, "this season" is the one coming up
  const season = (live[0] ?? next)?.start.slice(0, 4) ?? String(new Date().getFullYear());
  const stats = [
    { value: competitions.filter((c) => c.start.startsWith(season)).length, label: t.statMeets },
    { value: new Set(rankings.map((r) => r.event)).size, label: t.statEvents },
    { value: allRecords.length, label: t.statRecords },
    { value: 25, label: t.statDistricts },
  ];
  // the country's name is yellow and stays on one line, wherever the language puts it
  const words = hero.title.split(/(?<!sri|ශ්‍රී)\s+/i).map((w) => ({ w, gold: /lanka|ලංකා|இலங்கை/i.test(w) }));

  // who runs the site and what it is, for the search result and the knowledge panel
  const site = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SportsOrganization",
        "@id": `${SITE_URL}/#organization`,
        name: "Sri Lanka Athletics",
        url: SITE_URL,
        logo: `${SITE_URL}/brand/sla-logo.png`,
        sport: "Athletics",
        areaServed: { "@type": "Country", name: "Sri Lanka" },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: t.siteName,
        url: `${SITE_URL}/${lang}`,
        inLanguage: lang,
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  };

  return (
    <>
      <JsonLd data={site} />
      {live.map((c) => (
        <Link key={c.id} href={`/${lang}/competitions/${c.id}`}
          className="no-print flex items-center justify-center gap-x-3 gap-y-1 bg-clay px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-night">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold tracking-[0.14em] uppercase">
            <span className="live-dot size-1.5 rounded-full bg-white" /> {t.liveNow}
          </span>
          <span className="truncate">{c.name[lang]}</span>
          <span className="underline decoration-white/50 underline-offset-4">{t.followLive}</span>
        </Link>
      ))}

      {/* Hero: the photo sprints in through five lanes. Replace public/brand/hero-athlete.jpg to change it. */}
      <section className="relative overflow-hidden bg-brand text-white">
        <Lanes photo="/brand/hero-athlete.jpg" className="hero-lanes inset-y-0 right-0 hidden w-[58%] lg:block xl:right-[-3%]" />
        <Container className="hero-copy relative flex flex-col items-start pt-10 pb-10 sm:pt-14 lg:min-h-[34rem] lg:justify-center lg:py-16">
          <p className="font-semibold text-white/90">{hero.kicker}</p>
          <h1 className="display mt-3 text-[2.6rem] sm:text-6xl lg:max-w-[38rem] lg:text-[4.1rem] si:text-[2.1rem] sm:si:text-5xl lg:si:max-w-[33rem] lg:si:text-[3.2rem] ta:text-[1.75rem] sm:ta:text-4xl lg:ta:max-w-[31rem] lg:ta:text-[2.6rem]">
            {words.map(({ w, gold }, i) => (
              <span key={i}><span className="word-box whitespace-nowrap"><span className={`word ${gold ? "text-gold" : ""}`} style={{ animationDelay: `${0.05 + i * 0.06}s` }}>{w}</span></span>{" "}</span>
            ))}
          </h1>
          <p className="mt-5 max-w-md leading-relaxed text-white/90 text-pretty sm:text-lg">{hero.text}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={portal.home(lang)} className="btn btn-gold">{t.register} <ArrowRight className="size-4" aria-hidden /></a>
            <Link href={`/${lang}/sign-in`} className="btn btn-glass"><LogIn className="size-4" aria-hidden /> {t.signIn}</Link>
          </div>
        </Container>
        <div className="relative h-64 sm:h-80 lg:hidden"><Lanes photo="/brand/hero-athlete.jpg" className="inset-y-0 -inset-x-[12%]" /></div>
      </section>

      {/* The stopwatch to the next meet */}
      {next && (
        <Link href={`/${lang}/competitions/${next.id}`} className="group relative z-10 block bg-night text-white">
          <Container className="flex flex-col gap-5 py-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className="text-sm font-semibold text-gold">{t.nextUp}</span>
              <span className="display text-xl sm:text-2xl ta:text-lg">{next.name[lang]}</span>
              <span className="text-sm text-white/80">{formatDateRange(lang, next.start, next.end)}, {next.venue}, {districtName(lang, next.district)}</span>
            </span>
            <span className="flex shrink-0 items-center justify-between gap-6">
              {days > 0 ? <RaceClock start={next.start} days={days} lang={lang} /> : <span className="display text-3xl text-gold">{t.startsToday}</span>}
              <ArrowRight className="size-7 shrink-0 transition-transform group-hover:translate-x-1.5" aria-hidden />
            </span>
          </Container>
        </Link>
      )}

      {/* Where most visitors are heading */}
      <nav aria-label={t.quickLinks} className="border-b border-line">
        <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-px bg-line sm:grid-cols-3 sm:px-px lg:grid-cols-6">
          {QUICK.map(([key, path]) => (
            <li key={key} className="bg-white">
              <Link href={`/${lang}${path}`} className="dash-link h-full text-lg font-bold ta:text-base">
                {t[NAV_LABEL[key] as keyof typeof t]} <ArrowRight className="size-5 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* News: one lead story and three more */}
      <section id="news" className="scroll-mt-[var(--header-h)]">
      <Container className="py-14 sm:py-20">
        <BigTitle title={t.latestNews} action={<ArrowLink href={`/${lang}/news`}>{t.allNews}</ArrowLink>} />
        <div className="grid gap-8 lg:grid-cols-[1.7fr_1fr] lg:gap-10">
          {lead && <div className="reveal"><NewsCard item={lead} lang={lang} t={t} variant="feature" /></div>}
          <ul className="flex flex-col divide-y divide-line border-y border-line lg:justify-between">
            {rest.slice(0, 4).map((n) => (
              <li key={n.slug} className="reveal flex flex-1 items-center py-4"><NewsCard item={n} lang={lang} t={t} variant="row" /></li>
            ))}
          </ul>
        </div>
      </Container>

      </section>

      {/* The season ahead: the next meets along one lane */}
      {upcoming.length > 0 && (
        <section id="meets" className="scroll-mt-[var(--header-h)] overflow-hidden bg-sand py-14 sm:py-20">
          <SeasonRail prev={t.railPrev} next={t.railNext}
            title={<h2 className="display min-w-0 text-[2rem] text-ink sm:text-[2.75rem] lg:text-5xl ta:text-[1.4rem] sm:ta:text-3xl">{t.nextMeets}</h2>}
            action={<ArrowLink href={`/${lang}/calendar`}>{t.fullCalendar}</ArrowLink>}>
            {upcoming.slice(0, 10).map((c, i) => (
              <li key={c.id} className="season-stop">
                <p className="flex items-baseline gap-2 pb-4">
                  <span className="num text-5xl text-ink">{Number(c.start.slice(8))}</span>
                  <span className="text-base font-bold">{formatDate(lang, c.start, { month: "short" })}</span>
                  {i > 0 && daysUntil(c) > 0 && <span className="mr-5 ml-auto self-center text-sm font-semibold text-brand">{daysUntil(c)} {t.daysToGo}</span>}
                </p>
                <span aria-hidden className={`season-mark ${i === 0 ? "is-next" : ""}`} />
                <Link href={`/${lang}/competitions/${c.id}`} className="group card card-hover mt-5 flex min-h-48 flex-col gap-2 p-5">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink/70">
                    <span aria-hidden className={`size-2.5 rounded-full ${CATEGORY_COLOUR[c.category]}`} />{t[`cat_${c.category}` as keyof Dict]}
                  </span>
                  <span className="text-lg leading-snug font-bold text-ink text-pretty ta:text-[0.95rem] max-sm:ta:text-[0.85rem]">{c.name[lang]}</span>
                  <span className="mt-auto flex items-end justify-between gap-3 pt-3 text-sm text-muted">
                    <span className="min-w-0">{c.venue}, {districtName(lang, c.district)}</span>
                    <ArrowRight className="size-5 shrink-0 text-ink/40 transition group-hover:translate-x-1 group-hover:text-accent" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </SeasonRail>
        </section>
      )}

      {/* The marks to beat: season leaders beside the national records, or, with no
          season lists yet, the records alone: men beside women */}
      <section id="leaders" className="scroll-mt-[var(--header-h)] bg-night text-white">
        <Container className={`grid gap-x-16 py-14 sm:py-20 lg:grid-cols-2 ${leaders.length ? "gap-y-14" : "gap-y-10 sm:gap-y-14"}`}>
          {leaders.length ? [
            { title: t.seasonLeaders, all: t.allRankings, href: "/rankings", rows: leaders.map((r) => ({ event: r.event, gender: r.gender, athlete: r.rows[0].athlete, mark: formatMark(r.event, r.rows[0].mark), href: `/rankings?event=${r.event}&gender=${r.gender}` })) },
            { title: t.nationalRecords, all: t.allRecords, href: "/records", rows: recordRows(records.filter((r) => r.event !== "LJ").slice(0, 5)) },
          ].filter((b) => b.rows.length).map((b) => (
            <div key={b.href} className="flex flex-col">
              <h2 className="reveal display mb-4 text-[2rem] sm:text-4xl ta:text-[1.4rem] sm:ta:text-3xl">{b.title}</h2>
              {markList(b.rows)}
              <ArrowLink href={`/${lang}${b.href}`} tone="dark" className="mt-auto items-start self-start">{b.all}</ArrowLink>
            </div>
          )) : records.length > 0 && (
            <>
              <h2 className="reveal display -mb-6 text-[2rem] sm:-mb-8 sm:text-4xl lg:col-span-2 ta:text-[1.4rem] sm:ta:text-3xl">{t.nationalRecords}</h2>
              {(["M", "F"] as const).map((g) => (
                <div key={g} className="flex flex-col [&>ul]:mb-0">
                  <p className="reveal mb-3 text-sm font-semibold tracking-wide text-gold uppercase">{g === "M" ? t.men : t.women}</p>
                  {markList(recordRows(records.filter((r) => r.gender === g)), false)}
                </div>
              ))}
              <ArrowLink href={`/${lang}/records`} tone="dark" className="-mt-4 items-start self-start sm:-mt-6 lg:col-span-2">{t.allRecords}</ArrowLink>
            </>
          )}
        </Container>
      </section>

      {/* Get involved */}
      <section id="involved" className="scroll-mt-[var(--header-h)]">
        <Container className="py-14 sm:py-20">
          <BigTitle title={t.getInvolved} />
          <p className="reveal -mt-3 mb-8 max-w-2xl text-muted text-pretty sm:text-lg">{t.getInvolvedText}</p>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { href: portal.athlete(lang), title: t.athleteCard, text: t.athleteCardText, cta: t.registerAthlete, colour: "bg-brand text-white" },
              { href: portal.coach(lang), title: t.coachCard, text: t.coachCardText, cta: t.registerCoach, colour: "bg-gold text-ink" },
              { href: `/${lang}/sign-in`, title: t.signInTitle, text: t.signInFirstTime, cta: t.signIn, colour: "bg-night text-white" },
            ].map((d) => (
              <a key={d.href} href={d.href} className={`reveal tile striped flex min-h-80 flex-col justify-end p-6 sm:p-7 ${d.colour}`}>
                <h3 className="display mt-24 text-2xl lg:text-[1.75rem] ta:text-lg xl:ta:text-xl">{d.title}</h3>
                <p className="mt-3 mb-6 flex-1">{d.text}</p>
                <span className="inline-flex items-center gap-2 font-bold">{d.cta} <ArrowRight className="tile-arrow size-5" aria-hidden /></span>
              </a>
            ))}
          </div>
          <div className="mt-12 flex flex-col gap-x-8 gap-y-4 border-t border-line pt-8 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="text-xl font-bold text-ink">{t.verifyTitle}</h3>
              <p className="mt-1 text-muted">{t.verifyText}</p>
            </div>
            <div className="w-full max-w-md"><VerifyIdForm lang={lang} label={t.verifyLabel} button={t.verifyButton} invalid={t.verifyInvalid} /></div>
          </div>
        </Container>
      </section>

      {/* Numbers that count up */}
      <section className="bg-brand text-white">
        <Container className="py-12 sm:py-16">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
            {stats.map((st) => (
              <div key={st.label} className="flex flex-col-reverse justify-end gap-2">
                <dt className="font-semibold text-white/90">{st.label}</dt>
                <dd className="num text-6xl text-gold sm:text-7xl"><CountUp value={st.value} /></dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>
    </>
  );
}

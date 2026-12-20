import { Container, PageHero, SectionHeading } from "@/components/PageHero";
import { getRecords } from "@/lib/cms";
import type { NationalRecord } from "@/content/types";
import { EVENTS, formatMark, formatWind, getEvent } from "@/lib/events";
import type { Lang } from "@/lib/i18n";
import { pageLang, pageMeta, type LangParams } from "@/lib/page";

export async function generateMetadata({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  return pageMeta(lang, "/records", t.recordsTitle, t.recordsIntro);
}

const order = (code: string) => EVENTS.findIndex((e) => e.code === code);

/** One record per row: the mark large, then the event, the holder and where it was set. */
function RecordList({ rows, lang }: { rows: NationalRecord[]; lang: Lang }) {
  return (
    <ul className="divide-y divide-white/12">
      {rows.map((r) => (
        <li key={`${r.event}-${r.gender}`} className="reveal flex items-center justify-between gap-4 py-4 sm:gap-6 sm:py-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white/60">{getEvent(r.event).name[lang]}</p>
            <p className="mt-0.5 text-lg leading-snug font-bold">{r.athlete}</p>
            <p className="mt-0.5 text-sm text-white/60">{r.club}</p>
          </div>
          <div className="max-w-[45%] shrink-0 text-right">
            <span className="num block text-4xl text-gold sm:text-5xl max-sm:ta:text-3xl">{formatMark(r.event, r.mark)}</span>
            <p className="mt-1 text-sm text-white/60 sm:whitespace-nowrap tabular">
              {r.wind !== undefined && <>{formatWind(r.wind)} · </>}{r.venue} {r.year}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function RecordsPage({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  const records = await getRecords();
  const groups = (["senior", "junior"] as const).map((category) => ({
    title: category === "senior" ? t.recordSenior : t.recordJunior,
    genders: (["M", "F"] as const).map((g) => ({
      g,
      rows: records.filter((r) => r.category === category && r.gender === g).sort((a, b) => order(a.event) - order(b.event)),
    })).filter((x) => x.rows.length),
  })).filter((x) => x.genders.length);

  return (
    <>
      <PageHero kicker={t.navCompete} title={t.recordsTitle} intro={t.recordsIntro} />
      <Container className="flex flex-col gap-12 py-12">
        {groups.map((grp) => (
          <section key={grp.title}>
            <SectionHeading title={grp.title} />
            <div className="grid gap-5 lg:grid-cols-2">
              {grp.genders.map(({ g, rows }) => (
                <div key={g} className="self-start rounded-[1.75rem] bg-night px-5 pt-6 pb-2 text-white sm:px-8 sm:pt-8 sm:pb-3">
                  <h3 className="display mb-2 text-3xl en:text-4xl ta:text-2xl">{g === "M" ? t.men : t.women}</h3>
                  <RecordList rows={rows} lang={lang} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </Container>
    </>
  );
}

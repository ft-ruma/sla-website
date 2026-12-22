import { Container, PageHero } from "@/components/PageHero";
import { getRecords, getRecordsInfo } from "@/lib/cms";
import type { NationalRecord } from "@/content/types";
import type { Dict } from "@/lib/dict/en";
import { formatWind, getEvent } from "@/lib/events";
import { fill, formatDate, type Lang } from "@/lib/i18n";
import { pageLang, pageMeta, type LangParams } from "@/lib/page";
import { recordMark, relayTeam } from "@/lib/records";

export async function generateMetadata({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  return pageMeta(lang, "/records", t.recordsTitle, t.recordsIntro);
}

// One row per event, men beside women. Sprint hurdles and the combined events
// differ between men and women, so they share a row.
const GROUPS: [keyof Dict, string[][]][] = [
  ["dashGroupSprints", [["100m"], ["200m"], ["400m"]]],
  ["dashGroupHurdles", [["110mH", "100mH"], ["400mH"], ["3000mSC"]]],
  ["dashGroupDistance", [["800m"], ["1500m"], ["5000m"], ["10000m"], ["MAR"], ["20kmW"]]],
  ["dashGroupJumps", [["HJ"], ["PV"], ["LJ"], ["TJ"]]],
  ["dashGroupThrows", [["SP"], ["DT"], ["HT"], ["JT"]]],
  ["recordsGroupCombined", [["DEC", "HEP"]]],
  ["recordsGroupRelays", [["4x100m"], ["4x400m"]]],
];
const PLACED = new Set(GROUPS.flatMap(([, rows]) => rows.flat()));

function Holder({ r, lang, t, fresh, own }: { r: NationalRecord | undefined; lang: Lang; t: Dict; fresh: number; own: boolean }) {
  if (!r) return <div className="record-cell is-empty" aria-hidden>—</div>;
  const team = relayTeam(r.athlete);
  const isNew = (r.date ? Number(r.date.slice(0, 4)) : r.year) >= fresh;
  return (
    <div className="record-cell">
      <p className="record-who">{r.gender === "M" ? t.men : t.women}{own && <> · {getEvent(r.event).name[lang]}</>}</p>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="num text-4xl text-gold sm:text-[2.6rem]">{recordMark(r)}</span>
        {r.wind !== undefined && <span className="text-sm text-white/60 tabular">{formatWind(r.wind)}</span>}
        {isNew && <span className="record-new">{fill(t.recordsNew, { year: String(fresh) })}</span>}
      </p>
      <p className="mt-1.5 text-lg leading-snug font-bold">{team.name}</p>
      {team.members && <p className="mt-0.5 text-sm leading-relaxed text-white/75">{team.members}</p>}
      <p className="mt-1 text-sm text-white/60">
        {[r.venue, r.date ? formatDate(lang, r.date) : r.year].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}

function Table({ rows, lang, t, fresh }: { rows: NationalRecord[]; lang: Lang; t: Dict; fresh: number }) {
  const find = (codes: string[], g: "M" | "F") => codes.map((c) => rows.find((r) => r.event === c && r.gender === g)).find(Boolean);
  const extra = [...new Set(rows.filter((r) => !PLACED.has(r.event)).map((r) => r.event))].map((c) => [c]);
  const groups = [...GROUPS, ...(extra.length ? [["dashGroupOther" as keyof Dict, extra] as [keyof Dict, string[][]]] : [])]
    .map(([label, events]) => ({ label, events: events.filter((codes) => find(codes, "M") || find(codes, "F")) }))
    .filter((g) => g.events.length);
  return (
    <div className="flex flex-col gap-10">
      {groups.map((g) => (
        <section key={g.label}>
          <h3 className="label mb-3 text-white/60">{t[g.label] as string}</h3>
          <div className="record-table">
            {g.events.map((codes) => {
              const men = find(codes, "M"), women = find(codes, "F");
              const shared = codes.length > 1;
              return (
                <div key={codes.join()} className="record-row reveal">
                  <h4 className="record-event">{shared
                    ? [men, women].filter(Boolean).map((r) => getEvent(r!.event).name[lang]).join(" / ")
                    : getEvent(codes[0]).name[lang]}</h4>
                  <Holder r={men} lang={lang} t={t} fresh={fresh} own={shared} />
                  <Holder r={women} lang={lang} t={t} fresh={fresh} own={shared} />
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export default async function RecordsPage({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  const [records, info] = await Promise.all([getRecords(), getRecordsInfo()]);
  const fresh = Number(info.asOf.slice(0, 4));
  const categories = (["senior", "junior"] as const)
    .map((c) => ({ c, rows: records.filter((r) => r.category === c) }))
    .filter((x) => x.rows.length);
  const hand = records.some((r) => r.hand);

  return (
    <>
      <PageHero kicker={t.navCompete} title={t.recordsTitle} intro={t.recordsIntro}>
        <p className="inline-flex items-center gap-2 rounded-md bg-night/40 px-3 py-1.5 text-sm font-bold">
          <span className="size-2 rounded-full bg-gold" aria-hidden /> {fill(t.recordsAsOf, { date: formatDate(lang, info.asOf) })}
        </p>
      </PageHero>
      <div className="bg-night text-white">
        <Container className="flex flex-col gap-16 py-12 sm:py-16">
          {categories.map(({ c, rows }) => (
            <section key={c} aria-label={c === "senior" ? t.recordSenior : t.recordJunior}>
              {categories.length > 1 && <h2 className="display mb-8 text-3xl sm:text-4xl ta:text-2xl">{c === "senior" ? t.recordSenior : t.recordJunior}</h2>}
              <div className="record-heads" aria-hidden><span /><span>{t.men}</span><span>{t.women}</span></div>
              <Table rows={rows} lang={lang} t={t} fresh={fresh} />
            </section>
          ))}
          {hand && <p className="text-sm text-white/60">{t.recordsHand}</p>}
        </Container>
      </div>
    </>
  );
}

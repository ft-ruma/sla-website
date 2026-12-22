import Image from "next/image";
import { Container, PageHero } from "@/components/PageHero";
import { COMMITTEE, COMMITTEE_SIZE, type CommitteeMember } from "@/content/committee";
import { fill, type Lang } from "@/lib/i18n";
import { pageLang, pageMeta, type LangParams } from "@/lib/page";

export async function generateMetadata({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  return pageMeta(lang, "/committee", t.committeeTitle, t.committeeIntro);
}

const nameIn = (m: CommitteeMember, lang: Lang) => (lang !== "en" && m.local?.[lang]) || m.name || "";
/** What the photo shows: the name, or the role while the name is to come. */
const label = (m: CommitteeMember, lang: Lang) => nameIn(m, lang) || m.role[lang];

// "Bimal Wijayasinghe" -> "BW", for members whose photo has not arrived yet
const initials = (name: string) =>
  name.split(/[\s.]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

function Portrait({ m, lang, sizes, priority }: { m: CommitteeMember; lang: Lang; sizes: string; priority?: boolean }) {
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[1.25rem] bg-brand">
      {m.photo ? (
        <Image src={m.photo} alt={label(m, lang)} fill sizes={sizes} priority={priority}
          className="object-cover transition duration-500 group-hover:scale-[1.03]" />
      ) : (
        <span aria-hidden className="display absolute inset-0 grid place-items-center text-5xl text-gold">{initials(m.name ?? m.role.en)}</span>
      )}
    </div>
  );
}

export default async function CommitteePage({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  const [lead, ...rest] = COMMITTEE;
  const missing = COMMITTEE_SIZE - COMMITTEE.length;
  return (
    <>
      <PageHero kicker={t.navOrganisation} title={t.committeeTitle} intro={t.committeeIntro} />
      <Container className="flex flex-col gap-12 py-12 sm:py-16">
        {lead && (
          <section aria-label={lead.role[lang]} className="group reveal grid items-center gap-6 sm:grid-cols-[minmax(0,16rem)_1fr] sm:gap-10">
            <div className="w-full max-w-64"><Portrait m={lead} lang={lang} sizes="16rem" priority /></div>
            <div>
              <p className="label mb-3 text-accent">{lead.role[lang]}</p>
              <h2 className="display text-[2rem] leading-tight text-ink sm:text-5xl ta:text-[1.5rem] sm:ta:text-4xl">{nameIn(lead, lang)}</h2>
            </div>
          </section>
        )}
        {rest.length > 0 && (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
            {rest.map((m) => (
              <li key={m.photo ?? m.name ?? m.role.en} className="group reveal">
                <Portrait m={m} lang={lang} sizes="(min-width: 1024px) 16rem, (min-width: 640px) 30vw, 45vw" />
                {m.name && <p className="mt-3 text-lg leading-snug font-bold text-ink">{nameIn(m, lang)}</p>}
                <p className={m.name ? "text-sm font-semibold text-muted" : "mt-3 text-lg leading-snug font-bold text-ink"}>{m.role[lang]}</p>
              </li>
            ))}
          </ul>
        )}
        {missing > 0 && (
          <p className="max-w-2xl border-t border-line pt-6 text-muted">{fill(t.committeeMore, { count: String(missing) })}</p>
        )}
      </Container>
    </>
  );
}

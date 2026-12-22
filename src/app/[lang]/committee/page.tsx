import Image from "next/image";
import { Container, PageHero } from "@/components/PageHero";
import { COMMITTEE, COMMITTEE_SIZE, groupOf, type CommitteeGroup, type CommitteeMember } from "@/content/committee";
import { fill, type Lang } from "@/lib/i18n";
import { pageLang, pageMeta, type LangParams } from "@/lib/page";
import { SITE_URL } from "@/lib/portal";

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

const GRID_SIZES = "(min-width: 1024px) 14rem, (min-width: 640px) 30vw, 45vw";

function Portrait({ m, lang, sizes, priority }: { m: CommitteeMember; lang: Lang; sizes: string; priority?: boolean }) {
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[1.25rem] bg-sand">
      {m.photo ? (
        <Image src={m.photo} alt={label(m, lang)} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <span aria-hidden className="display absolute inset-0 grid place-items-center bg-brand text-5xl text-gold">{initials(m.name ?? m.role.en)}</span>
      )}
      {/* A hairline edge, so photos with white backgrounds still read as cards */}
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-ink/10 ring-inset" />
    </div>
  );
}

function MemberCard({ m, lang }: { m: CommitteeMember; lang: Lang }) {
  return (
    <li className="reveal">
      <Portrait m={m} lang={lang} sizes={GRID_SIZES} />
      {m.name && <p className="mt-3 text-base leading-snug font-bold text-ink sm:text-lg">{nameIn(m, lang)}</p>}
      <p className={m.name ? "mt-0.5 text-sm font-semibold text-muted" : "mt-3 text-base leading-snug font-bold text-ink sm:text-lg"}>{m.role[lang]}</p>
    </li>
  );
}

export default async function CommitteePage({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  const inGroup = (g: CommitteeGroup) => COMMITTEE.filter((m) => groupOf(m) === g);
  const [lead] = inGroup("lead");
  const sections = [
    { id: "office-bearers", title: t.committeeOffice, members: inGroup("office") },
    { id: "executive-committee", title: t.committeeExco, members: inGroup("exco") },
    { id: "committee-members", title: t.committeeMembers, members: inGroup("member") },
  ].filter((s) => s.members.length > 0);
  const missing = COMMITTEE_SIZE - COMMITTEE.length;

  // Lets search engines show who leads the association
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsOrganization",
    name: "Sri Lanka Athletics",
    url: SITE_URL,
    sport: "Athletics",
    member: COMMITTEE.filter((m) => m.name).map((m) => ({
      "@type": "OrganizationRole",
      roleName: m.role.en,
      member: { "@type": "Person", name: m.name, ...(m.photo && { image: `${SITE_URL}${m.photo}` }) },
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageHero kicker={t.navOrganisation} title={t.committeeTitle} intro={t.committeeIntro} />
      <Container className="flex flex-col gap-14 py-12 sm:gap-20 sm:py-16">
        {lead && (
          <section aria-labelledby="committee-lead" className="reveal grid overflow-hidden rounded-[1.5rem] bg-sand sm:grid-cols-[minmax(0,18rem)_1fr]">
            <div className="relative aspect-[4/5] w-full bg-sand">
              {lead.photo && (
                <Image src={lead.photo} alt={label(lead, lang)} fill priority sizes="(min-width: 640px) 18rem, 100vw" className="object-cover" />
              )}
            </div>
            <div className="flex flex-col justify-center gap-3 p-6 sm:p-10 lg:p-14">
              <p className="label text-accent">{lead.role[lang]}</p>
              <h2 id="committee-lead" className="display text-[2rem] leading-[1.05] text-ink sm:text-5xl lg:text-6xl ta:text-[1.5rem] sm:ta:text-4xl">{nameIn(lead, lang)}</h2>
              <p className="mt-2 max-w-md text-muted">{t.siteName}</p>
              <span aria-hidden className="mt-4 h-1.5 w-16 rounded-full bg-gold" />
            </div>
          </section>
        )}
        {sections.map((s) => (
          <section key={s.id} aria-labelledby={s.id}>
            <div className="mb-6 flex items-end justify-between gap-4 border-b border-line pb-4 sm:mb-8">
              <h2 id={s.id} className="display text-2xl leading-tight text-ink sm:text-3xl ta:text-xl sm:ta:text-2xl">{s.title}</h2>
              {s.members.length > 1 && (
                <span className="shrink-0 rounded-full bg-sand px-3 py-1 text-sm font-semibold text-muted">
                  {fill(t.committeeCount, { count: String(s.members.length) })}
                </span>
              )}
            </div>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-5">
              {s.members.map((m) => <MemberCard key={m.photo ?? m.name ?? m.role.en} m={m} lang={lang} />)}
            </ul>
          </section>
        ))}
        {missing > 0 && (
          <p className="rounded-[1.25rem] border border-dashed border-line px-6 py-5 text-muted">{fill(t.committeeMore, { count: String(missing) })}</p>
        )}
      </Container>
    </>
  );
}

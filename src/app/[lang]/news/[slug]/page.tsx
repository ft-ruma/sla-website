import { notFound } from "next/navigation";
import { ArrowLink } from "@/components/bits";
import { JsonLd } from "@/components/JsonLd";
import { Container, PageHero } from "@/components/PageHero";
import { fileUrl, getNews } from "@/lib/cms";
import type { Dict } from "@/lib/dict/en";
import { formatDate, getDict, isLang } from "@/lib/i18n";
import { pageMeta, SHARE_IMAGE } from "@/lib/page";
import { SITE_URL } from "@/lib/portal";

type Params = { params: Promise<{ lang: string; slug: string }> };

export const revalidate = 300;

async function load(params: Params["params"]) {
  const { lang, slug } = await params;
  const item = (await getNews()).find((n) => n.slug === slug);
  if (!isLang(lang) || !item) notFound();
  return { lang, t: getDict(lang), item };
}

export async function generateMetadata({ params }: Params) {
  const { lang, item } = await load(params);
  return pageMeta(lang, `/news/${item.slug}`, item.title[lang], item.summary[lang], item.image && fileUrl(item.image));
}

export default async function Article({ params }: Params) {
  const { lang, t, item } = await load(params);
  const [first, ...rest] = item.body[lang];
  const article = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: item.title[lang],
    description: item.summary[lang],
    datePublished: item.date,
    inLanguage: lang,
    url: `${SITE_URL}/${lang}/news/${item.slug}`,
    image: `${SITE_URL}${item.image ? fileUrl(item.image) : SHARE_IMAGE}`,
    publisher: { "@type": "SportsOrganization", "@id": `${SITE_URL}/#organization`, name: "Sri Lanka Athletics", url: `${SITE_URL}/`, logo: `${SITE_URL}/brand/sla-logo.png` },
  };
  return (
    <>
      <JsonLd data={article} />
      <PageHero
        kicker={`${t[`newsCat_${item.category}` as keyof Dict]} · ${formatDate(lang, item.date)}`}
        title={item.title[lang]}
        intro={item.summary[lang]}
      />
      <Container className="py-12">
        <article className="max-w-2xl">
          {item.image && (
            // eslint-disable-next-line @next/next/no-img-element -- served from the CMS; keep the file's own ratio
            <img src={`/api/cms/file/${item.image}`} alt="" className="mb-8 h-auto w-full rounded-3xl object-contain" />
          )}
          {first && <p className="mb-6 text-xl leading-relaxed text-ink/90">{first}</p>}
          {rest.map((p, i) => <p key={i} className="mb-5 text-lg leading-relaxed text-ink/85">{p}</p>)}
        </article>
        <ArrowLink href={`/${lang}/news`} className="mt-6">{t.backToNews}</ArrowLink>
      </Container>
    </>
  );
}

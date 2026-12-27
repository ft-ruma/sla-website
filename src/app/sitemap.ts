import type { MetadataRoute } from "next";
import { getCompetitions, getNews } from "@/lib/cms";
import { LANGS } from "@/lib/langs";
import { languageLinks } from "@/lib/page";
import { SITE_URL } from "@/lib/portal";

const STATIC = ["", "/news", "/calendar", "/results", "/rankings", "/records", "/committee", "/athletes", "/clubs", "/coaches",
  "/development", "/anti-doping", "/about", "/downloads", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [news, competitions] = await Promise.all([getNews(), getCompetitions()]);
  const paths: { path: string; lastModified?: string }[] = [
    ...STATIC.map((path) => ({ path })),
    ...news.map((n) => ({ path: `/news/${n.slug}`, lastModified: n.date })),
    ...competitions.map((c) => ({ path: `/competitions/${c.id}` })),
  ];
  // one entry per language, each listing the others, as Google asks for multilingual sites
  return paths.flatMap(({ path, lastModified }) => LANGS.map((lang) => ({
    url: `${SITE_URL}/${lang}${path}`,
    ...(lastModified && { lastModified }),
    alternates: { languages: languageLinks(path) },
  })));
}

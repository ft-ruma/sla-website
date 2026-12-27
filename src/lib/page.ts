import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDict, isLang, LANGS, type Lang } from "./i18n";
import { SITE_URL } from "./portal";

export type LangParams = { params: Promise<{ lang: string }> };

/** Resolve the language segment of a page, or 404 for an unknown one. */
export async function pageLang(params: LangParams["params"]) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return { lang, t: getDict(lang) };
}

export const langParams = () => LANGS.map((lang) => ({ lang }));

/** Shown when a page is shared or listed without a photo of its own (1200 × 630). */
export const SHARE_IMAGE = "/brand/og-default.jpg";

/** Every language version of /{lang}{path}; x-default is the bare path, which sends visitors to their language. */
export function languageLinks(path: string) {
  return {
    ...Object.fromEntries(LANGS.map((l) => [l, `${SITE_URL}/${l}${path}`])),
    "x-default": `${SITE_URL}${path || "/"}`,
  };
}

/** Title, description, hreflang alternates and share preview for a page at /{lang}{path}. */
export function pageMeta(lang: Lang, path: string, title: string, description?: string, image?: string): Metadata {
  const t = getDict(lang);
  const desc = description ?? t.metaDescription;
  const url = `${SITE_URL}/${lang}${path}`;
  const images = [{ url: image ?? SHARE_IMAGE, ...(image ? {} : { width: 1200, height: 630 }), alt: title }];
  return {
    title: path === "" ? `${t.siteName} · ${t.siteTagline}` : `${title} · ${t.siteName}`,
    description: desc,
    alternates: { canonical: url, languages: languageLinks(path) },
    openGraph: { title, description: desc, url, siteName: t.siteName, locale: OG_LOCALE[lang], type: "website", images },
    twitter: { card: "summary_large_image", title, description: desc, images: images.map((i) => i.url) },
  };
}

const OG_LOCALE: Record<Lang, string> = { si: "si_LK", ta: "ta_LK", en: "en_LK" };

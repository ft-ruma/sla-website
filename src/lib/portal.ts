import type { Lang } from "./i18n";

/** The registration portal, served by this site at /form (see next.config.ts). */
const FORM = "/form";
/** The site's public address: canonical links, the sitemap and share previews use it. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL
  || (process.env.NODE_ENV === "production" ? "https://www.srilankaathletics.lk" : "http://localhost:3001")).replace(/\/$/, "");

/**
 * Links into the registration portal. It is a separate application, so these
 * are plain <a> links (a full page load), never next/link. ?lang= opens the
 * form in the page's language; the portal remembers it and drops it.
 */
export const portal = {
  athlete: (lang: Lang) => `${FORM}/athletes?lang=${lang}`,
  coach: (lang: Lang) => `${FORM}/coaches?lang=${lang}`,
  home: (lang: Lang) => `${FORM}?lang=${lang}`,
};

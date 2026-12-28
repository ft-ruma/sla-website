import { ORGANIZATION } from "@/content/organization";

type Org = typeof ORGANIZATION;
const filled = (s: string | undefined) => (s ?? "").trim() !== "";

/**
 * schema.org SportsOrganization (a kind of Organization) for Google's
 * Organization guidelines: name, url, logo, and only the details that are
 * filled in. https://developers.google.com/search/docs/appearance/structured-data/organization
 */
export function organizationSchema(siteUrl: string, org: Org = ORGANIZATION) {
  const id = `${siteUrl}/#organization`;
  const contacts = org.contacts.filter((c) => filled(c.telephone) || filled(c.email));
  return {
    "@type": "SportsOrganization",
    "@id": id,
    name: org.name,
    ...(org.alternateName.length ? { alternateName: org.alternateName } : {}),
    ...(filled(org.legalName) ? { legalName: org.legalName } : {}),
    url: `${siteUrl}/`,
    logo: {
      "@type": "ImageObject",
      "@id": `${siteUrl}/#logo`,
      url: `${siteUrl}${org.logo.path}`,
      contentUrl: `${siteUrl}${org.logo.path}`,
      width: org.logo.width,
      height: org.logo.height,
      caption: org.name,
    },
    image: { "@id": `${siteUrl}/#logo` },
    description: org.description,
    sport: "Athletics",
    ...(filled(org.foundingDate) ? { foundingDate: org.foundingDate } : {}),
    areaServed: { "@type": "Country", name: "Sri Lanka" },
    ...(org.address ? { address: { "@type": "PostalAddress", ...org.address } } : {}),
    ...(contacts.length ? {
      contactPoint: contacts.map((c) => ({
        "@type": "ContactPoint",
        contactType: c.contactType,
        ...(filled(c.telephone) ? { telephone: c.telephone } : {}),
        ...(filled(c.email) ? { email: c.email } : {}),
        areaServed: "LK",
        availableLanguage: c.availableLanguage?.length ? c.availableLanguage : ["Sinhala", "Tamil", "English"],
      })),
    } : {}),
    ...(org.sameAs.length ? { sameAs: org.sameAs } : {}),
    ...(org.memberOf.length ? { memberOf: org.memberOf.map((m) => ({ "@type": "SportsOrganization", name: m.name, url: m.url })) } : {}),
  };
}

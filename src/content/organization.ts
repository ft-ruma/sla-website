// Sri Lanka Athletics as search engines describe it (the home page's
// Organization structured data, for Google's knowledge panel and logo).
// Only add details SLA has confirmed: an empty field is left out of the
// page, never guessed. Check changes at https://search.google.com/test/rich-results

export type OrgContact = {
  /** What the line is for, e.g. "customer service", "media enquiries", "registrations". */
  contactType: string;
  /** International format: +94 11 268 2329 */
  telephone?: string;
  email?: string;
  /** Languages spoken on this line. */
  availableLanguage?: string[];
};

export const ORGANIZATION = {
  name: "Sri Lanka Athletics",
  /** Other names people search for. */
  alternateName: ["SLA"] as string[],
  /** The registered name, if it differs from the name above. */
  legalName: "",
  /** Year founded, e.g. "1922". */
  foundingDate: "",
  /** Square logo, at least 112 × 112 pixels, on this site. */
  logo: { path: "/brand/sla-logo.png", width: 447, height: 447 },
  description: "The national governing body for athletics in Sri Lanka.",
  /** Postal address, or null. */
  address: null as null | { streetAddress: string; addressLocality: string; postalCode?: string; addressCountry: "LK" },
  contacts: [] as OrgContact[],
  /** Official profiles only: Facebook, Instagram, YouTube, X, TikTok, LinkedIn, Wikipedia... */
  sameAs: [] as string[],
  /** Bodies SLA is a member of. */
  memberOf: [
    { name: "World Athletics", url: "https://worldathletics.org" },
    { name: "Asian Athletics Association", url: "https://www.asianathletics.org" },
  ],
};

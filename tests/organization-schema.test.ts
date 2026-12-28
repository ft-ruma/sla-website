import { describe, expect, it } from "vitest";
import { ORGANIZATION } from "@/content/organization";
import { organizationSchema } from "@/lib/organization-schema";

const SITE = "https://www.srilankaathletics.lk";

/** Every string in the data, with where it is. */
function strings(v: unknown, at = "$"): [string, string][] {
  if (typeof v === "string") return [[at, v]];
  if (Array.isArray(v)) return v.flatMap((x, i) => strings(x, `${at}[${i}]`));
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => strings(x, `${at}.${k}`));
  return [];
}

describe("Organization structured data", () => {
  it("has what Google needs and no empty or relative values", () => {
    const o = organizationSchema(SITE);
    expect(JSON.parse(JSON.stringify(o))).toEqual(o);
    expect(o).toMatchObject({ "@type": "SportsOrganization", name: "Sri Lanka Athletics", url: `${SITE}/` });
    expect(o.logo).toMatchObject({ "@type": "ImageObject", url: `${SITE}/brand/sla-logo.png` });
    expect(o.logo.width).toBeGreaterThanOrEqual(112);
    for (const [at, s] of strings(o)) {
      expect(s.trim(), at).not.toBe("");
      if (/url|sameAs|@id/i.test(at)) expect(s, at).toMatch(/^https:\/\//);
    }
  });

  it("adds contact points, address and profiles only when filled in", () => {
    expect(organizationSchema(SITE, { ...ORGANIZATION, contacts: [{ contactType: "customer service" }] })).not.toHaveProperty("contactPoint");
    const o = organizationSchema(SITE, {
      ...ORGANIZATION,
      legalName: "Example Legal Name", foundingDate: "1922",
      address: { streetAddress: "1 Example Road", addressLocality: "Colombo", addressCountry: "LK" },
      contacts: [{ contactType: "customer service", telephone: "+94 11 000 0000", email: "info@example.org" }],
      sameAs: ["https://www.facebook.com/example"],
    });
    expect(o).toMatchObject({
      legalName: "Example Legal Name", foundingDate: "1922",
      address: { "@type": "PostalAddress", addressCountry: "LK" },
      contactPoint: [{ "@type": "ContactPoint", contactType: "customer service", telephone: "+94 11 000 0000", email: "info@example.org", areaServed: "LK" }],
      sameAs: ["https://www.facebook.com/example"],
    });
  });

  it("lists only https profile links", () => {
    for (const url of ORGANIZATION.sameAs) expect(url).toMatch(/^https:\/\/[^\s]+$/);
  });
});

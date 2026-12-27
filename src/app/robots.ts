import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/portal";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/*/athlete/", "/*/account", "/*/sign-in", "/admin", "/form/admin", "/form/api"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

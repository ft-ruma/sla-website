import path from "node:path";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

// The registration portal is its own app (repo ft-ruma/SLA). The website
// serves it at /form (Next.js multi-zones): the portal is built with
// basePath "/form" and every /form address is forwarded to it, so visitors
// stay on this site. Its pages carry their own security headers.
const PORTAL_ORIGIN = (process.env.PORTAL_ORIGIN || "https://sla.ascendit.dev").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // The website is its own project even while it sits inside the registry repo.
  outputFileTracingRoot: path.resolve(import.meta.dirname),
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // editors upload photos (5 MB) and PDFs (15 MB) through server actions in /admin
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  // The site moved from slaweb.ascendit.dev; that address now sends visitors and
  // search engines to the same page on the real domain (permanent, 308).
  async redirects() {
    return ["slaweb.ascendit.dev", "www.slaweb.ascendit.dev"].map((host) => ({
      source: "/:path*",
      has: [{ type: "host" as const, value: host }],
      destination: "https://www.srilankaathletics.lk/:path*",
      permanent: true,
    }));
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/form", destination: `${PORTAL_ORIGIN}/form` },
        { source: "/form/:path*", destination: `${PORTAL_ORIGIN}/form/:path*` },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        // everything except /form, which is the portal's
        source: "/((?!form(?:/|$)).*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;

import { NextResponse, type NextRequest } from "next/server";
import { PORTAL_ORIGIN, portalHeaders } from "@/lib/forward-ip";
import { DEFAULT_LANG, LANG_COOKIE, LANGS, isLang, type Lang } from "@/lib/langs";

// Every page lives under /si, /ta or /en. Anything else is sent to the
// visitor's remembered language, then their browser language, then Sinhala.
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === "/form" || pathname.startsWith("/form/")) return toPortal(req);
  const first = pathname.split("/")[1];
  if (isLang(first)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = `/${pickLang(req)}${pathname === "/" ? "" : pathname}`;
  url.search = search;
  return NextResponse.redirect(url);
}

// /form is the registration portal (see next.config.ts). Pages, API calls and
// staff actions go to it with the visitor's IP signed in (lib/forward-ip.ts).
// Its static files need no IP and use the plain rewrite in next.config.ts.
async function toPortal(req: NextRequest) {
  const secret = process.env.FORWARD_IP_SECRET;
  if (!secret || req.nextUrl.pathname.startsWith("/form/_next/")) return NextResponse.next();
  const target = new URL(PORTAL_ORIGIN + req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.rewrite(target, { request: { headers: await portalHeaders(req.headers, secret) } });
}

function pickLang(req: NextRequest): Lang {
  const saved = req.cookies.get(LANG_COOKIE)?.value;
  if (isLang(saved)) return saved;
  const accept = req.headers.get("accept-language")?.toLowerCase() ?? "";
  for (const part of accept.split(",")) {
    const code = part.trim().slice(0, 2);
    if ((LANGS as readonly string[]).includes(code)) return code as Lang;
  }
  return DEFAULT_LANG;
}

export const config = {
  matcher: [
    "/((?!_next|api|admin|form|brand|media|icon.png|apple-icon.png|favicon.ico|robots.txt|sitemap.xml).*)",
    "/form",
    "/form/:path*",
  ],
};

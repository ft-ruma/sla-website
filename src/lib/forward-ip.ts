// The website serves the registration portal at /form by forwarding each
// request to it. Vercel does not pass a visitor's IP across that hop: the
// portal would see the website's proxy address for everyone, so its rate
// limits and Turnstile check would treat all visitors as one. The website
// therefore sends the visitor's IP in its own headers, signed with a secret
// both projects share (FORWARD_IP_SECRET). The portal trusts the IP only when
// the signature is valid and recent (SLA/src/lib/guard.ts, forwardedIp).
// Edge-safe: Web Crypto only.

export const PORTAL_ORIGIN = (process.env.PORTAL_ORIGIN || "https://sla.ascendit.dev").replace(/\/+$/, "");

export const FORWARD_HEADERS = {
  ip: "x-sla-client-ip",
  time: "x-sla-client-ip-time",
  sig: "x-sla-client-ip-sig",
} as const;

/** The visitor's IP as Vercel's edge reports it for a direct connection. */
export function visitorIp(headers: Headers): string | null {
  const ip =
    headers.get("x-vercel-forwarded-for")?.split(",")[0] ??
    headers.get("x-forwarded-for")?.split(",")[0] ??
    headers.get("x-real-ip") ??
    "";
  return ip.trim() || null;
}

/** Hex HMAC-SHA256 of "v1\n<ip>\n<unix seconds>", the format the portal checks. */
export async function signForward(secret: string, ip: string, time: number): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`v1\n${ip}\n${time}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Request headers for the portal: the visitor's own, minus any forged forward headers, plus the signed IP. */
export async function portalHeaders(incoming: Headers, secret: string | undefined, now = Date.now()): Promise<Headers> {
  const headers = new Headers(incoming);
  for (const h of Object.values(FORWARD_HEADERS)) headers.delete(h);
  const ip = visitorIp(incoming);
  if (secret && secret.length >= 32 && ip) {
    const time = Math.floor(now / 1000);
    headers.set(FORWARD_HEADERS.ip, ip);
    headers.set(FORWARD_HEADERS.time, String(time));
    headers.set(FORWARD_HEADERS.sig, await signForward(secret, ip, time));
  }
  return headers;
}

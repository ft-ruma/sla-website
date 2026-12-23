import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { FORWARD_HEADERS, portalHeaders, signForward, visitorIp } from "../src/lib/forward-ip";

const SECRET = "test-forward-secret-0123456789abcdef";
const NOW = Date.UTC(2026, 11, 23, 10, 0, 0);

describe("signed visitor IP for the portal", () => {
  it("signs v1\\n<ip>\\n<time> with HMAC-SHA256, the format the portal checks", async () => {
    const expected = createHmac("sha256", SECRET).update("v1\n203.0.113.7\n1798020000").digest("hex");
    expect(await signForward(SECRET, "203.0.113.7", 1798020000)).toBe(expected);
  });

  it("takes the visitor IP from Vercel's headers", () => {
    expect(visitorIp(new Headers({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "10.0.0.1" }))).toBe("203.0.113.7");
    expect(visitorIp(new Headers({ "x-forwarded-for": "203.0.113.8, 10.0.0.1" }))).toBe("203.0.113.8");
    expect(visitorIp(new Headers({ "x-real-ip": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(visitorIp(new Headers())).toBeNull();
  });

  it("replaces forward headers a visitor sends with the website's own", async () => {
    const forged = new Headers({
      "x-forwarded-for": "203.0.113.7",
      [FORWARD_HEADERS.ip]: "198.51.100.1",
      [FORWARD_HEADERS.time]: "1",
      [FORWARD_HEADERS.sig]: "f".repeat(64),
      cookie: "a=b",
    });
    const h = await portalHeaders(forged, SECRET, NOW);
    expect(h.get(FORWARD_HEADERS.ip)).toBe("203.0.113.7");
    expect(h.get(FORWARD_HEADERS.time)).toBe(String(NOW / 1000));
    expect(h.get(FORWARD_HEADERS.sig)).toBe(await signForward(SECRET, "203.0.113.7", NOW / 1000));
    expect(h.get("cookie")).toBe("a=b");
  });

  it("sends no forward headers without a 32+ character secret", async () => {
    const forged = new Headers({ "x-forwarded-for": "203.0.113.7", [FORWARD_HEADERS.ip]: "198.51.100.1" });
    for (const secret of [undefined, "short"]) {
      const h = await portalHeaders(forged, secret, NOW);
      expect(h.get(FORWARD_HEADERS.ip)).toBeNull();
      expect(h.get(FORWARD_HEADERS.sig)).toBeNull();
    }
  });
});

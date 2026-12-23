import { beforeAll, describe, expect, it } from "vitest";
import {
  base32Decode, base32Encode, codeAt, hashRecoveryCode, looksLikeRecoveryCode, matchCode, newRecoveryCodes, newSecret,
  otpauthUri, seal, stepAt, twoFactorKeySet, unseal,
} from "@/lib/totp";

beforeAll(() => {
  process.env.CMS_2FA_KEY = "test-cms-2fa-key-only-not-for-production-123456";
});

// RFC 6238 appendix B, SHA-1, with the RFC's ASCII key "12345678901234567890"
const RFC_KEY = Buffer.from("12345678901234567890");

describe("time-based codes", () => {
  it("match the RFC 6238 test vectors (8 digits)", () => {
    expect(codeAt(RFC_KEY, Math.floor(59 / 30), 8)).toBe("94287082");
    expect(codeAt(RFC_KEY, Math.floor(1111111109 / 30), 8)).toBe("07081804");
    expect(codeAt(RFC_KEY, Math.floor(1234567890 / 30), 8)).toBe("89005924");
    expect(codeAt(RFC_KEY, Math.floor(2000000000 / 30), 8)).toBe("69279037");
  });

  it("round-trip base32 keys", () => {
    const secret = newSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(secret))).toBe(secret);
    expect(base32Decode("gezd gnbv")).toEqual(base32Decode("GEZDGNBV"));
  });

  it("accept the current code and one step either side, each step once", () => {
    const key = base32Decode(newSecret());
    const now = Date.UTC(2026, 11, 23, 12, 0, 10);
    const step = stepAt(now);
    expect(matchCode(key, codeAt(key, step), null, now)).toBe(step);
    expect(matchCode(key, codeAt(key, step - 1), null, now)).toBe(step - 1);
    expect(matchCode(key, codeAt(key, step + 1), null, now)).toBe(step + 1);
    expect(matchCode(key, codeAt(key, step - 2), null, now)).toBeNull();
    // used already
    expect(matchCode(key, codeAt(key, step), step, now)).toBeNull();
    expect(matchCode(key, codeAt(key, step + 1), step, now)).toBe(step + 1);
    // spaces are fine, other text is not
    const c = codeAt(key, step);
    expect(matchCode(key, `${c.slice(0, 3)} ${c.slice(3)}`, null, now)).toBe(step);
    expect(matchCode(key, "12345", null, now)).toBeNull();
    expect(matchCode(key, "abcdef", null, now)).toBeNull();
  });

  it("make an otpauth link Google Authenticator reads", () => {
    const uri = otpauthUri("editor@example.org", "JBSWY3DPEHPK3PXP");
    expect(uri).toBe(
      "otpauth://totp/SLA%20Website%3Aeditor%40example.org?secret=JBSWY3DPEHPK3PXP&issuer=SLA%20Website&algorithm=SHA1&digits=6&period=30",
    );
  });
});

describe("sealed keys and recovery codes", () => {
  it("seal keys so the database copy is unreadable and tamper-evident", () => {
    const secret = newSecret();
    const sealed = seal(secret);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain(secret);
    expect(unseal(sealed)).toBe(secret);
    const parts = sealed.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => unseal(parts.join("."))).toThrow();
  });

  it("refuse to seal without a long enough CMS_2FA_KEY", () => {
    const saved = process.env.CMS_2FA_KEY;
    process.env.CMS_2FA_KEY = "short";
    try {
      expect(twoFactorKeySet()).toBe(false);
      expect(() => seal("X")).toThrow(/CMS_2FA_KEY/);
    } finally {
      process.env.CMS_2FA_KEY = saved;
    }
    expect(twoFactorKeySet()).toBe(true);
  });

  it("make ten distinct recovery codes, hashed with the key", () => {
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) {
      expect(c).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
      expect(looksLikeRecoveryCode(c)).toBe(true);
    }
    expect(looksLikeRecoveryCode("123456")).toBe(false);
    // typed in lower case or without the dash still matches
    expect(hashRecoveryCode(codes[0].toLowerCase().replace("-", " "))).toBe(hashRecoveryCode(codes[0]));
    expect(hashRecoveryCode(codes[0])).toMatch(/^[a-f0-9]{64}$/);
  });
});

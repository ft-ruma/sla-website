import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Two-step sign-in for website editors (/admin): time-based one-time codes
// (RFC 6238, the six-digit codes of Google Authenticator, Microsoft
// Authenticator, 1Password and others) and one-time recovery codes. Same
// scheme as the registration portal's staff sign-in, under its own key.
//
// The authenticator key is stored sealed with CMS_2FA_KEY (AES-256-GCM), so
// a copy of the database alone cannot produce codes. Recovery codes are
// stored as keyed hashes.

const STEP_SECONDS = 30;
const DIGITS = 6;
/** Codes from one step before or after are accepted, for clock drift. */
const DRIFT_STEPS = 1;
const ISSUER = "SLA Website";
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const twoFactorKeySet = () => (process.env.CMS_2FA_KEY?.length ?? 0) >= 32;

function editorKey() {
  const secret = process.env.CMS_2FA_KEY;
  if (!secret || secret.length < 32) {
    throw new Error("CMS_2FA_KEY must be set to at least 32 random characters.");
  }
  return secret;
}

export function base32Encode(bytes: Uint8Array) {
  let bits = 0, value = 0, out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string) {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of clean) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error("Not base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** The code for one 30-second step (RFC 4226 dynamic truncation, HMAC-SHA1). */
export function codeAt(key: Buffer, step: number, digits = DIGITS) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", key).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  const n = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return String(n).padStart(digits, "0");
}

export const stepAt = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

/**
 * The step a code belongs to, or null. A code is accepted once: its step
 * must be later than the last step used.
 */
export function matchCode(key: Buffer, code: string, lastStep: number | null, now = Date.now()) {
  const given = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(given)) return null;
  const current = stepAt(now);
  for (let d = -DRIFT_STEPS; d <= DRIFT_STEPS; d++) {
    const step = current + d;
    if (lastStep !== null && step <= lastStep) continue;
    if (timingSafeEqual(Buffer.from(codeAt(key, step)), Buffer.from(given))) return step;
  }
  return null;
}

/** A new 160-bit authenticator key, as base32 for the app. */
export const newSecret = () => base32Encode(randomBytes(20));

export function otpauthUri(email: string, secret: string) {
  const label = encodeURIComponent(`${ISSUER}:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

const sealKey = () => createHash("sha256").update(`totp-seal\n${editorKey()}`).digest();

/** "v1.<iv>.<tag>.<ciphertext>", base64url. */
export function seal(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealKey(), iv);
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function unseal(sealed: string) {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Unknown sealed key format");
  const decipher = createDecipheriv("aes-256-gcm", sealKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

// --- recovery codes -------------------------------------------------------

export const RECOVERY_CODE_COUNT = 10;

/** Ten codes like "K7Q2M-X9DPA" (50 random bits each). */
export function newRecoveryCodes() {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const s = base32Encode(randomBytes(7)).slice(0, 10);
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
}

export const normalizeRecoveryCode = (code: string) => code.toUpperCase().replace(/[^A-Z2-7]/g, "");
export const looksLikeRecoveryCode = (code: string) => normalizeRecoveryCode(code).length === 10;

export function hashRecoveryCode(code: string) {
  return createHmac("sha256", `recovery\n${editorKey()}`).update(normalizeRecoveryCode(code)).digest("hex");
}

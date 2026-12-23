import "server-only";
import { tokenHash } from "./cms-auth";
import { sql } from "./db";
import { hashRecoveryCode, newRecoveryCodes, newSecret, seal, unseal } from "./totp";

// Two-step sign-in for website editors, through the functions in db/cms.sql.
// The database finds the editor from the session and accepts each code step
// once; the key and the codes are checked here, where CMS_2FA_KEY lives.

async function session() {
  const hash = await tokenHash();
  if (!hash || !sql) throw new Error("Not signed in");
  return { hash, db: sql };
}

/** The authenticator key waiting for its first code (the same one after a reload), or null once set up. */
export async function pendingSecret() {
  const { hash, db } = await session();
  const [row] = await db<{ key: string | null }[]>`SELECT web.cms_2fa_start(${hash}, ${seal(newSecret())}) AS key`;
  return row?.key ? unseal(row.key) : null;
}

export type KeyState = { secret: string | null; lastStep: number | null; enabled: boolean; locked: boolean };

/** The key to check a code against: the live one, or the one being set up. */
export async function keyState(): Promise<KeyState | null> {
  const { hash, db } = await session();
  const [row] = await db<{ sealed: string | null; last_step: string | null; enabled: boolean; locked: boolean }[]>`
    SELECT sealed, last_step::text, enabled, locked FROM web.cms_2fa_key(${hash})`;
  if (!row) return null;
  return {
    secret: row.sealed ? unseal(row.sealed) : null,
    lastStep: row.last_step === null ? null : Number(row.last_step),
    enabled: row.enabled,
    locked: row.locked,
  };
}

export async function recordFailure(kind: "setup" | "code" | "recovery" | "new_codes") {
  const { hash, db } = await session();
  await db`SELECT web.cms_2fa_fail(${hash}, ${kind})`;
}

/** Turns two-step sign-in on with the step of the first code. Returns the recovery codes, shown once. */
export async function enable(step: number) {
  const { hash, db } = await session();
  const codes = newRecoveryCodes();
  const [row] = await db<{ ok: boolean }[]>`
    SELECT web.cms_2fa_enable(${hash}, ${step}, ${codes.map(hashRecoveryCode)}::text[]) AS ok`;
  return row?.ok ? codes : null;
}

export async function pass(step: number) {
  const { hash, db } = await session();
  const [row] = await db<{ ok: boolean }[]>`SELECT web.cms_2fa_pass(${hash}, ${step}) AS ok`;
  return row?.ok === true;
}

/** Recovery codes left after using this one, or null if it is wrong or used. */
export async function recover(code: string) {
  const { hash, db } = await session();
  const [row] = await db<{ left: number }[]>`SELECT web.cms_2fa_recover(${hash}, ${hashRecoveryCode(code)}) AS left`;
  return row && row.left >= 0 ? row.left : null;
}

export async function replaceCodes(step: number) {
  const { hash, db } = await session();
  const codes = newRecoveryCodes();
  const [row] = await db<{ ok: boolean }[]>`
    SELECT web.cms_2fa_new_codes(${hash}, ${step}, ${codes.map(hashRecoveryCode)}::text[]) AS ok`;
  return row?.ok ? codes : null;
}

export async function codesLeft() {
  const { hash, db } = await session();
  const [row] = await db<{ n: number }[]>`SELECT web.cms_2fa_codes_left(${hash}) AS n`;
  return row?.n ?? 0;
}

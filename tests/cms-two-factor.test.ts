import { readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Two-step sign-in in db/cms.sql, called as the website's web_reader role.
// Needs a throwaway database (it is wiped):
//   CMS_TEST_DATABASE_URL=postgres://postgres@localhost:5546/cms2fa_test npm test
const url = process.env.CMS_TEST_DATABASE_URL;
// it drops the web and web_cms schemas: never point it at a real database
if (url && !new URL(url).pathname.endsWith("_test")) {
  throw new Error("CMS_TEST_DATABASE_URL must name a throwaway database whose name ends in _test.");
}

const SALT = "a".repeat(32);
const DERIVED = "b".repeat(128);
const hashes = (n: number, seed: string) =>
  Array.from({ length: n }, (_, i) => (seed + i.toString(16)).padEnd(64, "0").slice(0, 64));

describe.skipIf(!url)("website editors: two-step sign-in in the database", () => {
  let admin: postgres.Sql;
  let app: postgres.Sql;

  const signIn = async (email: string, token: string) =>
    (await app<{ ok: boolean }[]>`SELECT web.cms_sign_in(${email}, ${DERIVED}, ${token}) AS ok`)[0].ok;
  const session = async (token: string) => (await app`SELECT * FROM web.cms_session(${token})`)[0];
  const save = async (token: string, key = "n1") =>
    (await app<{ ok: boolean }[]>`
      SELECT web.cms_save(${token}, 'news', ${key}, '{"t":1}'::jsonb, true, NULL, 0) AS ok`)[0].ok;
  const start = async (token: string, sealed: string) =>
    (await app<{ k: string | null }[]>`SELECT web.cms_2fa_start(${token}, ${sealed}) AS k`)[0].k;
  const enable = async (token: string, step: number, codes = hashes(10, "c")) =>
    (await app<{ ok: boolean }[]>`SELECT web.cms_2fa_enable(${token}, ${step}, ${codes}::text[]) AS ok`)[0].ok;
  const pass = async (token: string, step: number) =>
    (await app<{ ok: boolean }[]>`SELECT web.cms_2fa_pass(${token}, ${step}) AS ok`)[0].ok;
  const recover = async (token: string, hash: string) =>
    (await app<{ n: number }[]>`SELECT web.cms_2fa_recover(${token}, ${hash}) AS n`)[0].n;

  async function addEditor(email: string, role: "owner" | "editor") {
    await admin`INSERT INTO web_cms.editor (email, display_name, role, password_hash, must_change_password)
                VALUES (${email}, ${email}, ${role}, ${`scrypt-v1$${SALT}$${DERIVED}`}, false)`;
  }

  /** Signs in and sets up two-step sign-in, as a new editor would. */
  async function enrolled(email: string, token: string, step = 1000) {
    expect(await signIn(email, token)).toBe(true);
    expect(await start(token, `v1.key.of.${email}`)).toBe(`v1.key.of.${email}`);
    expect(await enable(token, step)).toBe(true);
  }

  beforeAll(async () => {
    admin = postgres(url!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`DROP SCHEMA IF EXISTS web_cms CASCADE; DROP SCHEMA IF EXISTS web CASCADE;`);
    const file = readFileSync(path.join(import.meta.dirname, "../db/cms.sql"), "utf8");
    await admin.unsafe(file);
    await admin.unsafe(file); // safe to run again
    app = postgres(url!, { max: 1, onnotice: () => {} });
    await app`SET ROLE web_reader`;
    await addEditor("owner@example.org", "owner");
    await addEditor("editor@example.org", "editor");
    await admin`INSERT INTO web_cms.item (kind, key, doc, published) VALUES ('news', 'draft', '{}', false)`;
  });

  afterAll(async () => {
    await app?.end();
    await admin?.end();
  });

  it("refuses a password-only session for every change and for drafts", async () => {
    expect(await signIn("owner@example.org", "t-pw")).toBe(true);
    expect(await session("t-pw")).toMatchObject({ email: "owner@example.org", totp_enabled: false, mfa_ok: false });
    expect(await save("t-pw")).toBe(false);
    const [{ items }] = await app`SELECT web.cms_items('news', ${"t-pw"}) AS items`;
    expect(items).toEqual([]);
    expect(await app`SELECT * FROM web.cms_audit(${"t-pw"}, 10)`).toHaveLength(0);
    expect(await app`SELECT * FROM web.cms_editors(${"t-pw"})`).toHaveLength(0);
    const [{ ok }] = await app`SELECT web.cms_change_password(${"t-pw"}, ${`scrypt-v1$${SALT}$${"c".repeat(128)}`}) AS ok`;
    expect(ok).toBe(false);
    const [{ id }] = await app`SELECT web.cms_upload(${"t-pw"}, 'a.pdf', 'application/pdf', ${Buffer.from("%PDF")}) AS id`;
    expect(id).toBeNull();
    const [{ r }] = await app`SELECT web.cms_editor_create(${"t-pw"}, 'x@example.org', 'X', 'owner', ${`scrypt-v1$${SALT}$${DERIVED}`}) AS r`;
    expect(r).toBe("forbidden");
  });

  it("cannot skip set-up: no code step before a key is offered and confirmed", async () => {
    expect(await pass("t-pw", 5)).toBe(false);
    expect(await enable("t-pw", 5)).toBe(false); // nothing pending yet
    expect(await start("t-pw", "v1.first")).toBe("v1.first");
    expect(await start("t-pw", "v1.second")).toBe("v1.first"); // a reload shows the same key
    const [key] = await app`SELECT * FROM web.cms_2fa_key(${"t-pw"})`;
    expect(key).toMatchObject({ sealed: "v1.first", enabled: false, locked: false });
    expect(await enable("t-pw", 1000, hashes(9, "c"))).toBe(false); // ten recovery codes, always
  });

  it("turns on with the first code and lets that session in", async () => {
    expect(await enable("t-pw", 1000)).toBe(true);
    expect(await session("t-pw")).toMatchObject({ totp_enabled: true, mfa_ok: true });
    expect(await save("t-pw")).toBe(true);
    expect(await start("t-pw", "v1.again")).toBeNull(); // the key cannot be replaced by a password-only session
    const [key] = await app`SELECT * FROM web.cms_2fa_key(${"t-pw"})`;
    expect(key).toMatchObject({ sealed: "v1.first", enabled: true });
    const [{ n }] = await app`SELECT web.cms_2fa_codes_left(${"t-pw"}) AS n`;
    expect(n).toBe(10);
  });

  it("asks every new session for a code, and accepts each step once", async () => {
    expect(await signIn("owner@example.org", "t-2")).toBe(true);
    expect(await session("t-2")).toMatchObject({ totp_enabled: true, mfa_ok: false });
    expect(await save("t-2")).toBe(false);
    expect(await pass("t-2", 1000)).toBe(false); // the step used to turn it on
    expect(await pass("t-2", 1001)).toBe(true);
    expect(await save("t-2")).toBe(true);
    expect(await signIn("owner@example.org", "t-3")).toBe(true);
    expect(await pass("t-3", 1001)).toBe(false); // replayed
    expect(await pass("t-3", 999)).toBe(false); // older
    expect(await save("t-3")).toBe(false);
  });

  it("accepts each recovery code once", async () => {
    const [first] = hashes(10, "c");
    expect(await recover("t-3", first)).toBe(9);
    expect(await save("t-3")).toBe(true);
    expect(await signIn("owner@example.org", "t-4")).toBe(true);
    expect(await recover("t-4", first)).toBe(-1);
    expect(await recover("t-4", "f".repeat(64))).toBe(-1);
    expect(await save("t-4")).toBe(false);
  });

  it("stops the second step after 10 wrong codes in 15 minutes", async () => {
    for (let i = 0; i < 10; i++) await app`SELECT web.cms_2fa_fail(${"t-4"}, 'code')`;
    const [key] = await app`SELECT * FROM web.cms_2fa_key(${"t-4"})`;
    expect(key.locked).toBe(true);
    expect(await pass("t-4", 2000)).toBe(false);
    expect(await recover("t-4", hashes(10, "c")[1])).toBe(-1);
    const [{ n }] = await admin`SELECT count(*)::int AS n FROM web_cms.audit WHERE action = '2fa_failed'`;
    expect(n).toBe(10);
    await admin`DELETE FROM web_cms.mfa_failure`;
    expect(await pass("t-4", 2000)).toBe(true);
  });

  it("makes new recovery codes only after the second step", async () => {
    expect(await signIn("owner@example.org", "t-5")).toBe(true);
    const fresh = hashes(10, "d");
    const [before] = await app`SELECT web.cms_2fa_new_codes(${"t-5"}, ${3000}, ${fresh}::text[]) AS ok`;
    expect(before.ok).toBe(false);
    const [after] = await app`SELECT web.cms_2fa_new_codes(${"t-4"}, ${3000}, ${fresh}::text[]) AS ok`;
    expect(after.ok).toBe(true);
    expect(await recover("t-5", hashes(10, "c")[2])).toBe(-1); // the old codes stopped working
    expect(await recover("t-5", fresh[0])).toBe(9);
  });

  it("lets an owner reset another editor's two-step sign-in, not their own", async () => {
    await enrolled("editor@example.org", "e-1");
    const [{ r: notOwner }] = await app`SELECT web.cms_editor_reset_2fa(${"e-1"}, (SELECT id FROM web.cms_session(${"t-4"}))) AS r`;
    expect(notOwner).toBe("forbidden");
    const editors = await app`SELECT email, totp_enabled FROM web.cms_editors(${"t-4"}) ORDER BY email`;
    expect(editors).toEqual([
      { email: "editor@example.org", totp_enabled: true },
      { email: "owner@example.org", totp_enabled: true },
    ]);
    const editorId = (await session("e-1")).id;
    const [{ r: self }] = await app`SELECT web.cms_editor_reset_2fa(${"t-4"}, (SELECT id FROM web.cms_session(${"t-4"}))) AS r`;
    expect(self).toBe("self");
    const [{ r }] = await app`SELECT web.cms_editor_reset_2fa(${"t-4"}, ${editorId}::uuid) AS r`;
    expect(r).toBe("ok");
    expect(await session("e-1")).toBeUndefined(); // signed out
    expect(await signIn("editor@example.org", "e-2")).toBe(true);
    expect(await session("e-2")).toMatchObject({ totp_enabled: false, mfa_ok: false });
    expect(await start("e-2", "v1.new.phone")).toBe("v1.new.phone");
    const [{ n }] = await admin`SELECT count(*)::int AS n FROM web_cms.audit WHERE action = 'reset_2fa'`;
    expect(n).toBe(1);
  });

  it("keeps web_reader away from the tables, keys included", async () => {
    await expect(app`SELECT totp_secret FROM web_cms.editor`).rejects.toThrow(/permission denied/);
    await expect(app`SELECT * FROM web_cms.recovery_code`).rejects.toThrow(/permission denied/);
    await expect(app`UPDATE web_cms.session SET mfa_at = now()`).rejects.toThrow(/permission denied/);
  });

  it("logs the two-step events in the audit log", async () => {
    const rows = await admin<{ action: string }[]>`SELECT DISTINCT action FROM web_cms.audit WHERE action LIKE '2fa_%' ORDER BY 1`;
    expect(rows.map((r) => r.action)).toEqual([
      "2fa_enabled", "2fa_failed", "2fa_passed", "2fa_recovery_code_used", "2fa_recovery_codes_replaced",
    ]);
  });
});

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// Coach photos are public only when the coach says so (db/member_dashboard.sql).
// Runs in its own throwaway database, wiped each time:
//   PHOTO_TEST_DATABASE_URL=postgres://postgres@localhost:5546/photo_test npm test
const url = process.env.PHOTO_TEST_DATABASE_URL;
const root = path.join(import.meta.dirname, "..");
const migrations = process.env.MIGRATIONS_DIR ?? path.join(root, "../db");
if (url && !new URL(url).pathname.endsWith("_test")) {
  throw new Error("PHOTO_TEST_DATABASE_URL must name a throwaway database whose name ends in _test.");
}

describe.skipIf(!url || !existsSync(migrations))("coach photos in the database", () => {
  let admin: postgres.Sql, app: postgres.Sql, photo: string, certificate: string;
  const ID = "C-ONE";
  const listed = async () => (await app<{ photo: string }[]>`SELECT * FROM web.coach_photos(${[ID, "C-NONE"]}::text[])`).map((r) => r.photo);
  const bytes = async (id: string) => (await app<{ d: Buffer | null }[]>`SELECT web.coach_photo(${id}::uuid) AS d`)[0].d;
  const privacy = async (p: object) => (await app<{ ok: boolean }[]>`SELECT web.member_set_privacy('tok', ${ID}, ${app.json(p as never)}) AS ok`)[0].ok;

  beforeAll(async () => {
    admin = postgres(url!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`DROP SCHEMA IF EXISTS web_entry, web_cms, web_auth, web, slaa CASCADE;
                        DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;`);
    const portal = readdirSync(migrations).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort();
    for (const f of [...portal, "seed_reference.sql"]) await admin.unsafe(readFileSync(path.join(migrations, f), "utf8"));
    for (const f of ["public_views.sql", "member_auth.sql", "member_dashboard.sql", "member_dashboard.sql"]) {
      await admin.unsafe(readFileSync(path.join(root, "db", f), "utf8"));
    }
    await admin`INSERT INTO slaa.member (slaa_id, postal_id, full_name, name_with_initials, date_of_birth, gender, district, email, status, consent_version, consent_at)
                VALUES (${ID}, 'PC1', 'Coach One', 'C. One', '1980-01-01', 'M', 'Galle', 'one@example.org', 'verified', 'v1', now())`;
    await admin`INSERT INTO slaa.coach (slaa_id) VALUES (${ID})`;
    const doc = async (kind: string) => (await admin<{ id: string }[]>`
      INSERT INTO slaa.coach_document (upload_key, coach_id, file_name, content_type, size_bytes, sha256, data, attached_at, kind)
      VALUES (${"k-" + kind}, ${ID}, 'a.png', 'image/png', 3, 'x', ${Buffer.from("abc")}, now(), ${kind}) RETURNING id`)[0].id;
    photo = await doc("photo");
    certificate = await doc("certificate");
    await admin`INSERT INTO web_auth.session (token_hash, user_id, expires_at)
                SELECT 'tok', id, now() + interval '1 day' FROM web_auth.users WHERE email = 'one@example.org'`;
    app = postgres(url!, { max: 1, onnotice: () => {} });
    await app`SET ROLE web_reader`;
  }, 60_000);
  beforeEach(() => admin`UPDATE slaa.member SET privacy = '{}', status = 'verified'`);
  afterAll(async () => { await app?.end(); await admin?.end(); });

  it("keeps a photo private until the coach turns it on", async () => {
    expect(await listed()).toEqual([]);
    expect(await bytes(photo)).toBeNull();
    expect(await privacy({ show_photo: true })).toBe(true);
    expect(await listed()).toEqual([photo]);
    expect((await bytes(photo))?.toString()).toBe("abc");
  });

  it("hides it again when turned off, unlisted or no longer verified", async () => {
    await privacy({ show_photo: true, hide_profile: true });
    expect(await bytes(photo)).toBeNull();
    await privacy({ show_photo: true });
    await admin`UPDATE slaa.member SET status = 'suspended'`;
    expect(await listed()).toEqual([]);
    await admin`UPDATE slaa.member SET status = 'verified'`;
    await privacy({});
    expect(await bytes(photo)).toBeNull();
  });

  it("never serves a certificate, and web_reader cannot read the files itself", async () => {
    await privacy({ show_photo: true });
    expect(await bytes(certificate)).toBeNull();
    await expect(app`SELECT data FROM slaa.coach_document`).rejects.toThrow(/permission denied/);
    await expect(app`SELECT web_auth.public_photo(${ID})`).rejects.toThrow(/permission denied/);
  });

  it("tells the coach's dashboard there is a photo to show", async () => {
    const [{ d }] = await app<{ d: { photo: boolean } }[]>`SELECT web.member_dashboard('tok', ${ID}) AS d`;
    expect(d.photo).toBe(true);
  });

  it("lets a coach change and remove their own photo only", async () => {
    const set = async (token: string, data: Buffer | null) =>
      (await app<{ r: string }[]>`SELECT web.member_set_photo(${token}, ${ID}, ${data}::bytea) AS r`)[0].r;
    const own = async (token: string) => (await app<{ d: Buffer | null }[]>`SELECT web.member_photo(${token}, ${ID}) AS d`)[0].d;
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 1, 2]);
    expect(await set("stranger", jpeg)).toBe("failed");
    expect(await own("stranger")).toBeNull();
    expect(await set("tok", Buffer.from("%PDF-1.4"))).toBe("invalid");
    await privacy({ show_photo: true });
    expect(await set("tok", jpeg)).toBe("ok");
    expect((await own("tok"))?.equals(jpeg)).toBe(true);
    const [current] = await listed();
    expect((await bytes(current))?.equals(jpeg)).toBe(true);
    expect(await bytes(photo)).toBeNull(); // the old one is gone
    // removing it also turns the switch off, so a later photo starts private
    expect(await set("tok", null)).toBe("ok");
    expect(await set("tok", jpeg)).toBe("ok");
    expect(await listed()).toEqual([]);
    expect(await admin`SELECT 1 FROM slaa.coach_document WHERE kind = 'certificate'`).toHaveLength(1);
    for (let i = 0; i < 8; i++) expect(await set("tok", jpeg)).toBe("ok");
    expect(await set("tok", jpeg)).toBe("limited");
  });
});

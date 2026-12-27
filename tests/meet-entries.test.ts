import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// Meet entries in db/meet_entries.sql, called as the website's web_reader
// role, on top of the registration portal's real tables. Needs a throwaway
// database (it is wiped) and the portal's migrations, which sit beside the
// website in the registry repo (../db):
//   ENTRIES_TEST_DATABASE_URL=postgres://postgres@localhost:5546/entries_test npm test
// From a separate checkout, point MIGRATIONS_DIR at the portal's db folder.
const url = process.env.ENTRIES_TEST_DATABASE_URL;
const root = path.join(import.meta.dirname, "..");
const migrations = process.env.MIGRATIONS_DIR ?? path.join(root, "../db");
if (url && !new URL(url).pathname.endsWith("_test")) {
  throw new Error("ENTRIES_TEST_DATABASE_URL must name a throwaway database whose name ends in _test.");
}

const YEAR = new Date().getFullYear() + 1;
const MEET = "test-open";
const DEADLINE_OK = `${YEAR}-01-31`;

describe.skipIf(!url || !existsSync(migrations))("meet entries in the database", () => {
  let admin: postgres.Sql;
  let app: postgres.Sql;

  // members: an adult athlete, a 16-year-old (U18), a pending athlete, a coach
  const ADULT = "A-ADULT", YOUTH = "A-YOUTH", PENDING = "A-PEND", COACH = "C-COACH", OTHER = "A-OTHER";
  const EDITOR = "e-editor";

  const asApp = <T,>(q: (db: postgres.Sql) => Promise<T>) => q(app);
  const save = (token: string, actor: string, athlete: string, events: unknown, answers: unknown = {}, meet = MEET) =>
    asApp(async (db) => (await db<{ r: string }[]>`
      SELECT web.entry_save(${token}, ${actor}, ${meet}, ${athlete}, ${db.json(events as never)}, ${db.json(answers as never)}) AS r`)[0].r);
  const form = (token: string, actor: string, meet = MEET) =>
    asApp(async (db) => (await db<{ f: { athletes: { athlete_id: string; entry: unknown }[] } & Record<string, unknown> | null }[]>`SELECT web.entry_form(${token}, ${actor}, ${meet}) AS f`)[0].f);
  const setup = (token: string, opts: { open?: boolean; max?: number; offers?: string[]; questions?: unknown[]; meet?: string } = {}) =>
    asApp(async (db) => (await db<{ r: string }[]>`
      SELECT web.cms_entry_setup_save(${token}, ${opts.meet ?? MEET}, ${opts.open ?? true}, ${opts.max ?? 2},
        ${opts.offers ?? ["100m-M-open", "100m-M-U18", "200m-M-open", "LJ-M-open", "100m-F-open"]}::text[],
        ${db.json((opts.questions ?? [{ id: "q1", label: "T-shirt size", kind: "choice", options: ["S", "M", "L"], required: true }]) as never)},
        ${"Bring your SLA ID card."}) AS r`)[0].r);

  async function member(id: string, dob: string, gender: "M" | "F", email: string, status = "verified", kind: "athlete" | "coach" = "athlete") {
    await admin`INSERT INTO slaa.member (slaa_id, postal_id, full_name, name_with_initials, date_of_birth, gender, district, email, status, consent_version, consent_at)
                VALUES (${id}, ${"P" + id.replace(/\W/g, "")}, ${"Full " + id}, ${"N. " + id}, ${dob}, ${gender}, 'Colombo', ${email}, ${status}, 'v1', now())`;
    if (kind === "athlete") await admin`INSERT INTO slaa.athlete (slaa_id, club_category, represents_club_or_force, forces_membership_type, forces_service_id) VALUES (${id}, 'ARMY', true, 'REGULAR_SERVICE', ${"S" + id})`;
    else await admin`INSERT INTO slaa.coach (slaa_id) VALUES (${id})`;
  }

  async function memberSession(email: string, token: string) {
    const [u] = await admin<{ id: number }[]>`SELECT id FROM web_auth.users WHERE email = ${email}`;
    const id = u?.id ?? (await admin<{ id: number }[]>`INSERT INTO web_auth.users (email) VALUES (${email}) RETURNING id`)[0].id;
    await admin`INSERT INTO web_auth.session (token_hash, user_id, expires_at) VALUES (${token}, ${id}, now() + interval '1 day')`;
  }

  beforeAll(async () => {
    admin = postgres(url!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`DROP SCHEMA IF EXISTS web_entry, web_cms, web_auth, web, slaa CASCADE;
                        DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;`);
    const portal = readdirSync(migrations).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort();
    for (const f of [...portal, "seed_reference.sql"]) await admin.unsafe(readFileSync(path.join(migrations, f), "utf8"));
    for (const f of ["public_views.sql", "member_auth.sql", "member_dashboard.sql", "cms.sql", "meet_entries.sql", "meet_entries.sql"]) {
      await admin.unsafe(readFileSync(path.join(root, "db", f), "utf8"));
    }
    app = postgres(url!, { max: 1, onnotice: () => {} });
    await app`SET ROLE web_reader`;
  });

  beforeEach(async () => {
    await admin.unsafe(`TRUNCATE web_entry.entry, web_entry.meet, web_cms.item, web_cms.audit, web_cms.session,
                        web_auth.session, slaa.athlete_coach, slaa.athlete_event, slaa.audit_log RESTART IDENTITY CASCADE;
                        DELETE FROM web_cms.editor; DELETE FROM slaa.athlete; DELETE FROM slaa.coach; DELETE FROM slaa.member;
                        DELETE FROM web_auth.users;`);
    await member(ADULT, `${YEAR - 25}-03-01`, "M", "adult@example.org");
    await member(YOUTH, `${YEAR - 16}-03-01`, "M", "youth@example.org");
    await member(PENDING, `${YEAR - 25}-03-01`, "M", "pending@example.org", "pending");
    await member(OTHER, `${YEAR - 25}-03-01`, "F", "other@example.org");
    await member(COACH, `${YEAR - 45}-03-01`, "M", "coach@example.org", "verified", "coach");
    await admin`INSERT INTO slaa.athlete_coach (athlete_id, coach_id, relationship_type, is_approved_by_coach, review_status)
                VALUES (${YOUTH}, ${COACH}, 'CURRENT', true, 'approved')`;
    await admin`INSERT INTO slaa.athlete_event (athlete_id, event_code, rank, personal_best) VALUES (${ADULT}, '100m', 1, '10.52')`;
    for (const [email, token] of [["adult@example.org", "m-adult"], ["youth@example.org", "m-youth"],
      ["pending@example.org", "m-pending"], ["coach@example.org", "m-coach"], ["other@example.org", "m-other"]]) {
      await memberSession(email, token);
    }
    await admin`INSERT INTO web_cms.item (kind, key, doc, published) VALUES
      ('competition', ${MEET}, ${admin.json({ id: MEET, name: { en: "Test Open", si: "Test Open", ta: "Test Open" },
        start: `${YEAR}-02-10`, end: `${YEAR}-02-11`, venue: "Diyagama", district: "Colombo", category: "national",
        entryDeadline: DEADLINE_OK })}, true)`;
    const [ed] = await admin<{ id: string }[]>`
      INSERT INTO web_cms.editor (email, display_name, role, password_hash, must_change_password)
      VALUES ('editor@example.org', 'Editor', 'editor', ${`scrypt-v1$${"a".repeat(32)}$${"b".repeat(128)}`}, false) RETURNING id`;
    await admin`INSERT INTO web_cms.session (token_hash, editor_id, expires_at, mfa_at) VALUES (${EDITOR}, ${ed.id}, now() + interval '1 hour', now())`;
    await admin`INSERT INTO web_cms.session (token_hash, editor_id, expires_at) VALUES ('e-password-only', ${ed.id}, now() + interval '1 hour')`;
  });

  afterAll(async () => {
    await app?.end();
    await admin?.end();
  });

  it("lets only an editor past two-step sign-in set up entries, and needs a deadline to open", async () => {
    expect(await setup("e-password-only")).toBe("denied");
    expect(await setup("m-adult")).toBe("denied");
    expect(await setup(EDITOR, { meet: "no-such-meet" })).toBe("no_competition");
    expect(await setup(EDITOR, { offers: ["100m-M-U99"] })).toBe("invalid");
    expect(await setup(EDITOR, { offers: ["NOPE-M-open"] })).toBe("invalid");
    expect(await setup(EDITOR, { questions: [{ id: "q1", label: "Pick", kind: "choice", options: ["only one"], required: true }] })).toBe("invalid");
    expect(await setup(EDITOR)).toBe("ok");
    expect(await setup(EDITOR)).toBe("ok"); // saving again updates
    await admin`UPDATE web_cms.item SET doc = doc - 'entryDeadline' WHERE key = ${MEET}`;
    expect(await setup(EDITOR)).toBe("no_deadline");
    expect(await setup(EDITOR, { open: false })).toBe("ok");
    const [log] = await admin`SELECT actor, action, target FROM web_cms.audit ORDER BY id LIMIT 1`;
    expect(log).toMatchObject({ actor: "editor@example.org", action: "entry_setup", target: MEET });
  });

  it("shows open meets publicly, and closes after the deadline or when switched off", async () => {
    expect(await setup(EDITOR)).toBe("ok");
    const open = () => asApp((db) => db<{ competition_key: string }[]>`SELECT * FROM web.entry_open_meets()`);
    expect((await open()).map((r) => r.competition_key)).toEqual([MEET]);
    await admin`UPDATE web_cms.item SET doc = jsonb_set(doc, '{entryDeadline}', '"2000-01-01"') WHERE key = ${MEET}`;
    expect(await open()).toEqual([]);
    expect(await save("m-adult", ADULT, ADULT, [{ offer: "100m-M-open", mark: "" }], { q1: "M" })).toBe("closed");
    await admin`UPDATE web_cms.item SET doc = jsonb_set(doc, '{entryDeadline}', ${admin.json(DEADLINE_OK)}) WHERE key = ${MEET}`;
    expect(await setup(EDITOR, { open: false })).toBe("ok");
    expect(await open()).toEqual([]);
    await admin`UPDATE web_cms.item SET published = false WHERE key = ${MEET}`;
    expect(await setup(EDITOR)).toBe("ok");
    expect(await open()).toEqual([]);
  });

  it("offers each athlete only the events their gender and age group allow", async () => {
    expect(await setup(EDITOR)).toBe("ok");
    const adult = (await form("m-adult", ADULT))!;
    expect(adult.athletes).toHaveLength(1);
    expect(adult.athletes[0]).toMatchObject({ athlete_id: ADULT, self: true, offers: ["100m-M-open", "200m-M-open", "LJ-M-open"], pbs: { "100m": "10.52" } });
    const youth = (await form("m-youth", YOUTH))!;
    expect(youth.athletes[0]).toMatchObject({ offers: ["100m-M-open", "100m-M-U18", "200m-M-open", "LJ-M-open"] });
    const woman = (await form("m-other", OTHER))!;
    expect(woman.athletes[0]).toMatchObject({ offers: ["100m-F-open"] });
    expect(await save("m-adult", ADULT, ADULT, [{ offer: "100m-M-U18", mark: "" }], { q1: "M" })).toBe("invalid");
    expect(await save("m-other", OTHER, OTHER, [{ offer: "100m-M-open", mark: "" }], { q1: "M" })).toBe("invalid");
  });

  it("checks the number of events, one age group per event, marks and answers", async () => {
    expect(await setup(EDITOR)).toBe("ok");
    const enter = (events: unknown, answers: unknown = { q1: "M" }) => save("m-youth", YOUTH, YOUTH, events, answers);
    expect(await enter([])).toBe("invalid");
    expect(await enter([{ offer: "100m-M-open" }, { offer: "200m-M-open" }, { offer: "LJ-M-open" }])).toBe("too_many");
    expect(await enter([{ offer: "100m-M-open" }, { offer: "100m-M-U18" }])).toBe("invalid");
    expect(await enter([{ mark: "10.9" }])).toBe("invalid");
    expect(await enter([{ offer: "100m-M-U18", mark: "10.9<script>" }])).toBe("invalid");
    expect(await enter([{ offer: "100m-M-U18", mark: "10.90" }], {})).toBe("answers");
    expect(await enter([{ offer: "100m-M-U18", mark: "10.90" }], { q1: "XXL" })).toBe("answers");
    expect(await enter([{ offer: "100m-M-U18", mark: "10.90" }, { offer: "LJ-M-open", mark: "" }], { q1: "M", junk: "x" })).toBe("ok");
    const [e] = await admin`SELECT events, answers, status, entered_by FROM web_entry.entry`;
    expect(e).toMatchObject({ answers: { q1: "M" }, status: "entered", entered_by: YOUTH });
    expect(e.events).toEqual([{ offer: "100m-M-U18", mark: "10.90" }, { offer: "LJ-M-open", mark: "" }]);
    const [log] = await admin`SELECT action, slaa_id FROM slaa.audit_log`;
    expect(log).toMatchObject({ action: "meet_entry_saved", slaa_id: YOUTH });
  });

  it("lets a coach enter their current athletes only, and needs verified records", async () => {
    expect(await setup(EDITOR)).toBe("ok");
    const coachForm = (await form("m-coach", COACH))!;
    expect(coachForm.athletes.map((a: { athlete_id: string }) => a.athlete_id)).toEqual([YOUTH]);
    expect(await save("m-coach", COACH, YOUTH, [{ offer: "100m-M-U18", mark: "" }], { q1: "S" })).toBe("ok");
    expect(await save("m-coach", COACH, ADULT, [{ offer: "100m-M-open", mark: "" }], { q1: "S" })).toBe("not_allowed");
    // someone else's record, or a record not on this session
    expect(await save("m-adult", YOUTH, YOUTH, [{ offer: "100m-M-U18", mark: "" }], { q1: "S" })).toBe("not_allowed");
    expect(await form("m-adult", COACH)).toBeNull();
    // a pending athlete cannot enter
    expect(await save("m-pending", PENDING, PENDING, [{ offer: "100m-M-open", mark: "" }], { q1: "S" })).toBe("not_allowed");
    // the athlete sees the coach's entry and can change it
    const youth = (await form("m-youth", YOUTH))!;
    expect(youth.athletes[0].entry).toMatchObject({ by_coach: true, entered_by: COACH, status: "entered" });
    // a link that ended stops the coach
    await admin`UPDATE slaa.athlete_coach SET relationship_type = 'PAST'`;
    expect(await save("m-coach", COACH, YOUTH, [{ offer: "100m-M-U18", mark: "" }], { q1: "S" })).toBe("not_allowed");
  });

  it("lets editors list and decide entries without private details, and a change resets the decision", async () => {
    expect(await setup(EDITOR)).toBe("ok");
    expect(await save("m-adult", ADULT, ADULT, [{ offer: "100m-M-open", mark: "10.52" }], { q1: "L" })).toBe("ok");
    const list = () => asApp((db) => db`SELECT * FROM web.cms_entries(${EDITOR}, ${MEET})`);
    const rows = await list();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ athlete_id: ADULT, name: `N. ${ADULT}`, club: "Sri Lanka Army Sports Club", status: "entered", by_coach: false });
    expect(Object.keys(rows[0]).sort()).toEqual(["answers", "athlete_id", "by_coach", "club", "district", "entered_by",
      "entered_by_name", "events", "gender", "id", "name", "note", "status", "updated_at"]);
    expect(await asApp((db) => db`SELECT * FROM web.cms_entries('e-password-only', ${MEET})`)).toEqual([]);

    const decide = (token: string, status: string, note = "") =>
      asApp(async (db) => (await db<{ ok: boolean }[]>`SELECT web.cms_entry_decide(${token}, ${rows[0].id}, ${status}, ${note}) AS ok`)[0].ok);
    expect(await decide("m-adult", "accepted")).toBe(false);
    expect(await decide(EDITOR, "maybe")).toBe(false);
    expect(await decide(EDITOR, "rejected", "Entry standard not met")).toBe(true);
    expect((await form("m-adult", ADULT))!.athletes[0].entry).toMatchObject({ status: "rejected", note: "Entry standard not met" });
    // an offer in use cannot be removed from the set-up
    expect(await setup(EDITOR, { offers: ["200m-M-open"] })).toBe("in_use");
    // changing the entry sends it back for a decision
    expect(await save("m-adult", ADULT, ADULT, [{ offer: "200m-M-open", mark: "" }], { q1: "L" })).toBe("ok");
    expect((await list())[0]).toMatchObject({ status: "entered", note: null });
  });

  it("withdraws before the deadline, and entering again reuses the entry", async () => {
    expect(await setup(EDITOR)).toBe("ok");
    expect(await save("m-adult", ADULT, ADULT, [{ offer: "100m-M-open", mark: "" }], { q1: "L" })).toBe("ok");
    const withdraw = (token: string, actor: string) =>
      asApp(async (db) => (await db<{ ok: boolean }[]>`SELECT web.entry_withdraw(${token}, ${actor}, ${MEET}, ${ADULT}) AS ok`)[0].ok);
    expect(await withdraw("m-youth", YOUTH)).toBe(false);
    expect(await withdraw("m-adult", ADULT)).toBe(true);
    expect(await withdraw("m-adult", ADULT)).toBe(false);
    // a withdrawn offer no longer blocks the set-up
    expect(await setup(EDITOR, { offers: ["200m-M-open"] })).toBe("ok");
    expect(await save("m-adult", ADULT, ADULT, [{ offer: "200m-M-open", mark: "" }], { q1: "L" })).toBe("ok");
    expect(await admin`SELECT status FROM web_entry.entry`).toEqual([{ status: "entered" }]);
  });

  it("keeps a printable PDF per meet, set by editors only, shown to entrants", async () => {
    expect(await setup(EDITOR)).toBe("ok");
    const file = async (type: string) => (await admin<{ id: string }[]>`
      INSERT INTO web_cms.file (name, content_type, size_bytes, data, created_by)
      VALUES ('Entry form.pdf', ${type}, 4, ${Buffer.from("%PDF")}, 'editor@example.org') RETURNING id`)[0].id;
    const pdf = await file("application/pdf"), photo = await file("image/png");
    const attach = (token: string, id: string | null, meet = MEET) =>
      asApp(async (db) => (await db<{ ok: boolean }[]>`SELECT web.cms_entry_form_file(${token}, ${meet}, ${id}::uuid) AS ok`)[0].ok);
    expect(await attach("m-adult", pdf)).toBe(false);
    expect(await attach("e-password-only", pdf)).toBe(false);
    expect(await attach(EDITOR, photo)).toBe(false);
    expect(await attach(EDITOR, pdf, "no-such-meet")).toBe(false);
    expect(await attach(EDITOR, pdf)).toBe(true);
    expect((await form("m-adult", ADULT))?.form_file).toEqual({ id: pdf, name: "Entry form.pdf" });
    const overview = await asApp(async (db) => (await db<{ o: { open: { form_file: unknown }[] } }[]>`SELECT web.entry_overview('m-adult', ${ADULT}) AS o`)[0].o);
    expect(overview.open[0].form_file).toEqual({ id: pdf, name: "Entry form.pdf" });
    expect(await setup(EDITOR)).toBe("ok"); // saving the set-up keeps it
    expect((await form("m-adult", ADULT))?.form_file).toEqual({ id: pdf, name: "Entry form.pdf" });
    expect(await attach(EDITOR, null)).toBe(true);
    expect((await form("m-adult", ADULT))?.form_file).toBeNull();
  });

  it("gives web_reader no direct access to the tables", async () => {
    await expect(asApp((db) => db`SELECT * FROM web_entry.entry`)).rejects.toThrow(/permission denied/);
    await expect(asApp((db) => db`SELECT web_entry.club_of('x')`)).rejects.toThrow(/permission denied/);
  });
});

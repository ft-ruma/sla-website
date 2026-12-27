import "server-only";
import { unstable_cache } from "next/cache";
import { sql } from "./db";
import type { EntryQuestion, EntryStatus } from "./entry-rules";
import type { L10n } from "./i18n";
import { sessionHash } from "./member-auth";
import { MOCK } from "./member-mock";

// Meet entries from the member's side, backed by db/meet_entries.sql. Every
// call passes the session (as its HMAC) and the record acting; the database
// checks the record is the member's and who it may enter.

export type EntryEvent = { offer: string; mark: string };

export type Entry = {
  id: number; events: EntryEvent[]; answers: Record<string, string>; status: EntryStatus; note: string | null;
  entered_by: string; entered_by_name: string | null; by_coach: boolean; updated_at: string;
};

type MeetInfo = {
  key: string; name: L10n; start: string; end: string; venue: string; closes_on: string | null;
  /** The organisers' PDF to print and bring, if any. */
  form_file?: { id: string; name: string } | null;
};

export type EntryOverview = {
  can_enter: boolean;
  open: MeetInfo[];
  entries: (Entry & { key: string; athlete_id: string; athlete_name: string; name: L10n; start: string; open: boolean; form_file?: MeetInfo["form_file"] })[];
};

export type EntryForm = MeetInfo & {
  open: boolean; max_events: number; questions: EntryQuestion[]; note: string | null;
  athletes: { athlete_id: string; name: string; gender: "M" | "F"; self: boolean; offers: string[]; pbs: Record<string, string>; entry: Entry | null }[];
};

/** Not in mock mode: entries need the real database. */
export const entriesAvailable = () => !MOCK && sql !== null;

async function session() {
  const hash = await sessionHash();
  if (!hash || !sql || MOCK) throw new Error("Not signed in");
  return { hash, db: sql };
}

export async function entryOverview(actor: string): Promise<EntryOverview | null> {
  if (!entriesAvailable()) return null;
  const { hash, db } = await session();
  const [row] = await db<{ o: EntryOverview | null }[]>`SELECT web.entry_overview(${hash}, ${actor}) AS o`;
  return row?.o ?? null;
}

export async function entryForm(actor: string, key: string): Promise<EntryForm | null> {
  if (!entriesAvailable()) return null;
  const { hash, db } = await session();
  const [row] = await db<{ f: EntryForm | null }[]>`SELECT web.entry_form(${hash}, ${actor}, ${key}) AS f`;
  return row?.f ?? null;
}

export type SaveResult = "ok" | "closed" | "not_allowed" | "invalid" | "too_many" | "answers";

export async function saveEntry(actor: string, key: string, athlete: string, events: EntryEvent[], answers: Record<string, string>) {
  const { hash, db } = await session();
  const [row] = await db<{ r: SaveResult }[]>`
    SELECT web.entry_save(${hash}, ${actor}, ${key}, ${athlete}, ${db.json(events)}, ${db.json(answers)}) AS r`;
  return row?.r ?? "invalid";
}

export async function withdrawEntry(actor: string, key: string, athlete: string) {
  const { hash, db } = await session();
  const [row] = await db<{ ok: boolean }[]>`SELECT web.entry_withdraw(${hash}, ${actor}, ${key}, ${athlete}) AS ok`;
  return row?.ok === true;
}

/** Competitions taking entries now, by key, with their last day. Public; cached with the CMS. */
export async function openMeets(): Promise<Record<string, string>> {
  if (!sql) return {};
  try {
    return await unstable_cache(async () => {
      const rows = await sql!<{ competition_key: string; closes_on: Date | string }[]>`SELECT * FROM web.entry_open_meets()`;
      return Object.fromEntries(rows.map((r) => [r.competition_key, typeof r.closes_on === "string" ? r.closes_on : r.closes_on.toISOString().slice(0, 10)]));
    }, ["entries", "open"], { tags: ["cms"], revalidate: 300 })();
  } catch (e) {
    // before db/meet_entries.sql is applied there is no such function: no meet takes entries
    console.error("entries: could not read open meets", (e as Error).message);
    return {};
  }
}

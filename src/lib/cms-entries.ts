import "server-only";
import { tokenHash } from "./cms-auth";
import { sql } from "./db";
import type { EntryQuestion, EntryStatus } from "./entry-rules";

// Meet entries in /admin, through db/meet_entries.sql. Every call passes the
// editor's session; the database checks it. Editors see an entrant's name,
// SLA ID, gender, club and district, never their date of birth or contacts.

export type EntrySetup = {
  open: boolean; max_events: number; offers: string[]; questions: EntryQuestion[]; note: string | null;
  /** The PDF entrants print, if one was uploaded. */
  form_file: { id: string; name: string } | null;
  updated_at: string; updated_by: string; is_open: boolean; closes_on: string | null;
  /** Offers somebody has entered: they cannot be taken away. */
  used: string[];
  counts: Record<EntryStatus, number>;
};

export type EntryRow = {
  id: number; athlete_id: string; name: string; gender: "M" | "F"; club: string | null; district: string;
  events: { offer: string; mark: string }[]; answers: Record<string, string>; status: EntryStatus; note: string | null;
  entered_by: string; entered_by_name: string | null; by_coach: boolean; updated_at: Date;
};

async function session() {
  const hash = await tokenHash();
  if (!hash || !sql) throw new Error("Not signed in");
  return { hash, db: sql };
}

/** The set-up, or null when the competition takes no entries (or db/meet_entries.sql is not applied). */
export async function entrySetup(key: string): Promise<EntrySetup | null> {
  const { hash, db } = await session();
  const [row] = await db<{ s: EntrySetup | null }[]>`SELECT web.cms_entry_setup(${hash}, ${key}) AS s`;
  return row?.s ?? null;
}

export type SetupResult = "ok" | "denied" | "no_competition" | "no_deadline" | "invalid" | "in_use";

export async function saveEntrySetup(key: string, setup: { open: boolean; maxEvents: number; offers: string[]; questions: EntryQuestion[]; note: string }) {
  const { hash, db } = await session();
  const [row] = await db<{ r: SetupResult }[]>`
    SELECT web.cms_entry_setup_save(${hash}, ${key}, ${setup.open}, ${setup.maxEvents}, ${setup.offers}::text[],
                                    ${db.json(setup.questions)}, ${setup.note}) AS r`;
  return row?.r ?? "invalid";
}

/** Sets the meet's printable PDF (an uploaded file id), or clears it with null. */
export async function setEntryFormFile(key: string, file: string | null) {
  const { hash, db } = await session();
  const [row] = await db<{ ok: boolean }[]>`SELECT web.cms_entry_form_file(${hash}, ${key}, ${file}::uuid) AS ok`;
  return row?.ok === true;
}

export async function listEntries(key: string): Promise<EntryRow[]> {
  const { hash, db } = await session();
  return db<EntryRow[]>`SELECT * FROM web.cms_entries(${hash}, ${key})`;
}

export async function decideEntry(id: number, status: "entered" | "accepted" | "rejected", note: string) {
  const { hash, db } = await session();
  const [row] = await db<{ ok: boolean }[]>`SELECT web.cms_entry_decide(${hash}, ${id}, ${status}, ${note}) AS ok`;
  return row?.ok === true;
}

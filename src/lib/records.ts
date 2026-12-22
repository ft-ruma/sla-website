import type { NationalRecord } from "@/content/types";
import { EVENTS, formatMark, getEvent } from "./events";
import { parseMarkInput } from "./mark-input";

// National records: reading the list SLA keeps in a spreadsheet, and writing
// a record the way the official list does (hand times with one decimal,
// relay teams with their four runners).

const norm = (s: string) => s.toLowerCase().replace(/×/g, "x").replace(/[^a-z0-9]/g, "");

/** The words the official lists use, besides our own event names. */
const ALIASES: Record<string, string> = {
  marathon: "MAR", shotputt: "SP", "20kmracewalk": "20kmW", "20kmwalk": "20kmW", racewalk: "20kmW",
  steeplechase: "3000mSC", "3000msteeple": "3000mSC", "4x100mrelay": "4x100m", "4x400mrelay": "4x400m",
};
const BY_NAME = new Map<string, string>([
  ...EVENTS.flatMap((e) => [[norm(e.code), e.code], [norm(e.name.en), e.code]] as [string, string][]),
  ...Object.entries(ALIASES),
]);

/** "Shot Putt" → "SP", "20 KM Race Walk" → "20kmW", "110mH" → "110mH". */
export function eventCode(name: string): string | null {
  return BY_NAME.get(norm(name)) ?? null;
}

/** "03.07.2022", "3/7/2022" or "2022-07-03" → "2022-07-03". */
export function recordDate(text: string): string | null {
  const t = text.trim();
  let y: number, m: number, d: number;
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmy = t.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dmy) [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y < 1900 || y > 2100 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** A mark as typed. Times with one decimal, like 14:08.5, were hand-timed and keep their one decimal. */
export function readRecordMark(code: string, text: string): { mark: number; hand?: true } | null {
  const t = text.trim().replace(/\s*(pts|points)\.?$/i, "").replace(",", ".");
  const mark = parseMarkInput(code, t);
  if (mark === null) return null;
  return getEvent(code).measurement === "TIME" && /\.\d$/.test(t) ? { mark, hand: true } : { mark };
}

/** The mark as the official list writes it. */
export function recordMark(r: Pick<NationalRecord, "event" | "mark" | "hand">): string {
  const text = formatMark(r.event, r.mark);
  return r.hand ? text.slice(0, -1) : text;
}

/** "National Team (A, B, C, D)" → the team, and its runners on a line of their own. */
export function relayTeam(athlete: string): { name: string; members: string | null } {
  const m = athlete.match(/^(.*?)\s*\((.+)\)\s*$/);
  return m ? { name: m[1], members: m[2] } : { name: athlete, members: null };
}

/**
 * One record per line, as copied from the records spreadsheet:
 * event, performance, athlete, venue, date, separated by tabs (or "|").
 * A heading line is skipped. Returns the records and the lines it could not read.
 */
export function parseRecordRows(text: string, gender: "M" | "F"): { rows: NationalRecord[]; errors: string[] } {
  const rows: NationalRecord[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line, i) => {
    const cells = line.split(line.includes("\t") ? "\t" : "|").map((c) => c.trim());
    if (i === 0 && /^event$/i.test(cells[0])) return;
    const [name = "", markText = "", athlete = "", venue = "", dateText = ""] = cells;
    const event = eventCode(name);
    const mark = event ? readRecordMark(event, markText) : null;
    const date = recordDate(dateText);
    if (!event || !mark || !athlete || !date) {
      errors.push(`Line ${i + 1}: ${line}${!event ? " (unknown event)" : !mark ? " (performance)" : !athlete ? " (athlete)" : " (date)"}`);
      return;
    }
    if (rows.some((r) => r.event === event)) { errors.push(`Line ${i + 1}: ${name} is listed twice`); return; }
    rows.push({ category: "senior", event, gender, athlete, club: "", ...mark, venue, date, year: Number(date.slice(0, 4)) });
  });
  return { rows, errors };
}

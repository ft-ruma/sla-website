import type { Dict } from "./dict/en";
import { EVENTS, getEvent } from "./events";
import type { Lang } from "./i18n";

// Meet entries: what an offer is ("100m-M-U18": an event, for men or women, in
// an age group) and how it reads. db/meet_entries.sql checks the same rules.

/** Age on 31 December of the meet's year: U18 is 17 or younger then. "open" is any age. */
export const AGE_GROUPS = ["open", "U23", "U20", "U18", "U16", "U14"] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

/** Individual events an athlete can enter. Relays are team entries, not taken here yet. */
export const ENTRY_EVENTS = EVENTS.filter((e) => !e.recordsOnly && !e.code.startsWith("4x") && e.code !== "MAR").map((e) => e.code);

export type Offer = { event: string; gender: "M" | "F"; age: AgeGroup };

export const offerId = (o: Offer) => `${o.event}-${o.gender}-${o.age}`;

export function parseOffer(id: string): Offer | null {
  const [event, gender, age] = id.split("-");
  if (!ENTRY_EVENTS.includes(event) || (gender !== "M" && gender !== "F") || !(AGE_GROUPS as readonly string[]).includes(age)) return null;
  return { event, gender, age: age as AgeGroup };
}

export function ageLabel(t: Dict, age: AgeGroup) {
  return age === "open" ? t.entryAgeOpen : t.entryAgeUnder.replace("{n}", age.slice(1));
}

/** "100m · Men · Under 18" in the page's language. */
export function offerLabel(lang: Lang, t: Dict, id: string) {
  const o = parseOffer(id);
  if (!o) return id;
  return `${getEvent(o.event).name[lang]} · ${o.gender === "M" ? t.men : t.women} · ${ageLabel(t, o.age)}`;
}

export type EntryQuestion = { id: string; label: string; kind: "text" | "yesno" | "choice"; options?: string[]; required: boolean };

export type EntryStatus = "entered" | "accepted" | "rejected" | "withdrawn";

/** Question rows on the admin set-up form; a row keeps its id (q1…q6) so answers stay matched. */
export const QUESTION_ROWS = 6;

/** The age-group columns of the admin grid: from ?ages=, plus those in use, else open only. */
export function ageColumns(param: string | undefined, offers: string[]): AgeGroup[] {
  const fromParam = (param ?? "").split(",").filter((a): a is AgeGroup => (AGE_GROUPS as readonly string[]).includes(a));
  const used = offers.map((o) => parseOffer(o)?.age).filter((a): a is AgeGroup => !!a);
  const chosen = new Set<AgeGroup>(fromParam.length || used.length ? [...fromParam, ...used] : ["open"]);
  return AGE_GROUPS.filter((a) => chosen.has(a));
}

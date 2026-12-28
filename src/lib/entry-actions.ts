"use server";

import { redirect } from "next/navigation";
import { isEnglishText } from "./english";
import { parseOffer } from "./entry-rules";
import * as entries from "./entries";
import { DEFAULT_LANG, isLang } from "./i18n";
import { parseMarkInput } from "./mark-input";
import { isValidSlaaId } from "./slaa-id";

// The meet entry form on the account page. The database checks the session,
// who may be entered, the deadline, the events and the answers; this only
// reads the form and goes back to it with a message.

export type EntryMessage =
  | "entrySaved" | "entryWithdrawn" | "entryClosed" | "entryNotAllowed" | "entryInvalid"
  | "entryTooMany" | "entryAnswers" | "entryMark" | "entryNone" | "entryEnglish" | "failed";

const field = (form: FormData, name: string, max = 200) => String(form.get(name) ?? "").trim().slice(0, max);
const KEY = /^[a-z0-9][a-z0-9_-]{0,119}$/;

function back(form: FormData, message: EntryMessage, ids: { actor: string; meet: string; athlete: string }): never {
  const lang = field(form, "lang");
  const q = new URLSearchParams({ r: ids.actor, view: "entries", msg: message });
  // a saved entry goes back to the list; a problem stays on the form
  if (message !== "entrySaved" && message !== "entryWithdrawn" && ids.meet) {
    q.set("meet", ids.meet);
    if (ids.athlete) q.set("athlete", ids.athlete);
  }
  redirect(`/${isLang(lang) ? lang : DEFAULT_LANG}/account?${q}`);
}

function read(form: FormData) {
  const ids = {
    actor: field(form, "slaaId", 40).toUpperCase(),
    meet: field(form, "meet", 120),
    athlete: field(form, "athleteId", 40).toUpperCase(),
  };
  if (!isValidSlaaId(ids.actor) || !isValidSlaaId(ids.athlete) || !KEY.test(ids.meet)) back(form, "failed", ids);
  return ids;
}

async function attempt<T>(form: FormData, ids: Parameters<typeof back>[2], run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    console.error("entry action failed", (e as Error).message);
    back(form, "failed", ids);
  }
}

export async function saveEntry(form: FormData) {
  const ids = read(form);
  const events: entries.EntryEvent[] = [];
  for (const offer of form.getAll("offer").map(String).slice(0, 20)) {
    const o = parseOffer(offer);
    if (!o) back(form, "entryInvalid", ids);
    const mark = field(form, `mark_${offer}`, 20).replace(",", ".");
    // the mark is optional; when given it must read as a time, distance, height or points
    if (mark && parseMarkInput(o.event, mark) === null) back(form, "entryMark", ids);
    events.push({ offer, mark });
  }
  if (!events.length) back(form, "entryNone", ids);
  const answers: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (/^q[0-9]{1,2}$/.test(k)) answers[k] = String(v).trim().slice(0, 500);
  }
  // answers are written in English only, whatever the page language
  if (!Object.values(answers).every(isEnglishText)) back(form, "entryEnglish", ids);
  const result = await attempt(form, ids, () => entries.saveEntry(ids.actor, ids.meet, ids.athlete, events, answers));
  back(form, ({
    ok: "entrySaved", closed: "entryClosed", not_allowed: "entryNotAllowed", invalid: "entryInvalid",
    too_many: "entryTooMany", answers: "entryAnswers",
  } as const)[result] ?? "failed", ids);
}

export async function withdrawEntry(form: FormData) {
  const ids = read(form);
  const ok = await attempt(form, ids, () => entries.withdrawEntry(ids.actor, ids.meet, ids.athlete));
  back(form, ok ? "entryWithdrawn" : "entryClosed", ids);
}

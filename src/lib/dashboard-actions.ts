"use server";

import { redirect } from "next/navigation";
import { DEFAULT_LANG, isLang } from "./i18n";
import { EVENT_SPECS } from "./event-specs";
import * as d from "./member-dashboard";
import { photoJpeg } from "./photo";
import { isValidSlaaId } from "./slaa-id";

// Dashboard forms. Each one acts on one of the signed-in member's records
// (the database checks it is theirs), then returns to the dashboard with a
// short message that the page shows above that record.

export type DashMessage =
  | "photoSaved" | "photoRemoved" | "photoBad" | "photoLimited"
  | "privacySaved" | "markSent" | "markSentSla" | "markNoSpec" | "markNoCompetition" | "markInvalid" | "markLimited" | "markWithdrawn"
  | "coachRequested" | "coachUnknown" | "coachSelf" | "coachAlready" | "coachLimited" | "coachCancelled"
  | "linkAccepted" | "linkDeclined" | "pastConfirmed" | "pastDeclined" | "markApproved" | "markRejected" | "pbConfirmed" | "failed";

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** The dashboard page each result belongs to, so the member lands back where they were. */
const VIEW_OF: Partial<Record<DashMessage, string>> = {
  privacySaved: "settings",
  photoSaved: "settings", photoRemoved: "settings", photoBad: "settings", photoLimited: "settings",
  markSent: "performance", markSentSla: "performance", markNoSpec: "performance", markNoCompetition: "performance",
  markInvalid: "performance", markLimited: "performance", markWithdrawn: "performance",
  coachRequested: "coaches", coachUnknown: "coaches", coachSelf: "coaches", coachAlready: "coaches",
  coachLimited: "coaches", coachCancelled: "coaches",
  linkAccepted: "squad", linkDeclined: "squad", pastConfirmed: "squad", pastDeclined: "squad",
  markApproved: "squad", markRejected: "squad", pbConfirmed: "squad",
};

function back(form: FormData, message: DashMessage, slaaId: string): never {
  const lang = field(form, "lang");
  const view = VIEW_OF[message];
  const target = `/${isLang(lang) ? lang : DEFAULT_LANG}/account?msg=${message}&r=${encodeURIComponent(slaaId)}${view ? `&view=${view}` : ""}`;
  redirect(target);
}

/** The record this form is about, or back to the dashboard. */
function record(form: FormData) {
  const id = field(form, "slaaId").toUpperCase();
  if (!isValidSlaaId(id)) back(form, "failed", "");
  return id;
}

async function attempt<T>(form: FormData, slaaId: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    console.error("dashboard action failed", (e as Error).message);
    back(form, "failed", slaaId);
  }
}

export async function savePrivacy(form: FormData) {
  const id = record(form);
  const privacy = Object.fromEntries(d.PRIVACY_KEYS.map((k) => [k, form.get(k) === "on"]));
  const ok = await attempt(form, id, () => d.setPrivacy(id, privacy));
  back(form, ok ? "privacySaved" : "failed", id);
}

/** A coach adds, changes or removes their profile photo. */
export async function savePhoto(form: FormData) {
  const id = record(form);
  const remove = field(form, "remove") === "1";
  const file = form.get("photo");
  const jpeg = !remove && file instanceof File ? await photoJpeg(file) : null;
  if (!remove && !jpeg) back(form, "photoBad", id);
  const result = await attempt(form, id, () => d.setPhoto(id, jpeg));
  back(form, result === "ok" ? (remove ? "photoRemoved" : "photoSaved")
    : result === "limited" ? "photoLimited" : result === "invalid" ? "photoBad" : "failed", id);
}

export async function sendMark(form: FormData) {
  const id = record(form);
  const mark = field(form, "mark").replace(",", ".");
  const year = Number(field(form, "year"));
  const event = field(form, "event");
  const competition = field(form, "competition").slice(0, 120);
  // "to" is the button pressed; the form has none while the database cannot take it (no migration 022)
  const sla = field(form, "to") === "sla";
  let check: { spec: string; to: "coach" | "sla" } | undefined;
  if (form.has("to")) {
    const options = EVENT_SPECS[event]?.options;
    const spec = options ? field(form, "spec") : "";
    if (options && !options.includes(spec)) back(form, "markNoSpec", id);
    check = { spec, to: sla ? "sla" : "coach" };
  }
  const result = await attempt(form, id, () =>
    d.submitMark(id, event, mark, Number.isInteger(year) ? year : 0, competition, check));
  back(form, result === "ok" ? (sla ? "markSentSla" : "markSent") : result === "competition" ? "markNoCompetition" : result === "limited" ? "markLimited" : "markInvalid", id);
}

export async function withdrawMark(form: FormData) {
  const id = record(form);
  const ok = await attempt(form, id, () => d.withdrawMark(id, Number(field(form, "markId"))));
  back(form, ok ? "markWithdrawn" : "failed", id);
}

export async function requestCoach(form: FormData) {
  const id = record(form);
  const result = await attempt(form, id, () =>
    d.requestCoach(id, field(form, "coachId"), field(form, "mode") === "replace"));
  back(form, ({
    ok: "coachRequested", unknown: "coachUnknown", self: "coachSelf", already: "coachAlready", limited: "coachLimited",
  } as const)[result], id);
}

export async function cancelCoachRequest(form: FormData) {
  const id = record(form);
  const ok = await attempt(form, id, () => d.cancelCoachRequest(id, Number(field(form, "link"))));
  back(form, ok ? "coachCancelled" : "failed", id);
}

export async function decideLink(form: FormData) {
  const id = record(form);
  const accept = field(form, "decision") === "accept";
  const past = field(form, "past") === "1";
  const ok = await attempt(form, id, () => d.decideLink(id, Number(field(form, "link")), accept));
  back(form, !ok ? "failed" : past ? (accept ? "pastConfirmed" : "pastDeclined") : accept ? "linkAccepted" : "linkDeclined", id);
}

export async function decideMark(form: FormData) {
  const id = record(form);
  const accept = field(form, "decision") === "accept";
  const ok = await attempt(form, id, () =>
    d.decideMark(id, Number(field(form, "markId")), accept, field(form, "note").slice(0, 500)));
  back(form, !ok ? "failed" : accept ? "markApproved" : "markRejected", id);
}

export async function confirmPb(form: FormData) {
  const id = record(form);
  const ok = await attempt(form, id, () =>
    d.confirmPb(id, field(form, "athleteId").toUpperCase(), field(form, "event")));
  back(form, ok ? "pbConfirmed" : "failed", id);
}

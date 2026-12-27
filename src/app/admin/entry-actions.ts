"use server";

import { revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireEditor } from "@/lib/cms-auth";
import * as cms from "@/lib/cms-entries";
import { parseOffer, QUESTION_ROWS, type EntryQuestion } from "@/lib/entry-rules";

// Meet entry forms in /admin: the set-up of a competition's entries, and the
// organisers' decision on each entry. The database checks the editor and the
// rules again; this reads the form and goes back with a message.

const field = (form: FormData, name: string, max = 500) => String(form.get(name) ?? "").trim().slice(0, max);
const KEY = /^[a-z0-9][a-z0-9_-]{0,119}$/;

function back(key: string, msg: string, ages?: string): never {
  const q = new URLSearchParams({ msg });
  if (ages) q.set("ages", ages);
  redirect(`/admin/competitions/${key}/entries?${q}`);
}

function readKey(form: FormData) {
  const key = field(form, "key", 120);
  if (!KEY.test(key)) redirect("/admin/competitions");
  return key;
}

export async function saveEntrySetup(form: FormData) {
  await requireEditor();
  const key = readKey(form);
  const ages = field(form, "ages", 60);
  // ticked boxes, and offers already entered (sent as hidden fields, as their boxes are locked)
  const offers = [...new Set([...form.getAll("offer"), ...form.getAll("locked")].map(String))].filter((o) => parseOffer(o));
  const questions: EntryQuestion[] = [];
  for (let i = 1; i <= QUESTION_ROWS; i++) {
    const label = field(form, `q${i}_label`, 300);
    if (!label) continue;
    const kind = field(form, `q${i}_kind`);
    const q: EntryQuestion = { id: `q${i}`, label, kind: kind === "yesno" || kind === "choice" ? kind : "text", required: form.get(`q${i}_required`) === "on" };
    if (q.kind === "choice") {
      q.options = [...new Set(field(form, `q${i}_options`, 2000).split(/[,\n]/).map((o) => o.trim().slice(0, 80)).filter(Boolean))].slice(0, 20);
      if (q.options.length < 2) back(key, "entryChoices", ages);
    }
    questions.push(q);
  }
  const maxEvents = Math.min(10, Math.max(1, Number(field(form, "maxEvents", 2)) || 3));
  const result = await cms.saveEntrySetup(key, {
    open: form.get("open") === "on", maxEvents, offers, questions, note: field(form, "note", 2000),
  }).catch(() => "invalid" as const);
  // the public competition page shows "Enter now" from this
  if (result === "ok") revalidateTag("cms");
  back(key, ({ ok: "entrySetupSaved", no_deadline: "entryNoDeadline", in_use: "entryInUse" } as Record<string, string>)[result] ?? "failed", ages);
}

async function decide(form: FormData, status: "entered" | "accepted" | "rejected") {
  await requireEditor();
  const key = readKey(form);
  const id = Number(field(form, "id", 20));
  if (!Number.isSafeInteger(id)) back(key, "failed");
  const ok = await cms.decideEntry(id, status, field(form, "note", 500)).catch(() => false);
  back(key, ok ? "entryDecided" : "failed", field(form, "ages", 60));
}

// one action per button, so the decision never depends on which button the browser reports
export async function acceptEntry(form: FormData) { await decide(form, "accepted"); }
export async function rejectEntry(form: FormData) { await decide(form, "rejected"); }
export async function reopenEntry(form: FormData) { await decide(form, "entered"); }

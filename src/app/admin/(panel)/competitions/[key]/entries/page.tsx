import { ArrowLeft, Download, FileText, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Competition } from "@/content/types";
import { getItem } from "@/lib/cms-admin";
import { requireEditor } from "@/lib/cms-auth";
import { entrySetup, listEntries, type EntrySetup } from "@/lib/cms-entries";
import { en } from "@/lib/dict/en";
import { ageColumns, ageLabel, AGE_GROUPS, ENTRY_EVENTS, offerId, offerLabel, QUESTION_ROWS, type EntryStatus } from "@/lib/entry-rules";
import { getEvent } from "@/lib/events";
import { acceptEntry, rejectEntry, reopenEntry, saveEntrySetup } from "../../../../entry-actions";
import { Flash, INPUT, LABEL, PageHead, PendingButton, SAVE, Section, TEXTAREA, Toggle } from "../../../../ui";

const STATUS: Record<EntryStatus, [string, string]> = {
  entered: ["Waiting", "bg-amber-100 text-amber-900"],
  accepted: ["Accepted", "bg-emerald-100 text-emerald-800"],
  rejected: ["Rejected", "bg-red-100 text-red-800"],
  withdrawn: ["Withdrawn", "bg-black/10 text-black/60"],
};

/** Why entries are or are not being taken now, in one line. */
function state(c: Competition, published: boolean, s: EntrySetup | null) {
  if (s?.is_open) return { good: true, text: `Taking entries until the end of ${s.closes_on} (Sri Lanka time).` };
  if (!s?.open) return { good: false, text: "Entries are switched off. Choose the events below, switch entries on and save." };
  if (!published) return { good: false, text: "The competition is a draft: publish it to take entries." };
  if (!c.entryDeadline) return { good: false, text: "Set an entry deadline on the competition first." };
  return { good: false, text: `The entry deadline (${c.entryDeadline}) has passed. Entries are closed.` };
}

export default async function MeetEntriesAdmin({ params, searchParams }: {
  params: Promise<{ key: string }>; searchParams: Promise<{ msg?: string; ages?: string | string[] }>;
}) {
  await requireEditor();
  const { key } = await params;
  const { msg, ages: rawAges } = await searchParams;
  // the age-group form sends ?ages=a&ages=b; saving sends one comma list
  const agesParam = Array.isArray(rawAges) ? rawAges.join(",") : rawAges;
  const item = await getItem<Competition>("competition", key);
  if (!item) notFound();
  const c = item.doc;
  // before db/meet_entries.sql is applied these functions do not exist
  const [setup, entries] = await Promise.all([
    entrySetup(key).catch(() => undefined),
    listEntries(key).catch(() => []),
  ]);
  const offers = setup?.offers ?? [];
  const used = new Set(setup?.used ?? []);
  const ages = ageColumns(agesParam, offers);
  const agesValue = ages.join(",");
  const questions = setup?.questions ?? [];
  const now = state(c, item.published, setup ?? null);
  const counts = setup?.counts;

  return (
    <>
      <Link href={`/admin/competitions/${key}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> {c.name.en}
      </Link>
      <PageHead title="Meet entries" intro="Athletes enter themselves from their account, and coaches enter their athletes. Entries close at the competition's entry deadline."
        action={entries.length > 0 && (
          <a href={`/admin/competitions/${key}/entries/csv`} download className="btn btn-ghost"><Download className="size-4" aria-hidden /> Download spreadsheet</a>
        )} />
      <Flash msg={msg} />
      {setup === undefined && (
        <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 ring-1 ring-red-200">
          Entries are not available yet: the database update db/meet_entries.sql has not been applied.
        </p>
      )}
      <p className={`rounded-2xl px-4 py-3 text-sm font-semibold ring-1 ${now.good ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
        {now.text}
      </p>

      <Section title="Age groups">
        <p className="text-sm text-muted">Age on 31 December of the meet&apos;s year: Under 18 means 17 or younger on that day. Tick the groups this meet has, then show them; the events table gets a column for each.</p>
        <form action={`/admin/competitions/${key}/entries`} className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {AGE_GROUPS.map((a) => (
            <label key={a} className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="ages" value={a} defaultChecked={ages.includes(a)} className="size-4" /> {ageLabel(en, a)}
            </label>
          ))}
          <button className="btn btn-ghost">Show these groups</button>
        </form>
      </Section>

      <form action={saveEntrySetup} className="flex flex-col gap-5">
        <input type="hidden" name="key" value={key} />
        <input type="hidden" name="ages" value={agesValue} />
        <Section title="Set-up">
          <Toggle name="open" label="Take entries" checked={setup?.open ?? false}
            hint={c.entryDeadline ? `Until the end of ${c.entryDeadline}, the entry deadline.` : "Needs an entry deadline on the competition."} />
          <label className={`${LABEL} max-w-xs`}>
            Most events per athlete
            <select name="maxEvents" defaultValue={setup?.max_events ?? 3} className={INPUT}>
              {Array.from({ length: 10 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
            </select>
          </label>
          <label className={LABEL}>
            Note for athletes (optional)
            <textarea name="note" rows={3} maxLength={2000} defaultValue={setup?.note ?? ""} className={TEXTAREA}
              placeholder="For example: bring your SLA ID card; accepted entries are listed on the website." />
          </label>
          <div className="flex flex-col gap-2">
            <span className={LABEL}>Printable form (PDF, optional)</span>
            <p className="text-sm text-muted">A form athletes print and bring, such as an entry form or an undertaking. Athletes and coaches download it from the entry form and from their entries.</p>
            <input type="hidden" name="currentFormFile" value={setup?.form_file?.id ?? ""} />
            {setup?.form_file ? (
              <div className="flex flex-wrap items-center gap-4">
                <a href={`/api/cms/file/${setup.form_file.id}`} target="_blank" className="inline-flex items-center gap-2 text-sm font-bold underline">
                  <FileText className="size-4 text-clay" aria-hidden /> {setup.form_file.name}
                </a>
                <Toggle name="removeFormFile" label="Remove it" />
              </div>
            ) : <p className="text-sm text-muted">No printable form yet.</p>}
            <label className="flex flex-col gap-1 text-sm font-semibold">
              {setup?.form_file ? "Replace with" : "Upload"} a PDF (up to 15 MB)
              <input type="file" name="formFile" accept="application/pdf" className="text-sm" />
            </label>
          </div>
        </Section>

        <Section title="Events">
          <p className="text-sm text-muted">Tick each event and age group the meet offers. An athlete sees only those that fit their gender and age. <Lock className="inline size-3.5" aria-label="Locked" /> means somebody has entered it, so it stays.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="text-left text-xs font-bold tracking-wider text-muted uppercase">
                  <th className="py-2 pr-4">Event</th>
                  {(["M", "F"] as const).map((g) => ages.map((a) => (
                    <th key={`${g}-${a}`} className="px-2 py-2 text-center">{g === "M" ? "Men" : "Women"}<br />{ageLabel(en, a)}</th>
                  )))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ENTRY_EVENTS.map((event) => (
                  <tr key={event}>
                    <th scope="row" className="py-2 pr-4 text-left font-semibold">{getEvent(event).name.en}</th>
                    {(["M", "F"] as const).map((gender) => ages.map((age) => {
                      const id = offerId({ event, gender, age });
                      const locked = used.has(id);
                      return (
                        <td key={id} className="px-2 py-2 text-center">
                          {locked && <input type="hidden" name="locked" value={id} />}
                          <input type="checkbox" name="offer" value={id} defaultChecked={offers.includes(id) || locked} disabled={locked}
                            aria-label={offerLabel("en", en, id)} className="size-4" />
                          {locked && <Lock className="ml-1 inline size-3 text-muted" aria-hidden />}
                        </td>
                      );
                    }))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Extra questions (optional)">
          <p className="text-sm text-muted">Up to six questions on the entry form, such as a T-shirt size or whether the athlete needs a place to stay. Leave a row empty to skip it. Choices: separate them with commas, in English (athletes answer in English; the question may be in any language).</p>
          {Array.from({ length: QUESTION_ROWS }, (_, i) => {
            const q = questions.find((x) => x.id === `q${i + 1}`);
            return (
              <div key={i} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
                <label className={LABEL}>Question {i + 1}<input name={`q${i + 1}_label`} defaultValue={q?.label} maxLength={300} className={INPUT} /></label>
                <label className={LABEL}>
                  Answer
                  <select name={`q${i + 1}_kind`} defaultValue={q?.kind ?? "text"} className={INPUT}>
                    <option value="text">Text</option><option value="yesno">Yes or no</option><option value="choice">A choice</option>
                  </select>
                </label>
                <label className={LABEL}>Choices<input name={`q${i + 1}_options`} defaultValue={q?.options?.join(", ")} maxLength={2000} placeholder="S, M, L, XL" className={INPUT} /></label>
                <div className="pb-2"><Toggle name={`q${i + 1}_required`} label="Required" checked={q?.required ?? false} /></div>
              </div>
            );
          })}
        </Section>
        <div><PendingButton className={SAVE}>Save set-up</PendingButton></div>
      </form>

      <Section title={`Entries${counts ? ` · ${counts.entered} waiting, ${counts.accepted} accepted, ${counts.rejected} rejected, ${counts.withdrawn} withdrawn` : ""}`}>
        {entries.length ? (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{e.name}</span>
                    <span className="font-mono text-xs text-muted">{e.athlete_id}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS[e.status][1]}`}>{STATUS[e.status][0]}</span>
                  </p>
                  <p className="text-sm text-muted">{e.gender === "M" ? "Man" : "Woman"} · {[e.club, e.district].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 text-sm">{e.events.map((ev) => offerLabel("en", en, ev.offer) + (ev.mark ? ` (${ev.mark})` : "")).join("; ")}</p>
                  {questions.filter((q) => e.answers[q.id]).map((q) => (
                    <p key={q.id} className="text-sm"><span className="text-muted">{q.label}:</span> {e.answers[q.id]}</p>
                  ))}
                  <p className="mt-1 text-xs text-muted">
                    {e.by_coach ? `Entered by coach ${e.entered_by_name ?? e.entered_by}` : "Entered by the athlete"} · {new Date(e.updated_at).toLocaleString("en-GB", { timeZone: "Asia/Colombo" })}
                  </p>
                  {e.note && <p className="mt-1 text-sm text-muted">Note to athlete: {e.note}</p>}
                </div>
                {e.status !== "withdrawn" && (
                  <form action={acceptEntry} className="flex shrink-0 flex-wrap items-center gap-2">
                    <input type="hidden" name="key" value={key} />
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="ages" value={agesValue} />
                    <input name="note" defaultValue={e.note ?? ""} maxLength={500} placeholder="Note (shown to the athlete)" aria-label={`Note for ${e.name}`} className={`${INPUT} w-56`} />
                    {e.status !== "accepted" && <PendingButton formAction={acceptEntry} className="btn btn-primary">Accept</PendingButton>}
                    {e.status !== "rejected" && <PendingButton formAction={rejectEntry} className="btn btn-ghost">Reject</PendingButton>}
                    {e.status !== "entered" && <PendingButton formAction={reopenEntry} className="btn btn-ghost">Undo</PendingButton>}
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">No entries yet.</p>}
      </Section>
    </>
  );
}

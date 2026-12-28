import { ArrowLeft, CalendarDays, CircleAlert, FileDown, MapPin, Send, Undo2 } from "lucide-react";
import Link from "next/link";
import { DashPendingButton } from "./DashPendingButton";
import { PortalHeading } from "./MemberPortal";
import { portalHref } from "./portal-nav";
import { Notice } from "./bits";
import type { Dict } from "@/lib/dict/en";
import type { Entry, EntryForm, EntryOverview } from "@/lib/entries";
import { saveEntry, withdrawEntry } from "@/lib/entry-actions";
import { offerLabel, parseOffer, type EntryStatus } from "@/lib/entry-rules";
import { fill, formatDate, formatDateRange, type Lang } from "@/lib/i18n";

// The account's "Meet entries" page: open meets and this record's entries,
// or one meet's entry form (?meet=). A coach picks which athlete (?athlete=).

const PILL: Record<EntryStatus, string> = { entered: "is-wait", accepted: "is-ok", rejected: "is-bad", withdrawn: "is-off" };

function StatusPill({ status, t }: { status: EntryStatus; t: Dict }) {
  return <span className={`portal-pill entry-pill ${PILL[status]}`}>{t[`entryStatus_${status}`]}</span>;
}

/** Who entered it and what the organisers said. */
function EntryState({ e, t }: { e: Entry; t: Dict }) {
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <div className="flex flex-wrap items-center gap-2"><StatusPill status={e.status} t={t} />
        {e.by_coach && e.entered_by_name && <span className="text-muted">{fill(t.entryByCoach, { name: e.entered_by_name })}</span>}
      </div>
      {e.note && <p className="text-muted">{fill(t.entryOrganiserNote, { note: e.note })}</p>}
    </div>
  );
}

/** The organisers' PDF, to print and bring. */
function PrintForm({ file, t }: { file?: { id: string; name: string } | null; t: Dict }) {
  if (!file) return null;
  return (
    <a href={`/api/cms/file/${file.id}`} target="_blank" rel="noopener" title={file.name}
      className="inline-flex items-center gap-1.5 text-sm font-bold text-accent underline underline-offset-2">
      <FileDown className="size-4 shrink-0" aria-hidden /> {t.entryPrintForm}
    </a>
  );
}

export function MeetEntries({ lang, t, actor, overview, form, athleteId }: {
  lang: Lang; t: Dict; actor: string;
  overview: EntryOverview | null; form: EntryForm | null; athleteId?: string;
}) {
  if (form) return <MeetForm lang={lang} t={t} actor={actor} form={form} athleteId={athleteId} />;
  return (
    <div className="stagger flex flex-col gap-6">
      <PortalHeading title={t.entriesTitle} intro={t.entriesIntro} t={t} />
      {!overview ? <Notice>{t.entriesUnavailable}</Notice> : (
        <>
          {!overview.can_enter && <Notice>{t.entriesCannot}</Notice>}
          <section className="portal-card">
            <h2 className="portal-h2">{t.entriesOpenNow}</h2>
            {overview.open.length ? (
              <ul className="mt-4 divide-y divide-line">
                {overview.open.map((m) => (
                  <li key={m.key} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div className="min-w-0">
                      <p className="font-bold">{m.name[lang]}</p>
                      <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                        <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" aria-hidden />{formatDateRange(lang, m.start, m.end)}</span>
                        <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" aria-hidden />{m.venue}</span>
                      </p>
                      {m.closes_on && <p className="mt-1 text-sm font-semibold text-emerald-700">{fill(t.entriesOpen, { date: formatDate(lang, m.closes_on) })}</p>}
                      {m.form_file && <p className="mt-1"><PrintForm file={m.form_file} t={t} /></p>}
                    </div>
                    {overview.can_enter && (
                      <Link href={portalHref(lang, actor, "entries", `&meet=${encodeURIComponent(m.key)}`)} className="dash-btn">{t.entryEnter}</Link>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-muted">{t.entriesNoneOpen}</p>}
          </section>
          {overview.entries.length > 0 && (
            <section className="portal-card overflow-x-auto">
              <h2 className="portal-h2">{t.entriesYours}</h2>
              <ul className="mt-4 divide-y divide-line">
                {overview.entries.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                    <div className="min-w-0">
                      <p className="font-bold">{e.name[lang]}</p>
                      {e.athlete_id !== actor && <p className="text-sm font-semibold">{e.athlete_name}</p>}
                      <p className="mt-0.5 text-sm text-muted">{e.events.map((ev) => offerLabel(lang, t, ev.offer) + (ev.mark ? ` (${ev.mark})` : "")).join(", ")}</p>
                      <div className="mt-2"><EntryState e={e} t={t} /></div>
                      {e.status !== "withdrawn" && e.status !== "rejected" && e.form_file && <p className="mt-2"><PrintForm file={e.form_file} t={t} /></p>}
                    </div>
                    {e.open && (
                      <Link href={portalHref(lang, actor, "entries", `&meet=${encodeURIComponent(e.key)}&athlete=${encodeURIComponent(e.athlete_id)}`)}
                        className="dash-btn-ghost">{e.status === "withdrawn" ? t.entryEnterAgain : t.entryChange}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function MeetForm({ lang, t, actor, form, athleteId }: { lang: Lang; t: Dict; actor: string; form: EntryForm; athleteId?: string }) {
  const athlete = form.athletes.find((a) => a.athlete_id === athleteId) ?? form.athletes[0];
  const entry = athlete?.entry;
  const chosen = new Map((entry && entry.status !== "withdrawn" ? entry.events : []).map((e) => [e.offer, e.mark]));
  const ids = (
    <>
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="slaaId" value={actor} />
      <input type="hidden" name="meet" value={form.key} />
      <input type="hidden" name="athleteId" value={athlete?.athlete_id ?? ""} />
    </>
  );
  return (
    <div className="stagger flex flex-col gap-6">
      <Link href={portalHref(lang, actor, "entries")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> {t.entriesAll}
      </Link>
      <PortalHeading title={form.name[lang]} t={t}
        intro={`${formatDateRange(lang, form.start, form.end)} · ${form.venue}`} />
      <p className={`text-sm font-semibold ${form.open ? "text-emerald-700" : "text-muted"}`}>
        {form.open && form.closes_on ? fill(t.entriesOpen, { date: formatDate(lang, form.closes_on) }) : t.entriesClosed}
      </p>
      {form.note && <Notice>{form.note}</Notice>}
      <PrintForm file={form.form_file} t={t} />

      {form.athletes.length > 1 && (
        <nav aria-label={t.entryWho} className="flex flex-wrap gap-2">
          {form.athletes.map((a) => (
            <Link key={a.athlete_id} href={portalHref(lang, actor, "entries", `&meet=${encodeURIComponent(form.key)}&athlete=${encodeURIComponent(a.athlete_id)}`)}
              aria-current={a.athlete_id === athlete?.athlete_id ? "true" : undefined}
              className={a.athlete_id === athlete?.athlete_id ? "dash-btn" : "dash-btn-ghost"}>
              {a.self ? t.entryMyself : a.name}{a.entry && a.entry.status !== "withdrawn" ? " ✓" : ""}
            </Link>
          ))}
        </nav>
      )}

      {!athlete ? <Notice>{t.entriesCannot}</Notice> : (
        <section className="portal-card flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="portal-h2">{athlete.self ? t.entryYourEntry : fill(t.entryFor, { name: athlete.name })}</h2>
              <p className="mt-1 text-sm text-muted">{athlete.athlete_id}</p>
            </div>
            {entry && <EntryState e={entry} t={t} />}
          </div>

          {!athlete.offers.length ? <Notice>{t.entryNoEvents}</Notice> : !form.open ? (
            entry && <p className="text-sm">{entry.events.map((e) => offerLabel(lang, t, e.offer)).join(", ")}</p>
          ) : (
            <form action={saveEntry} className="flex flex-col gap-5">
              {ids}
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 font-bold">{fill(t.entryPickEvents, { n: String(form.max_events) })}</legend>
                <p className="mb-2 text-sm text-muted">{t.entryMarkHint}</p>
                {athlete.offers.map((offer) => {
                  const code = parseOffer(offer)?.event ?? "";
                  const mark = chosen.get(offer) ?? athlete.pbs[code] ?? "";
                  return (
                    <div key={offer} className="entry-row">
                      <label className="flex min-w-[11rem] flex-1 basis-[14rem] cursor-pointer items-center gap-3">
                        <input type="checkbox" name="offer" value={offer} defaultChecked={chosen.has(offer)} className="size-5 shrink-0 accent-[var(--color-brand)]" />
                        <span className="min-w-0 font-semibold">{offerLabel(lang, t, offer)}</span>
                      </label>
                      <label className="flex items-center gap-2 text-sm text-muted">
                        <span className="sr-only">{fill(t.entryMarkFor, { event: offerLabel(lang, t, offer) })}</span>
                        <input name={`mark_${offer}`} defaultValue={mark} inputMode="decimal" maxLength={12} placeholder={t.entryMarkPlaceholder}
                          className="dash-input w-28" />
                      </label>
                    </div>
                  );
                })}
              </fieldset>

              {form.questions.map((q) => {
                const value = entry?.answers[q.id] ?? "";
                const label = <span className="font-bold">{q.label}{q.required && " *"}</span>;
                if (q.kind === "yesno") {
                  return (
                    <fieldset key={q.id} className="flex flex-col gap-2">
                      <legend className="mb-1">{label}</legend>
                      <div className="flex gap-5">
                        {(["yes", "no"] as const).map((v) => (
                          <label key={v} className="flex items-center gap-2">
                            <input type="radio" name={q.id} value={v} defaultChecked={value === v} required={q.required} className="size-4 accent-[var(--color-brand)]" />
                            {v === "yes" ? t.entryYes : t.entryNo}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  );
                }
                return (
                  <label key={q.id} className="flex flex-col gap-1.5">
                    {label}
                    {q.kind === "choice" ? (
                      <select name={q.id} defaultValue={value} required={q.required} className="dash-input">
                        <option value="">{t.entryChoose}</option>
                        {q.options?.map((o) => <option key={o}>{o}</option>)}
                      </select>
                    ) : (
                      <>
                        <input name={q.id} defaultValue={value} required={q.required} maxLength={500} lang="en" className="dash-input" />
                        <span className="text-xs text-muted">{t.entryInEnglish}</span>
                      </>
                    )}
                  </label>
                );
              })}

              <p className="flex gap-2 text-xs text-muted"><CircleAlert className="size-4 shrink-0" aria-hidden />{t.entryShared}</p>
              <div>
                <DashPendingButton className="dash-btn" pendingLabel={t.entrySending}>
                  <Send className="size-4" aria-hidden /> {entry && entry.status !== "withdrawn" ? t.entryUpdate : t.entrySend}
                </DashPendingButton>
              </div>
            </form>
          )}

          {form.open && entry && entry.status !== "withdrawn" && (
            <form action={withdrawEntry} className="border-t border-line pt-4">
              {ids}
              <DashPendingButton className="dash-btn-ghost" pendingLabel={t.entrySending}>
                <Undo2 className="size-4" aria-hidden /> {t.entryWithdraw}
              </DashPendingButton>
            </form>
          )}
        </section>
      )}
    </div>
  );
}

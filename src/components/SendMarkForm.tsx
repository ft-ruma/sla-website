"use client";

import { Send, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import { sendMark } from "@/lib/dashboard-actions";
import type { Dict } from "@/lib/dict/en";
import { EVENT_SPECS, specLabel } from "@/lib/event-specs";
import { EVENTS } from "@/lib/events";
import type { Lang } from "@/lib/i18n";
import { DashPendingButton } from "./DashPendingButton";

const LABEL = "flex flex-col justify-end gap-1.5 text-xs font-bold tracking-wider uppercase";
const EXAMPLE = { TIME: "10.85", DISTANCE: "6.45", HEIGHT: "1.95", POINTS: "5200" };

/**
 * A new mark for the coach or SLA to check. Throws, hurdles and triple jump
 * also ask for the weight, height or board. `options` is false while the
 * database is older than migration 022: then only the coach can be asked.
 */
export function SendMarkForm({ lang, t, slaaId, year, events, specs, hasCoach, options }: {
  lang: Lang; t: Dict; slaaId: string; year: number;
  events: { code: string; label: string }[];
  /** What the athlete's registration says per event, offered as the first choice. */
  specs: Record<string, string | null | undefined>;
  hasCoach: boolean; options: boolean;
}) {
  const [event, setEvent] = useState(events[0]?.code ?? "");
  const competition = useRef<HTMLInputElement>(null);
  const spec = options ? EVENT_SPECS[event] : undefined;
  const example = EXAMPLE[EVENTS.find((e) => e.code === event)?.measurement ?? "TIME"];
  const name = spec && { weight: t.dashSpecWeight, height: t.dashSpecHeight, board: t.dashSpecBoard }[spec.kind];
  // SLA looks the mark up in the results, so it needs to know the meet
  const needCompetition = (yes: boolean) => () => { if (competition.current) competition.current.required = yes; };

  return (
    <form action={sendMark} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="slaaId" value={slaaId} />
      <label className={LABEL}>
        {t.dashEvent}
        <select name="event" required className="dash-input" value={event} onChange={(e) => setEvent(e.target.value)}>
          {events.map((e) => <option key={e.code} value={e.code}>{e.label}</option>)}
        </select>
      </label>
      <label className={LABEL}>
        {t.dashMark}
        <input name="mark" required inputMode="decimal" maxLength={12} placeholder={example} className="dash-input font-mono" />
      </label>
      <label className={LABEL}>
        {t.dashYear}
        <input name="year" type="number" required min={1950} max={year} defaultValue={year} className="dash-input" />
      </label>
      <label className={LABEL}>
        {t.dashCompetition}
        <input ref={competition} name="competition" maxLength={120} className="dash-input" />
      </label>
      {spec && (
        // keyed by event, so another event starts from its own registered value
        <fieldset key={event} className="sm:col-span-2 lg:col-span-4">
          <legend className="text-xs font-bold tracking-wider uppercase">{name}</legend>
          <p className="mt-1 text-sm text-muted">{t.dashSpecHint}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {spec.options.map((o) => (
              <label key={o} className="spec-choice">
                <input type="radio" name="spec" value={o} required defaultChecked={specs[event] === o} className="sr-only" />
                {specLabel(o)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="mt-1 flex flex-col gap-2.5 sm:col-span-2 sm:flex-row sm:flex-wrap lg:col-span-4">
        {options ? (
          <>
            <DashPendingButton name="to" value="coach" onClick={needCompetition(false)} pendingLabel="…"
              className={hasCoach ? "dash-btn" : "dash-btn dash-btn-line"}>
              <Send className="size-4" aria-hidden /> {t.dashSendMarkButton}
            </DashPendingButton>
            <DashPendingButton name="to" value="sla" onClick={needCompetition(true)} pendingLabel="…"
              className={hasCoach ? "dash-btn dash-btn-line" : "dash-btn"}>
              <ShieldCheck className="size-4" aria-hidden /> {t.dashSendMarkSla}
            </DashPendingButton>
          </>
        ) : (
          <DashPendingButton className="dash-btn" pendingLabel="…">
            <Send className="size-4" aria-hidden /> {t.dashSendMarkButton}
          </DashPendingButton>
        )}
      </div>
      {options && <p className="text-sm text-muted sm:col-span-2 lg:col-span-4">{t.dashSendMarkSlaHint}</p>}
    </form>
  );
}

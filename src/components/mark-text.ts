import type { Dict } from "@/lib/dict/en";
import { specLabel } from "@/lib/event-specs";
import { EVENTS } from "@/lib/events";
import type { Lang } from "@/lib/i18n";
import type { MarkRow } from "@/lib/member-dashboard";

/** "Hammer throw" with 6kg → "Hammer throw (6 kg)". */
export const withSpec = (text: string, spec?: string | null) => (spec ? `${text} (${specLabel(spec)})` : text);

/** Where a sent mark stands, naming who it waits for. */
export const markStatus = (t: Dict, m: Pick<MarkRow, "status" | "sent_to">) =>
  m.status === "pending" && m.sent_to === "sla" ? t.dashStatusPendingSla : t[`dashStatus_${m.status}`];

const EXTRA_EVENTS: Record<string, string> = {
  "3000m": "3000m", RW: "Race walk", HM: "Half marathon", XC: "Cross country", "4x400mX": "4×400m mixed relay",
};
/** The event name; the register has a few events the website does not list. */
export const eventLabel = (lang: Lang, code: string) =>
  EVENTS.find((e) => e.code === code)?.name[lang] ?? EXTRA_EVENTS[code] ?? code;

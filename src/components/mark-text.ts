import type { Dict } from "@/lib/dict/en";
import { specLabel } from "@/lib/event-specs";
import type { MarkRow } from "@/lib/member-dashboard";

/** "Hammer throw" with 6kg → "Hammer throw (6 kg)". */
export const withSpec = (text: string, spec?: string | null) => (spec ? `${text} (${specLabel(spec)})` : text);

/** Where a sent mark stands, naming who it waits for. */
export const markStatus = (t: Dict, m: Pick<MarkRow, "status" | "sent_to">) =>
  m.status === "pending" && m.sent_to === "sla" ? t.dashStatusPendingSla : t[`dashStatus_${m.status}`];

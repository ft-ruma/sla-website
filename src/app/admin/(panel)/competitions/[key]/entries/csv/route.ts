import type { Competition } from "@/content/types";
import { getItem } from "@/lib/cms-admin";
import { requireEditor } from "@/lib/cms-auth";
import { entrySetup, listEntries } from "@/lib/cms-entries";
import { en } from "@/lib/dict/en";
import { ageLabel, parseOffer } from "@/lib/entry-rules";
import { getEvent } from "@/lib/events";

// A meet's entries as a spreadsheet: one row per athlete per event, so it
// sorts straight into start lists. Opens in Excel with Sinhala and Tamil names.

/** A spreadsheet cell: quoted, and never read as a formula (=, +, - or @ first). */
function cell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

const STATUS = { entered: "Waiting", accepted: "Accepted", rejected: "Rejected", withdrawn: "Withdrawn" };

export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  await requireEditor();
  const { key } = await params;
  const item = await getItem<Competition>("competition", key);
  if (!item) return new Response("Not found", { status: 404 });
  const [setup, entries] = await Promise.all([entrySetup(key), listEntries(key)]);
  const questions = setup?.questions ?? [];
  const head = ["Status", "Event", "Gender", "Age group", "Entry mark", "Name", "SLA ID", "Club", "District",
    ...questions.map((q) => q.label), "Entered by", "Last change (Sri Lanka time)", "Note to athlete"];
  const rows = entries.flatMap((e) => e.events.map((ev) => {
    const o = parseOffer(ev.offer);
    return [
      STATUS[e.status], o ? getEvent(o.event).name.en : ev.offer, e.gender === "M" ? "Men" : "Women", o ? ageLabel(en, o.age) : "",
      ev.mark, e.name, e.athlete_id, e.club ?? "", e.district,
      ...questions.map((q) => e.answers[q.id] ?? ""),
      e.by_coach ? `Coach ${e.entered_by_name ?? e.entered_by}` : "Athlete",
      new Date(e.updated_at).toLocaleString("en-GB", { timeZone: "Asia/Colombo" }), e.note ?? "",
    ];
  }));
  const csv = "\uFEFF" + [head, ...rows].map((r) => r.map((v) => cell(String(v))).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="entries-${key}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

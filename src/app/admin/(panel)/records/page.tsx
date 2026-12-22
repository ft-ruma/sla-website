import Link from "next/link";
import type { NationalRecord } from "@/content/types";
import { getRecordsInfo } from "@/lib/cms";
import { listItems } from "@/lib/cms-admin";
import { requireEditor } from "@/lib/cms-auth";
import { EVENTS, formatWind, getEvent } from "@/lib/events";
import { recordMark, relayTeam } from "@/lib/records";
import { deleteRecord, importRecords, loadOfficialRecords, saveRecord, saveRecordsInfo } from "../../actions";
import { ConfirmButton } from "../../Confirm";
import { Flash, INPUT, LABEL, PageHead, PendingButton, Section, TEXTAREA } from "../../ui";

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

function RecordForm({ r, k }: { r?: NationalRecord; k?: string }) {
  return (
    <form action={saveRecord} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <input type="hidden" name="key" value={k ?? ""} />
      <label className={LABEL}>
        Category
        <select name="category" defaultValue={r?.category ?? "senior"} className={INPUT}>
          <option value="senior">Senior</option><option value="junior">Junior</option>
        </select>
      </label>
      <label className={LABEL}>
        Event
        <select name="event" defaultValue={r?.event ?? "100m"} className={INPUT}>
          {EVENTS.map((e) => <option key={e.code} value={e.code}>{e.name.en}</option>)}
        </select>
      </label>
      <label className={LABEL}>
        Gender
        <select name="gender" defaultValue={r?.gender ?? "M"} className={INPUT}>
          <option value="M">Men</option><option value="F">Women</option>
        </select>
      </label>
      <label className={LABEL}>Performance *<input name="mark" required defaultValue={r ? recordMark(r) : ""} placeholder="10.12" className={`${INPUT} font-mono`} /></label>
      <label className={LABEL}>Wind<input name="wind" defaultValue={r?.wind !== undefined ? formatWind(r.wind) : ""} placeholder="+1.6" className={`${INPUT} font-mono`} /></label>
      <label className={`${LABEL} lg:col-span-2`}>Athlete *
        <input name="athlete" required defaultValue={r?.athlete} className={INPUT} />
      </label>
      <label className={LABEL}>Club<input name="club" defaultValue={r?.club} className={INPUT} /></label>
      <label className={LABEL}>Venue<input name="venue" defaultValue={r?.venue} placeholder="Colombo" className={INPUT} /></label>
      <label className={LABEL}>Date *<input name="date" type="date" required min="1900-01-01" max="2100-12-31" defaultValue={r?.date ?? ""} className={INPUT} /></label>
      <p className="text-xs text-muted lg:col-span-5">
        Hand-timed? Type one decimal (14:08.5) and the website keeps it that way. Relay: “National Team (runner, runner, runner, runner)”.
      </p>
      <div className="flex items-end gap-2 lg:col-span-5">
        <PendingButton className="btn btn-primary h-10">{k ? "Save" : "Add record"}</PendingButton>
        {k && <Link href="/admin/records" className="btn btn-ghost h-10">Cancel</Link>}
      </div>
    </form>
  );
}

export default async function Records({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; edit?: string }> }) {
  await requireEditor();
  const { msg, err, edit } = await searchParams;
  const [records, info] = await Promise.all([listItems<NationalRecord>("record"), getRecordsInfo()]);
  records.sort((a, b) => a.doc.category.localeCompare(b.doc.category) || b.doc.gender.localeCompare(a.doc.gender)
    || EVENTS.findIndex((e) => e.code === a.doc.event) - EVENTS.findIndex((e) => e.code === b.doc.event));
  const count = (g: "M" | "F") => records.filter((r) => r.doc.category === "senior" && r.doc.gender === g).length;
  return (
    <>
      <PageHead title="National records" intro={`Senior and junior records, shown on the Records page of the website. Senior: ${count("M")} men, ${count("F")} women.`} />
      <Flash msg={msg} err={err} />

      <Section title="When the list is up to date">
        <form action={saveRecordsInfo} className="flex flex-wrap items-end gap-3">
          <label className={LABEL}>Records as at *<input name="asOf" type="date" required defaultValue={info.asOf} className={`${INPUT} w-48`} /></label>
          <PendingButton className="btn btn-primary h-10">Save date</PendingButton>
          <p className="text-sm text-muted">The website writes “As at {day(info.asOf)}” above the records.</p>
        </form>
      </Section>

      <Section title="Update the whole list at once">
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <form action={importRecords} className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              In the records spreadsheet, select the rows (event, performance, athlete, venue, date) and paste them here.
              They replace the senior records of the gender you choose. If any line cannot be read, nothing changes.
            </p>
            <div className="flex flex-wrap gap-3">
              <label className={LABEL}>Gender
                <select name="gender" className={`${INPUT} w-40`}><option value="M">Men</option><option value="F">Women</option></select>
              </label>
              <label className={LABEL}>Records as at<input name="asOf" type="date" className={`${INPUT} w-48`} /></label>
            </div>
            <label className={LABEL}>Rows
              <textarea name="rows" rows={8} required className={`${TEXTAREA} font-mono`}
                placeholder={"100m\t9.96\tYupun Abeykoon\tLa Chaux-de-Fonds (SUI)\t03.07.2022\nShot Putt\t17.55\tCharith Kapukotuwa\tDiyagama\t01.06.2017"} />
            </label>
            <div><PendingButton className="btn btn-primary h-10">Import and replace</PendingButton></div>
          </form>
          <form action={loadOfficialRecords} className="flex flex-col items-start gap-3 rounded-2xl bg-sand p-4 text-sm">
            <p className="font-bold">The official list of 25 November 2026</p>
            <p className="text-muted">23 men’s and 23 women’s senior records, from the two SLA lists, built into the website.
              Loading them replaces every senior record here, and removes the sample records the website started with. Junior records you added stay.</p>
            <ConfirmButton question="Replace all senior records with the official list of 25 November 2026?" className="btn btn-primary h-10">
              Load the official list
            </ConfirmButton>
          </form>
        </div>
      </Section>

      <Section title="Add a record"><RecordForm /></Section>
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs tracking-wider text-muted uppercase">
            <tr className="border-b border-line"><th className="p-3">Record</th><th className="p-3">Performance</th><th className="p-3">Athlete</th><th className="p-3">Venue and date</th><th className="p-3" /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {records.map(({ key, doc }) => {
              const team = relayTeam(doc.athlete);
              return edit === key ? (
                <tr key={key}><td colSpan={5} className="bg-sand p-4"><RecordForm r={doc} k={key} /></td></tr>
              ) : (
                <tr key={key}>
                  <td className="p-3"><span className="font-semibold">{getEvent(doc.event).name.en}</span>
                    <span className="block text-xs text-muted capitalize">{doc.category} · {doc.gender === "M" ? "Men" : "Women"}</span></td>
                  <td className="p-3 font-mono font-bold whitespace-nowrap">{recordMark(doc)}{doc.wind !== undefined && <span className="ml-1 text-xs font-normal text-muted">{formatWind(doc.wind)}</span>}</td>
                  <td className="p-3">{team.name}<span className="block text-xs text-muted">{team.members ?? doc.club}</span></td>
                  <td className="p-3">{doc.venue}<span className="block text-xs text-muted">{doc.date ? day(doc.date) : doc.year}</span></td>
                  <td className="p-3">
                    <span className="flex justify-end gap-2">
                      <a href={`/admin/records?edit=${key}`} className="rounded-full px-3 py-1.5 text-xs font-bold ring-1 ring-black/15 hover:ring-ink">Edit</a>
                      <form action={deleteRecord}>
                        <input type="hidden" name="key" value={key} />
                        <ConfirmButton question="Delete this record?" className="rounded-full px-3 py-1.5 text-xs font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-50">Delete</ConfirmButton>
                      </form>
                    </span>
                  </td>
                </tr>
              );
            })}
            {!records.length && <tr><td colSpan={5} className="p-6 text-muted">No records yet. Load the official list above.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

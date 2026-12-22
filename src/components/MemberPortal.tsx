"use client";

import { ArrowRight, BadgeCheck, Clock, Eye, IdCard, Plus, ShieldCheck, UserCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Notice } from "@/components/bits";
import type { Dict } from "@/lib/dict/en";
import { districtName } from "@/lib/districts";
import { fill, formatDate, type Lang } from "@/lib/i18n";
import { sameSpec } from "@/lib/event-specs";
import { fieldGap, markValue } from "@/lib/marks";
import type { MemberRecord } from "@/lib/member-auth";
import type { Dashboard, MarkRow } from "@/lib/member-dashboard";
import { CopyId } from "./CopyId";
import { CountUp } from "./CountUp";
import { RankRing } from "./DashboardCharts";
import { EventCharts, eventItems } from "./EventProgress";
import { EventTabs } from "./EventTabs";
import { eventLabel, markStatus, withSpec } from "./mark-text";
import type { PortalView } from "./portal-nav";
import { PortalLink } from "./PortalShell";
import { RollText } from "./RollText";

export type { PortalView } from "./portal-nav";
export { portalHref, portalViews, viewLabel } from "./portal-nav";

/** The name to greet by: "N. D. Silva" → "Silva", not "N.". */
const firstName = (name: string) => name.split(/\s+/).find((w) => !w.includes(".") && [...w].length > 1) ?? name;

function StatusPill({ r, t }: { r: MemberRecord; t: Dict }) {
  return r.status === "verified"
    ? <span className="portal-pill is-ok"><BadgeCheck className="size-4" aria-hidden /> {t.portalVerified}</span>
    : <span className="portal-pill is-wait"><Clock className="size-4" aria-hidden /> {t.portalPending}</span>;
}

/** Page heading row: title, a line under it, and the verification pill. */
export function PortalHeading({ title, intro, r, t }: { title: string; intro?: string; r?: MemberRecord; t: Dict }) {
  return (
    <div className="dash-head">
      <div className="min-w-0">
        <h1 className="portal-h1">{title}</h1>
        {intro && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted">{intro}</p>}
      </div>
      {r && <StatusPill r={r} t={t} />}
    </div>
  );
}

/** The dark banner on the home page: who you are, and on the right what you are best at. */
export function PortalHero({ lang, t, r, children }: { lang: Lang; t: Dict; r: MemberRecord; children?: React.ReactNode }) {
  const p = r.details;
  const name = p?.full_name ?? r.display_name;
  const facts = [p?.district && districtName(lang, p.district), p?.club_name ?? p?.academic_institution].filter(Boolean);
  return (
    <section className="dash-hero">
      <span className="dash-hero-lanes" aria-hidden><i /><i /><i /><i /></span>
      <div className="dash-hero-who">
        <StatusPill r={r} t={t} />
        <h1>{fill(t.dashWelcomeBack, { name: firstName(name) })}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/75">
          <CopyId id={r.slaa_id} t={t} />
          {facts.map((f) => <span key={f as string}>{f}</span>)}
        </div>
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------

type ResultRow = { key: string; year: number | null; event: string; mark: string; competition: string | null; pb: boolean; spec?: string | null };

/** Approved marks, newest first, plus any personal best not among them. */
function resultRows(d: Dashboard): ResultRow[] {
  const pbOf = new Map(d.events.map((e) => [e.code, e]));
  const isPb = (m: MarkRow) => pbOf.get(m.event)?.pb === m.mark && sameSpec(pbOf.get(m.event)?.spec, m.spec);
  const rows: ResultRow[] = d.marks
    .filter((m) => m.status === "approved" || m.status === "previous")
    .sort((a, b) => b.year - a.year || b.at.localeCompare(a.at))
    .map((m) => ({ key: `m${m.id}`, year: m.year, event: m.event, mark: m.mark, competition: m.competition, pb: isPb(m), spec: m.spec }));
  for (const e of d.events) {
    if (e.pb && !rows.some((r) => r.event === e.code && r.pb))
      rows.push({ key: `pb${e.code}`, year: e.pb_year, event: e.code, mark: e.pb, competition: e.competition, pb: true, spec: e.spec });
  }
  return rows.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
}

export function AthleteOverview({ lang, t, r, d }: { lang: Lang; t: Dict; r: MemberRecord; d: Dashboard }) {
  const sendHash = `send-${r.slaa_id}`;
  const results = resultRows(d);
  const items = eventItems(lang, t, d);
  const waiting = d.marks.filter((m) => m.status === "pending").length;
  const coach = d.coaches.find((c) => c.state === "active" && c.primary) ?? d.coaches.find((c) => c.state === "active");
  const asked = d.coaches.some((c) => c.state === "awaiting");
  const pbs = d.events.filter((e) => e.pb);

  // the event to show off: the best place in the country, or else the first one with a mark
  const ranked = d.events.filter((e) => e.place && e.field).sort((a, b) => a.place! / a.field! - b.place! / b.field! || a.place! - b.place!)[0];
  const star = ranked ?? [...pbs].sort((a, b) => a.priority - b.priority)[0];
  const starValue = markValue(star?.pb);
  const gap = ranked?.dist && starValue !== null ? fieldGap(ranked.code, ranked.dist, starValue, ranked.place!) : null;

  // one thing to do next, the most important first
  const next: { text: string; cta: string; view: PortalView; hash?: string } =
    r.status !== "verified" ? { text: t.dashNextActionPending, cta: t.portalNavProfile, view: "profile" }
      : !coach && !asked ? { text: t.dashNextActionCoach, cta: t.portalCoachCardBtn, view: "coaches" }
        : !pbs.length ? { text: t.dashNextActionMark, cta: t.portalPbCardBtn, view: "performance", hash: sendHash }
          : waiting ? { text: fill(t.dashInsightWaiting, { count: String(waiting) }), cta: t.portalDetailsCardBtn, view: "history" }
            : coach && pbs.some((e) => !e.verified) ? { text: t.dashNextActionVerify, cta: t.portalDetailsCardBtn, view: "coaches" }
              : { text: t.dashNextActionDone, cta: t.portalPbCardBtn, view: "performance", hash: sendHash };

  return (
    <div className="stagger flex flex-col gap-5 sm:gap-6">
      <PortalHero lang={lang} t={t} r={r}>
        {star?.pb && (
          <div className="dash-hero-best">
            {ranked && <RankRing place={ranked.place!} field={ranked.field!} size={104}
              label={fill(t.dashChartRankTip, { event: eventLabel(lang, ranked.code), place: String(ranked.place), field: String(ranked.field) })} />}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white/75">{t.dashBestEvent}: {withSpec(eventLabel(lang, star.code), star.spec)}</p>
              <p className="dash-hero-mark"><RollText text={star.pb} /></p>
              {gap && (
                <p className="text-sm font-bold text-gold">
                  {gap.leading ? fill(t.dashLeading, { gap: gap.gap }) : fill(t.dashGapNext, { gap: gap.gap, place: String(gap.target) })}
                </p>
              )}
            </div>
          </div>
        )}
        <div className="dash-stats">
          <PortalLink view="performance"><span>{t.dashKpiEvents}</span><strong><CountUp value={items.length} /></strong></PortalLink>
          <PortalLink view="performance"><span>{t.dashKpiPbCount}</span><strong><CountUp value={pbs.length} /></strong></PortalLink>
          <PortalLink view="history"><span>{t.dashKpiWaiting}</span><strong className={waiting ? "text-gold" : undefined}><CountUp value={waiting} /></strong></PortalLink>
          <PortalLink view="coaches"><span>{t.dashKpiCoach}</span><strong className="is-text">{coach?.name ?? (asked ? t.dashStatusWaiting : t.dashKpiNone)}</strong></PortalLink>
        </div>
      </PortalHero>

      <section className="dash-next">
        <span className="dash-next-flag">{t.dashNextAction}</span>
        <p className="min-w-0 flex-1 font-semibold">{next.text}</p>
        <PortalLink view={next.view} hash={next.hash} className="portal-btn">{next.cta} <ArrowRight className="size-4" aria-hidden /></PortalLink>
      </section>

      <section aria-label={t.portalQuickActions} className="portal-actions">
        {([
          { icon: Plus, label: t.portalActPb, view: "performance", hash: sendHash },
          { icon: UserCheck, label: t.portalActCoach, view: "coaches" },
          { icon: ShieldCheck, label: t.portalActPrivacy, view: "settings" },
        ] as const).map((a) => (
          <PortalLink key={a.label} view={a.view} hash={"hash" in a ? a.hash : undefined} className="dash-action">
            <span className="dash-action-icon"><a.icon className="size-5" aria-hidden /></span> <span>{a.label}</span>
          </PortalLink>
        ))}
        {r.status === "verified" ? (
          <Link href={`/${lang}/athlete/${r.slaa_id}`} className="dash-action">
            <span className="dash-action-icon"><Eye className="size-5" aria-hidden /></span> <span>{t.portalActPublic}</span>
          </Link>
        ) : (
          <PortalLink view="profile" className="dash-action">
            <span className="dash-action-icon"><IdCard className="size-5" aria-hidden /></span> <span>{t.portalNavProfile}</span>
          </PortalLink>
        )}
      </section>

      <div className="grid items-start gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="portal-card min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 className="portal-h2">{t.portalProgressTitle}</h2>
            <PortalLink view="performance" className="dash-more">{t.dashViewAll} <ArrowRight className="size-4" aria-hidden /></PortalLink>
          </div>
          {items.some((x) => x.series.length) ? (
            <>
              {items.length > 1 && <p className="mt-0.5 mb-4 text-sm text-muted">{t.portalPickEvent}</p>}
              <EventTabs label={t.portalPickEvent} items={items.map(({ series, code, label, mark, spark, waiting: w }) => ({
                code, label, mark, spark, waiting: w,
                panel: series.length ? <EventCharts lang={lang} t={t} series={series} />
                  : <p className="py-10 text-center text-sm text-muted">{t.progNone}</p>,
              }))} />
            </>
          ) : <p className="py-10 text-center text-sm text-muted">{t.progNone}</p>}
        </section>

        <section className="portal-card min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <h2 className="portal-h2">{t.portalRecentResults}</h2>
            <PortalLink view="history" className="dash-more">{t.dashViewAll} <ArrowRight className="size-4" aria-hidden /></PortalLink>
          </div>
          {results.length ? (
            <ol className="dash-results mt-2">
              {results.slice(0, 6).map((x) => (
                <li key={x.key}>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm">{withSpec(eventLabel(lang, x.event), x.spec)}</strong>
                    <span className="block text-xs text-muted">{[x.year, x.competition].filter(Boolean).join(" · ") || "—"}</span>
                  </span>
                  {x.pb && <span className="dash-pb" title={t.dashPb}>{t.portalPbShort}</span>}
                  <strong className="font-mono text-lg tabular-nums">{x.mark}</strong>
                </li>
              ))}
            </ol>
          ) : <p className="py-10 text-center text-sm text-muted">{t.portalNoResults}</p>}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Profile and competition history
// ---------------------------------------------------------------------

export function ProfileView({ lang, t, r }: { lang: Lang; t: Dict; r: MemberRecord }) {
  const p = r.details;
  const rows: [string, React.ReactNode][] = p ? [
    [t.fullName, p.full_name],
    [t.nameWithInitials, p.name_with_initials],
    [t.dateOfBirth, formatDate(lang, p.date_of_birth)],
    [t.gender, p.gender === "F" ? t.genderF : t.genderM],
    [t.idNumber, p.nic ? `${t.idNic} ${p.nic}` : p.postal_id && `${t.idPostal} ${p.postal_id}`],
    [t.district, districtName(lang, p.district)],
    [t.phone, p.phone],
    [t.signInEmail, p.email],
    [t.roles, [p.is_athlete && t.roleAthlete, p.is_coach && t.roleCoach].filter(Boolean).join(", ")],
    [t.school, p.academic_institution],
    [t.club, p.club_name],
    [t.licence, [p.license_no, p.license_level].filter(Boolean).join(" · ")],
  ] : [];
  return (
    <div className="stagger flex flex-col gap-6">
      <PortalHeading title={t.portalNavProfile} intro={t.portalProfileIntro} r={r} t={t} />
      <section data-testid="member-record" className="portal-card">
        {p ? (
          <>
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              {rows.filter(([, value]) => value).map(([label, value]) => (
                <div key={label}>
                  <dt className="portal-dt">{label}</dt>
                  <dd className="portal-dd mt-1.5 break-words">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 border-t border-[#eef0f6] pt-4 text-sm text-muted">{fill(t.registeredOn, { date: formatDate(lang, p.registered_on) })}</p>
          </>
        ) : <Notice>{t.accountPending}</Notice>}
      </section>
    </div>
  );
}

const STATUS_TONE: Record<MarkRow["status"], string> = {
  approved: "bg-emerald-50 text-emerald-700", pending: "bg-amber-50 text-amber-700",
  rejected: "bg-red-50 text-red-700", withdrawn: "bg-slate-100 text-slate-600", previous: "bg-slate-100 text-slate-600",
};

export function HistoryView({ lang, t, r, d }: { lang: Lang; t: Dict; r: MemberRecord; d: Dashboard }) {
  const [filter, setFilter] = useState<MarkRow["status"] | null>(null);
  const all = [...d.marks].sort((a, b) => b.at.localeCompare(a.at));
  const marks = filter ? all.filter((m) => m.status === filter) : all;
  const filters = ([[null, t.filterAll], ["pending", t.dashStatusWaiting], ["approved", t.dashStatus_approved], ["rejected", t.dashStatus_rejected]] as const)
    .map(([key, label]) => ({ key, label, count: key ? all.filter((m) => m.status === key).length : all.length }))
    .filter((f) => !f.key || f.count);
  return (
    <div className="stagger flex flex-col gap-6">
      <PortalHeading title={t.portalNavHistory} intro={t.portalHistoryIntro} r={r} t={t} />
      {filters.length > 2 && (
        <div role="group" aria-label={t.portalStatus} className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button key={f.label} type="button" aria-pressed={filter === f.key} className="portal-chip" onClick={() => setFilter(f.key)}>
              {f.label} <span className="ml-1 tabular-nums opacity-70">{f.count}</span>
            </button>
          ))}
        </div>
      )}
      <section key={filter} className="portal-card overflow-x-auto">
        {marks.length ? (
          <>
          {/* Phones: one row per mark instead of a table that runs off the screen */}
          <ul className="flex flex-col divide-y divide-[#f0f2f7] md:hidden">
            {marks.map((m) => (
              <li key={m.id} className="flex items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
                <div className="min-w-0 text-sm">
                  <p className="font-bold">{withSpec(eventLabel(lang, m.event), m.spec)}</p>
                  <p className="text-muted">{[m.year, m.competition].filter(Boolean).join(" · ")}</p>
                  <span className={`mt-1.5 inline-block rounded-2xl px-2.5 py-1 text-xs font-bold ${STATUS_TONE[m.status]}`}>{markStatus(t, m)}</span>
                  {m.note && <p className="mt-1 text-xs text-muted">{m.note}</p>}
                </div>
                <span className="shrink-0 font-mono text-lg leading-none font-extrabold">{m.mark}</span>
              </li>
            ))}
          </ul>
          <table className="portal-table max-md:hidden">
            <thead><tr><th>{t.dashYear}</th><th>{t.dashEvent}</th><th>{t.portalResult}</th><th>{t.dashCompetition.replace(/\s*\(.*\)/, "")}</th><th>{t.portalStatus}</th></tr></thead>
            <tbody>
              {marks.map((m) => (
                <tr key={m.id}>
                  <td className="text-muted">{m.year}</td>
                  <td className="font-semibold">{withSpec(eventLabel(lang, m.event), m.spec)}</td>
                  <td className="font-mono font-bold">{m.mark}</td>
                  <td className="text-muted">{m.competition ?? "—"}</td>
                  <td>
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_TONE[m.status]}`}>{markStatus(t, m)}</span>
                    {m.note && <span className="mt-1 block text-xs text-muted">{m.note}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </>
        ) : <p className="py-10 text-center text-sm text-muted">{t.dashActivityEmpty}</p>}
      </section>
    </div>
  );
}

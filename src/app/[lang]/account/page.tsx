import { CircleAlert, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { Notice } from "@/components/bits";
import { ChangePassword } from "@/components/MemberForms";
import { AthleteDashboard, CoachDashboard, PrivacyCard } from "@/components/Dashboard";
import {
  AthleteOverview, HistoryView, PortalHeading, PortalHero, ProfileView,
} from "@/components/MemberPortal";
import { PhotoCard } from "@/components/PhotoCard";
import { MeetEntries } from "@/components/MeetEntries";
import { PortalShell } from "@/components/PortalShell";
import { portalViews, type PortalView } from "@/components/portal-nav";
import type { DashMessage } from "@/lib/dashboard-actions";
import type { EntryMessage } from "@/lib/entry-actions";
import { coachSearch, dashboard, dashboardAvailable, type CoachHit } from "@/lib/member-dashboard";
import { Container } from "@/components/PageHero";
import type { Dict } from "@/lib/dict/en";
import { fill } from "@/lib/i18n";
import { entryForm, entryOverview } from "@/lib/entries";
import { currentMember, memberRecords } from "@/lib/member-auth";
import { pageLang, pageMeta, type LangParams } from "@/lib/page";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: LangParams) {
  const { lang, t } = await pageLang(params);
  return { ...pageMeta(lang, "/account", t.accountTitle), robots: { index: false } };
}

const GOOD: (DashMessage | EntryMessage)[] = [
  "photoSaved", "photoRemoved", "privacySaved", "markSent", "markSentSla", "markWithdrawn", "coachRequested", "coachCancelled",
  "linkAccepted", "linkDeclined", "pastConfirmed", "pastDeclined", "markApproved", "markRejected", "pbConfirmed",
  "entrySaved", "entryWithdrawn",
];

/** Only the words the photo card needs go to the browser. */
const photoText = (t: Dict) => ({
  title: t.photoTitle, hint: t.photoHint, shown: t.photoShown, add: t.photoAdd, change: t.photoChange,
  remove: t.photoRemove, bad: t.dashMsg_photoBad, saving: t.photoSaving,
});

export default async function AccountPage({
  params,
  searchParams,
}: LangParams & { searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang, t } = await pageLang(params);
  // Load session and registrations together so the first paint waits on one round-trip.
  const [member, records] = await Promise.all([
    currentMember().catch(() => null),
    memberRecords().catch(() => [] as Awaited<ReturnType<typeof memberRecords>>),
  ]);
  if (!member) redirect(`/${lang}/sign-in`);
  if (!records.length) {
    return <Container className="py-16"><Notice>{t.accountPending}</Notice></Container>;
  }
  const s = await searchParams;
  // one registration at a time: ?r= picks it (several can share an email)
  const r = records.find((x) => x.slaa_id === (s.r ?? "").toUpperCase()) ?? records[0];
  const d = (await dashboard(r.slaa_id).catch(() => null)) ?? undefined;
  const views = portalViews(d);
  const view: PortalView = views.includes(s.view as PortalView) ? (s.view as PortalView) : "overview";
  const coachQuery = (s.coachq ?? "").trim().slice(0, 80);
  const hits: CoachHit[] | null = coachQuery && s.for === r.slaa_id ? await coachSearch(coachQuery).catch(() => []) : null;
  const message = s.msg && `dashMsg_${s.msg}` in t ? (s.msg as DashMessage | EntryMessage) : null;
  // meet entries: the list, or one meet's form (?meet=, and ?athlete= for a coach)
  const hasEntries = views.includes("entries");
  const meetKey = hasEntries && /^[a-z0-9][a-z0-9_-]{0,119}$/.test(s.meet ?? "") ? s.meet! : null;
  const [entriesView, meetForm] = hasEntries
    ? await Promise.all([
        entryOverview(r.slaa_id).catch(() => null),
        meetKey ? entryForm(r.slaa_id, meetKey).catch(() => null) : null,
      ])
    : [null, null];

  const toast = message && s.r === r.slaa_id ? (
    <p key="toast" role={GOOD.includes(message) ? "status" : "alert"} className={`dash-toast ${GOOD.includes(message) ? "dash-toast-ok" : "dash-toast-err"}`}>
      {GOOD.includes(message)
        ? <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx={12} cy={12} r={10} pathLength={1} className="draw-line" /><path d="m7.5 12.5 3 3 6-6.5" pathLength={1} className="draw-line is-late" />
          </svg>
        : <CircleAlert className="size-6 shrink-0" aria-hidden />}
      {t[`dashMsg_${message}` as keyof Dict]}
    </p>
  ) : null;

  const overview = d?.is_athlete
    ? <AthleteOverview lang={lang} t={t} r={r} d={d} />
    : d?.is_coach && d.coach
      ? <div className="stagger flex flex-col gap-6">
          <PortalHero lang={lang} t={t} r={r} />
          <CoachDashboard lang={lang} t={t} d={d} heading={false} />
        </div>
      : <ProfileView lang={lang} t={t} r={r} />;

  return (
    <PortalShell lang={lang} t={t} records={records} r={r} d={d} view={view} toast={toast} panels={{
      overview: <>{!dashboardAvailable() && <Notice>{t.dashUnavailable}</Notice>}{overview}</>,
      profile: <ProfileView lang={lang} t={t} r={r} />,
      performance: d?.is_athlete
        ? <AthleteDashboard lang={lang} t={t} d={d} status={r.status} coachQuery="" hits={null} only="performance" />
        : null,
      history: d?.is_athlete ? <HistoryView lang={lang} t={t} r={r} d={d} /> : null,
      coaches: d?.is_athlete
        ? <AthleteDashboard lang={lang} t={t} d={d} status={r.status}
            coachQuery={s.for === r.slaa_id ? coachQuery : ""} hits={hits} only="coach" />
        : null,
      squad: d?.is_coach && d.coach ? <CoachDashboard lang={lang} t={t} d={d} /> : null,
      entries: hasEntries
        ? <MeetEntries lang={lang} t={t} actor={r.slaa_id} overview={entriesView} form={meetForm} athleteId={(s.athlete ?? "").toUpperCase()} />
        : null,
      settings: (
        <div className="stagger flex flex-col gap-6">
          <PortalHeading title={t.portalNavSettings} t={t} />
          {d?.photo_upload && (
            <PhotoCard lang={lang} slaaId={d.slaa_id} hasPhoto={!!d.photo} shown={!!d.privacy?.show_photo} name={r.display_name} text={photoText(t)} />
          )}
          {d && <PrivacyCard lang={lang} t={t} d={d} />}
          <div className="portal-card">
            <h2 className="portal-h2">{t.passwordTitle}</h2>
            <p className="mt-1 mb-5 text-sm text-muted">{t.passwordChangeText}</p>
            <div className="max-w-md"><ChangePassword lang={lang} t={t} /></div>
          </div>
          <p className="flex gap-3 px-1 text-sm text-muted">
            <ShieldCheck className="size-5 shrink-0 text-brand" aria-hidden />
            <span className="min-w-0 [overflow-wrap:anywhere]">{fill(t.accountSignedInAs, { email: member.email })}. {t.accountPrivate}</span>
          </p>
        </div>
      ),
    }} />
  );
}

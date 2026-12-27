import type { Dict } from "@/lib/dict/en";
import type { Lang } from "@/lib/i18n";
import type { Dashboard } from "@/lib/member-dashboard";

export type PortalView = "overview" | "profile" | "performance" | "history" | "coaches" | "squad" | "entries" | "settings";

/** The pages this record has, in sidebar order. */
export function portalViews(d: Dashboard | undefined): PortalView[] {
  if (!d) return ["overview", "profile", "settings"];
  const v: PortalView[] = ["overview", "profile"];
  if (d.is_athlete) v.push("performance", "history", "coaches");
  if (d.is_coach && d.is_athlete) v.push("squad");
  // athletes enter meets themselves; coaches enter their athletes
  if (d.is_athlete || d.is_coach) v.push("entries");
  v.push("settings");
  return v;
}

/** The pages in the phone tab bar; the rest open under "More". */
export function primaryViews(views: PortalView[]): PortalView[] {
  const order: PortalView[] = views.includes("performance")
    ? ["overview", "performance", ...(views.includes("squad") ? ["squad" as const] : ["history" as const]), "coaches"]
    : ["overview", "profile", "settings"];
  return order.filter((v) => views.includes(v));
}

export function viewLabel(t: Dict, v: PortalView) {
  return {
    overview: t.portalNavDashboard, profile: t.portalNavProfile, performance: t.dashNavPerformance,
    history: t.portalNavHistory, coaches: t.dashNavCoach, squad: t.dashNavSquad, entries: t.entriesNav, settings: t.portalNavSettings,
  }[v];
}

/** One short word, to fit a fifth of a phone screen. */
export function tabLabel(t: Dict, v: PortalView) {
  if (v === "overview") return t.portalTabHome;
  if (v === "performance") return t.portalTabStats;
  if (v === "history") return t.portalTabHistory;
  return viewLabel(t, v);
}

export const portalHref = (lang: Lang, id: string, view: PortalView, extra = "") =>
  `/${lang}/account?r=${encodeURIComponent(id)}&view=${view}${extra}`;

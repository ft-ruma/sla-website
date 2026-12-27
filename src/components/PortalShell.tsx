"use client";

import {
  ClipboardList,
  ChevronRight, Ellipsis, LayoutDashboard, LogOut, History, Settings, TrendingUp, UserCheck, UserRound, Users, X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode,
} from "react";
import type { Dict } from "@/lib/dict/en";
import type { Lang } from "@/lib/i18n";
import { signOut } from "@/lib/member-actions";
import type { MemberRecord } from "@/lib/member-auth";
import type { Dashboard } from "@/lib/member-dashboard";
import { DashPendingButton } from "./DashPendingButton";
import { PortalBell } from "./PortalBell";
import { portalHref, portalViews, primaryViews, tabLabel, type PortalView, viewLabel } from "./portal-nav";

const ICON: Record<PortalView, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard, profile: UserRound, performance: TrendingUp, history: History,
  coaches: UserCheck, squad: Users, entries: ClipboardList, settings: Settings,
};

type GoOpts = { hash?: string; query?: Record<string, string> };
type PortalNav = (view: PortalView, opts?: GoOpts) => void;

const NavCtx = createContext<PortalNav>(() => {});

/** Instant jump to another portal section (no server round-trip). */
export function PortalLink({
  view, hash, query, className, children, ...rest
}: {
  view: PortalView;
  hash?: string;
  query?: Record<string, string>;
  className?: string;
  children: ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick" | "className" | "children">) {
  const go = useContext(NavCtx);
  return (
    <button type="button" className={className} onClick={() => go(view, { hash, query })} {...rest}>
      {children}
    </button>
  );
}

const initials = (name: string) =>
  name.replace(/[^\p{L}\s]/gu, " ").split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join("").toUpperCase() || "SLA";

/** Where the sliding marker stands: which place of how many. */
const slot = (i: number, n: number) => ({ "--at": i, "--of": n }) as React.CSSProperties;

function viewFromUrl(fallback: PortalView, allowed: PortalView[]) {
  if (typeof window === "undefined") return fallback;
  const v = new URLSearchParams(window.location.search).get("view") as PortalView | null;
  return v && allowed.includes(v) ? v : fallback;
}

const CARDS = ".portal-card, .dash-panel, .event-card, .dash-hero, .dash-next, .dash-action";
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Cards further down wait, unseen, until they are scrolled to, then rise in and
 * draw their charts (the motion itself is CSS). Only this script hides them, so
 * without it everything is simply there.
 */
function useReveal(body: React.RefObject<HTMLDivElement | null>, page: string) {
  const last = useRef(page);
  useLayoutEffect(() => {
    if (!body.current || calm()) return;
    const switched = last.current !== page;
    last.current = page;
    const cards = [...body.current.querySelectorAll<HTMLElement>(CARDS)]
      .filter((el) => !el.parentElement?.closest(CARDS) && el.offsetParent !== null)
      .filter((el) => switched || el.getBoundingClientRect().top > window.innerHeight);
    const io = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting).forEach((e, i) => {
        const el = e.target as HTMLElement;
        el.style.setProperty("--d", `${Math.min(i, 8) * 60}ms`);
        delete el.dataset.wait;
        io.unobserve(el);
      });
    }, { rootMargin: "0px 0px -40px" });
    for (const el of cards) { el.dataset.wait = ""; io.observe(el); }
    return () => { io.disconnect(); for (const el of cards) delete el.dataset.wait; };
  }, [body, page]);
}

/**
 * Portal chrome with instant section switching. The server loads the dashboard
 * once and sends every section; clicking a nav item only changes which panel
 * is shown (no round-trip). Form posts still reload so fresh data comes back.
 */
export function PortalShell({
  lang, t, records, r, d, view: initialView, toast, panels,
}: {
  lang: Lang;
  t: Dict;
  records: MemberRecord[];
  r: MemberRecord;
  d: Dashboard | undefined;
  view: PortalView;
  /** What just happened, shown on the page the member lands on. */
  toast?: ReactNode;
  panels: Partial<Record<PortalView, ReactNode>>;
}) {
  const views = portalViews(d);
  const [view, setView] = useState<PortalView>(views.includes(initialView) ? initialView : views[0]);

  useEffect(() => {
    setView(viewFromUrl(initialView, views));
    // Reset when the chosen registration changes (full navigation).
  }, [initialView, r.slaa_id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onPop = () => setView(viewFromUrl(views[0], views));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [views]);

  const go = useCallback<PortalNav>((next, opts) => {
    if (!views.includes(next)) return;
    setView(next);
    const q = new URLSearchParams({ r: r.slaa_id, view: next, ...(opts?.query ?? {}) });
    const url = `/${lang}/account?${q.toString()}${opts?.hash ? (opts.hash.startsWith("#") ? opts.hash : `#${opts.hash}`) : ""}`;
    window.history.pushState(null, "", url);
    const id = opts?.hash?.replace(/^#/, "");
    requestAnimationFrame(() => {
      const el = id ? document.getElementById(id) : null;
      if (!el) return window.scrollTo({ top: 0, behavior: "instant" });
      el.scrollIntoView({ behavior: calm() ? "instant" : "smooth", block: "start" });
      // a blue ring, so the eye finds the form it asked for
      if (!calm()) el.animate([{ boxShadow: "0 0 0 0 rgb(6 7 248 / 0.5)" }, { boxShadow: "0 0 0 14px rgb(6 7 248 / 0)" }], { duration: 900, delay: 500, iterations: 2, easing: "ease-out" });
    });
  }, [lang, r.slaa_id, views]);

  const body = useRef<HTMLDivElement>(null);
  useReveal(body, `${r.slaa_id} ${view}`);

  const sheet = useRef<HTMLDialogElement>(null);
  const tabs = primaryViews(views);
  const more = views.filter((v) => !tabs.includes(v));

  const name = r.details?.full_name ?? r.display_name;
  const role = [r.details?.is_athlete && t.roleAthlete, r.details?.is_coach && t.roleCoach].filter(Boolean).join(" · ");

  return (
    <NavCtx.Provider value={go}>
      <div className="portal">
        <aside className={`portal-side ${records.length > 1 ? "has-records" : ""}`}>
          <div className="portal-side-brand">
            <Image src="/brand/sla-logo.png" alt="" width={40} height={40} className="size-10 rounded-lg" />
            <span className="leading-tight font-extrabold tracking-wide uppercase">{t.siteName}</span>
          </div>
          {records.length > 1 && (
            <div className="portal-records">
              <p className="portal-side-label">{t.portalRecord}</p>
              {records.map((x) => (
                <Link key={x.slaa_id} href={portalHref(lang, x.slaa_id, "overview")}
                  aria-current={x.slaa_id === r.slaa_id ? "true" : undefined} className="portal-record">
                  <span className="portal-avatar size-8 text-[0.7rem]">{initials(x.display_name)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{x.display_name}</span>
                    <span className="block font-mono text-[0.68rem] opacity-60">{x.slaa_id}</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
          <nav aria-label={t.accountTitle} className="portal-nav" style={slot(views.indexOf(view), views.length)}>
            <span className="portal-nav-slide" aria-hidden />
            {views.map((v) => {
              const Icon = ICON[v];
              const current = v === view;
              return (
                <button key={v} type="button" aria-current={current ? "page" : undefined}
                  className="portal-nav-link" onClick={() => go(v)}>
                  <Icon className="size-[1.1rem] shrink-0" />
                  <span>{viewLabel(t, v)}</span>
                </button>
              );
            })}
          </nav>
          <form action={signOut} className="portal-logout">
            <input type="hidden" name="lang" value={lang} />
            <DashPendingButton type="submit" className="portal-nav-link w-full" pendingLabel="…">
              <LogOut className="size-[1.1rem] shrink-0" aria-hidden /> <span>{t.signOut}</span>
            </DashPendingButton>
          </form>
        </aside>

        <div className="portal-main">
          <div className="portal-top">
            <div className="portal-top-id">
              <span className="portal-avatar size-10 text-sm" aria-hidden>{initials(name)}</span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-bold">{name}</span>
                <span className="block truncate text-xs text-muted">{role || t.accountTitle}</span>
              </span>
            </div>
            <p className="portal-crumb">{t.accountTitle} <ChevronRight className="size-3.5" aria-hidden /> <span>{viewLabel(t, view)}</span></p>
            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              <PortalBell key={r.slaa_id} lang={lang} t={t} d={d} recordId={r.slaa_id} go={go} />
              <div className="hidden items-center gap-3 md:flex">
                <span className="portal-avatar size-10 text-sm">{initials(name)}</span>
                <span className="hidden leading-tight sm:block">
                  <span className="block max-w-[14rem] truncate text-sm font-bold">{name}</span>
                  <span className="block text-xs text-muted">{role || t.accountTitle}</span>
                </span>
              </div>
              <form action={signOut} className="portal-top-out">
                <input type="hidden" name="lang" value={lang} />
                <DashPendingButton type="submit" className="portal-bell" pendingLabel="" aria-label={t.signOut} title={t.signOut}>
                  <LogOut className="size-5" aria-hidden />
                </DashPendingButton>
              </form>
            </div>
          </div>
          <div ref={body} className="portal-body">
            {view === initialView && toast}
            {views.map((v) => (
              <div key={v} hidden={v !== view} className="flex flex-col gap-6">
                {panels[v]}
              </div>
            ))}
          </div>
        </div>

        {/* Phones: the main pages under the thumb, the rest in a sheet */}
        <nav aria-label={t.accountTitle} className="portal-tabbar"
          style={slot(tabs.includes(view) ? tabs.indexOf(view) : tabs.length, tabs.length + 1)}>
          <span className="portal-tab-slide" aria-hidden />
          {tabs.map((v) => {
            const Icon = ICON[v];
            return (
              <button key={v} type="button" aria-current={v === view ? "page" : undefined} className="portal-tab" onClick={() => go(v)}>
                <Icon className="size-[1.35rem] shrink-0" /> <span>{tabLabel(t, v)}</span>
              </button>
            );
          })}
          <button type="button" aria-haspopup="dialog" aria-current={more.includes(view) ? "page" : undefined}
            className="portal-tab" onClick={() => sheet.current?.showModal()}>
            <Ellipsis className="size-[1.35rem] shrink-0" aria-hidden /> <span>{t.portalMore}</span>
          </button>
        </nav>
        <dialog ref={sheet} className="portal-sheet" aria-label={t.portalMore} data-lenis-prevent
          onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
          <div className="portal-sheet-body">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 leading-tight">
                <span className="block truncate font-bold">{name}</span>
                <span className="block font-mono text-xs text-muted">{r.slaa_id}</span>
              </span>
              <button type="button" className="portal-bell" aria-label={t.close} onClick={() => sheet.current?.close()}>
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="mt-3 flex flex-col">
              {more.map((v) => {
                const Icon = ICON[v];
                return (
                  <button key={v} type="button" aria-current={v === view ? "page" : undefined} className="portal-sheet-link"
                    onClick={() => { sheet.current?.close(); go(v); }}>
                    <Icon className="size-5 shrink-0" /> <span className="flex-1">{viewLabel(t, v)}</span>
                    <ChevronRight className="size-4 opacity-40" aria-hidden />
                  </button>
                );
              })}
              <form action={signOut}>
                <input type="hidden" name="lang" value={lang} />
                <DashPendingButton type="submit" className="portal-sheet-link is-out" pendingLabel="…">
                  <LogOut className="size-5 shrink-0" aria-hidden /> <span>{t.signOut}</span>
                </DashPendingButton>
              </form>
            </div>
          </div>
        </dialog>
      </div>
    </NavCtx.Provider>
  );
}

"use client";

import { Bell, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Dict } from "@/lib/dict/en";
import { fill, type Lang } from "@/lib/i18n";
import type { Dashboard } from "@/lib/member-dashboard";
import { eventLabel, markStatus, withSpec } from "./mark-text";
import type { PortalView } from "./portal-nav";

type Item = { key: string; title: string; text: string; note?: string | null; tone: string; view: PortalView; hash?: string };

/** What a coach has to answer first, then the athlete's own marks, newest first. */
function notifications(lang: Lang, t: Dict, d: Dashboard | undefined): Item[] {
  if (!d) return [];
  const coachView: PortalView = d.is_athlete ? "squad" : "overview";
  const requests = (d.coach?.requests ?? []).map((q): Item => ({
    key: `request-${q.link}`, title: q.name, text: t.portalNotifRequest, tone: "bg-brand", view: coachView, hash: `requests-${d.slaa_id}`,
  }));
  const toCheck = (d.coach?.marks ?? []).map((m): Item => ({
    key: `check-${m.id}`, title: m.name, text: `${t.portalNotifCheck}: ${withSpec(eventLabel(lang, m.event), m.spec)} ${m.mark}`,
    tone: "bg-brand", view: coachView, hash: `marks-${d.slaa_id}`,
  }));
  const own = d.marks.filter((m) => m.status !== "withdrawn" && m.status !== "previous").slice(0, 8).map((m): Item => ({
    // the status is part of the key, so a decision counts as new again
    key: `mark-${m.id}-${m.status}`, title: `${withSpec(eventLabel(lang, m.event), m.spec)} · ${m.mark}`, text: markStatus(t, m), note: m.note,
    tone: { approved: "bg-emerald-500", rejected: "bg-red-500", pending: "bg-amber-400", withdrawn: "", previous: "" }[m.status], view: "history",
  }));
  return [...requests, ...toCheck, ...own];
}

/** The bell and its list. The badge counts what this browser has not shown yet. */
export function PortalBell({ lang, t, d, recordId, go }: {
  lang: Lang; t: Dict; d: Dashboard | undefined; recordId: string; go: (view: PortalView, opts?: { hash?: string }) => void;
}) {
  const items = notifications(lang, t, d);
  const keys = items.map((i) => i.key).join(" ");
  const store = `sla-bell-${recordId}`;
  const [fresh, setFresh] = useState<string[]>([]);
  const [badge, setBadge] = useState(0);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let seen: string[] = [];
    try { seen = (localStorage.getItem(store) ?? "").split(" "); } catch { /* storage blocked: everything is new */ }
    const unseen = keys ? keys.split(" ").filter((k) => !seen.includes(k)) : [];
    setFresh(unseen);
    setBadge(unseen.length);
  }, [keys, store]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const toggle = () => {
    if (open) return setOpen(false);
    setOpen(true);
    setBadge(0);
    try { localStorage.setItem(store, keys); } catch { /* storage blocked */ }
  };

  return (
    <div ref={root} className="sm:relative">
      <button ref={button} type="button" className={`portal-bell ${badge ? "has-new" : ""}`} onClick={toggle} aria-expanded={open} aria-controls="portal-notifications"
        aria-label={badge ? `${t.portalNotifTitle}: ${fill(t.portalNotifications, { count: String(badge) })}` : t.portalNotifTitle}>
        <Bell className="size-5" aria-hidden />
        {badge > 0 && <span className="portal-bell-dot">{badge > 9 ? "9+" : badge}</span>}
      </button>
      {open && (
        <section id="portal-notifications" aria-label={t.portalNotifTitle} className="portal-notif" data-lenis-prevent>
          <div className="flex items-center justify-between gap-3 border-b border-line py-1.5 pr-2 pl-4">
            <h2 className="text-base font-bold">{t.portalNotifTitle}</h2>
            <button type="button" className="portal-bell" aria-label={t.close} onClick={() => { setOpen(false); button.current?.focus(); }}>
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {items.length ? (
            <ul className="max-h-[min(26rem,60vh)] overflow-y-auto overscroll-contain">
              {items.map((i) => (
                <li key={i.key} className="border-b border-line last:border-0">
                  <button type="button" onClick={() => { setOpen(false); go(i.view, { hash: i.hash }); }}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#eef1f8] ${fresh.includes(i.key) ? "bg-brand/5" : ""}`}>
                    <span className={`size-2.5 shrink-0 rounded-full ${i.tone}`} aria-hidden />
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block text-sm font-bold">{i.title}</span>
                      <span className="block text-sm text-muted">{i.text}</span>
                      {i.note && <span className="mt-0.5 block text-sm [overflow-wrap:anywhere]">“{i.note}”</span>}
                    </span>
                    <ChevronRight className="size-4 shrink-0 opacity-40" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="px-4 py-8 text-center text-sm text-muted">{t.portalNotifEmpty}</p>}
        </section>
      )}
    </div>
  );
}

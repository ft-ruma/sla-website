"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * A thin bar at the top while an admin page loads after a link click, so
 * clicks feel instant. It replaces loading.tsx: with a loading boundary,
 * Next.js 15 left the page empty after a save redirected back to it.
 */
export function NavProgress() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const [busy, setBusy] = useState(false);

  // the new page is here
  useEffect(() => setBusy(false), [path, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith("/admin")) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      setBusy(true);
    };
    // capture: Next's <Link> cancels the click (it navigates itself) before it bubbles up
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!busy) return null;
  return (
    <div role="progressbar" aria-label="Loading" className="fixed inset-x-0 top-0 z-[60] h-1 overflow-hidden bg-black/5">
      <div className="admin-progress h-full w-1/3 rounded-full bg-accent" />
    </div>
  );
}

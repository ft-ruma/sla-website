"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import type { Dict } from "@/lib/dict/en";

/** The SLA ID as a button: one tap copies it. */
export function CopyId({ id, t }: { id: string; t: Dict }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button type="button" className="dash-id" title={t.portalCopyId} aria-label={`${t.portalCopyId}: ${id}`}
      onClick={() => { navigator.clipboard?.writeText(id).then(() => setCopied(true), () => {}); }}>
      <span className="font-mono">{id}</span>
      {copied ? <Check className="pop size-4 text-gold" aria-hidden /> : <Copy className="size-4 opacity-60" aria-hidden />}
      <span role="status" className={copied ? "text-xs" : "sr-only"}>{copied ? t.portalCopied : ""}</span>
    </button>
  );
}

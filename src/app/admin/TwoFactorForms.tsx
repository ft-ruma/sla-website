"use client";

import { startTransition, useActionState, useState } from "react";
import type { TwoFactorState } from "./two-factor-actions";
import { INPUT, LABEL } from "./ui";

type Action = (state: TwoFactorState, form: FormData) => Promise<TwoFactorState>;

function CodeForm({ action, label, submit, hint, allowRecovery = false, focus = true, onCodes }: {
  action: Action; label: string; submit: string; hint?: string; allowRecovery?: boolean; focus?: boolean;
  onCodes?: (codes: string[]) => React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  if (state.codes && onCodes) return <>{onCodes(state.codes)}</>;
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        // keep the typed code on a wrong answer (a plain form action resets the form)
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => formAction(form));
      }}
      className="flex flex-col gap-3"
    >
      <label className={LABEL}>
        {label}
        <input name="code" required autoFocus={focus} autoComplete="one-time-code"
          inputMode={allowRecovery ? "text" : "numeric"} pattern={allowRecovery ? undefined : "[0-9 ]{6,7}"}
          maxLength={allowRecovery ? 16 : 7} className={`${INPUT} font-mono text-lg tracking-widest`} />
      </label>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {state.error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{state.error}</p>
      )}
      <button className="btn btn-primary" disabled={pending} aria-busy={pending || undefined}>
        {pending ? "Checking…" : submit}
      </button>
    </form>
  );
}

/** Shown once: the codes are stored only as hashes. */
export function RecoveryCodes({ codes, next }: { codes: string[]; next?: string }) {
  const [saved, setSaved] = useState(false);
  const text = codes.join("\n");
  return (
    <div className="flex flex-col gap-3" data-testid="recovery-codes">
      <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200">
        Two-step sign-in is on. Keep these recovery codes somewhere safe, away from your phone. Each one works once, if
        you lose your phone. They are shown only now.
      </p>
      <ol className="grid grid-cols-2 gap-2 rounded-xl bg-black/5 p-3 font-mono text-sm">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => navigator.clipboard?.writeText(text).catch(() => {})}
          className="rounded-full px-3 py-1.5 text-xs font-bold ring-1 ring-black/15 hover:ring-ink">
          Copy codes
        </button>
        <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(`SLA website admin recovery codes\n\n${text}\n`)}`}
          download="sla-website-recovery-codes.txt"
          className="rounded-full px-3 py-1.5 text-xs font-bold ring-1 ring-black/15 hover:ring-ink">
          Download as a file
        </a>
      </div>
      {next && (
        <>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved my recovery codes
          </label>
          <a href={next} aria-disabled={!saved} onClick={(e) => !saved && e.preventDefault()}
            className={`btn btn-primary ${saved ? "" : "pointer-events-none opacity-50"}`}>
            Continue
          </a>
        </>
      )}
    </div>
  );
}

export function TwoFactorSetup({ action, next }: { action: Action; next: string }) {
  return (
    <CodeForm action={action} label="Six-digit code from the app" submit="Turn on two-step sign-in"
      onCodes={(codes) => <RecoveryCodes codes={codes} next={next} />} />
  );
}

export function TwoFactorVerify({ action }: { action: Action }) {
  return (
    <CodeForm action={action} label="Six-digit code, or a recovery code" submit="Continue" allowRecovery
      hint="Open your authenticator app and enter the code shown for SLA Website. Lost your phone? Enter one of your recovery codes." />
  );
}

export function ReplaceRecoveryCodes({ action }: { action: Action }) {
  return (
    <CodeForm action={action} label="Code from your app, to make new recovery codes" submit="Make new recovery codes" focus={false}
      hint="Your old recovery codes stop working." onCodes={(codes) => <RecoveryCodes codes={codes} />} />
  );
}

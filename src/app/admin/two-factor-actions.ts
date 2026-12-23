"use server";

import { redirect } from "next/navigation";
import { currentEditor, editorHome, requireEditor } from "@/lib/cms-auth";
import * as mfa from "@/lib/cms-two-factor";
import { base32Decode, looksLikeRecoveryCode, matchCode } from "@/lib/totp";

// Two-step sign-in for website editors: after the password, a six-digit code
// from an authenticator app, or one of the one-time recovery codes. Each step
// is in the CMS audit log.

export type TwoFactorState = { error?: string; codes?: string[] };

const WRONG = "That code is not right. Use the newest code in your app, and check that your phone's clock is set automatically.";
const LOCKED = "Too many wrong codes. Please wait 15 minutes and try again.";
const FAILED = "The code could not be checked. Please try again.";
const code = (form: FormData) => String(form.get("code") ?? "").trim().slice(0, 40);

/** Signed in with a password, before or after the second step. */
async function signedIn() {
  const editor = await currentEditor();
  if (!editor) redirect("/admin/login");
  return editor;
}

/** First code from a newly scanned key: turns two-step sign-in on and returns the recovery codes, shown once. */
export async function confirmSetup(_: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  const editor = await signedIn();
  if (editor.totp_enabled) return { error: "Two-step sign-in is already on. Refresh the page." };
  try {
    const key = await mfa.keyState();
    if (!key?.secret) return { error: "Refresh the page and scan the code shown." };
    if (key.locked) return { error: LOCKED };
    const step = matchCode(base32Decode(key.secret), code(form), null);
    if (step === null) {
      await mfa.recordFailure("setup");
      return { error: WRONG };
    }
    const codes = await mfa.enable(step);
    return codes ? { codes } : { error: FAILED };
  } catch {
    return { error: FAILED };
  }
}

/** The second step of a sign-in. */
export async function verify(_: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  const editor = await signedIn();
  if (!editor.totp_enabled) redirect("/admin/two-factor");
  if (editor.mfa_ok) redirect(editorHome(editor));
  const given = code(form);
  const recovery = looksLikeRecoveryCode(given);
  let passed = false;
  try {
    const key = await mfa.keyState();
    if (!key?.secret) return { error: FAILED };
    if (key.locked) return { error: LOCKED };
    if (recovery) {
      passed = (await mfa.recover(given)) !== null;
    } else {
      const step = matchCode(base32Decode(key.secret), given, key.lastStep);
      passed = step !== null && (await mfa.pass(step));
    }
    if (!passed) await mfa.recordFailure(recovery ? "recovery" : "code");
  } catch {
    return { error: FAILED };
  }
  if (!passed) return { error: recovery ? "That recovery code is not right, or it was already used." : WRONG };
  redirect(editorHome(editor));
}

/** New recovery codes (the old ones stop working), after a code from the app. */
export async function replaceRecoveryCodes(_: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  await requireEditor({ allowPasswordChange: true });
  try {
    const key = await mfa.keyState();
    if (!key?.secret || !key.enabled) return { error: FAILED };
    if (key.locked) return { error: LOCKED };
    const step = matchCode(base32Decode(key.secret), code(form), key.lastStep);
    const codes = step === null ? null : await mfa.replaceCodes(step);
    if (!codes) {
      await mfa.recordFailure("new_codes");
      return { error: WRONG };
    }
    return { codes };
  } catch {
    return { error: FAILED };
  }
}

import { requireEditor } from "@/lib/cms-auth";
import { codesLeft } from "@/lib/cms-two-factor";
import { changePassword } from "../../actions";
import { replaceRecoveryCodes } from "../../two-factor-actions";
import { ReplaceRecoveryCodes } from "../../TwoFactorForms";
import { Flash, INPUT, LABEL, PageHead, PendingButton, SAVE, Section } from "../../ui";

export default async function Account({ searchParams }: { searchParams: Promise<{ msg?: string; first?: string }> }) {
  const { editor } = await requireEditor({ allowPasswordChange: true });
  const { msg, first } = await searchParams;
  const left = await codesLeft();
  return (
    <>
      <PageHead title="Your account" intro={`${editor.display_name} · ${editor.email} · ${editor.role}`} />
      {(first || editor.must_change_password) && msg !== "passwordSaved" && (
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
          Choose your own password before you continue. It replaces the temporary one you were given.
        </p>
      )}
      <Flash msg={msg} />
      <form action={changePassword}>
        <Section title="Change password">
          <div className="grid max-w-xl gap-4">
            <label className={LABEL}>New password (12–200 characters)<input type="password" name="password" required minLength={12} maxLength={200} autoComplete="new-password" className={INPUT} /></label>
            <label className={LABEL}>Repeat it<input type="password" name="confirm" required maxLength={200} autoComplete="new-password" className={INPUT} /></label>
          </div>
          <p className="text-xs text-muted">Saving signs you out on your other devices.</p>
          <div><PendingButton className={SAVE}>Save password</PendingButton></div>
        </Section>
      </form>
      <Section title="Two-step sign-in">
        <p className="text-sm">
          On. Each sign-in needs a code from your authenticator app. You have{" "}
          <strong>{left} unused recovery code{left === 1 ? "" : "s"}</strong>
          {left <= 3 ? ": make new ones soon." : "."}
        </p>
        <p className="text-xs text-muted">Lost your phone? Sign in with a recovery code, then ask an owner to reset your two-step sign-in so you can scan a new code.</p>
        <div className="max-w-sm"><ReplaceRecoveryCodes action={replaceRecoveryCodes} /></div>
      </Section>
    </>
  );
}

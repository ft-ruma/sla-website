import Image from "next/image";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { currentEditor, editorHome } from "@/lib/cms-auth";
import { pendingSecret } from "@/lib/cms-two-factor";
import { otpauthUri } from "@/lib/totp";
import { logout } from "../actions";
import { confirmSetup, verify } from "../two-factor-actions";
import { TwoFactorSetup, TwoFactorVerify } from "../TwoFactorForms";

export const dynamic = "force-dynamic";

// The second step of every editor sign-in. First time: scan a key into an
// authenticator app, enter a code and keep the recovery codes.
export default async function TwoFactor() {
  const editor = await currentEditor();
  if (!editor) redirect("/admin/login");
  if (editor.mfa_ok) redirect(editorHome(editor));

  if (editor.totp_enabled) {
    return (
      <Card title="Two-step sign-in" intro={`Signed in as ${editor.email}. Enter the code from your authenticator app.`}>
        <TwoFactorVerify action={verify} />
      </Card>
    );
  }

  const secret = await pendingSecret();
  if (!secret) redirect("/admin/login");
  const qr = await QRCode.toDataURL(otpauthUri(editor.email, secret), { margin: 1, width: 220 });
  return (
    <Card title="Set up two-step sign-in"
      intro="Every website editor needs a code from their phone at sign-in, as well as the password. This takes a minute, once.">
      <ol className="list-decimal space-y-2 pl-5 text-sm">
        <li>Install an authenticator app on your phone, e.g. Google Authenticator, Microsoft Authenticator or 1Password.</li>
        <li>In the app, add an account and scan this code.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made on the server */}
      <img src={qr} alt="QR code for your authenticator app" width={220} height={220} className="mx-auto rounded-xl ring-1 ring-black/10" />
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">Cannot scan? Type this key instead</summary>
        <p data-testid="totp-secret" className="mt-2 rounded-xl bg-black/5 p-3 font-mono tracking-wider break-all">
          {secret.match(/.{1,4}/g)?.join(" ")}
        </p>
      </details>
      <p className="text-sm">3. Enter the six-digit code the app shows.</p>
      <TwoFactorSetup action={confirmSetup} next={editorHome(editor)} />
    </Card>
  );
}

function Card({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-night p-4">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[radial-gradient(50rem_25rem_at_80%_0%,rgb(232_93_4/0.3),transparent_60%),radial-gradient(40rem_25rem_at_0%_100%,rgb(6_7_248/0.3),transparent_60%)]" />
      <div className="card relative flex w-full max-w-sm flex-col gap-5 p-7">
        <div className="flex items-center gap-3">
          <Image src="/brand/sla-logo.png" alt="" width={44} height={44} className="size-11" />
          <div>
            <p className="font-extrabold">Sri Lanka Athletics</p>
            <p className="text-xs font-semibold tracking-wider text-muted uppercase">Website admin</p>
          </div>
        </div>
        <div>
          <h1 className="text-xl font-extrabold">{title}</h1>
          <p className="mt-1 text-sm text-muted">{intro}</p>
        </div>
        {children}
        <form action={logout}>
          <button className="text-xs font-semibold text-muted underline-offset-2 hover:underline">Sign out</button>
        </form>
      </div>
    </main>
  );
}

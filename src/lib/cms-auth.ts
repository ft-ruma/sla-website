import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "./db";
import { derive, encodePassword } from "./password";
import { twoFactorKeySet } from "./totp";

// Sign-in for website editors (/admin). Separate from member sign-in and from
// the registration portal's staff. Sessions last 12 hours, are random tokens
// in an HttpOnly cookie, and are stored only as HMACs (db/cms.sql). After the
// password every editor passes two-step sign-in (/admin/two-factor); until
// then the database refuses the session for everything else.

const PRODUCTION = process.env.NODE_ENV === "production";
const COOKIE = PRODUCTION ? "__Host-sla_cms" : "sla_cms";
const SESSION_SECONDS = 12 * 60 * 60;

export type Editor = {
  id: string; email: string; display_name: string; role: "owner" | "editor"; must_change_password: boolean;
  /** Two-step sign-in is set up for the account. */
  totp_enabled: boolean;
  /** This session has passed the second step. */
  mfa_ok: boolean;
};

function secret() {
  const value = process.env.CMS_SECRET || process.env.MEMBER_AUTH_SECRET;
  return value && value.length >= 32 ? value : null;
}

export const cmsAvailable = () => sql !== null && secret() !== null && twoFactorKeySet();

/**
 * Which settings the admin is missing, by name only (never a value), so the
 * sign-in page can say what to fix.
 */
export function cmsMissing() {
  const problems: string[] = [];
  if (sql === null) problems.push("WEB_DATABASE_URL is not set");
  if (secret() === null) {
    problems.push(process.env.CMS_SECRET || process.env.MEMBER_AUTH_SECRET
      ? "CMS_SECRET is shorter than 32 characters" : "CMS_SECRET (or MEMBER_AUTH_SECRET) is not set");
  }
  if (!twoFactorKeySet()) {
    problems.push(process.env.CMS_2FA_KEY ? "CMS_2FA_KEY is shorter than 32 characters" : "CMS_2FA_KEY is not set");
  }
  // a name with stray spaces or the wrong case is a common slip in the Vercel settings
  const near = Object.keys(process.env).filter((k) => k !== "CMS_2FA_KEY" && k.replace(/\s/g, "").toUpperCase() === "CMS_2FA_KEY");
  if (near.length && !twoFactorKeySet()) problems.push("a setting named almost like CMS_2FA_KEY exists: check its spelling and spaces");
  return problems;
}

const hmac = (token: string) => createHmac("sha256", secret()!).update(`cms-session\n${token}`).digest("hex");

export async function tokenHash() {
  if (!cmsAvailable()) return null;
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? hmac(token) : null;
}

export async function currentEditor(): Promise<Editor | null> {
  const hash = await tokenHash();
  if (!hash || !sql) return null;
  const [row] = await sql<Editor[]>`SELECT * FROM web.cms_session(${hash})`.catch(() => []);
  return row ?? null;
}

/** Where an editor goes once signed in: a new account chooses its own password first. */
export const editorHome = (editor: Editor) => (editor.must_change_password ? "/admin/account?first=1" : "/admin");

/**
 * The signed-in editor, or off to the sign-in page. The second step comes
 * first, then new accounts must set a password.
 */
export async function requireEditor(opts: { owner?: boolean; allowPasswordChange?: boolean } = {}) {
  const editor = await currentEditor();
  if (!editor) redirect("/admin/login");
  if (!editor.mfa_ok) redirect("/admin/two-factor");
  if (editor.must_change_password && !opts.allowPasswordChange) redirect("/admin/account?first=1");
  if (opts.owner && editor.role !== "owner") redirect("/admin");
  return { editor, hash: (await tokenHash())! };
}

export async function signIn(email: string, password: string) {
  if (!cmsAvailable() || !sql) return false;
  const [row] = await sql<{ salt: string | null }[]>`SELECT web.cms_password_salt(${email}) AS salt`;
  // hash even without a salt so an unknown email takes as long as a wrong password
  const derived = await derive(password, row?.salt ?? randomBytes(16).toString("hex"));
  if (!row?.salt) return false;
  const token = randomBytes(32).toString("base64url");
  const [ok] = await sql<{ ok: boolean }[]>`SELECT web.cms_sign_in(${email}, ${derived}, ${hmac(token)}) AS ok`;
  if (!ok?.ok) return false;
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: PRODUCTION, sameSite: "lax", path: "/", maxAge: SESSION_SECONDS });
  return true;
}

export async function signOut() {
  const hash = await tokenHash();
  if (hash && sql) await sql`SELECT web.cms_sign_out(${hash})`.catch(() => null);
  (await cookies()).set(COOKIE, "", { httpOnly: true, secure: PRODUCTION, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function changeOwnPassword(password: string) {
  const hash = await tokenHash();
  if (!hash || !sql) return false;
  const [row] = await sql<{ ok: boolean }[]>`SELECT web.cms_change_password(${hash}, ${await encodePassword(password)}) AS ok`;
  return row?.ok === true;
}

export { encodePassword };

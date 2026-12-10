import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { HttpError } from "./api";
import { isSupabaseConfigured } from "./store";

/**
 * Email + password accounts, backed by Supabase Auth and verified entirely on
 * the server. After a successful sign-in TIDAL issues its own signed session
 * cookie (owner "user:<id>"); no Supabase tokens are kept in the browser.
 *
 * Each sign-in/sign-up uses a fresh client: supabase-js switches a client to
 * the signed-in user's token after signInWithPassword, which must never
 * happen to the shared service-role client used for data access.
 */

export { PASSWORD_MAX, PASSWORD_MIN, passwordProblem } from "./password-rules";

/** An auth error safe to show the user; rendered by the shared API handler. */
export class AuthFailure extends HttpError {
  constructor(status: number, code: string, message: string) {
    super(status, code, message);
    this.name = "AuthFailure";
  }
}

export function emailAuthAvailable(): boolean {
  return isSupabaseConfigured();
}

function requireConfigured() {
  if (!emailAuthAvailable())
    throw new AuthFailure(
      503,
      "UNAVAILABLE",
      "Email sign-in is not available on this server.",
    );
}

/** Base URL used in emailed links. Never derived from request headers. */
export function siteUrl(): string {
  const configured = process.env.TIDAL_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return "http://localhost:3000";
}

function freshClient(): SupabaseClient {
  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: "implicit",
      },
    },
  );
}

export function normaliseEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function mapError(e: { code?: string; message: string }): AuthFailure {
  switch (e.code) {
    case "invalid_credentials":
      return new AuthFailure(
        401,
        "INVALID_CREDENTIALS",
        "Wrong email or password.",
      );
    case "email_not_confirmed":
      return new AuthFailure(
        403,
        "EMAIL_NOT_CONFIRMED",
        "Please confirm your email first — check your inbox for the link we sent.",
      );
    case "weak_password":
      return new AuthFailure(
        400,
        "WEAK_PASSWORD",
        "That password is too weak. Try a longer one.",
      );
    case "same_password":
      return new AuthFailure(
        400,
        "SAME_PASSWORD",
        "Choose a password you haven't used here before.",
      );
    case "email_address_invalid":
      return new AuthFailure(
        400,
        "INVALID_EMAIL",
        "That email address isn't valid.",
      );
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return new AuthFailure(
        429,
        "RATE_LIMITED",
        "Too many attempts. Please wait a few minutes and try again.",
      );
    default:
      console.warn("[tidal] auth error:", e.code ?? "?", e.message);
      return new AuthFailure(
        502,
        "AUTH_ERROR",
        "Sign-in service error. Please try again.",
      );
  }
}

/**
 * Create an account. Supabase emails a confirmation link; the account can sign
 * in once confirmed. For an email that is already registered Supabase returns
 * the same response, so this never reveals which emails have accounts.
 */
export async function signUp(email: string, password: string) {
  requireConfigured();
  const { error } = await freshClient().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${siteUrl()}/login?confirmed=1` },
  });
  // With email confirmation off, existing emails get an explicit error; keep
  // the response identical so accounts can't be discovered.
  if (
    error &&
    error.code !== "user_already_exists" &&
    error.code !== "email_exists"
  )
    throw mapError(error);
}

export async function signIn(email: string, password: string) {
  requireConfigured();
  const { data, error } = await freshClient().auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.user) throw mapError(error ?? { message: "No user" });
  return { userId: data.user.id, email: data.user.email ?? email };
}

/** Always succeeds from the caller's view (no account discovery). */
export async function requestPasswordReset(email: string) {
  requireConfigured();
  const { error } = await freshClient().auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/reset-password`,
  });
  if (error?.code === "over_email_send_rate_limit") throw mapError(error);
  if (error) console.warn("[tidal] reset request:", error.code, error.message);
}

/**
 * Finish a reset: the access token from the emailed link proves control of
 * the address. It is validated with the Auth server before the password changes.
 */
export async function completePasswordReset(
  accessToken: string,
  newPassword: string,
) {
  requireConfigured();
  const client = freshClient();
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user)
    throw new AuthFailure(
      400,
      "LINK_EXPIRED",
      "This reset link has expired or was already used. Request a new one.",
    );
  const upd = await client.auth.admin.updateUserById(data.user.id, {
    password: newPassword,
  });
  if (upd.error) throw mapError(upd.error);
  return { userId: data.user.id, email: data.user.email ?? null };
}

/** Change password while signed in; the current password is re-checked. */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
) {
  requireConfigured();
  const email = await emailOf(userId);
  if (!email) throw new AuthFailure(404, "NOT_FOUND", "Account not found.");
  const verified = await signIn(email, currentPassword).catch((e) => {
    if (e instanceof AuthFailure && e.code === "INVALID_CREDENTIALS")
      throw new AuthFailure(
        401,
        "INVALID_CREDENTIALS",
        "Your current password is incorrect.",
      );
    throw e;
  });
  if (verified.userId !== userId)
    throw new AuthFailure(
      401,
      "INVALID_CREDENTIALS",
      "Your current password is incorrect.",
    );
  const { error } = await freshClient().auth.admin.updateUserById(userId, {
    password: newPassword,
  });
  if (error) throw mapError(error);
}

/**
 * Verify an access token from an emailed link (sign-up confirmation) with the
 * Auth server and return its user. Used to sign in right after confirming.
 */
export async function userFromEmailLink(accessToken: string) {
  requireConfigured();
  const { data, error } = await freshClient().auth.getUser(accessToken);
  if (error || !data.user || !data.user.email_confirmed_at)
    throw new AuthFailure(
      400,
      "LINK_EXPIRED",
      "This link has expired or was already used. Please sign in.",
    );
  return { userId: data.user.id, email: data.user.email ?? null };
}

export async function emailOf(userId: string): Promise<string | null> {
  if (!emailAuthAvailable()) return null;
  const { data, error } = await freshClient().auth.admin.getUserById(userId);
  if (error) return null;
  return data.user?.email ?? null;
}

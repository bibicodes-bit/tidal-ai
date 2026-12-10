/**
 * Username rules, shared by the browser (instant feedback) and the server
 * (authoritative). Usernames are case-insensitive: stored and compared in
 * lowercase, and must be unique across all profiles.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

/** Names that could impersonate the service or staff, or clash with routes. */
const RESERVED = new Set([
  "admin",
  "administrator",
  "root",
  "system",
  "support",
  "help",
  "tidal",
  "tidalai",
  "official",
  "staff",
  "moderator",
  "mod",
  "security",
  "coingecko",
  "anthropic",
  "claude",
  "api",
  "login",
  "logout",
  "signup",
  "settings",
  "profile",
  "welcome",
  "null",
  "undefined",
  "anonymous",
]);

export function normaliseUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Returns an error message, or null when the username is valid. */
export function usernameProblem(raw: string): string | null {
  const u = normaliseUsername(raw);
  if (u.length < USERNAME_MIN)
    return `Use at least ${USERNAME_MIN} characters.`;
  if (u.length > USERNAME_MAX) return `Use at most ${USERNAME_MAX} characters.`;
  if (!/^[a-z]/.test(u)) return "Start with a letter.";
  if (!/^[a-z][a-z0-9_]*$/.test(u))
    return "Use only letters, numbers and underscores.";
  if (RESERVED.has(u)) return "That username is reserved.";
  return null;
}

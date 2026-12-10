/** Password rules, shared by the browser (guidance) and the server (enforced). */
export const PASSWORD_MIN = 8;
/** Supabase/bcrypt only uses the first 72 bytes of a password. */
export const PASSWORD_MAX = 72;

/** Returns an error message, or null when the password is acceptable. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < PASSWORD_MIN)
    return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(pw).length > PASSWORD_MAX)
    return `Use at most ${PASSWORD_MAX} characters.`;
  if (!pw.trim()) return "The password can't be only spaces.";
  if (!/[a-zA-Z]/.test(pw) || !/[^a-zA-Z]/.test(pw))
    return "Mix letters with at least one number or symbol.";
  return null;
}

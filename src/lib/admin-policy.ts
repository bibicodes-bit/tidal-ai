/**
 * Who may see operational details (System status, setup hints, raw AI errors).
 * Pure functions — no request access — so the policy is unit-testable.
 *
 * Admins are:
 *  - anyone, when the server runs in local development (`next dev`), or
 *  - a session that signed in with a wallet listed in TIDAL_ADMIN_WALLETS.
 *    Wallet sessions only exist after a verified signature, so an address
 *    cannot be claimed without its private key.
 */
export function parseAdminWallets(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export function isAdminOwner(
  owner: string | null,
  opts: { dev: boolean; wallets: Set<string> },
): boolean {
  if (opts.dev) return true;
  if (!owner?.startsWith("wallet:")) return false;
  return opts.wallets.has(owner.slice("wallet:".length));
}

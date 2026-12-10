/**
 * Navigate with a full page load. Used after signing in or out: the session
 * owner changes, so every page's client-side data (watchlist, preferences,
 * alerts, profile) must be fetched again rather than kept from the previous
 * account. Only accepts same-site paths.
 */
export function hardNavigate(path: string) {
  const safe = safeNextPath(path);
  window.location.assign(safe);
}

/** A same-site path for post-login redirects; anything else becomes "/". */
export function safeNextPath(raw: string | null | undefined): string {
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.startsWith("/\\")
  )
    return "/";
  return raw;
}

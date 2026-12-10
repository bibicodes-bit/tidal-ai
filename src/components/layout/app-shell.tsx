"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  Bell,
  Bookmark,
  CheckCheck,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings as SettingsIcon,
  UserRound,
  Waves,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { fmtPct, shortAddr, timeAgo } from "@/lib/format";
import { clearEntry, setEntry, useEntry } from "@/lib/entry";
import { hardNavigate } from "@/lib/hard-navigate";
import { apiFetch, useApi } from "@/lib/use-api";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { EntryScreen } from "../entry/entry-screen";
import { OceanBackdrop } from "../entry/ocean";
import { LoadingGrid } from "../tidal/primitives";
import { UserAvatar } from "../tidal/user-avatar";
import { useMe } from "./me-context";
import { ThemeToggle } from "./theme-toggle";
import { NAV } from "./nav";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/learn")
    return (
      pathname === "/learn" ||
      (pathname.startsWith("/learn/") &&
        !pathname.startsWith("/learn/trading") &&
        !pathname.startsWith("/learn/glossary"))
    );
  return pathname === href || pathname.startsWith(href + "/");
}

/** Reads the URL, so it must sit inside <Suspense> (Next.js cacheComponents). */
function ActiveNavList({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />;
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex h-full flex-col">
      <Link
        href="/"
        onClick={onNavigate}
        className="flex items-center gap-2.5 px-5 py-5"
      >
        <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-highlight to-accent text-on-highlight">
          <Waves className="size-5" />
        </span>
        <span>
          <span className="block text-base font-bold tracking-[0.2em]">
            TIDAL
          </span>
          <span className="block text-[10px] uppercase tracking-[0.18em] text-subtle">
            Market intelligence
          </span>
        </span>
      </Link>
      <Suspense fallback={<NavList pathname="" onNavigate={onNavigate} />}>
        <ActiveNavList onNavigate={onNavigate} />
      </Suspense>
      <div className="border-t border-border px-5 py-4 text-[11px] leading-relaxed text-subtle">
        Data: CoinGecko. TIDAL is a research tool, not a financial adviser.
      </div>
    </nav>
  );
}

function RouteChangeListener({ onChange }: { onChange: () => void }) {
  const pathname = usePathname();
  useEffect(() => {
    onChange();
  }, [pathname, onChange]);
  return null;
}

function NavList({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-6">
      {NAV.map((s) => (
        <div key={s.section}>
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-subtle">
            {s.section}
          </div>
          <ul className="space-y-0.5">
            {s.items.map((it) => {
              const active = isActive(pathname, it.href);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                      active
                        ? "bg-surface-3 text-fg"
                        : "text-muted hover:bg-surface-2 hover:text-fg",
                    )}
                  >
                    <it.icon
                      className={cn(
                        "size-4",
                        active
                          ? "text-highlight"
                          : "text-subtle group-hover:text-muted",
                      )}
                    />
                    {it.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

interface SearchResult {
  coins: {
    id: string;
    name: string;
    symbol: string;
    rank: number | null;
    thumb: string | null;
  }[];
  categories: { id: string; name: string }[];
  address: { network: string; address: string } | null;
}

function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [found, setRes] = useState<SearchResult | null>(null);
  const res = q.trim().length >= 2 ? found : null;
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return;
    const id = setTimeout(async () => {
      setLoading(true);
      try {
        setRes(
          await apiFetch<SearchResult>(
            `/api/search?q=${encodeURIComponent(t)}`,
          ),
        );
      } catch {
        setRes(null);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.querySelector("input")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && res) {
            if (res.address)
              go(
                `/memecoins/token/${res.address.network}/${res.address.address}`,
              );
            else if (res.coins[0]) go(`/research?coin=${res.coins[0].id}`);
          }
        }}
        placeholder="Search coins, sectors or paste a token address…"
        aria-label="Global search"
        className="h-10 w-full rounded-xl border border-border bg-surface-2 pl-9 pr-14 text-sm placeholder:text-subtle outline-none focus:border-highlight/60"
      />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-border px-1.5 text-[10px] text-subtle sm:block">
        Ctrl K
      </kbd>
      {open && q.trim().length >= 2 ? (
        <div className="absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-2xl border border-border-strong bg-surface-2 shadow-2xl shadow-black/50">
          {loading && !res ? (
            <div className="flex items-center gap-2 p-4 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" /> Searching CoinGecko…
            </div>
          ) : null}
          {res?.address ? (
            <button
              onMouseDown={() =>
                go(
                  `/memecoins/token/${res.address!.network}/${res.address!.address}`,
                )
              }
              className="block w-full px-4 py-3 text-left text-sm hover:bg-surface-3"
            >
              Investigate token{" "}
              <span className="font-mono text-highlight">
                {shortAddr(res.address.address, 6)}
              </span>{" "}
              on {res.address.network}
            </button>
          ) : null}
          {res && res.coins.length ? (
            <div className="px-4 pt-3 text-[10px] font-semibold uppercase tracking-wide text-subtle">
              Coins
            </div>
          ) : null}
          {res?.coins.map((c) => (
            <button
              key={c.id}
              onMouseDown={() => go(`/research?coin=${c.id}`)}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-surface-3"
            >
              {c.thumb ? (
                <img src={c.thumb} alt="" className="size-5 rounded-full" />
              ) : (
                <span className="size-5 rounded-full bg-surface-3" />
              )}
              <span className="flex-1">{c.name}</span>
              <span className="text-xs text-subtle">{c.symbol}</span>
              {c.rank ? (
                <span className="text-xs text-subtle">#{c.rank}</span>
              ) : null}
            </button>
          ))}
          {res && res.categories.length ? (
            <div className="px-4 pt-3 text-[10px] font-semibold uppercase tracking-wide text-subtle">
              Sectors
            </div>
          ) : null}
          {res?.categories.map((c) => (
            <button
              key={c.id}
              onMouseDown={() => go(`/research?category=${c.id}`)}
              className="block w-full px-4 py-2 text-left text-sm hover:bg-surface-3"
            >
              {c.name}
            </button>
          ))}
          {res &&
          !res.coins.length &&
          !res.categories.length &&
          !res.address ? (
            <div className="p-4 text-sm text-muted">
              No matches on CoinGecko.
            </div>
          ) : null}
          <div className="h-2" />
        </div>
      ) : null}
    </div>
  );
}

interface AlertsResponse {
  alerts: {
    id: string;
    title: string;
    message: string;
    severity: string;
    triggeredAt: string;
    read: boolean;
    source: string;
  }[];
  unread: number;
  monitoring: { mode: string; intervalSeconds: number | null };
}

function Notifications() {
  const { data, refresh } = useApi<AlertsResponse>("/api/alerts", {
    refreshMs: 60_000,
  });
  const unread = data?.unread ?? 0;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          className="relative rounded-xl border border-border bg-surface-2 p-2.5 text-muted hover:text-fg"
          aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        >
          <Bell className="size-4" />
          {unread ? (
            <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-neg px-1 text-[10px] font-semibold text-white">
              {unread}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <div className="text-sm font-semibold">Alerts</div>
            <div className="text-[11px] text-subtle">
              {data?.monitoring.mode === "polling"
                ? `Periodic polling every ${Math.round((data.monitoring.intervalSeconds ?? 0) / 60)} min — not live streaming`
                : "Checks run on schedule or on demand"}
            </div>
          </div>
          {unread ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await apiFetch("/api/alerts", {
                  method: "POST",
                  body: JSON.stringify({ action: "read" }),
                });
                void refresh();
              }}
            >
              <CheckCheck /> Mark read
            </Button>
          ) : null}
        </div>
        <ul className="max-h-96 divide-y divide-border overflow-y-auto">
          {!data?.alerts.length ? (
            <li className="p-5 text-sm text-muted">
              No alerts yet. Create monitoring rules from your{" "}
              <Link
                href="/watchlist"
                className="text-highlight hover:underline"
              >
                Watchlist
              </Link>
              .
            </li>
          ) : null}
          {data?.alerts.slice(0, 12).map((a) => (
            <li
              key={a.id}
              className={cn("px-4 py-3", !a.read && "bg-highlight-soft/40")}
            >
              <div className="flex items-center gap-2">
                <Badge tone={a.severity === "high" ? "neg" : "warn"}>
                  {a.severity}
                </Badge>
                <span className="text-[11px] text-subtle">
                  {timeAgo(a.triggeredAt)}
                </span>
              </div>
              <div className="mt-1 text-sm font-medium">{a.title}</div>
              <div className="text-xs text-muted">{a.message}</div>
            </li>
          ))}
        </ul>
        <Link
          href="/watchlist"
          className="block border-t border-border px-4 py-2.5 text-center text-xs text-highlight hover:bg-surface-3"
        >
          Manage rules & watchlist
        </Link>
      </PopoverContent>
    </Popover>
  );
}

/** Header account control: "Sign in" for guests, avatar menu when signed in. */
function AccountButton() {
  const { me, loading } = useMe();
  const { connected, disconnect } = useWallet();
  const [busy, setBusy] = useState(false);
  if (loading && !me)
    return (
      <span
        className="size-10 animate-pulse rounded-full bg-surface-2"
        aria-hidden
      />
    );
  if (!me?.signedIn)
    return (
      <Button asChild variant="primary" size="sm" className="h-10">
        <Link href="/login">
          <LogIn /> <span className="hidden sm:inline">Sign in</span>
        </Link>
      </Button>
    );
  const p = me.profile;
  const signOutNow = async () => {
    setBusy(true);
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(
      () => undefined,
    );
    if (connected) await disconnect().catch(() => undefined);
    clearEntry();
    hardNavigate("/");
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-10 items-center gap-2 rounded-full border border-border bg-surface-2 py-1 pl-1 pr-3 text-sm hover:border-border-strong"
          aria-label={`Account menu${p ? ` for @${p.username}` : ""}`}
        >
          <UserAvatar url={p?.avatarUrl} name={p?.username} size={30} />
          <span className="hidden max-w-32 truncate sm:inline">
            {p ? p.displayName || `@${p.username}` : "Choose username"}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <UserAvatar url={p?.avatarUrl} name={p?.username} size={40} />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">
              {p ? p.displayName || `@${p.username}` : "New account"}
            </div>
            <div className="truncate text-xs text-subtle">
              {p ? `@${p.username}` : null}
              {me.email
                ? ` · ${me.email}`
                : me.wallet
                  ? ` · ${shortAddr(me.wallet)}`
                  : ""}
            </div>
          </div>
        </div>
        <nav className="py-1 text-sm" aria-label="Account">
          {[
            { href: "/profile", label: "Profile", icon: UserRound },
            { href: "/watchlist", label: "Watchlist", icon: Bookmark },
            { href: "/settings", label: "Settings", icon: SettingsIcon },
          ].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-2 px-4 py-2 text-muted hover:bg-surface-3 hover:text-fg"
            >
              <Icon className="size-4" /> {label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => void signOutNow()}
            disabled={busy}
            className="flex w-full items-center gap-2 border-t border-border px-4 py-2 text-left text-muted hover:bg-surface-3 hover:text-fg disabled:opacity-50"
          >
            <LogOut className="size-4" /> {busy ? "Signing out…" : "Sign out"}
          </button>
        </nav>
      </PopoverContent>
    </Popover>
  );
}

/** Paths a signed-in user without a username may still visit. */
const GATE_EXEMPT = ["/welcome", "/login", "/reset-password"];

/**
 * Usernames are required: a signed-in user without a profile is sent to the
 * welcome page first. Reads the URL, so it sits inside <Suspense>.
 */
function ProfileGate() {
  const { me } = useMe();
  const pathname = usePathname();
  const router = useRouter();
  const mustChoose =
    Boolean(me?.needsUsername) &&
    !GATE_EXEMPT.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  useEffect(() => {
    if (mustChoose)
      router.replace(`/welcome?next=${encodeURIComponent(pathname)}`);
  }, [mustChoose, pathname, router]);
  return null;
}

function MarketTicker() {
  const { data } = useApi<{
    majors: {
      symbol: string;
      price: number | null;
      change24h: number | null;
    }[];
  }>("/api/market/overview", { refreshMs: 120_000 });
  if (!data) return null;
  return (
    <div className="hidden items-center gap-4 xl:flex">
      {data.majors.map((m) => (
        <span key={m.symbol} className="num text-xs text-muted">
          <span className="font-semibold text-fg">{m.symbol}</span> $
          {m.price?.toLocaleString("en-US", { maximumFractionDigits: 2 })}{" "}
          <span className={(m.change24h ?? 0) >= 0 ? "text-pos" : "text-neg"}>
            {fmtPct(m.change24h, 1)}
          </span>
        </span>
      ))}
    </div>
  );
}

/**
 * First-visit welcome gate. Shown over whatever page was opened until the
 * visitor signs in, creates an account or continues as a guest; remembered
 * per device (and shown again after signing out). Waits for the session so
 * signed-in users never see it.
 */
function useEntryGate() {
  const entry = useEntry();
  const { me, loading } = useMe();
  const router = useRouter();
  /**
   * The page behind stays dormant (rendered at low priority, effects paused)
   * until the gate has fully gone, so nothing competes with the intro or the
   * exit animation. A light skeleton fills the content area meanwhile.
   */
  const [leaving, setLeaving] = useState(false);
  const signedIn = Boolean(me?.signedIn);
  const sessionKnown = Boolean(me) || !loading;
  const decided = entry !== "unknown" && (entry !== null || sessionKnown);
  const open = decided && entry === null && !signedIn;
  const render = open || leaving;

  // Signed in by any route (email, wallet, older session): remember it.
  useEffect(() => {
    if (signedIn && entry !== "unknown" && entry !== "member")
      setEntry("member");
  }, [signedIn, entry]);
  // Drop the pre-paint ocean cover once the gate (or the page) takes over.
  useEffect(() => {
    if (decided) document.documentElement.removeAttribute("data-entry");
  }, [decided]);
  // No page scrolling underneath the gate.
  useEffect(() => {
    if (!render) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [render]);

  /**
   * Play the receding-tide exit, then act. Completion is driven by the
   * animation's own end event (a busy page can start it late); the timer is
   * only a fallback. Under reduced motion the animation is instant.
   */
  const pendingExit = useRef<(() => void) | null>(null);
  const finishExit = useCallback(() => {
    const after = pendingExit.current;
    if (!after) return;
    pendingExit.current = null;
    after();
    setLeaving(false);
  }, []);
  const leave = useCallback(
    (after: () => void) => {
      if (pendingExit.current) return;
      pendingExit.current = after;
      setLeaving(true);
      window.setTimeout(finishExit, 2000);
    },
    [finishExit],
  );
  // Stable callbacks, so the welcome screen's contents never re-render when
  // the exit starts (only the overlay wrapper's class changes).
  const enterAsGuest = useCallback(
    () => leave(() => setEntry("guest")),
    [leave],
  );
  const enterWithWallet = useCallback(
    () =>
      leave(() => {
        setEntry("guest");
        router.push("/wallets");
      }),
    [leave, router],
  );
  return {
    render,
    leaving,
    /** The page behind wakes up once the gate is gone. */
    pageActive: !render,
    finishExit,
    enterAsGuest,
    enterWithWallet,
  };
}

function EntryOverlay({
  leaving,
  onGuest,
  onWallet,
  onExited,
}: {
  leaving: boolean;
  onGuest: () => void;
  onWallet: () => void;
  onExited: () => void;
}) {
  // Come back to the page that was opened after signing in.
  const next = useCallback(
    () => window.location.pathname + window.location.search,
    [],
  );
  // Built once: starting the exit only changes the wrapper's class.
  const content = useMemo(
    () => (
      <>
        <OceanBackdrop />
        <EntryScreen
          next={next}
          onGuest={onGuest}
          onWallet={onWallet}
          autoFocus
        />
      </>
    ),
    [next, onGuest, onWallet],
  );
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to TIDAL"
      className={cn(
        "fixed inset-0 z-[60] overflow-y-auto",
        leaving && "tidal-recede pointer-events-none",
      )}
      onAnimationEnd={(e) => {
        // Ignore the waves' and text's own animations bubbling up.
        if (e.target === e.currentTarget && e.animationName === "tidal-recede")
          onExited();
      }}
    >
      {content}
    </div>
  );
}

/**
 * Owns the gate's state so that opening, exiting and its animations only
 * re-render the overlay, never the whole app shell. The shell hears once,
 * via onPageActive, when the page behind should wake up.
 */
function EntryGate({
  onPageActive,
}: {
  onPageActive: (active: boolean) => void;
}) {
  const gate = useEntryGate();
  useEffect(() => {
    onPageActive(gate.pageActive);
  }, [gate.pageActive, onPageActive]);
  return gate.render ? (
    <EntryOverlay
      leaving={gate.leaving}
      onGuest={gate.enterAsGuest}
      onWallet={gate.enterWithWallet}
      onExited={gate.finishExit}
    />
  ) : null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const [pageActive, setPageActive] = useState(true);
  return (
    <>
      <EntryGate onPageActive={setPageActive} />
      <div className="flex min-h-screen" inert={!pageActive}>
        <Suspense fallback={null}>
          <RouteChangeListener onChange={closeMobile} />
          <ProfileGate />
        </Suspense>
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-border bg-surface/60 backdrop-blur lg:block">
          <Sidebar />
        </aside>
        {mobileOpen ? (
          <div
            className="fixed inset-0 z-50 lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
          >
            <div
              className="absolute inset-0 bg-black/60"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="absolute inset-y-0 left-0 w-72 border-r border-border bg-surface">
              <button
                className="absolute right-3 top-5 rounded-lg p-1.5 text-muted hover:bg-surface-2"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
              >
                <X className="size-5" />
              </button>
              <Sidebar onNavigate={() => setMobileOpen(false)} />
            </aside>
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-bg/80 px-4 py-3 backdrop-blur-md sm:px-6">
            <button
              className="rounded-xl border border-border bg-surface-2 p-2.5 text-muted lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </button>
            <GlobalSearch />
            <div className="ml-auto flex items-center gap-3">
              <MarketTicker />
              <ThemeToggle />
              <Notifications />
              <AccountButton />
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {/* While the welcome gate is up, the page is prepared at low priority
              and its effects (data loading) wait, so the intro stays smooth. */}
            {pageActive ? null : <LoadingGrid rows={2} cols={3} />}
            <Activity mode={pageActive ? "visible" : "hidden"}>
              {children}
            </Activity>
          </main>
        </div>
      </div>
    </>
  );
}

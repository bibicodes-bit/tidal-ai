/** Persistence contracts shared by the Supabase and local-file stores. */

export type WatchKind = "coin" | "token" | "pool" | "category" | "underlying";

export interface WatchItem {
  id: string;
  owner: string;
  kind: WatchKind;
  ref: string; // coin id, token address, pool address, category id
  network?: string | null;
  label: string;
  note?: string | null;
  createdAt: string;
}

export type RuleMetric =
  | "price_change_24h"
  | "price_change_1h"
  | "price_above"
  | "price_below"
  | "oi_change_24h"
  | "funding_rate"
  | "pool_reserve_change"
  | "volume_change"
  | "pool_volume_to_reserve";

export interface MonitorRule {
  id: string;
  owner: string;
  name: string;
  kind: WatchKind;
  ref: string;
  network?: string | null;
  label: string;
  metric: RuleMetric;
  /** "gt" | "lt" | "abs_gt" */
  op: "gt" | "lt" | "abs_gt";
  threshold: number;
  enabled: boolean;
  /** Minimum minutes between repeated alerts for this rule. */
  cooldownMinutes: number;
  lastTriggeredAt?: string | null;
  lastCheckedAt?: string | null;
  lastValue?: number | null;
  createdAt: string;
}

export interface AlertRecord {
  id: string;
  owner: string;
  ruleId: string;
  title: string;
  message: string;
  value: number | null;
  threshold: number;
  severity: "low" | "medium" | "high";
  source: string;
  triggeredAt: string;
  read: boolean;
}

export interface SavedReport {
  id: string;
  owner: string;
  type:
    | "research"
    | "founder"
    | "token"
    | "derivatives"
    | "liquidity"
    | "assistant"
    | "briefing";
  title: string;
  subject: string;
  /** Full structured report payload, including metrics and sources. */
  payload: unknown;
  createdAt: string;
}

export interface InvestigationLog {
  id: string;
  owner: string;
  type: string;
  subject: string;
  href: string;
  createdAt: string;
}

export interface Snapshot {
  kind: string;
  ref: string;
  data: unknown;
  capturedAt: string;
}

export interface Preferences {
  experience: "beginner" | "intermediate" | "advanced";
  showExplanations: boolean;
  defaultNetwork: string;
  onboarded: boolean;
  /** Ask TIDAL answer mode. */
  askMode: "deterministic" | "ai" | "both";
}

export const DEFAULT_PREFS: Preferences = {
  experience: "beginner",
  showExplanations: true,
  defaultNetwork: "solana",
  onboarded: false,
  askMode: "ai",
};

export interface Profile {
  /** "user:<id>" (email account) or "wallet:<address>". */
  owner: string;
  /** Lowercase, unique. */
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Thrown when a username is already used by another profile. */
export class UsernameTakenError extends Error {
  constructor() {
    super("That username is already taken.");
    this.name = "UsernameTakenError";
  }
}

export interface Store {
  readonly kind: "supabase" | "file";

  listWatchlist(owner: string): Promise<WatchItem[]>;
  addWatchItem(item: Omit<WatchItem, "id" | "createdAt">): Promise<WatchItem>;
  removeWatchItem(owner: string, id: string): Promise<void>;

  listRules(owner?: string): Promise<MonitorRule[]>;
  saveRule(
    rule: Omit<MonitorRule, "id" | "createdAt"> & { id?: string },
  ): Promise<MonitorRule>;
  deleteRule(owner: string, id: string): Promise<void>;
  updateRuleState(
    id: string,
    patch: Partial<
      Pick<MonitorRule, "lastTriggeredAt" | "lastCheckedAt" | "lastValue">
    >,
  ): Promise<void>;

  /**
   * Atomically claim the right to alert for a rule: stamps lastTriggeredAt
   * only if the rule has not triggered within its cooldown. Returns false if
   * another run already claimed it, so concurrent checks never double-alert.
   */
  claimTrigger(
    id: string,
    nowIso: string,
    cooldownMinutes: number,
  ): Promise<boolean>;

  listAlerts(owner: string, limit?: number): Promise<AlertRecord[]>;
  saveAlert(alert: Omit<AlertRecord, "id">): Promise<AlertRecord>;
  markAlertsRead(owner: string): Promise<void>;

  listReports(owner: string): Promise<SavedReport[]>;
  getReport(owner: string, id: string): Promise<SavedReport | null>;
  saveReport(
    report: Omit<SavedReport, "id" | "createdAt">,
  ): Promise<SavedReport>;
  deleteReport(owner: string, id: string): Promise<void>;

  logInvestigation(
    entry: Omit<InvestigationLog, "id" | "createdAt">,
  ): Promise<void>;
  listInvestigations(
    owner: string,
    limit?: number,
  ): Promise<InvestigationLog[]>;

  saveSnapshots(rows: Omit<Snapshot, "capturedAt">[]): Promise<void>;
  listSnapshots(kind: string, ref: string, limit?: number): Promise<Snapshot[]>;
  lastSnapshotAt(kind: string): Promise<string | null>;

  getPrefs(owner: string): Promise<Preferences>;
  savePrefs(owner: string, prefs: Partial<Preferences>): Promise<Preferences>;

  getProfile(owner: string): Promise<Profile | null>;
  /** True if another owner already uses this (lowercase) username. */
  isUsernameTaken(username: string, exceptOwner?: string): Promise<boolean>;
  /** Create or update a profile. Throws UsernameTakenError on a clash. */
  saveProfile(
    owner: string,
    patch: Partial<Pick<Profile, "username" | "displayName" | "avatarUrl">>,
  ): Promise<Profile>;
  /**
   * Move a guest's data to a signed-in owner (watchlist, rules, alerts,
   * reports, history; preferences only if the target has none).
   */
  reassignOwner(from: string, to: string): Promise<void>;
}

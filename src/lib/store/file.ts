import "server-only";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_PREFS,
  type AlertRecord,
  type InvestigationLog,
  type MonitorRule,
  type Preferences,
  type Profile,
  type SavedReport,
  type Snapshot,
  type Store,
  type WatchItem,
  UsernameTakenError,
} from "./types";

/**
 * Local JSON-file store for development and single-instance self-hosting.
 * Used automatically when Supabase is not configured. Data lives in
 * `.data/tidal.json` (git-ignored). Not suitable for serverless deployments
 * with ephemeral filesystems — configure Supabase there.
 */

interface DB {
  watchlist: WatchItem[];
  rules: MonitorRule[];
  alerts: AlertRecord[];
  reports: SavedReport[];
  investigations: InvestigationLog[];
  snapshots: Snapshot[];
  prefs: Record<string, Preferences>;
  profiles: Record<string, Profile>;
}

const EMPTY: DB = {
  watchlist: [],
  rules: [],
  alerts: [],
  reports: [],
  investigations: [],
  snapshots: [],
  prefs: {},
  profiles: {},
};
const FILE =
  process.env.TIDAL_DATA_FILE ??
  // Never touch the real data file from the test runner.
  (process.env.VITEST
    ? path.join(os.tmpdir(), `tidal-test-${process.pid}.json`)
    : path.join(process.cwd(), ".data", "tidal.json"));
const MAX_SNAPSHOTS = 20_000;
const MAX_ALERTS = 2_000;

let cache: DB | null = null;
let chain: Promise<unknown> = Promise.resolve();

async function load(): Promise<DB> {
  if (cache) return cache;
  try {
    cache = {
      ...structuredClone(EMPTY),
      ...JSON.parse(await fs.readFile(FILE, "utf8")),
    } as DB;
  } catch {
    cache = structuredClone(EMPTY);
  }
  return cache!;
}

async function persist(db: DB) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(db));
  await fs.rename(tmp, FILE);
}

/** Serialise writes so concurrent requests don't clobber each other. */
function mutate<T>(fn: (db: DB) => T): Promise<T> {
  const next = chain.then(async () => {
    const db = await load();
    const result = fn(db);
    await persist(db);
    return result;
  });
  chain = next.catch(() => undefined);
  return next;
}

const now = () => new Date().toISOString();

export const fileStore: Store = {
  kind: "file",

  async listWatchlist(owner) {
    return (await load()).watchlist
      .filter((w) => w.owner === owner)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  addWatchItem(item) {
    return mutate((db) => {
      const existing = db.watchlist.find(
        (w) =>
          w.owner === item.owner && w.kind === item.kind && w.ref === item.ref,
      );
      if (existing) return existing;
      const row: WatchItem = { ...item, id: randomUUID(), createdAt: now() };
      db.watchlist.push(row);
      return row;
    });
  },
  removeWatchItem(owner, id) {
    return mutate((db) => {
      db.watchlist = db.watchlist.filter(
        (w) => !(w.owner === owner && w.id === id),
      );
    });
  },

  async listRules(owner) {
    const rules = (await load()).rules;
    return owner ? rules.filter((r) => r.owner === owner) : rules;
  },
  saveRule(rule) {
    return mutate((db) => {
      if (rule.id) {
        const i = db.rules.findIndex(
          (r) => r.id === rule.id && r.owner === rule.owner,
        );
        if (i >= 0) {
          db.rules[i] = { ...db.rules[i], ...rule, id: rule.id };
          return db.rules[i];
        }
      }
      const row: MonitorRule = { ...rule, id: randomUUID(), createdAt: now() };
      db.rules.push(row);
      return row;
    });
  },
  deleteRule(owner, id) {
    return mutate((db) => {
      db.rules = db.rules.filter((r) => !(r.owner === owner && r.id === id));
    });
  },
  updateRuleState(id, patch) {
    return mutate((db) => {
      const r = db.rules.find((x) => x.id === id);
      if (r) Object.assign(r, patch);
    });
  },

  claimTrigger(id, nowIso, cooldownMinutes) {
    return mutate((db) => {
      const r = db.rules.find((x) => x.id === id);
      if (!r) return false;
      if (
        r.lastTriggeredAt &&
        Date.parse(nowIso) - Date.parse(r.lastTriggeredAt) <
          cooldownMinutes * 60_000
      )
        return false;
      r.lastTriggeredAt = nowIso;
      return true;
    });
  },

  async listAlerts(owner, limit = 50) {
    return (await load()).alerts
      .filter((a) => a.owner === owner)
      .sort((a, b) => b.triggeredAt.localeCompare(a.triggeredAt))
      .slice(0, limit);
  },
  saveAlert(alert) {
    return mutate((db) => {
      const row: AlertRecord = { ...alert, id: randomUUID() };
      db.alerts.push(row);
      if (db.alerts.length > MAX_ALERTS)
        db.alerts = db.alerts.slice(-MAX_ALERTS);
      return row;
    });
  },
  markAlertsRead(owner) {
    return mutate((db) => {
      for (const a of db.alerts) if (a.owner === owner) a.read = true;
    });
  },

  async listReports(owner) {
    return (await load()).reports
      .filter((r) => r.owner === owner)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ ...r, payload: undefined }));
  },
  async getReport(owner, id) {
    return (
      (await load()).reports.find((r) => r.owner === owner && r.id === id) ??
      null
    );
  },
  saveReport(report) {
    return mutate((db) => {
      const row: SavedReport = {
        ...report,
        id: randomUUID(),
        createdAt: now(),
      };
      db.reports.push(row);
      return row;
    });
  },
  deleteReport(owner, id) {
    return mutate((db) => {
      db.reports = db.reports.filter(
        (r) => !(r.owner === owner && r.id === id),
      );
    });
  },

  async logInvestigation(entry) {
    await mutate((db) => {
      db.investigations.push({ ...entry, id: randomUUID(), createdAt: now() });
      if (db.investigations.length > 5000)
        db.investigations = db.investigations.slice(-5000);
    });
  },
  async listInvestigations(owner, limit = 30) {
    return (await load()).investigations
      .filter((i) => i.owner === owner)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async saveSnapshots(rows) {
    await mutate((db) => {
      const t = now();
      db.snapshots.push(...rows.map((r) => ({ ...r, capturedAt: t })));
      if (db.snapshots.length > MAX_SNAPSHOTS)
        db.snapshots = db.snapshots.slice(-MAX_SNAPSHOTS);
    });
  },
  async listSnapshots(kind, ref, limit = 200) {
    return (await load()).snapshots
      .filter((s) => s.kind === kind && s.ref === ref)
      .slice(-limit);
  },
  async lastSnapshotAt(kind) {
    const s = (await load()).snapshots;
    for (let i = s.length - 1; i >= 0; i--)
      if (s[i].kind === kind) return s[i].capturedAt;
    return null;
  },

  async getPrefs(owner) {
    return { ...DEFAULT_PREFS, ...((await load()).prefs[owner] ?? {}) };
  },
  savePrefs(owner, prefs) {
    return mutate((db) => {
      db.prefs[owner] = {
        ...DEFAULT_PREFS,
        ...(db.prefs[owner] ?? {}),
        ...prefs,
      };
      return db.prefs[owner];
    });
  },

  async getProfile(owner) {
    return (await load()).profiles[owner] ?? null;
  },
  async isUsernameTaken(username, exceptOwner) {
    return Object.values((await load()).profiles).some(
      (p) => p.username === username && p.owner !== exceptOwner,
    );
  },
  saveProfile(owner, patch) {
    // Runs inside the serialised writer, so the uniqueness check and the
    // write cannot interleave with another request.
    return mutate((db) => {
      if (
        patch.username !== undefined &&
        Object.values(db.profiles).some(
          (p) => p.username === patch.username && p.owner !== owner,
        )
      )
        throw new UsernameTakenError();
      const existing = db.profiles[owner];
      if (!existing && !patch.username)
        throw new Error("A username is required to create a profile.");
      const ts = now();
      db.profiles[owner] = {
        owner,
        username: patch.username ?? existing!.username,
        displayName:
          patch.displayName !== undefined
            ? patch.displayName
            : (existing?.displayName ?? null),
        avatarUrl:
          patch.avatarUrl !== undefined
            ? patch.avatarUrl
            : (existing?.avatarUrl ?? null),
        createdAt: existing?.createdAt ?? ts,
        updatedAt: ts,
      };
      return db.profiles[owner];
    });
  },
  reassignOwner(from, to) {
    return mutate((db) => {
      for (const list of [
        db.watchlist,
        db.rules,
        db.alerts,
        db.reports,
        db.investigations,
      ] as { owner: string }[][])
        for (const row of list) if (row.owner === from) row.owner = to;
      if (db.prefs[from] && !db.prefs[to]) db.prefs[to] = db.prefs[from];
      delete db.prefs[from];
    });
  },
};

import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
 * Supabase (PostgreSQL) store. Uses the service-role key SERVER-SIDE ONLY;
 * row ownership is enforced in queries by the `owner` column (derived from
 * TIDAL's signed session cookie). Schema: supabase/migrations/0001_init.sql
 */

let client: SupabaseClient | null = null;
function db(): SupabaseClient {
  if (!client) {
    client = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
  }
  return client;
}

function check<T>(res: {
  data: T | null;
  error: { message: string } | null;
}): T {
  if (res.error) throw new Error(`Supabase: ${res.error.message}`);
  return res.data as T;
}

/** Supabase/PostgREST error with the Postgres error code (e.g. 23505). */
type PgError = { message: string; code?: string } | null;

const toProfile = (r: Record<string, unknown>): Profile => ({
  owner: r.owner as string,
  username: r.username as string,
  displayName: (r.display_name as string) ?? null,
  avatarUrl: (r.avatar_url as string) ?? null,
  createdAt: r.created_at as string,
  updatedAt: r.updated_at as string,
});

// snake_case <-> camelCase mapping
const toWatch = (r: Record<string, unknown>): WatchItem => ({
  id: r.id as string,
  owner: r.owner as string,
  kind: r.kind as WatchItem["kind"],
  ref: r.ref as string,
  network: (r.network as string) ?? null,
  label: r.label as string,
  note: (r.note as string) ?? null,
  createdAt: r.created_at as string,
});
const toRule = (r: Record<string, unknown>): MonitorRule => ({
  id: r.id as string,
  owner: r.owner as string,
  name: r.name as string,
  kind: r.kind as MonitorRule["kind"],
  ref: r.ref as string,
  network: (r.network as string) ?? null,
  label: r.label as string,
  metric: r.metric as MonitorRule["metric"],
  op: r.op as MonitorRule["op"],
  threshold: Number(r.threshold),
  enabled: Boolean(r.enabled),
  cooldownMinutes: Number(r.cooldown_minutes),
  lastTriggeredAt: (r.last_triggered_at as string) ?? null,
  lastCheckedAt: (r.last_checked_at as string) ?? null,
  lastValue:
    r.last_value === null || r.last_value === undefined
      ? null
      : Number(r.last_value),
  createdAt: r.created_at as string,
});
const toAlert = (r: Record<string, unknown>): AlertRecord => ({
  id: r.id as string,
  owner: r.owner as string,
  ruleId: r.rule_id as string,
  title: r.title as string,
  message: r.message as string,
  value: r.value === null ? null : Number(r.value),
  threshold: Number(r.threshold),
  severity: r.severity as AlertRecord["severity"],
  source: r.source as string,
  triggeredAt: r.triggered_at as string,
  read: Boolean(r.read),
});
const toReport = (r: Record<string, unknown>): SavedReport => ({
  id: r.id as string,
  owner: r.owner as string,
  type: r.type as SavedReport["type"],
  title: r.title as string,
  subject: r.subject as string,
  payload: r.payload,
  createdAt: r.created_at as string,
});

export const supabaseStore: Store = {
  kind: "supabase",

  async listWatchlist(owner) {
    return check(
      await db()
        .from("watchlist")
        .select("*")
        .eq("owner", owner)
        .order("created_at", { ascending: false }),
    ).map(toWatch);
  },
  async addWatchItem(item) {
    const row = check(
      await db()
        .from("watchlist")
        .upsert(
          {
            owner: item.owner,
            kind: item.kind,
            ref: item.ref,
            network: item.network ?? null,
            label: item.label,
            note: item.note ?? null,
          },
          { onConflict: "owner,kind,ref" },
        )
        .select()
        .single(),
    );
    return toWatch(row as unknown as Record<string, unknown>);
  },
  async removeWatchItem(owner, id) {
    check(
      await db().from("watchlist").delete().eq("owner", owner).eq("id", id),
    );
  },

  async listRules(owner) {
    let q = db().from("monitor_rules").select("*");
    if (owner) q = q.eq("owner", owner);
    return check(await q.order("created_at", { ascending: false })).map(toRule);
  },
  async saveRule(rule) {
    const payload = {
      owner: rule.owner,
      name: rule.name,
      kind: rule.kind,
      ref: rule.ref,
      network: rule.network ?? null,
      label: rule.label,
      metric: rule.metric,
      op: rule.op,
      threshold: rule.threshold,
      enabled: rule.enabled,
      cooldown_minutes: rule.cooldownMinutes,
    };
    const res = rule.id
      ? await db()
          .from("monitor_rules")
          .update(payload)
          .eq("id", rule.id)
          .eq("owner", rule.owner)
          .select()
          .single()
      : await db().from("monitor_rules").insert(payload).select().single();
    return toRule(check(res) as Record<string, unknown>);
  },
  async deleteRule(owner, id) {
    check(
      await db().from("monitor_rules").delete().eq("owner", owner).eq("id", id),
    );
  },
  async updateRuleState(id, patch) {
    const p: Record<string, unknown> = {};
    if (patch.lastTriggeredAt !== undefined)
      p.last_triggered_at = patch.lastTriggeredAt;
    if (patch.lastCheckedAt !== undefined)
      p.last_checked_at = patch.lastCheckedAt;
    if (patch.lastValue !== undefined) p.last_value = patch.lastValue;
    check(await db().from("monitor_rules").update(p).eq("id", id));
  },

  async claimTrigger(id, nowIso, cooldownMinutes) {
    const cutoff = new Date(
      Date.parse(nowIso) - cooldownMinutes * 60_000,
    ).toISOString();
    const rows = check(
      await db()
        .from("monitor_rules")
        .update({ last_triggered_at: nowIso })
        .eq("id", id)
        .or(`last_triggered_at.is.null,last_triggered_at.lte."${cutoff}"`)
        .select("id"),
    );
    return rows.length > 0;
  },

  async listAlerts(owner, limit = 50) {
    return check(
      await db()
        .from("alerts")
        .select("*")
        .eq("owner", owner)
        .order("triggered_at", { ascending: false })
        .limit(limit),
    ).map(toAlert);
  },
  async saveAlert(a) {
    const row = check(
      await db()
        .from("alerts")
        .insert({
          owner: a.owner,
          rule_id: a.ruleId,
          title: a.title,
          message: a.message,
          value: a.value,
          threshold: a.threshold,
          severity: a.severity,
          source: a.source,
          triggered_at: a.triggeredAt,
          read: a.read,
        })
        .select()
        .single(),
    );
    return toAlert(row as unknown as Record<string, unknown>);
  },
  async markAlertsRead(owner) {
    check(
      await db()
        .from("alerts")
        .update({ read: true })
        .eq("owner", owner)
        .eq("read", false),
    );
  },

  async listReports(owner) {
    return check(
      await db()
        .from("reports")
        .select("id,owner,type,title,subject,created_at")
        .eq("owner", owner)
        .order("created_at", { ascending: false }),
    ).map((r) => toReport(r as Record<string, unknown>));
  },
  async getReport(owner, id) {
    const res = await db()
      .from("reports")
      .select("*")
      .eq("owner", owner)
      .eq("id", id)
      .maybeSingle();
    const row = check(res);
    return row ? toReport(row as Record<string, unknown>) : null;
  },
  async saveReport(r) {
    const row = check(
      await db()
        .from("reports")
        .insert({
          owner: r.owner,
          type: r.type,
          title: r.title,
          subject: r.subject,
          payload: r.payload,
        })
        .select()
        .single(),
    );
    return toReport(row as unknown as Record<string, unknown>);
  },
  async deleteReport(owner, id) {
    check(await db().from("reports").delete().eq("owner", owner).eq("id", id));
  },

  async logInvestigation(e) {
    check(
      await db().from("investigations").insert({
        owner: e.owner,
        type: e.type,
        subject: e.subject,
        href: e.href,
      }),
    );
  },
  async listInvestigations(owner, limit = 30) {
    return check(
      await db()
        .from("investigations")
        .select("*")
        .eq("owner", owner)
        .order("created_at", { ascending: false })
        .limit(limit),
    ).map((r: Record<string, unknown>): InvestigationLog => ({
      id: r.id as string,
      owner: r.owner as string,
      type: r.type as string,
      subject: r.subject as string,
      href: r.href as string,
      createdAt: r.created_at as string,
    }));
  },

  async saveSnapshots(rows) {
    if (!rows.length) return;
    check(
      await db()
        .from("snapshots")
        .insert(rows.map((r) => ({ kind: r.kind, ref: r.ref, data: r.data }))),
    );
  },
  async listSnapshots(kind, ref, limit = 200) {
    const rows = check(
      await db()
        .from("snapshots")
        .select("*")
        .eq("kind", kind)
        .eq("ref", ref)
        .order("captured_at", { ascending: false })
        .limit(limit),
    );
    return rows
      .map((r: Record<string, unknown>): Snapshot => ({
        kind: r.kind as string,
        ref: r.ref as string,
        data: r.data,
        capturedAt: r.captured_at as string,
      }))
      .reverse();
  },
  async lastSnapshotAt(kind) {
    const rows = check(
      await db()
        .from("snapshots")
        .select("captured_at")
        .eq("kind", kind)
        .order("captured_at", { ascending: false })
        .limit(1),
    );
    return (
      (rows[0] as { captured_at?: string } | undefined)?.captured_at ?? null
    );
  },

  async getPrefs(owner) {
    const row = check(
      await db()
        .from("preferences")
        .select("prefs")
        .eq("owner", owner)
        .maybeSingle(),
    );
    return {
      ...DEFAULT_PREFS,
      ...((row as { prefs?: Preferences } | null)?.prefs ?? {}),
    };
  },
  async savePrefs(owner, prefs) {
    const merged = { ...(await supabaseStore.getPrefs(owner)), ...prefs };
    check(
      await db()
        .from("preferences")
        .upsert({ owner, prefs: merged }, { onConflict: "owner" }),
    );
    return merged;
  },

  async getProfile(owner) {
    const row = check(
      await db().from("profiles").select("*").eq("owner", owner).maybeSingle(),
    );
    return row ? toProfile(row as Record<string, unknown>) : null;
  },
  async isUsernameTaken(username, exceptOwner) {
    let q = db().from("profiles").select("owner").eq("username", username);
    if (exceptOwner) q = q.neq("owner", exceptOwner);
    return check(await q.limit(1)).length > 0;
  },
  async saveProfile(owner, patch) {
    const cols: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.username !== undefined) cols.username = patch.username;
    if (patch.displayName !== undefined) cols.display_name = patch.displayName;
    if (patch.avatarUrl !== undefined) cols.avatar_url = patch.avatarUrl;
    const existing = await supabaseStore.getProfile(owner);
    if (!existing && !patch.username)
      throw new Error("A username is required to create a profile.");
    const res = existing
      ? await db()
          .from("profiles")
          .update(cols)
          .eq("owner", owner)
          .select("*")
          .single()
      : await db()
          .from("profiles")
          .insert({ owner, ...cols })
          .select("*")
          .single();
    // The unique index is the source of truth, so simultaneous claims of the
    // same name cannot both succeed.
    const err = res.error as PgError;
    if (err?.code === "23505" && err.message.includes("username"))
      throw new UsernameTakenError();
    return toProfile(check(res) as Record<string, unknown>);
  },
  async reassignOwner(from, to) {
    for (const table of [
      "watchlist",
      "monitor_rules",
      "alerts",
      "reports",
      "investigations",
    ])
      check(await db().from(table).update({ owner: to }).eq("owner", from));
    const target = check(
      await db()
        .from("preferences")
        .select("owner")
        .eq("owner", to)
        .maybeSingle(),
    );
    if (target)
      check(await db().from("preferences").delete().eq("owner", from));
    else
      check(
        await db().from("preferences").update({ owner: to }).eq("owner", from),
      );
  },
};

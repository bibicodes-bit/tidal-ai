"use client";
import { CheckCircle2, CircleAlert, Settings } from "lucide-react";
import { toast } from "sonner";
import { LoadingGrid, PageHeader } from "@/components/tidal/primitives";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";
import { apiFetch, useApi } from "@/lib/use-api";
import { usePrefs } from "@/components/layout/prefs-context";
import { ThemeSelector } from "@/components/layout/theme-toggle";
import { ASK_MODE_COPY, AskModeSelector } from "@/components/tidal/ask-mode";

interface Prefs {
  experience: "beginner" | "intermediate" | "advanced";
  showExplanations: boolean;
  defaultNetwork: string;
  onboarded: boolean;
  askMode: "deterministic" | "ai" | "both";
}
/** Everyone receives this minimal view from /api/status. */
interface PublicStatus {
  admin: false;
  llm: { configured: boolean };
  monitoring: { mode: string; description: string };
}

/** Admins (local dev or listed wallets) receive the full view. */
interface AdminStatus {
  admin: true;
  coingecko: {
    configured: boolean;
    plan: string;
    reachable: boolean;
    rateLimitPerMinute: number | null;
    remainingMonthlyCalls: number | null;
    client: { cacheSize: number; inflight: number };
  };
  llm: {
    configured: boolean;
    provider: string | null;
    model: string | null;
    howToEnable: string | null;
  };
  storage: { kind: string; supabaseConfigured: boolean };
  monitoring: { mode: string; description: string; setupHint: string | null };
  sessionSecretConfigured: boolean;
}

type Status = PublicStatus | AdminStatus;

function Row({
  ok,
  label,
  detail,
}: {
  ok: boolean;
  label: string;
  detail: string;
}) {
  return (
    <li className="flex items-start gap-3 py-3">
      {ok ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-pos" />
      ) : (
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" />
      )}
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-muted">{detail}</div>
      </div>
    </li>
  );
}

export function SettingsClient() {
  const prefs = useApi<{ prefs: Prefs }>("/api/prefs");
  const ctx = usePrefs();
  const status = useApi<Status>("/api/status");
  const save = async (patch: Partial<Prefs>) => {
    try {
      const r = await apiFetch<{ prefs: Prefs }>("/api/prefs", {
        method: "POST",
        body: JSON.stringify(patch),
      });
      prefs.setData(r);
      ctx.setPrefs(r.prefs);
      toast.success("Preferences saved");
    } catch {
      toast.error("Could not save preferences");
    }
  };
  const p = prefs.data?.prefs;
  const s = status.data;
  const admin = s?.admin ? s : null;

  return (
    <div className="animate-fade-up">
      <PageHeader
        icon={<Settings className="size-5" />}
        eyebrow="Account"
        title="Settings"
        description={
          admin
            ? "Preferences and the status of TIDAL's data, AI and storage configuration."
            : "Your appearance, answer and display preferences."
        }
      />
      <div className={admin ? "grid gap-6 lg:grid-cols-2" : "max-w-2xl"}>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Preferences</CardTitle>
              <CardDescription>
                Saved to your session (or your verified wallet).
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!p ? (
              <LoadingGrid rows={1} cols={1} />
            ) : (
              <>
                <div>
                  <Label>Appearance</Label>
                  <div>
                    <ThemeSelector />
                  </div>
                  <p className="mt-1 text-xs text-subtle">
                    Saved on this device. System follows your operating system
                    setting.
                  </p>
                </div>
                <div>
                  <Label>Ask TIDAL answers</Label>
                  <div>
                    <AskModeSelector
                      value={p.askMode}
                      onChange={(m) => void save({ askMode: m })}
                      aiAvailable={Boolean(s?.llm.configured)}
                    />
                  </div>
                  <p className="mt-1 text-xs text-subtle">
                    {ASK_MODE_COPY[p.askMode].description}
                  </p>
                </div>
                <div>
                  <Label>Experience level</Label>
                  <Select
                    value={p.experience}
                    onChange={(e) =>
                      void save({
                        experience: e.target.value as Prefs["experience"],
                      })
                    }
                  >
                    <option value="beginner">
                      Beginner — show explanations everywhere
                    </option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </Select>
                </div>
                <div>
                  <Label>Default network for onchain tools</Label>
                  <Select
                    value={p.defaultNetwork}
                    onChange={(e) =>
                      void save({ defaultNetwork: e.target.value })
                    }
                  >
                    <option value="solana">Solana</option>
                    <option value="eth">Ethereum</option>
                    <option value="base">Base</option>
                    <option value="bsc">BNB Chain</option>
                    <option value="arbitrum">Arbitrum</option>
                  </Select>
                </div>
                <label className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={p.showExplanations}
                    onChange={(e) =>
                      void save({ showExplanations: e.target.checked })
                    }
                    className="size-4 accent-highlight"
                  />
                  Show beginner explanations on dashboards
                </label>
                <button
                  type="button"
                  className="text-xs text-highlight hover:underline"
                  onClick={() => void save({ onboarded: false })}
                >
                  Show the welcome guide again
                </button>
              </>
            )}
          </CardContent>
        </Card>
        {admin ? (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>System status</CardTitle>
                <CardDescription>
                  Admin only. Configuration checks; secret values are never
                  shown.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {(() => {
                const s = admin;
                return (
                  <ul className="divide-y divide-border">
                    <Row
                      ok={s.coingecko.configured && s.coingecko.reachable}
                      label={`CoinGecko API (${s.coingecko.plan})`}
                      detail={
                        s.coingecko.configured
                          ? s.coingecko.reachable
                            ? `Connected · ${s.coingecko.rateLimitPerMinute ?? "?"} requests/min · ${s.coingecko.remainingMonthlyCalls?.toLocaleString() ?? "?"} monthly credits remaining`
                            : "Key configured but the API could not be reached."
                          : "COINGECKO_API_KEY is not set in .env.local."
                      }
                    />
                    <Row
                      ok={s.llm.configured}
                      label="AI explanations (Ask TIDAL)"
                      detail={
                        s.llm.configured
                          ? `${s.llm.provider} · ${s.llm.model}`
                          : `Off — answers are deterministic. ${s.llm.howToEnable ?? ""}`
                      }
                    />
                    <Row
                      ok={s.storage.supabaseConfigured}
                      label={`Storage: ${s.storage.kind}`}
                      detail={
                        s.storage.supabaseConfigured
                          ? "Supabase Postgres"
                          : "Local JSON file (.data/tidal.json) — fine for development. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for production."
                      }
                    />
                    <Row
                      ok={s.monitoring.mode !== "on_demand"}
                      label={`Monitoring: ${s.monitoring.mode.replace("_", " ")}`}
                      detail={[s.monitoring.description, s.monitoring.setupHint]
                        .filter(Boolean)
                        .join(" ")}
                    />
                    <Row
                      ok={s.sessionSecretConfigured}
                      label="Session signing secret"
                      detail={
                        s.sessionSecretConfigured
                          ? "TIDAL_SESSION_SECRET is set."
                          : "TIDAL_SESSION_SECRET is not set — a temporary secret is used, so sessions reset when the server restarts. Set a random 32+ character value."
                      }
                    />
                  </ul>
                );
              })()}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

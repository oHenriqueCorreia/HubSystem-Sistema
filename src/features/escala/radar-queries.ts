import "server-only";
import { createClient } from "@/lib/supabase/server";
import { LOW_TICKET_MAX_BRL_CENTS, RADAR_COUNTRY_CODES, RADAR_PERIODS, type RadarCountry, type RadarPeriod, type RadarStatus } from "@/domain/escala-radar";

export type RadarItem = {
  id: string;
  advertiser: string;
  country: RadarCountry;
  niche: string;
  landing_url: string | null;
  landing_domain: string | null;
  library_url: string | null;
  page_url: string | null;
  ads_count: number | null;
  page_ads: number | null;
  prev_ads_count: number | null;
  active_since: string | null;
  price_text: string;
  price_brl_cents: number | null;
  format: string;
  hook: string;
  summary: string;
  funnel: string;
  score: number;
  status: RadarStatus;
  offer_id: string | null;
  seen_count: number;
  first_seen_at: string;
  last_seen_at: string;
};

export type RadarRun = { id: string; countries: string[]; terms: string[]; found: number; new_count: number; notes: string; created_at: string };


export type RadarFilters = {
  periodo: RadarPeriod;
  pais: RadarCountry | null;
  nicho: string | null;
  status: "ativas" | RadarStatus;
  low: boolean;
  site: boolean;
  novas: boolean;
};

const PERIOD_DAYS: Record<RadarPeriod, number> = { hoje: 1, semana: 7, mes: 30 };

export function parseRadarFilters(sp: Record<string, string | string[] | undefined>): RadarFilters {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]?.[0] : sp[k]) ?? "";
  const periodo = one("periodo") in RADAR_PERIODS ? (one("periodo") as RadarPeriod) : "semana";
  const pais = (RADAR_COUNTRY_CODES as string[]).includes(one("pais")) ? (one("pais") as RadarCountry) : null;
  const status = ["novo", "acompanhando", "descartado", "virou_oferta"].includes(one("status")) ? (one("status") as RadarStatus) : "ativas";
  const nicho = one("nicho").trim().toLowerCase().slice(0, 80) || null;
  // Low ticket e site próprio vêm ligados: é o foco do radar.
  return { periodo, pais, nicho, status, low: one("low") !== "0", site: one("site") !== "0", novas: one("novas") === "1" };
}

export async function listRadar(f: RadarFilters) {
  const supabase = await createClient();
  const since = new Date(Date.now() - PERIOD_DAYS[f.periodo] * 86_400_000).toISOString();
  let q = supabase.from("escala_radar_items").select("*").gte("last_seen_at", since).order("score", { ascending: false }).order("ads_count", { ascending: false, nullsFirst: false }).limit(200);
  if (f.pais) q = q.eq("country", f.pais);
  if (f.nicho) q = q.eq("niche", f.nicho);
  if (f.status === "ativas") q = q.in("status", ["novo", "acompanhando"]);
  else q = q.eq("status", f.status);
  if (f.low) q = q.gt("price_brl_cents", 0).lte("price_brl_cents", LOW_TICKET_MAX_BRL_CENTS);
  if (f.site) q = q.not("landing_domain", "is", null);
  if (f.novas) q = q.gte("first_seen_at", since);
  const [{ data: items }, { data: runs }, { data: niches }] = await Promise.all([
    q,
    supabase.from("escala_radar_runs").select("*").order("created_at", { ascending: false }).limit(7),
    supabase.from("escala_radar_items").select("niche").neq("niche", "").order("niche").limit(1000),
  ]);
  return {
    items: (items ?? []) as RadarItem[],
    runs: (runs ?? []) as RadarRun[],
    niches: [...new Set((niches ?? []).map((n) => n.niche as string))],
  };
}

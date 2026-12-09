import "server-only";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { publicFileUrl } from "@/domain/escala";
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
  thumb_path: string | null;
  thumb_url: string | null;
  ad_text: string;
  updated_at: string;
  followed_at: string | null;
  checked_at: string | null;
  source: "radar" | "manual";
  /** Contagens de anúncios ao longo do tempo (só das salvas). */
  counts: { ads_count: number | null; captured_at: string }[];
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


/** Abas da Escala: as que o Radar encontrou, as salvas para acompanhar e as descartadas. */
export type RadarTab = "encontradas" | "salvas" | "descartadas";
const TAB_STATUS: Record<RadarTab, RadarStatus[]> = { encontradas: ["novo"], salvas: ["acompanhando"], descartadas: ["descartado"] };

export type RadarFilters = {
  aba: RadarTab;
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
  const aba = (["encontradas", "salvas", "descartadas"] as const).find((a) => a === one("aba")) ?? "encontradas";
  const nicho = one("nicho").trim().toLowerCase().slice(0, 80) || null;
  // Low ticket e site próprio vêm ligados: é o foco do radar.
  return { aba, periodo, pais, nicho, status, low: one("low") !== "0", site: one("site") !== "0", novas: one("novas") === "1" };
}

export async function listRadar(f: RadarFilters) {
  const supabase = await createClient();
  const since = new Date(Date.now() - PERIOD_DAYS[f.periodo] * 86_400_000).toISOString();
  const saved = f.aba === "salvas";
  let q = supabase.from("escala_radar_items").select("*").in("status", TAB_STATUS[f.aba]).limit(200);
  // As salvas aparecem todas (o acompanhamento não depende de a oferta voltar numa busca), da mais recente.
  if (saved) q = q.order("followed_at", { ascending: false, nullsFirst: false });
  else q = q.gte("last_seen_at", since).order("score", { ascending: false }).order("ads_count", { ascending: false, nullsFirst: false });
  if (f.pais) q = q.eq("country", f.pais);
  if (f.nicho) q = q.eq("niche", f.nicho);
  if (!saved) {
    // Sem preço encontrado continua aparecendo (o card avisa); fora fica só o que passa de R$ 50.
    if (f.low) q = q.or(`price_brl_cents.is.null,price_brl_cents.lte.${LOW_TICKET_MAX_BRL_CENTS}`);
    if (f.site) q = q.not("landing_domain", "is", null);
    if (f.novas) q = q.gte("first_seen_at", since);
  }
  const [{ data: items }, { data: runs }, { data: niches }, { count: savedCount }] = await Promise.all([
    q,
    supabase.from("escala_radar_runs").select("*").order("created_at", { ascending: false }).limit(7),
    supabase.from("escala_radar_items").select("niche").neq("niche", "").order("niche").limit(1000),
    supabase.from("escala_radar_items").select("id", { count: "exact", head: true }).eq("status", "acompanhando"),
  ]);
  const list = (items ?? []) as Omit<RadarItem, "counts" | "thumb_url">[];
  const counts = new Map<string, RadarItem["counts"]>();
  if (saved && list.length) {
    const { data } = await supabase.from("escala_radar_counts").select("item_id, ads_count, captured_at").in("item_id", list.map((i) => i.id)).order("captured_at").limit(5000);
    for (const c of data ?? []) {
      const arr = counts.get(c.item_id as string) ?? [];
      arr.push({ ads_count: c.ads_count as number | null, captured_at: c.captured_at as string });
      counts.set(c.item_id as string, arr);
    }
  }
  return {
    savedCount: savedCount ?? 0,
    items: list.map((i) => ({ ...i, counts: counts.get(i.id) ?? [], thumb_url: i.thumb_path ? `${publicFileUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, i.thumb_path)}?v=${encodeURIComponent(i.updated_at)}` : null })),
    runs: (runs ?? []) as RadarRun[],
    niches: [...new Set((niches ?? []).map((n) => n.niche as string))],
  };
}

export type RadarJob = {
  id: string;
  origin: "botao" | "agendada";
  status: "pendente" | "rodando" | "concluida" | "falhou" | "cancelada";
  plan: { pais: string; termo: string; nicho: string }[];
  countries: string[];
  niches: string[];
  steps_done: number;
  found: number;
  new_count: number;
  message: string;
  run_id: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
};

export type RadarCollector = { id: string; name: string; version: string; status: "livre" | "buscando"; last_seen_at: string };

/** Última busca (aberta ou a mais recente) e os agentes (Claude) da empresa, para o painel "Buscar ofertas". */
export async function radarLive(): Promise<{ job: RadarJob | null; collectors: RadarCollector[] }> {
  const supabase = await createClient();
  const [{ data: jobs }, { data: collectors }] = await Promise.all([
    supabase.from("escala_radar_jobs").select("id, origin, status, plan, countries, niches, steps_done, found, new_count, message, run_id, created_at, started_at, finished_at").order("created_at", { ascending: false }).limit(1),
    supabase.from("escala_collectors").select("id, name, version, status, last_seen_at").order("last_seen_at", { ascending: false }).limit(10),
  ]);
  return { job: ((jobs ?? [])[0] as RadarJob | undefined) ?? null, collectors: (collectors ?? []) as RadarCollector[] };
}

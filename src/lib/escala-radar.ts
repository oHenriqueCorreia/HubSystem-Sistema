import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { publicFileUrl } from "@/domain/escala";
import {
  hasOwnSite,
  landingDomain,
  RADAR_ALERT_SCORE,
  RADAR_COUNTRIES,
  radarFingerprint,
  radarScore,
  type RadarItemInput,
  type RadarRunInput,
} from "@/domain/escala-radar";

type ExistingItem = {
  id: string;
  fingerprint: string;
  ads_count: number | null;
  prev_ads_count: number | null;
  peak_ads_count: number | null;
  page_ads: number | null;
  seen_count: number;
  status: string;
  first_seen_at: string;
  last_run_id: string | null;
  landing_url: string | null;
  library_url: string | null;
  page_url: string | null;
  active_since: string | null;
  price_text: string;
  currency: string;
  price_brl_cents: number | null;
  format: string;
  hook: string;
  summary: string;
  funnel: string;
  ad_text: string;
};

const EXISTING_COLUMNS =
  "id, fingerprint, ads_count, prev_ads_count, peak_ads_count, page_ads, seen_count, status, first_seen_at, last_run_id, landing_url, library_url, page_url, active_since, price_text, currency, price_brl_cents, format, hook, summary, funnel, ad_text";

export type RadarItemWithText = RadarItemInput & { texto_anuncio?: string };

export type RadarIngestResult = {
  rodada: string;
  vistas: number;
  novas: number;
  avisadas: number;
  destaques: { anunciante: string; pais: string; nicho: string; anuncios: number | null; pontos: number; nova: boolean }[];
};

/** Endereço público da foto de uma oferta do radar (ou de uma minerada). */
export function thumbUrl(path: string | null): string | null {
  return path ? publicFileUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, path) : null;
}

/** Junta itens repetidos no mesmo envio (mesma oferta em termos diferentes): fica o de mais anúncios. */
function dedupe(items: RadarItemWithText[]): Map<string, { item: RadarItemWithText; indexes: number[] }> {
  const byKey = new Map<string, { item: RadarItemWithText; indexes: number[] }>();
  items.forEach((item, index) => {
    const key = radarFingerprint(item);
    const prev = byKey.get(key);
    if (!prev) return void byKey.set(key, { item, indexes: [index] });
    prev.indexes.push(index);
    if ((item.anuncios_criativo ?? 0) > (prev.item.anuncios_criativo ?? 0)) prev.item = { ...item, landing: item.landing ?? prev.item.landing };
  });
  return byKey;
}

/** Abre uma rodada do radar (a skill manda tudo de uma vez; o coletor vai mandando por partes). */
export async function createRadarRun(orgId: string, run: { countries: string[]; terms: string[]; notes: string }): Promise<string> {
  const { data, error } = await createAdminClient()
    .from("escala_radar_runs")
    .insert({ organization_id: orgId, countries: run.countries, terms: run.terms.slice(0, 80), notes: run.notes })
    .select("id")
    .single();
  if (error || !data) throw new Error("radar_run_insert");
  return data.id as string;
}

/**
 * Grava ofertas numa rodada: atualiza as que o radar já conhece e cria as novas.
 * Devolve o id gravado de cada item enviado (na mesma ordem), para o envio das fotos.
 */
export async function ingestRadarItems(orgId: string, runId: string, input: RadarItemWithText[], now: Date = new Date()) {
  const admin = createAdminClient();
  const items = dedupe(input);
  const fingerprints = [...items.keys()];
  const existing = new Map<string, ExistingItem>();
  for (let i = 0; i < fingerprints.length; i += 100) {
    const { data } = await admin.from("escala_radar_items").select(EXISTING_COLUMNS).eq("organization_id", orgId).in("fingerprint", fingerprints.slice(i, i + 100));
    for (const row of (data ?? []) as ExistingItem[]) existing.set(row.fingerprint, row);
  }

  const nowIso = now.toISOString();
  const rows = fingerprints.map((fp) => {
    const { item } = items.get(fp)!;
    const old = existing.get(fp);
    // Mesma oferta já vista nesta rodada (outro termo): soma informação, não conta como nova visita.
    const sameRun = old?.last_run_id === runId;
    const keep = <T,>(next: T | null | "", prev: T | null | undefined): T | null => (next === null || next === "" ? (prev ?? null) : next);
    const ads = sameRun ? Math.max(item.anuncios_criativo ?? 0, old?.ads_count ?? 0) || null : (item.anuncios_criativo ?? old?.ads_count ?? null);
    const prev = old ? (sameRun ? old.prev_ads_count : old.ads_count) : null;
    const landing = keep(item.landing, old?.landing_url);
    const priceBrlCents = item.preco_brl == null ? (old?.price_brl_cents ?? null) : Math.round(item.preco_brl * 100);
    const pageAds = keep(item.anuncios_pagina, old?.page_ads);
    const activeSince = keep(item.ativo_desde, old?.active_since);
    return {
      organization_id: orgId,
      fingerprint: fp,
      advertiser: item.anunciante,
      country: item.pais,
      niche: item.nicho,
      landing_url: landing,
      // Só site próprio: WhatsApp, perfil e encurtador não contam.
      landing_domain: hasOwnSite(landing) ? landingDomain(landing) : null,
      library_url: keep(item.biblioteca, old?.library_url),
      page_url: keep(item.pagina, old?.page_url),
      ads_count: ads,
      page_ads: pageAds,
      prev_ads_count: prev,
      peak_ads_count: Math.max(ads ?? 0, old?.peak_ads_count ?? 0) || null,
      active_since: activeSince,
      price_text: keep(item.preco_texto, old?.price_text) ?? "",
      currency: keep(item.moeda, old?.currency) ?? "",
      price_brl_cents: priceBrlCents,
      format: keep(item.formato, old?.format) ?? "",
      hook: keep(item.gancho, old?.hook) ?? "",
      summary: keep(item.resumo, old?.summary) ?? "",
      funnel: keep(item.funil, old?.funnel) ?? "",
      ad_text: keep(item.texto_anuncio ?? "", old?.ad_text) ?? "",
      score: radarScore({ ads_count: ads, page_ads: pageAds, active_since: activeSince, prev_ads_count: prev, price_brl_cents: priceBrlCents, landing_url: landing }, now),
      status: old?.status ?? "novo",
      seen_count: old ? (sameRun ? old.seen_count : old.seen_count + 1) : 1,
      first_seen_at: old?.first_seen_at ?? nowIso,
      last_seen_at: nowIso,
      last_run_id: runId,
    };
  });

  const ids = new Map<string, string>();
  for (let i = 0; i < rows.length; i += 100) {
    const { data, error } = await admin.from("escala_radar_items").upsert(rows.slice(i, i + 100), { onConflict: "organization_id,fingerprint" }).select("id, fingerprint");
    if (error) throw new Error("radar_items_upsert");
    for (const r of data ?? []) ids.set(r.fingerprint as string, r.id as string);
  }

  // Cada busca vira um ponto na linha do tempo de anúncios da oferta.
  const counts = rows
    .filter((r) => r.ads_count != null && ids.has(r.fingerprint))
    .map((r) => ({ organization_id: orgId, item_id: ids.get(r.fingerprint)!, ads_count: r.ads_count, page_ads: r.page_ads, source: "busca", captured_at: nowIso }));
  if (counts.length) await admin.from("escala_radar_counts").insert(counts);

  const byIndex: (string | null)[] = input.map(() => null);
  for (const [fp, { indexes }] of items) for (const i of indexes) byIndex[i] = ids.get(fp) ?? null;
  return { ids: byIndex, seen: rows.length, fresh: rows.filter((r) => !existing.has(r.fingerprint)).length };
}

/** Fecha a rodada: conta vistas e novas e avisa no sino das novas que já chegam escalando. */
export async function finishRadarRun(orgId: string, runId: string, notes?: string): Promise<RadarIngestResult> {
  const admin = createAdminClient();
  const { data: run } = await admin.from("escala_radar_runs").select("created_at").eq("id", runId).single();
  const { data: seenRows } = await admin
    .from("escala_radar_items")
    .select("advertiser, country, niche, ads_count, score, first_seen_at")
    .eq("organization_id", orgId)
    .eq("last_run_id", runId)
    .order("score", { ascending: false })
    .limit(1000);
  const rows = seenRows ?? [];
  const startedAt = new Date((run?.created_at as string) ?? 0).getTime();
  const isNew = (r: { first_seen_at: string }) => new Date(r.first_seen_at).getTime() >= startedAt - 1000;
  const fresh = rows.filter(isNew);
  await admin
    .from("escala_radar_runs")
    .update({ found: rows.length, new_count: fresh.length, ...(notes ? { notes } : {}) })
    .eq("id", runId);

  // Um aviso por rodada, só com as novas que já chegam escalando.
  const strong = fresh.filter((r) => r.score >= RADAR_ALERT_SCORE);
  let avisadas = 0;
  if (strong.length) {
    const names = strong
      .slice(0, 3)
      .map((r) => `${r.advertiser} (${RADAR_COUNTRIES[r.country as keyof typeof RADAR_COUNTRIES] ?? r.country}${r.ads_count != null ? `, ${r.ads_count} anúncios` : ""})`)
      .join("; ");
    const title = strong.length === 1 ? "Radar: 1 oferta nova escalando" : `Radar: ${strong.length} ofertas novas escalando`;
    const body = strong.length > 3 ? `${names} e mais ${strong.length - 3}.` : `${names}.`;
    const { data } = await admin.rpc("notify_users", {
      p_org: orgId,
      p_perm: "escala.read",
      p_kind: "escala_radar",
      p_title: title,
      p_body: body,
      p_href: "/escala?periodo=hoje",
      p_key: `radar:${runId}`,
    });
    avisadas = typeof data === "number" ? data : 0;
  }

  return {
    rodada: runId,
    vistas: rows.length,
    novas: fresh.length,
    avisadas,
    destaques: rows.slice(0, 10).map((r) => ({ anunciante: r.advertiser, pais: r.country, nicho: r.niche, anuncios: r.ads_count, pontos: r.score, nova: isNew(r) })),
  };
}

/** Grava uma rodada inteira de uma vez (a skill /escala radar). */
export async function ingestRadarRun(orgId: string, run: RadarRunInput, now: Date = new Date()): Promise<RadarIngestResult> {
  const countries = run.paises.length ? run.paises : [...new Set(run.itens.map((i) => i.pais))];
  const runId = await createRadarRun(orgId, { countries, terms: run.termos, notes: run.observacoes });
  await ingestRadarItems(orgId, runId, run.itens, now);
  return finishRadarRun(orgId, runId);
}

/** O que o radar já conhece, para a skill pular repetidos e conferir o crescimento. */
export async function radarSnapshot(orgId: string, days: number) {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data } = await createAdminClient()
    .from("escala_radar_items")
    .select("id, advertiser, country, niche, landing_url, library_url, ads_count, score, status, last_seen_at, thumb_path, price_text")
    .eq("organization_id", orgId)
    .gte("last_seen_at", since)
    .order("score", { ascending: false })
    .limit(300);
  return (data ?? []).map((r) => ({
    id: r.id,
    anunciante: r.advertiser,
    pais: r.country,
    nicho: r.niche,
    landing: r.landing_url,
    biblioteca: r.library_url,
    anuncios: r.ads_count,
    pontos: r.score,
    status: r.status,
    tem_foto: Boolean(r.thumb_path),
    preco_texto: r.price_text,
    visto_em: r.last_seen_at,
  }));
}

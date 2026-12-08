import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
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
  peak_ads_count: number | null;
  seen_count: number;
  status: string;
  first_seen_at: string;
};

export type RadarIngestResult = {
  rodada: string;
  vistas: number;
  novas: number;
  avisadas: number;
  destaques: { anunciante: string; pais: string; nicho: string; anuncios: number | null; pontos: number; nova: boolean }[];
};

/** Junta itens repetidos na mesma rodada (mesma oferta em termos diferentes): fica o de mais anúncios. */
function dedupe(items: RadarItemInput[]): Map<string, RadarItemInput> {
  const byKey = new Map<string, RadarItemInput>();
  for (const item of items) {
    const key = radarFingerprint(item);
    const prev = byKey.get(key);
    if (!prev || (item.anuncios_criativo ?? 0) > (prev.anuncios_criativo ?? 0)) byKey.set(key, item);
  }
  return byKey;
}

/** Grava uma rodada do radar: cria a rodada, atualiza ou cria cada oferta e avisa no sino das novas fortes. */
export async function ingestRadarRun(orgId: string, run: RadarRunInput, now: Date = new Date()): Promise<RadarIngestResult> {
  const admin = createAdminClient();
  const items = dedupe(run.itens);
  const countries = run.paises.length ? run.paises : [...new Set(run.itens.map((i) => i.pais))];

  const { data: runRow, error: runError } = await admin
    .from("escala_radar_runs")
    .insert({ organization_id: orgId, countries, terms: run.termos, notes: run.observacoes, found: items.size })
    .select("id")
    .single();
  if (runError || !runRow) throw new Error("radar_run_insert");

  const fingerprints = [...items.keys()];
  const existing = new Map<string, ExistingItem>();
  for (let i = 0; i < fingerprints.length; i += 100) {
    const { data } = await admin
      .from("escala_radar_items")
      .select("id, fingerprint, ads_count, peak_ads_count, seen_count, status, first_seen_at")
      .eq("organization_id", orgId)
      .in("fingerprint", fingerprints.slice(i, i + 100));
    for (const row of (data ?? []) as ExistingItem[]) existing.set(row.fingerprint, row);
  }

  const nowIso = now.toISOString();
  const rows = fingerprints.map((fp) => {
    const item = items.get(fp)!;
    const old = existing.get(fp);
    const ads = item.anuncios_criativo;
    const priceBrlCents = item.preco_brl == null ? null : Math.round(item.preco_brl * 100);
    const prev = old ? old.ads_count : null;
    const base = {
      ads_count: ads,
      page_ads: item.anuncios_pagina,
      active_since: item.ativo_desde,
      prev_ads_count: prev,
      price_brl_cents: priceBrlCents,
      landing_url: item.landing,
    };
    return {
      organization_id: orgId,
      fingerprint: fp,
      advertiser: item.anunciante,
      country: item.pais,
      niche: item.nicho,
      landing_url: item.landing,
      // Só site próprio: WhatsApp, perfil e encurtador não contam.
      landing_domain: hasOwnSite(item.landing) ? landingDomain(item.landing) : null,
      library_url: item.biblioteca,
      page_url: item.pagina,
      ads_count: ads,
      page_ads: item.anuncios_pagina,
      prev_ads_count: prev,
      peak_ads_count: Math.max(ads ?? 0, old?.peak_ads_count ?? 0) || null,
      active_since: item.ativo_desde,
      price_text: item.preco_texto,
      currency: item.moeda,
      price_brl_cents: priceBrlCents,
      format: item.formato,
      hook: item.gancho,
      summary: item.resumo,
      funnel: item.funil,
      score: radarScore(base, now),
      status: old?.status ?? "novo",
      seen_count: old ? old.seen_count + 1 : 1,
      first_seen_at: old?.first_seen_at ?? nowIso,
      last_seen_at: nowIso,
      last_run_id: runRow.id,
    };
  });

  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await admin.from("escala_radar_items").upsert(rows.slice(i, i + 100), { onConflict: "organization_id,fingerprint" });
    if (error) throw new Error("radar_items_upsert");
  }

  const fresh = rows.filter((r) => !existing.has(r.fingerprint));
  await admin.from("escala_radar_runs").update({ new_count: fresh.length }).eq("id", runRow.id);

  // Um aviso por rodada, só com as novas que já chegam escalando.
  const strong = fresh.filter((r) => r.score >= RADAR_ALERT_SCORE).sort((a, b) => b.score - a.score);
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
      p_href: "/escala/radar?periodo=hoje",
      p_key: `radar:${runRow.id}`,
    });
    avisadas = typeof data === "number" ? data : 0;
  }

  const destaques = [...rows]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((r) => ({ anunciante: r.advertiser, pais: r.country, nicho: r.niche, anuncios: r.ads_count, pontos: r.score, nova: !existing.has(r.fingerprint) }));

  return { rodada: runRow.id, vistas: rows.length, novas: fresh.length, avisadas, destaques };
}

/** O que o radar já conhece, para a skill pular repetidos e conferir o crescimento. */
export async function radarSnapshot(orgId: string, days: number) {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data } = await createAdminClient()
    .from("escala_radar_items")
    .select("advertiser, country, niche, landing_url, ads_count, score, status, last_seen_at")
    .eq("organization_id", orgId)
    .gte("last_seen_at", since)
    .order("score", { ascending: false })
    .limit(300);
  return (data ?? []).map((r) => ({
    anunciante: r.advertiser,
    pais: r.country,
    nicho: r.niche,
    landing: r.landing_url,
    anuncios: r.ads_count,
    pontos: r.score,
    status: r.status,
    visto_em: r.last_seen_at,
  }));
}

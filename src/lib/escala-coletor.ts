import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createRadarRun, finishRadarRun, ingestRadarItems, type RadarItemWithText } from "@/lib/escala-radar";
import { buildPlan, scheduledCountries, scheduledNiches, THUMB_TYPES, type PlanStep } from "@/domain/escala-coletor";
import { hasOwnSite, landingDomain, radarScore } from "@/domain/escala-radar";

// Agente do Radar (skill /escala do Claude): sinal, fila de buscas, andamento e fotos.

export type JobRow = {
  id: string;
  organization_id: string;
  origin: "botao" | "agendada";
  status: "pendente" | "rodando" | "concluida" | "falhou" | "cancelada";
  plan: PlanStep[];
  countries: string[];
  niches: string[];
  steps_done: number;
  found: number;
  new_count: number;
  message: string;
  run_id: string | null;
};

/** Hora de Brasília (0 a 23) e a data (AAAA-MM-DD) de agora. */
function brasilia(now: Date): { hour: number; day: string } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { hour: Number(get("hour")), day: `${get("year")}-${get("month")}-${get("day")}` };
}

/**
 * Registra o sinal do agente (Claude conferindo a fila). Se a rodada agendada do dia ainda não
 * existe e já passou da hora marcada (Brasília), coloca-a na fila.
 */
export async function collectorHeartbeat(
  orgId: string,
  keyId: string,
  info: { nome: string; versao: string; buscando: boolean; hora?: number | null },
  now: Date = new Date(),
): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("escala_collectors")
    .upsert(
      { organization_id: orgId, key_id: keyId, name: info.nome, version: info.versao, status: info.buscando ? "buscando" : "livre", last_seen_at: now.toISOString() },
      { onConflict: "key_id,name" },
    )
    .select("id")
    .single();
  if (error || !data) throw new Error("collector_upsert");

  const hour = info.hora;
  if (hour != null && hour >= 0 && hour <= 23) {
    const local = brasilia(now);
    if (local.hour >= hour) {
      // Começo do dia em Brasília (UTC−3) em UTC.
      const dayStart = new Date(`${local.day}T03:00:00Z`).toISOString();
      const { count } = await admin
        .from("escala_radar_jobs")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .eq("origin", "agendada")
        .gte("created_at", dayStart);
      if (!count) {
        const plan = buildPlan(scheduledCountries(now), scheduledNiches(now), 1);
        // O índice único impede duas buscas abertas: se já há uma, a agendada fica para o próximo sinal.
        await admin.from("escala_radar_jobs").insert({
          organization_id: orgId,
          origin: "agendada",
          plan,
          countries: [...new Set(plan.map((p) => p.pais))],
          niches: [...new Set(plan.map((p) => p.nicho))],
          requested_by: null,
          message: "Rodada agendada do dia.",
        });
      }
    }
  }
  return data.id as string;
}

/** Pega o próximo pedido da fila e abre a rodada do radar dele. */
export async function claimJob(orgId: string, collectorId: string): Promise<JobRow | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("escala_claim_radar_job", { p_org: orgId, p_collector: collectorId });
  if (error) throw new Error("claim_job");
  const job = ((data ?? []) as JobRow[])[0];
  if (!job) return null;
  if (!job.run_id) {
    const terms = [...new Set(job.plan.map((s) => `${s.pais}: ${s.termo}`))];
    const runId = await createRadarRun(orgId, { countries: job.countries, terms, notes: job.origin === "agendada" ? "Rodada agendada do dia (Claude)." : "Busca pedida pelo botão (Claude)." });
    await admin.from("escala_radar_jobs").update({ run_id: runId }).eq("id", job.id);
    job.run_id = runId;
  }
  return job;
}

async function loadJob(orgId: string, jobId: string): Promise<JobRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return null;
  const { data } = await createAdminClient().from("escala_radar_jobs").select("*").eq("id", jobId).eq("organization_id", orgId).maybeSingle();
  return (data as JobRow | null) ?? null;
}

/** Grava o andamento de um passo e as ofertas que ele achou. */
export async function jobProgress(orgId: string, jobId: string, step: number, message: string, items: RadarItemWithText[]) {
  const admin = createAdminClient();
  const job = await loadJob(orgId, jobId);
  if (!job) return { status: 404 as const };
  if (job.status === "cancelada") return { status: 200 as const, body: { cancelada: true, ids: [] as (string | null)[] } };
  if (job.status !== "rodando" || !job.run_id) return { status: 409 as const };

  const result = items.length ? await ingestRadarItems(orgId, job.run_id, items) : { ids: [] as (string | null)[], seen: 0, fresh: 0 };
  const { count: found } = await admin.from("escala_radar_items").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("last_run_id", job.run_id);
  await admin
    .from("escala_radar_jobs")
    .update({ steps_done: Math.min(step, job.plan.length), message: message || job.message, found: found ?? job.found, heartbeat_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("status", "rodando");
  return { status: 200 as const, body: { cancelada: false, ids: result.ids } };
}

/** Fecha o pedido: conclui a rodada (contagem, aviso no sino) ou marca a falha. */
export async function finishJob(orgId: string, jobId: string, status: "concluida" | "falhou", message: string, notes: string) {
  const admin = createAdminClient();
  const job = await loadJob(orgId, jobId);
  if (!job) return { status: 404 as const };
  if (job.status !== "rodando" && job.status !== "cancelada") return { status: 409 as const };
  const summary = job.run_id ? await finishRadarRun(orgId, job.run_id, notes || undefined) : null;
  const finalStatus = job.status === "cancelada" ? "cancelada" : status;
  await admin
    .from("escala_radar_jobs")
    .update({
      status: finalStatus,
      message: message || (finalStatus === "concluida" ? "Busca concluída." : finalStatus === "cancelada" ? "Busca cancelada." : "A busca falhou."),
      found: summary?.vistas ?? job.found,
      new_count: summary?.novas ?? 0,
      steps_done: finalStatus === "concluida" ? job.plan.length : job.steps_done,
      finished_at: new Date().toISOString(),
    })
    .eq("id", jobId);
  return { status: 200 as const, body: { status: finalStatus, ...(summary ?? {}) } };
}

/** Guarda a foto do criativo de uma oferta do radar no armazenamento. */
export async function saveRadarThumb(orgId: string, itemId: string, contentType: string, bytes: ArrayBuffer): Promise<"ok" | "not_found" | "erro"> {
  const ext = THUMB_TYPES[contentType as keyof typeof THUMB_TYPES];
  if (!ext || !/^[0-9a-f-]{36}$/i.test(itemId)) return "not_found";
  const admin = createAdminClient();
  const { data: item } = await admin.from("escala_radar_items").select("id, thumb_path").eq("id", itemId).eq("organization_id", orgId).maybeSingle();
  if (!item) return "not_found";
  const path = `${orgId}/radar/${itemId}.${ext}`;
  const { error } = await admin.storage.from("escala").upload(path, bytes, { contentType, upsert: true, cacheControl: "86400" });
  if (error) return "erro";
  if (item.thumb_path && item.thumb_path !== path) await admin.storage.from("escala").remove([item.thumb_path as string]);
  await admin.from("escala_radar_items").update({ thumb_path: path }).eq("id", itemId);
  return "ok";
}

// --- Acompanhamento e fotos que faltam ---------------------------------------

/** Horas entre duas conferidas de uma oferta acompanhada. */
const CHECK_EVERY_HOURS = 20;

/**
 * O que o Claude precisa conferir agora: ofertas acompanhadas sem contagem há
 * mais de 20 horas e ofertas recentes ainda sem foto do criativo.
 */
export async function radarTodo(orgId: string, now: Date = new Date()) {
  const admin = createAdminClient();
  const stale = new Date(now.getTime() - CHECK_EVERY_HOURS * 3_600_000).toISOString();
  const recent = new Date(now.getTime() - 14 * 86_400_000).toISOString();
  const cols = "id, advertiser, country, niche, library_url, page_url, landing_url, ads_count, thumb_path, status, checked_at, source";
  const [{ data: follow }, { data: photos }] = await Promise.all([
    admin.from("escala_radar_items").select(cols).eq("organization_id", orgId).eq("status", "acompanhando").or(`checked_at.is.null,checked_at.lt.${stale}`).order("checked_at", { ascending: true, nullsFirst: true }).limit(40),
    admin.from("escala_radar_items").select(cols).eq("organization_id", orgId).is("thumb_path", null).neq("status", "descartado").gt("ads_count", 0).gte("last_seen_at", recent).not("library_url", "is", null).order("score", { ascending: false }).limit(40),
  ]);
  const view = (r: Record<string, unknown>, motivo: string[]) => ({
    id: r.id,
    anunciante: r.advertiser,
    pais: r.country,
    nicho: r.niche,
    biblioteca: r.library_url,
    pagina: r.page_url,
    landing: r.landing_url,
    anuncios: r.ads_count,
    manual: r.source === "manual",
    fazer: motivo,
  });
  const out = new Map<string, ReturnType<typeof view>>();
  for (const r of follow ?? []) out.set(r.id as string, view(r, r.thumb_path ? ["contar"] : ["contar", "foto"]));
  for (const r of photos ?? []) if (!out.has(r.id as string)) out.set(r.id as string, view(r, ["foto"]));
  return [...out.values()];
}

export type CountInput = {
  anuncios_criativo: number | null;
  anuncios_pagina: number | null;
  anunciante?: string;
  landing?: string | null;
  pagina?: string | null;
  biblioteca?: string | null;
  ativo_desde?: string | null;
  preco_texto?: string;
  moeda?: string;
  preco_brl?: number | null;
  gancho?: string;
  resumo?: string;
  texto_anuncio?: string;
  formato?: string;
};

/** Grava uma conferida de uma oferta: nova contagem de anúncios (e o que mais o Claude leu). */
export async function recordCount(orgId: string, itemId: string, c: CountInput, now: Date = new Date()): Promise<"ok" | "not_found"> {
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) return "not_found";
  const admin = createAdminClient();
  const { data: item } = await admin.from("escala_radar_items").select("*").eq("id", itemId).eq("organization_id", orgId).maybeSingle();
  if (!item) return "not_found";
  const ads = c.anuncios_criativo ?? (item.ads_count as number | null);
  const pageAds = c.anuncios_pagina ?? (item.page_ads as number | null);
  const landing = c.landing || (item.landing_url as string | null);
  const price = c.preco_brl == null ? (item.price_brl_cents as number | null) : Math.round(c.preco_brl * 100);
  const activeSince = c.ativo_desde || (item.active_since as string | null);
  const patch: Record<string, unknown> = {
    ads_count: ads,
    page_ads: pageAds,
    prev_ads_count: c.anuncios_criativo != null ? item.ads_count : item.prev_ads_count,
    peak_ads_count: Math.max(ads ?? 0, (item.peak_ads_count as number | null) ?? 0) || null,
    checked_at: now.toISOString(),
    landing_url: landing,
    landing_domain: hasOwnSite(landing) ? landingDomain(landing) : null,
    active_since: activeSince,
    price_brl_cents: price,
    score: radarScore({ ads_count: ads, page_ads: pageAds, active_since: activeSince, prev_ads_count: item.ads_count as number | null, price_brl_cents: price, landing_url: landing }, now),
  };
  const text = (k: keyof CountInput, col: string, max: number) => {
    const v = c[k];
    if (typeof v === "string" && v.trim()) patch[col] = v.trim().slice(0, max);
  };
  text("anunciante", "advertiser", 160);
  text("pagina", "page_url", 1000);
  text("biblioteca", "library_url", 1000);
  text("preco_texto", "price_text", 200);
  text("moeda", "currency", 3);
  text("gancho", "hook", 500);
  text("resumo", "summary", 2000);
  text("texto_anuncio", "ad_text", 2000);
  text("formato", "format", 200);
  const { error } = await admin.from("escala_radar_items").update(patch).eq("id", itemId);
  if (error) throw new Error("radar_count_update");
  if (c.anuncios_criativo != null || c.anuncios_pagina != null) {
    await admin.from("escala_radar_counts").insert({ organization_id: orgId, item_id: itemId, ads_count: c.anuncios_criativo, page_ads: c.anuncios_pagina, source: "conferida", captured_at: now.toISOString() });
  }
  return "ok";
}

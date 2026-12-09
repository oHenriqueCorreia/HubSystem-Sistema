"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok } from "@/domain/shared/result";
import { slugify } from "@/domain/escala";
import { buildPlan, jobRequestSchema } from "@/domain/escala-coletor";
import { radarLive } from "./radar-queries";

const id = z.uuid();

export const setRadarStatus = defineAction(
  { schema: z.object({ id, status: z.enum(["novo", "acompanhando", "descartado"]) }), permission: "escala.manage" },
  async ({ id: itemId, status }) => {
    const supabase = await createClient();
    const { data, error } = await supabase.from("escala_radar_items").update({ status }).eq("id", itemId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return fail("not_found", "Oferta do radar não encontrada.");
    revalidatePath("/escala/radar");
    const msg = { novo: "Voltou para as novas.", acompanhando: "Você está acompanhando esta oferta.", descartado: "Oferta descartada." }[status];
    return ok(null, msg);
  },
);

/** Cria uma oferta do Escala a partir do radar, com a minerada já marcada como vencedora. */
export const radarToOffer = defineAction({ schema: z.object({ id }), permission: "escala.manage" }, async ({ id: itemId }) => {
  const supabase = await createClient();
  const { data: item } = await supabase.from("escala_radar_items").select("*").eq("id", itemId).maybeSingle();
  if (!item) return fail("not_found", "Oferta do radar não encontrada.");
  if (item.offer_id) return ok({ id: item.offer_id as string }, "Esta oferta já está no Escala.");

  const base = slugify(`${item.niche || "oferta"}-${item.advertiser}`).slice(0, 50).replace(/-+$/, "") || "oferta";
  let offerId: string | null = null;
  for (let attempt = 0; attempt < 4 && !offerId; attempt++) {
    const suffix = Math.random().toString(36).slice(2, 6);
    const { data, error } = await supabase
      .from("escala_offers")
      .insert({
        name: `${item.advertiser}`.slice(0, 100) + " (radar)",
        niche: item.niche ?? "",
        slug: `${base}-${suffix}`,
        winner_reason: [
          item.ads_count != null ? `${item.ads_count} anúncios no mesmo criativo` : null,
          item.active_since ? `ativo desde ${item.active_since}` : null,
          item.price_text ? `preço ${item.price_text}` : null,
          `pontuação ${item.score} no radar`,
        ]
          .filter(Boolean)
          .join(", "),
      })
      .select("id")
      .single();
    if (error?.code === "23505") continue;
    if (error) throw error;
    offerId = data.id as string;
  }
  if (!offerId) return fail("conflict", "Não consegui criar um endereço livre para a oferta. Tente de novo.");

  const { error: candError } = await supabase.from("escala_candidates").insert({
    offer_id: offerId,
    advertiser: item.advertiser,
    landing_url: item.landing_url,
    ads_count: item.ads_count,
    active_since: item.active_since,
    format: item.format ?? "",
    hook: item.hook ?? "",
    summary: item.summary ?? "",
    price_text: item.price_text ?? "",
    funnel: item.funnel ?? "",
    thumb_path: item.thumb_path ?? null,
    price_brl_cents: item.price_brl_cents ?? null,
    chosen: true,
  });
  if (candError) throw candError;
  const { error: linkError } = await supabase.from("escala_radar_items").update({ status: "virou_oferta", offer_id: offerId }).eq("id", itemId);
  if (linkError) throw linkError;
  revalidatePath("/escala");
  revalidatePath("/escala/radar");
  return ok({ id: offerId }, "Oferta criada a partir do radar.");
});

/** Botão "Buscar ofertas": coloca a busca na fila para o Claude (skill /escala) fazer. */
export const requestRadarSearch = defineAction({ schema: jobRequestSchema, permission: "escala.manage" }, async ({ countries, niches }, { user }) => {
  const supabase = await createClient();
  const plan = buildPlan(countries, niches);
  const { data, error } = await supabase
    .from("escala_radar_jobs")
    .insert({ organization_id: user.organizationId, plan, countries, niches, requested_by: user.id, message: "Esperando o Claude pegar a busca." })
    .select("id")
    .single();
  if (error?.code === "23505") return fail("conflict", "Já tem uma busca na fila ou rodando. Espere ela terminar ou cancele.");
  if (error) throw error;
  revalidatePath("/escala/radar");
  return ok({ id: data.id as string, steps: plan.length }, `Busca na fila: ${plan.length} ${plan.length === 1 ? "pesquisa" : "pesquisas"} na Biblioteca de Anúncios.`);
});

export const cancelRadarSearch = defineAction({ schema: z.object({ id }), permission: "escala.manage" }, async ({ id: jobId }) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("escala_radar_jobs")
    .update({ status: "cancelada", finished_at: new Date().toISOString() })
    .eq("id", jobId)
    .in("status", ["pendente", "rodando"])
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) return fail("not_found", "Esta busca já terminou.");
  revalidatePath("/escala/radar");
  return ok(null, "Busca cancelada.");
});

/** Andamento ao vivo do painel (consultado a cada poucos segundos enquanto há busca aberta). */
export const getRadarLive = defineAction({ schema: z.object({}), permission: "escala.read" }, async () => ok(await radarLive()));

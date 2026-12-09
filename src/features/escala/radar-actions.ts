"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok } from "@/domain/shared/result";
import { createAdminClient } from "@/lib/supabase/admin";
import { RADAR_COUNTRY_CODES } from "@/domain/escala-radar";
import { buildPlan, jobRequestSchema } from "@/domain/escala-coletor";
import { radarLive } from "./radar-queries";

const id = z.uuid();

export const setRadarStatus = defineAction(
  { schema: z.object({ id, status: z.enum(["novo", "acompanhando", "descartado"]) }), permission: "escala.manage" },
  async ({ id: itemId, status }) => {
    const supabase = await createClient();
    // Salvar marca o "dia 0" do acompanhamento; tirar das salvas zera.
    const patch = status === "acompanhando" ? { status, followed_at: new Date().toISOString() } : { status, followed_at: null };
    const { data, error } = await supabase.from("escala_radar_items").update(patch).eq("id", itemId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return fail("not_found", "Oferta não encontrada.");
    revalidatePath("/escala");
    const msg = {
      novo: "A oferta voltou para as encontradas.",
      acompanhando: "Oferta salva. O Claude conta os anúncios dela todo dia: veja em Salvas.",
      descartado: "Oferta descartada.",
    }[status];
    return ok(null, msg);
  },
);

const LIBRARY_ID = /facebook\.com\/ads\/library\/?\?(?:[^#]*&)?id=(\d{5,25})/;

/**
 * Salvar uma oferta pelo link (por exemplo, de um anúncio visto no Instagram):
 * entra direto nas salvas e o Claude completa anunciante, foto, site, preço e
 * contagem na próxima conferida.
 */
export const addRadarOffer = defineAction(
  {
    schema: z.object({
      link: z.string().trim().min(10, "Cole o link do anúncio na Biblioteca de Anúncios.").max(1000),
      pais: z.enum(RADAR_COUNTRY_CODES),
      nome: z.string().trim().max(160).default(""),
      nicho: z.string().trim().toLowerCase().max(80).default(""),
    }),
    permission: "escala.manage",
  },
  async ({ link, pais, nome, nicho }, { user }) => {
    const libraryId = link.match(LIBRARY_ID)?.[1];
    let pageUrl: string | null = null;
    let landing: string | null = null;
    if (!libraryId) {
      let url: URL;
      try {
        url = new URL(link);
      } catch {
        return fail("validation", "Use um link completo, começando com https://.", { link: ["Use um link completo, começando com https://."] });
      }
      if (/(^|\.)facebook\.com$|(^|\.)instagram\.com$/.test(url.hostname)) pageUrl = url.toString();
      else landing = url.toString();
    }
    const fingerprint = libraryId ? `${pais}:manual:anuncio-${libraryId}` : `${pais}:manual:${(landing ?? pageUrl ?? "").slice(0, 250)}`;
    const now = new Date().toISOString();
    // Inserir no radar é feito pelo servidor (a equipe não insere direto), já com a permissão conferida acima.
    const { data, error } = await createAdminClient()
      .from("escala_radar_items")
      .insert({
        organization_id: user.organizationId,
        fingerprint,
        advertiser: nome || "Oferta salva (o Claude completa)",
        country: pais,
        niche: nicho,
        library_url: libraryId ? `https://www.facebook.com/ads/library/?id=${libraryId}` : null,
        page_url: pageUrl,
        landing_url: landing,
        landing_domain: landing ? new URL(landing).hostname.replace(/^www\./, "") : null,
        status: "acompanhando",
        followed_at: now,
        source: "manual",
      })
      .select("id")
      .single();
    if (error?.code === "23505") return fail("conflict", "Esta oferta já está no Radar.");
    if (error) throw error;
    revalidatePath("/escala");
    return ok({ id: data.id as string }, "Oferta salva. O Claude completa os dados e começa a contar os anúncios na próxima conferida.");
  },
);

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
  revalidatePath("/escala");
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
  revalidatePath("/escala");
  return ok(null, "Busca cancelada.");
});

/** Andamento ao vivo do painel (consultado a cada poucos segundos enquanto há busca aberta). */
export const getRadarLive = defineAction({ schema: z.object({}), permission: "escala.read" }, async () => ok(await radarLive()));

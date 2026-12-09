import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { authenticateSkill, deliveryPageUrl, offerPageUrl } from "@/lib/escala";
import { candidateSchema, CHECKLIST, missingCheckoutMarkers, offerSchema } from "@/domain/escala";

// API da skill /escala: autenticação por chave, JSON com limite de tamanho.

export const MAX_JSON = 1_500_000;

export function apiError(status: number, error: string, extra?: Record<string, unknown>) {
  return Response.json({ error, ...extra }, { status });
}

export async function readJson(request: Request): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  const raw = await request.text();
  if (raw.length > MAX_JSON) return { ok: false, response: apiError(413, "payload_grande") };
  try {
    return { ok: true, data: raw ? JSON.parse(raw) : {} };
  } catch {
    return { ok: false, response: apiError(400, "json_invalido") };
  }
}

export async function requireSkill(request: Request): Promise<{ ok: true; orgId: string; keyId: string } | { ok: false; response: Response }> {
  const auth = await authenticateSkill(request);
  if (!auth) return { ok: false, response: apiError(401, "chave_invalida", { dica: "Gere uma chave em Escala → Conectar a skill e grave em ~/.claude/escala/config.json." }) };
  return { ok: true, orgId: auth.orgId, keyId: auth.keyId };
}

export function zodIssues(error: z.ZodError) {
  return error.issues.map((i) => ({ campo: i.path.join("."), erro: i.message }));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Oferta da organização da chave (ou null). */
export async function findOffer(orgId: string, id: string) {
  if (!UUID_RE.test(id)) return null;
  const { data } = await createAdminClient().from("escala_offers").select("*").eq("id", id).eq("organization_id", orgId).maybeSingle();
  return data as Record<string, unknown> | null;
}

export function offerView(o: Record<string, unknown>) {
  return {
    id: o.id,
    nome: o.name,
    nicho: o.niche,
    tipo: o.kind,
    etapa: o.stage,
    slug: o.slug,
    publicada: o.published,
    pagina_vendas: offerPageUrl(o.slug as string),
    pagina_entrega: deliveryPageUrl(o.delivery_token as string),
    tem_html_vendas: Boolean(o.sales_html),
    tem_html_entrega: Boolean(o.delivery_html),
    checkout_principal: o.checkout_main_url,
    checkout_popup: o.checkout_popup_url,
    faltando: missingCheckoutMarkers((o.sales_html as string | null) ?? null, { main: (o.checkout_main_url as string | null) ?? null, popup: (o.checkout_popup_url as string | null) ?? null }),
    atualizada_em: o.updated_at,
  };
}

/** Campos aceitos no PATCH: os da oferta (parciais) mais HTML, anúncio, checklist e publicação. */
export const offerPatchSchema = offerSchema.partial().extend({
  salesHtml: z.string().max(800_000).nullable().optional(),
  deliveryHtml: z.string().max(400_000).nullable().optional(),
  adText: z.string().trim().max(4000).optional(),
  published: z.boolean().optional(),
  checklist: z.partialRecord(z.enum(CHECKLIST.map((c) => c.key) as [string, ...string[]]), z.boolean()).optional(),
});

export const DB_FIELDS: Record<string, string> = {
  name: "name",
  niche: "niche",
  kind: "kind",
  stage: "stage",
  slug: "slug",
  productName: "product_name",
  mainPriceCents: "main_price_cents",
  upsellName: "upsell_name",
  upsellPriceCents: "upsell_price_cents",
  checkoutMainUrl: "checkout_main_url",
  checkoutPopupUrl: "checkout_popup_url",
  metaPixelId: "meta_pixel_id",
  gtmId: "gtm_id",
  winnerReason: "winner_reason",
  notes: "notes",
  salesHtml: "sales_html",
  deliveryHtml: "delivery_html",
  adText: "ad_text",
  published: "published",
};

export const candidatesBodySchema = z.object({ candidatas: z.array(candidateSchema).min(1).max(30), vencedora: z.number().int().min(0).optional() });

export const creativesBodySchema = z.object({
  criativos: z
    .array(
      z.object({
        tipo: z.enum(["video", "imagem"]),
        titulo: z.string().trim().min(1).max(160),
        gancho: z.string().trim().max(500).default(""),
        caminho: z.string().trim().max(300).nullable().default(null),
        duracao: z.number().int().min(0).max(3600).nullable().default(null),
      }),
    )
    .min(1)
    .max(20),
  substituir: z.boolean().default(false),
});

export const uploadsBodySchema = z.object({
  area: z.enum(["vendas", "entrega", "criativos", "produto"]),
  arquivos: z.array(z.object({ caminho: z.string().max(300), tamanho: z.number().int().min(0).max(50 * 1024 * 1024).optional(), tipo: z.string().max(120).optional() })).min(1).max(400),
});

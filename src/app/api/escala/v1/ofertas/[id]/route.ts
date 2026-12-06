import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, DB_FIELDS, findOffer, offerPatchSchema, offerView, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { formatChecklist, missingCheckoutMarkers } from "@/domain/escala";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const offer = await findOffer(auth.orgId, (await params).id);
  if (!offer) return apiError(404, "oferta_nao_encontrada");
  return Response.json({ oferta: { ...offerView(offer), texto_anuncio: offer.ad_text, checklist: formatChecklist(offer.checklist) } });
}

// Atualiza só os campos enviados.
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const offer = await findOffer(auth.orgId, (await params).id);
  if (!offer) return apiError(404, "oferta_nao_encontrada");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const raw = (body.data && typeof body.data === "object" ? body.data : {}) as Record<string, unknown>;
  const parsed = offerPatchSchema.safeParse(raw);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  const v = parsed.data as Record<string, unknown>;

  const update: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(DB_FIELDS)) if (key in raw) update[column] = v[key];
  if ("checklist" in raw) update.checklist = { ...formatChecklist(offer.checklist), ...(v.checklist as Record<string, boolean>) };

  const merged = { ...offer, ...update };
  if (merged.published) {
    if (!merged.sales_html) return apiError(422, "sem_pagina", { dica: "Envie o HTML da página de vendas antes de publicar." });
    const missing = missingCheckoutMarkers(merged.sales_html as string, { main: merged.checkout_main_url as string | null, popup: merged.checkout_popup_url as string | null });
    if (missing.length) return apiError(422, "faltam_links_checkout", { marcadores: missing });
  }
  if (!Object.keys(update).length) return Response.json({ oferta: offerView(offer) });
  const { data, error } = await createAdminClient().from("escala_offers").update(update).eq("id", offer.id as string).select("*").single();
  if (error?.code === "23505") return apiError(409, "slug_em_uso");
  if (error || !data) return apiError(500, "erro_banco");
  return Response.json({ oferta: offerView(data) });
}

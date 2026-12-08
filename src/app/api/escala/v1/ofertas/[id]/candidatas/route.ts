import { createAdminClient } from "@/lib/supabase/admin";
import { z } from "zod";
import { apiError, candidatesBodySchema, findOffer, readJson, requireSkill, zodIssues } from "@/lib/escala-api";

type Ctx = { params: Promise<{ id: string }> };

// Lista as ofertas mineradas (com id, para remover).
export async function GET(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const offer = await findOffer(auth.orgId, (await params).id);
  if (!offer) return apiError(404, "oferta_nao_encontrada");
  const { data, error } = await createAdminClient()
    .from("escala_candidates")
    .select("id, advertiser, landing_url, ads_count, active_since, price_text, chosen")
    .eq("offer_id", offer.id as string)
    .order("created_at");
  if (error) return apiError(500, "erro_banco");
  return Response.json({ candidatas: data ?? [] });
}

const deleteBodySchema = z.object({ ids: z.array(z.uuid()).min(1).max(100) });

// Remove ofertas mineradas pelo id (só as desta oferta).
export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const offer = await findOffer(auth.orgId, (await params).id);
  if (!offer) return apiError(404, "oferta_nao_encontrada");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = deleteBodySchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  const { data, error } = await createAdminClient()
    .from("escala_candidates")
    .delete()
    .eq("offer_id", offer.id as string)
    .in("id", parsed.data.ids)
    .select("id");
  if (error) return apiError(500, "erro_banco");
  return Response.json({ removidas: data?.length ?? 0 });
}

// Registra as ofertas mineradas na Biblioteca de Anúncios (e, se informado, a vencedora pelo índice).
export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const offer = await findOffer(auth.orgId, (await params).id);
  if (!offer) return apiError(404, "oferta_nao_encontrada");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = candidatesBodySchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  const { candidatas, vencedora } = parsed.data;
  const admin = createAdminClient();
  if (vencedora !== undefined) await admin.from("escala_candidates").update({ chosen: false }).eq("offer_id", offer.id as string);
  const rows = candidatas.map((c, i) => ({
    organization_id: auth.orgId,
    offer_id: offer.id,
    advertiser: c.advertiser,
    landing_url: c.landingUrl,
    ads_count: c.adsCount,
    active_since: c.activeSince,
    format: c.format,
    hook: c.hook,
    summary: c.summary,
    price_text: c.priceText,
    funnel: c.funnel,
    chosen: vencedora === i,
  }));
  const { data, error } = await admin.from("escala_candidates").insert(rows).select("id");
  if (error) return apiError(500, "erro_banco");
  return Response.json({ criadas: data?.length ?? 0 }, { status: 201 });
}

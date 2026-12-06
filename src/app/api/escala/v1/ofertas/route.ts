import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, offerView, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { offerSchema } from "@/domain/escala";

// GET: lista as ofertas da empresa. POST: cria uma oferta.
export async function GET(request: Request) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const { data, error } = await createAdminClient().from("escala_offers").select("*").eq("organization_id", auth.orgId).order("updated_at", { ascending: false }).limit(100);
  if (error) return apiError(500, "erro_banco");
  return Response.json({ ofertas: (data ?? []).map(offerView) });
}

export async function POST(request: Request) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = offerSchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  const v = parsed.data;
  const { data, error } = await createAdminClient()
    .from("escala_offers")
    .insert({
      organization_id: auth.orgId,
      name: v.name,
      niche: v.niche,
      kind: v.kind,
      stage: v.stage,
      slug: v.slug,
      product_name: v.productName,
      main_price_cents: v.mainPriceCents,
      upsell_name: v.upsellName,
      upsell_price_cents: v.upsellPriceCents,
      checkout_main_url: v.checkoutMainUrl,
      checkout_popup_url: v.checkoutPopupUrl,
      meta_pixel_id: v.metaPixelId,
      gtm_id: v.gtmId,
      winner_reason: v.winnerReason,
      notes: v.notes,
      created_by: null,
    })
    .select("*")
    .single();
  if (error?.code === "23505") return apiError(409, "slug_em_uso", { dica: "Escolha outro endereço (slug)." });
  if (error || !data) return apiError(500, "erro_banco");
  return Response.json({ oferta: offerView(data) }, { status: 201 });
}

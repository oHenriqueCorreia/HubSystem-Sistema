"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction, must } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";
import { hashToken, newToken } from "@/lib/escala";
import { fail, ok } from "@/domain/shared/result";
import {
  candidateSchema,
  CHECKLIST,
  contentTypeFor,
  creativeKindFor,
  formatChecklist,
  missingCheckoutMarkers,
  offerSchema,
  safeFilePath,
  storagePath,
} from "@/domain/escala";

const id = z.uuid();
const area = z.enum(["vendas", "entrega", "criativos", "produto"]);

function offerColumns(v: z.infer<typeof offerSchema>) {
  return {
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
  };
}

function refresh(offerId?: string) {
  revalidatePath("/escala");
  if (offerId) revalidatePath(`/escala/${offerId}`);
}

const SLUG_TAKEN = fail("conflict", "Este endereço já está em uso. Escolha outro.", { slug: ["Endereço em uso."] });

export const createOffer = defineAction({ schema: offerSchema, permission: "escala.manage" }, async (input) => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("escala_offers").insert(offerColumns(input)).select("id").single();
  if (error?.code === "23505") return SLUG_TAKEN;
  if (error) throw error;
  refresh();
  return ok({ id: data.id as string }, "Oferta criada.");
});

export const updateOffer = defineAction({ schema: offerSchema.extend({ id }), permission: "escala.manage" }, async ({ id: offerId, ...input }) => {
  const supabase = await createClient();
  const { data: current } = await supabase.from("escala_offers").select("published, sales_html").eq("id", offerId).maybeSingle();
  if (!current) return fail("not_found", "Oferta não encontrada.");
  if (current.published && missingCheckoutMarkers(current.sales_html, { main: input.checkoutMainUrl, popup: input.checkoutPopupUrl }).length) {
    return fail("business_rule", "A página está no ar: ela precisa dos dois links de checkout. Tire a página do ar antes de apagar um link.");
  }
  // A etapa anda pela trilha (setOfferStage): o formulário não a sobrescreve.
  const { stage: _stage, ...columns } = offerColumns(input);
  void _stage;
  const { error } = await supabase.from("escala_offers").update(columns).eq("id", offerId);
  if (error?.code === "23505") return SLUG_TAKEN;
  if (error) throw error;
  refresh(offerId);
  return ok(null, "Oferta salva.");
});

export const setOfferPublished = defineAction({ schema: z.object({ id, published: z.boolean() }), permission: "escala.manage" }, async ({ id: offerId, published }) => {
  const supabase = await createClient();
  const { data: o } = await supabase.from("escala_offers").select("sales_html, checkout_main_url, checkout_popup_url, stage").eq("id", offerId).maybeSingle();
  if (!o) return fail("not_found", "Oferta não encontrada.");
  if (published) {
    if (!o.sales_html) return fail("business_rule", "Envie a página de vendas antes de publicar.");
    const missing = missingCheckoutMarkers(o.sales_html, { main: o.checkout_main_url, popup: o.checkout_popup_url });
    if (missing.length) return fail("business_rule", "Faltam os links de checkout. Preencha o checkout principal e o do popup na aba Oferta.");
  }
  const stage = published && o.stage !== "pausada" ? "no_ar" : !published && o.stage === "no_ar" ? "pausada" : o.stage;
  must(await supabase.from("escala_offers").update({ published, stage }).eq("id", offerId));
  refresh(offerId);
  return ok(null, published ? "Página publicada." : "Página tirada do ar.");
});

export const setOfferStage = defineAction(
  { schema: z.object({ id, stage: z.enum(["mineracao", "produto", "paginas", "criativos", "no_ar", "pausada"]) }), permission: "escala.manage" },
  async ({ id: offerId, stage }) => {
    const supabase = await createClient();
    must(await supabase.from("escala_offers").update({ stage }).eq("id", offerId));
    refresh(offerId);
    return ok(null, "Etapa atualizada.");
  },
);

export const deleteOffer = defineAction({ schema: z.object({ id }), permission: "escala.manage" }, async ({ id: offerId }, { user }) => {
  const supabase = await createClient();
  const { data: files } = await supabase.from("escala_files").select("area, path").eq("offer_id", offerId);
  const paths = (files ?? []).map((f) => storagePath(user.organizationId, offerId, f.area, f.path));
  for (let i = 0; i < paths.length; i += 100) await supabase.storage.from("escala").remove(paths.slice(i, i + 100));
  const res = must(await supabase.from("escala_offers").delete().eq("id", offerId).select("id")) as { id: string }[];
  if (!res.length) return fail("not_found", "Oferta não encontrada.");
  revalidatePath("/escala");
  return ok(null, "Oferta excluída.");
});

export const saveAdText = defineAction({ schema: z.object({ id, adText: z.string().trim().max(4000) }), permission: "escala.manage" }, async ({ id: offerId, adText }) => {
  const supabase = await createClient();
  must(await supabase.from("escala_offers").update({ ad_text: adText }).eq("id", offerId));
  refresh(offerId);
  return ok(null, "Texto do anúncio salvo.");
});

export const setChecklistItem = defineAction(
  { schema: z.object({ id, key: z.enum(CHECKLIST.map((c) => c.key) as [string, ...string[]]), done: z.boolean() }), permission: "escala.manage" },
  async ({ id: offerId, key, done }) => {
    const supabase = await createClient();
    const { data } = await supabase.from("escala_offers").select("checklist").eq("id", offerId).maybeSingle();
    if (!data) return fail("not_found", "Oferta não encontrada.");
    must(await supabase.from("escala_offers").update({ checklist: { ...formatChecklist(data.checklist), [key]: done } }).eq("id", offerId));
    refresh(offerId);
    return ok(null);
  },
);

// --- Mineração --------------------------------------------------------------------

export const addCandidate = defineAction({ schema: candidateSchema.extend({ offerId: id }), permission: "escala.manage" }, async ({ offerId, ...c }) => {
  const supabase = await createClient();
  must(
    await supabase.from("escala_candidates").insert({
      offer_id: offerId,
      advertiser: c.advertiser,
      landing_url: c.landingUrl,
      ads_count: c.adsCount,
      active_since: c.activeSince,
      format: c.format,
      hook: c.hook,
      summary: c.summary,
      price_text: c.priceText,
      funnel: c.funnel,
    }),
  );
  refresh(offerId);
  return ok(null, "Oferta minerada adicionada.");
});

export const chooseCandidate = defineAction({ schema: z.object({ id, offerId: id }), permission: "escala.manage" }, async ({ id: candId, offerId }) => {
  const supabase = await createClient();
  must(await supabase.from("escala_candidates").update({ chosen: false }).eq("offer_id", offerId).neq("id", candId));
  must(await supabase.from("escala_candidates").update({ chosen: true }).eq("id", candId).eq("offer_id", offerId));
  refresh(offerId);
  return ok(null, "Oferta vencedora marcada.");
});

export const deleteCandidate = defineAction({ schema: z.object({ id, offerId: id }), permission: "escala.manage" }, async ({ id: candId, offerId }) => {
  const supabase = await createClient();
  must(await supabase.from("escala_candidates").delete().eq("id", candId).eq("offer_id", offerId));
  refresh(offerId);
  return ok(null, "Removida.");
});

// --- Páginas e arquivos -------------------------------------------------------------

export const savePageHtml = defineAction(
  { schema: z.object({ offerId: id, area: z.enum(["vendas", "entrega"]), html: z.string().max(800_000).nullable() }), permission: "escala.manage" },
  async ({ offerId, area: pageArea, html }) => {
    if (pageArea === "entrega" && html && html.length > 400_000) return fail("validation", "A página de entrega passa de 400 mil caracteres.");
    if (html !== null && !/<html[\s>]/i.test(html)) return fail("validation", "O index.html não parece uma página completa (falta a tag <html>).");
    const supabase = await createClient();
    const { data: o } = await supabase.from("escala_offers").select("published, checkout_main_url, checkout_popup_url").eq("id", offerId).maybeSingle();
    if (!o) return fail("not_found", "Oferta não encontrada.");
    if (pageArea === "vendas" && o.published && (!html || missingCheckoutMarkers(html, { main: o.checkout_main_url, popup: o.checkout_popup_url }).length)) {
      return fail("business_rule", "A página está no ar e esta versão ficaria sem link de checkout. Preencha os links ou tire a página do ar antes.");
    }
    must(await supabase.from("escala_offers").update(pageArea === "vendas" ? { sales_html: html } : { delivery_html: html }).eq("id", offerId));
    refresh(offerId);
    return ok(null, html ? "Página enviada." : "Página removida.");
  },
);

/** Registra arquivos que o navegador já enviou ao armazenamento (RLS confere a pasta da empresa). */
export const registerFiles = defineAction(
  {
    schema: z.object({ offerId: id, area, files: z.array(z.object({ path: z.string().max(300), size: z.number().int().min(0) })).min(1).max(400) }),
    permission: "escala.manage",
  },
  async ({ offerId, area: fileArea, files }) => {
    const rows = [];
    for (const f of files) {
      const path = safeFilePath(f.path);
      if (!path) return fail("validation", `Nome de arquivo inválido: ${f.path}`);
      rows.push({ offer_id: offerId, area: fileArea, path, size_bytes: f.size, content_type: contentTypeFor(path) });
    }
    const supabase = await createClient();
    must(await supabase.from("escala_files").upsert(rows, { onConflict: "offer_id,area,path" }));
    if (fileArea === "criativos") {
      const { data: existing } = await supabase.from("escala_creatives").select("file_path, position").eq("offer_id", offerId);
      const known = new Set((existing ?? []).map((c) => c.file_path));
      let position = (existing ?? []).reduce((m, c) => Math.max(m, c.position + 1), 0);
      const creatives = rows
        .filter((r) => !known.has(r.path) && creativeKindFor(r.path))
        .map((r) => ({ offer_id: offerId, kind: creativeKindFor(r.path)!, title: r.path.split("/").pop()!.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), file_path: r.path, position: position++ }));
      if (creatives.length) must(await supabase.from("escala_creatives").insert(creatives));
    }
    refresh(offerId);
    return ok(null, files.length === 1 ? "Arquivo enviado." : `${files.length} arquivos enviados.`);
  },
);

export const deleteFiles = defineAction(
  { schema: z.object({ offerId: id, area, ids: z.array(id).max(500).optional() }), permission: "escala.manage" },
  async ({ offerId, area: fileArea, ids }, { user }) => {
    const supabase = await createClient();
    let q = supabase.from("escala_files").select("id, path").eq("offer_id", offerId).eq("area", fileArea);
    if (ids) q = q.in("id", ids);
    const { data: files } = await q;
    if (!files?.length) return ok(null);
    const paths = files.map((f) => storagePath(user.organizationId, offerId, fileArea, f.path));
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage.from("escala").remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
    must(await supabase.from("escala_files").delete().in("id", files.map((f) => f.id)));
    if (fileArea === "criativos") must(await supabase.from("escala_creatives").delete().eq("offer_id", offerId).in("file_path", files.map((f) => f.path)));
    refresh(offerId);
    return ok(null, files.length === 1 ? "Arquivo excluído." : `${files.length} arquivos excluídos.`);
  },
);

export const updateCreative = defineAction(
  { schema: z.object({ id, offerId: id, title: z.string().trim().min(1, "Dê um nome.").max(160), hook: z.string().trim().max(500) }), permission: "escala.manage" },
  async ({ id: creativeId, offerId, title, hook }) => {
    const supabase = await createClient();
    must(await supabase.from("escala_creatives").update({ title, hook }).eq("id", creativeId).eq("offer_id", offerId));
    refresh(offerId);
    return ok(null, "Criativo salvo.");
  },
);

// --- Chave da skill ------------------------------------------------------------------

export const createSkillKey = defineAction({ schema: z.object({}), permission: "escala.manage" }, async () => {
  const token = newToken();
  const supabase = await createClient();
  must(await supabase.from("escala_keys").insert({ token_hash: hashToken(token), hint: `${token.slice(0, 8)}…${token.slice(-4)}` }));
  revalidatePath("/escala");
  return ok({ token }, "Chave criada. Copie agora: ela não aparece de novo.");
});

export const revokeSkillKey = defineAction({ schema: z.object({ id }), permission: "escala.manage" }, async ({ id: keyId }) => {
  const supabase = await createClient();
  must(await supabase.from("escala_keys").update({ revoked_at: new Date().toISOString() }).eq("id", keyId));
  revalidatePath("/escala");
  return ok(null, "Chave desativada.");
});

import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import {
  contentTypeFor,
  PUBLIC_PAGE_HEADERS,
  publicFileUrl,
  renderOfferPage,
  safeFilePath,
  storagePath,
  type FileArea,
} from "@/domain/escala";

type OfferRow = {
  id: string;
  organization_id: string;
  slug: string;
  delivery_token: string;
  published: boolean;
  sales_html: string | null;
  delivery_html: string | null;
  checkout_main_url: string | null;
  checkout_popup_url: string | null;
  meta_pixel_id: string | null;
  gtm_id: string | null;
};

const OFFER_COLUMNS = "id, organization_id, slug, delivery_token, published, sales_html, delivery_html, checkout_main_url, checkout_popup_url, meta_pixel_id, gtm_id";

export function siteUrl(): string {
  return publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
}

export function offerPageUrl(slug: string): string {
  return `${siteUrl()}/oferta/${slug}`;
}

export function deliveryPageUrl(token: string): string {
  return `${siteUrl()}/entrega/${token}`;
}

export function areaBaseUrl(orgId: string, offerId: string, area: FileArea): string {
  return publicFileUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, `${orgId}/${offerId}/${area}`) + "/";
}

function notFound(): Response {
  return new Response("<!DOCTYPE html><meta charset=utf-8><title>Página não encontrada</title><p style=\"font:16px system-ui;margin:3rem;text-align:center\">Página não encontrada.</p>", {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

/**
 * Página pública de uma oferta. Vendas publicada: qualquer pessoa vê; fora do ar,
 * só quem tem acesso ao Escala na empresa dona (prévia, sem cache). Entrega: quem
 * tem o endereço secreto.
 */
export async function servePublicPage(area: "vendas" | "entrega", key: string): Promise<Response> {
  const column = area === "vendas" ? "slug" : "delivery_token";
  const valid = area === "vendas" ? /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(key) : /^[a-z0-9-]{12,64}$/.test(key);
  if (!valid) return notFound();

  const admin = createAdminClient();
  let { data: offer } = await admin.from("escala_offers").select(OFFER_COLUMNS).eq(column, key).maybeSingle<OfferRow>();
  let preview = false;
  // A entrega vale pelo endereço secreto, mesmo com a venda pausada (quem comprou continua baixando).
  if (offer && area === "vendas" && !offer.published) {
    // RLS decide: só devolve a linha para quem é da empresa e tem escala.read.
    const supabase = await createClient();
    const { data: mine } = await supabase.from("escala_offers").select("id").eq("id", offer.id).maybeSingle();
    if (!mine) offer = null;
    preview = true;
  }
  const html = area === "vendas" ? offer?.sales_html : offer?.delivery_html;
  if (!offer || !html) return notFound();

  const { data: files } = await admin.from("escala_files").select("path").eq("offer_id", offer.id).eq("area", area);
  const supabaseUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  const body = renderOfferPage(html, {
    files: (files ?? []).map((f: { path: string }) => ({ path: f.path, url: publicFileUrl(supabaseUrl, storagePath(offer.organization_id, offer.id, area, f.path)) })),
    checkoutMainUrl: offer.checkout_main_url,
    checkoutPopupUrl: offer.checkout_popup_url,
    pageUrl: area === "vendas" ? offerPageUrl(offer.slug) : deliveryPageUrl(offer.delivery_token),
    filesBaseUrl: areaBaseUrl(offer.organization_id, offer.id, area),
    // A entrega é para quem já comprou: sem pixel, para não contar visita como venda nova.
    metaPixelId: area === "vendas" ? offer.meta_pixel_id : null,
    gtmId: area === "vendas" ? offer.gtm_id : null,
  });
  const headers: Record<string, string> = { ...PUBLIC_PAGE_HEADERS };
  if (preview || area === "entrega") headers["Cache-Control"] = "private, no-store";
  return new Response(body, { status: 200, headers });
}

// --- Chaves da skill ----------------------------------------------------------

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newToken(): string {
  return `esk_${randomBytes(24).toString("base64url")}`;
}

/** Confere o "Authorization: Bearer esk_…" e devolve a organização dona da chave. */
export async function authenticateSkill(request: Request): Promise<{ orgId: string; keyId: string } | null> {
  const auth = request.headers.get("authorization") ?? "";
  const m = auth.match(/^Bearer\s+(esk_[A-Za-z0-9_-]{20,80})$/);
  if (!m) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("escala_keys").select("id, organization_id, revoked_at").eq("token_hash", hashToken(m[1])).maybeSingle();
  if (!data || data.revoked_at) return null;
  await admin.from("escala_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return { orgId: data.organization_id as string, keyId: data.id as string };
}

// --- Envio de arquivos ---------------------------------------------------------

export type UploadRequest = { path: string; size?: number; contentType?: string };

/**
 * Registra os arquivos e devolve links assinados de envio (PUT direto no
 * armazenamento, sem passar pelo limite de 4,5 MB das funções).
 */
export async function prepareUploads(orgId: string, offerId: string, area: FileArea, files: UploadRequest[]) {
  const admin = createAdminClient();
  const results: { path: string; uploadUrl: string; publicUrl: string; contentType: string }[] = [];
  const rejected: string[] = [];
  for (const f of files) {
    const path = safeFilePath(f.path);
    if (!path) {
      rejected.push(f.path);
      continue;
    }
    const contentType = f.contentType || contentTypeFor(path);
    const objectPath = storagePath(orgId, offerId, area, path);
    const { data, error } = await admin.storage.from("escala").createSignedUploadUrl(objectPath, { upsert: true });
    if (error || !data) {
      rejected.push(f.path);
      continue;
    }
    const { error: rowError } = await admin
      .from("escala_files")
      .upsert({ organization_id: orgId, offer_id: offerId, area, path, size_bytes: Math.max(0, Math.round(f.size ?? 0)), content_type: contentType }, { onConflict: "offer_id,area,path" });
    if (rowError) {
      rejected.push(f.path);
      continue;
    }
    results.push({ path, uploadUrl: data.signedUrl, publicUrl: publicFileUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, objectPath), contentType });
  }
  return { results, rejected };
}

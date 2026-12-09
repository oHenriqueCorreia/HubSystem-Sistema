import "server-only";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { areaBaseUrl, deliveryPageUrl, offerPageUrl } from "@/lib/escala";
import { missingCheckoutMarkers, publicFileUrl, storagePath, type FileArea, type OfferKind, type OfferStage } from "@/domain/escala";

export type OfferListItem = {
  id: string;
  name: string;
  niche: string;
  kind: OfferKind;
  stage: OfferStage;
  slug: string;
  published: boolean;
  main_price_cents: number | null;
  upsell_price_cents: number | null;
  updated_at: string;
  pageUrl: string;
  creatives: number;
  candidates: number;
  hasSalesPage: boolean;
  /** A minerada vencedora (ou a primeira): de onde vêm a foto, o site e o preço que está rodando. */
  winner: { advertiser: string; landing_url: string | null; landing_domain: string | null; price_text: string; thumb_url: string | null } | null;
};

export type Offer = {
  id: string;
  organization_id: string;
  name: string;
  niche: string;
  kind: OfferKind;
  stage: OfferStage;
  slug: string;
  delivery_token: string;
  product_name: string;
  main_price_cents: number | null;
  upsell_name: string;
  upsell_price_cents: number | null;
  checkout_main_url: string | null;
  checkout_popup_url: string | null;
  meta_pixel_id: string | null;
  gtm_id: string | null;
  published: boolean;
  ad_text: string;
  winner_reason: string;
  notes: string;
  checklist: Record<string, unknown>;
  updated_at: string;
  hasSalesHtml: boolean;
  hasDeliveryHtml: boolean;
  missingMarkers: string[];
  pageUrl: string;
  deliveryUrl: string;
};

export type Candidate = {
  id: string;
  advertiser: string;
  landing_url: string | null;
  ads_count: number | null;
  active_since: string | null;
  format: string;
  hook: string;
  summary: string;
  price_text: string;
  funnel: string;
  chosen: boolean;
  thumb_url: string | null;
};

export type OfferFile = { id: string; area: FileArea; path: string; size_bytes: number; content_type: string; url: string };

export type Creative = {
  id: string;
  kind: "video" | "imagem";
  title: string;
  hook: string;
  file_path: string | null;
  duration_seconds: number | null;
  position: number;
  url: string | null;
};

export type SkillKey = { id: string; hint: string; created_at: string; last_used_at: string | null };

type MinedRow = { advertiser: string; landing_url: string | null; price_text: string; thumb_path: string | null; chosen: boolean; created_at: string };

export function thumbPublicUrl(path: string | null): string | null {
  return path ? publicFileUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, path) : null;
}

function domainOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www./, "");
  } catch {
    return null;
  }
}

function pickWinner(rows: MinedRow[] | null): OfferListItem["winner"] {
  const list = [...(rows ?? [])].sort((a, b) => Number(b.chosen) - Number(a.chosen) || Number(Boolean(b.thumb_path)) - Number(Boolean(a.thumb_path)) || a.created_at.localeCompare(b.created_at));
  const w = list[0];
  if (!w) return null;
  return { advertiser: w.advertiser, landing_url: w.landing_url, landing_domain: domainOf(w.landing_url), price_text: w.price_text, thumb_url: thumbPublicUrl(w.thumb_path ?? list.find((r) => r.thumb_path)?.thumb_path ?? null) };
}

export async function listOffers(): Promise<OfferListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("escala_offers")
    .select("id, name, niche, kind, stage, slug, published, main_price_cents, upsell_price_cents, updated_at, sales_html, escala_creatives(count), escala_candidates(count), mined:escala_candidates(advertiser, landing_url, price_text, thumb_path, chosen, created_at)")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((o) => {
    const count = (v: unknown) => (Array.isArray(v) ? Number((v[0] as { count?: number })?.count ?? 0) : 0);
    return {
      id: o.id,
      name: o.name,
      niche: o.niche,
      kind: o.kind,
      stage: o.stage,
      slug: o.slug,
      published: o.published,
      main_price_cents: o.main_price_cents,
      upsell_price_cents: o.upsell_price_cents,
      updated_at: o.updated_at,
      pageUrl: offerPageUrl(o.slug),
      creatives: count(o.escala_creatives),
      candidates: count(o.escala_candidates),
      hasSalesPage: Boolean(o.sales_html),
      winner: pickWinner(o.mined as MinedRow[] | null),
    };
  });
}

export async function getOffer(id: string): Promise<{ offer: Offer; candidates: Candidate[]; files: OfferFile[]; creatives: Creative[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data: o, error } = await supabase.from("escala_offers").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!o) return null;
  const [cands, files, creatives] = await Promise.all([
    supabase.from("escala_candidates").select("id, advertiser, landing_url, ads_count, active_since, format, hook, summary, price_text, funnel, chosen, thumb_path").eq("offer_id", id).order("created_at"),
    supabase.from("escala_files").select("id, area, path, size_bytes, content_type").eq("offer_id", id).order("area").order("path"),
    supabase.from("escala_creatives").select("id, kind, title, hook, file_path, duration_seconds, position").eq("offer_id", id).order("position"),
  ]);
  for (const r of [cands, files, creatives]) if (r.error) throw r.error;
  const url = (area: FileArea, path: string) => publicFileUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, storagePath(o.organization_id, o.id, area, path));
  const { sales_html, delivery_html, ...rest } = o;
  return {
    offer: {
      ...rest,
      checklist: (o.checklist as Record<string, unknown>) ?? {},
      hasSalesHtml: Boolean(sales_html),
      hasDeliveryHtml: Boolean(delivery_html),
      missingMarkers: missingCheckoutMarkers(sales_html, { main: o.checkout_main_url, popup: o.checkout_popup_url }),
      pageUrl: offerPageUrl(o.slug),
      deliveryUrl: deliveryPageUrl(o.delivery_token),
    } as Offer,
    candidates: ((cands.data ?? []) as (Omit<Candidate, "thumb_url"> & { thumb_path: string | null })[]).map(({ thumb_path, ...c }) => ({ ...c, thumb_url: thumbPublicUrl(thumb_path) })),
    files: ((files.data ?? []) as Omit<OfferFile, "url">[]).map((f) => ({ ...f, size_bytes: Number(f.size_bytes), url: url(f.area, f.path) })),
    creatives: ((creatives.data ?? []) as Omit<Creative, "url">[]).map((c) => ({ ...c, url: c.file_path ? url("criativos", c.file_path) : null })),
  };
}

export async function listSkillKeys(): Promise<SkillKey[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("escala_keys").select("id, hint, created_at, last_used_at").is("revoked_at", null).order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export { areaBaseUrl };

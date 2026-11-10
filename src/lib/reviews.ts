import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";

const TTL_MS = 60_000;
const cache = new Map<string, { url: string | null; at: number }>();

/** Endereço público da página de avaliação. */
export function reviewPageUrl(slug: string) {
  return `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/avaliar/${slug}`;
}

/**
 * Link da página de avaliação da organização, para a variável {link_avaliacao}
 * nos envios automáticos. Sem página ligada, null (o envio é bloqueado).
 */
export async function reviewLinkFor(organizationId: string): Promise<string | null> {
  const hit = cache.get(organizationId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.url;
  const { data } = await createAdminClient().from("review_pages").select("slug, enabled").eq("organization_id", organizationId).maybeSingle();
  const url = data?.enabled ? reviewPageUrl(data.slug as string) : null;
  cache.set(organizationId, { url, at: Date.now() });
  return url;
}

// Regras puras da página de avaliação (sem banco): usadas no servidor e testadas isoladamente.
import { z } from "zod";

export const SLUG_RE = /^[a-z0-9]([a-z0-9-]{1,48})[a-z0-9]$/;

/** "Climatiza Ar-Condicionado LTDA" → "climatiza-ar-condicionado-ltda". */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
}

/** Place ID do Google Maps (ChIJ…) → link que abre direto a caixa de avaliação. */
export function googleReviewUrlFromPlaceId(placeId: string): string | null {
  const id = placeId.trim();
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(id)) return null;
  return `https://search.google.com/local/writereview?placeid=${id}`;
}

/**
 * Aceita o link pronto (g.page/r/…, search.google.com/local/writereview…, maps…)
 * ou só o Place ID. Devolve o link https normalizado, ou null se não reconhecer.
 */
export function normalizeGoogleReviewInput(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  if (/^https:\/\//i.test(v)) {
    try {
      const url = new URL(v);
      const host = url.hostname.toLowerCase();
      const google = host === "g.page" || host.endsWith(".google.com") || host === "google.com" || host === "maps.app.goo.gl" || host === "goo.gl";
      return google && v.length <= 500 ? url.toString() : null;
    } catch {
      return null;
    }
  }
  return googleReviewUrlFromPlaceId(v);
}

export const reviewSettingsSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(SLUG_RE, "Use de 3 a 50 letras minúsculas, números ou hífens, sem hífen no começo ou no fim."),
  businessName: z.string().trim().min(2, "Informe o nome que o cliente reconhece.").max(120),
  google: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || normalizeGoogleReviewInput(v) !== null, "Cole o link de avaliação do Google ou o Place ID (começa com ChIJ)."),
  intro: z.string().trim().max(300).default(""),
  enabled: z.boolean().default(true),
});

/** Nota baixa: além do Google, oferece falar direto com a empresa. */
export const LOW_RATING_MAX = 3;

/** Troca {link_avaliacao} nas mensagens. Sem página configurada, o envio deve ser bloqueado. */
export const REVIEW_LINK_TAG = /\{link_avaliacao\}/gi;
export const usesReviewLink = (body: string) => /\{link_avaliacao\}/i.test(body);

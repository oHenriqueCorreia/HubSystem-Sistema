// Radar do Escala: ofertas escaladas que a skill /escala encontra sozinha, todo dia,
// na Biblioteca de Anúncios (Brasil e América Latina, foco em low ticket com site).
// Regras puras: validação do que a skill envia, identificação da oferta entre
// rodadas e a pontuação de escala.
import { z } from "zod";

/** Países do radar. O Brasil vem primeiro; o resto da América Latina depois. */
export const RADAR_COUNTRIES = {
  BR: "Brasil",
  MX: "México",
  AR: "Argentina",
  CO: "Colômbia",
  CL: "Chile",
  PE: "Peru",
  EC: "Equador",
  UY: "Uruguai",
  PY: "Paraguai",
  BO: "Bolívia",
  CR: "Costa Rica",
  GT: "Guatemala",
  DO: "República Dominicana",
  PA: "Panamá",
  US: "Estados Unidos (latino)",
} as const;
export type RadarCountry = keyof typeof RADAR_COUNTRIES;
export const RADAR_COUNTRY_CODES = Object.keys(RADAR_COUNTRIES) as [RadarCountry, ...RadarCountry[]];

/** Low ticket: até R$ 50 (preço convertido para reais quando a oferta é em outra moeda). */
export const LOW_TICKET_MAX_BRL_CENTS = 5000;

export const RADAR_STATUS = {
  novo: "Nova",
  acompanhando: "Acompanhando",
  descartado: "Descartada",
  virou_oferta: "Virou oferta",
} as const;
export type RadarStatus = keyof typeof RADAR_STATUS;

export const RADAR_PERIODS = { hoje: "Hoje", semana: "7 dias", mes: "30 dias" } as const;
export type RadarPeriod = keyof typeof RADAR_PERIODS;

const optionalUrl = (re: RegExp) =>
  z
    .string()
    .trim()
    .max(1000)
    .refine((v) => v === "" || re.test(v), "Use um link completo.")
    .transform((v) => v || null)
    .prefault("");

const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.")
  .transform((v) => v || null)
  .prefault("");

const optionalCount = z.number().int().min(0).max(100_000).nullable().default(null);

/** Uma oferta vista pela skill numa rodada (campos em português, como o resto da API). */
export const radarItemSchema = z.object({
  anunciante: z.string().trim().min(1).max(160),
  pais: z.string().trim().toUpperCase().pipe(z.enum(RADAR_COUNTRY_CODES)),
  nicho: z.string().trim().toLowerCase().max(80).default(""),
  landing: optionalUrl(/^https?:\/\/\S+$/),
  biblioteca: optionalUrl(/^https:\/\/(www\.)?facebook\.com\/ads\/library\/\S*$/),
  pagina: optionalUrl(/^https:\/\/\S+$/),
  anuncios_criativo: optionalCount,
  anuncios_pagina: optionalCount,
  ativo_desde: optionalDate,
  preco_texto: z.string().trim().max(200).default(""),
  moeda: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z]{3}$/.test(v), "Moeda inválida.")
    .default(""),
  preco_brl: z.number().min(0).max(1_000_000).nullable().default(null),
  formato: z.string().trim().max(200).default(""),
  gancho: z.string().trim().max(500).default(""),
  resumo: z.string().trim().max(2000).default(""),
  funil: z.string().trim().max(500).default(""),
});
export type RadarItemInput = z.infer<typeof radarItemSchema>;

export const radarRunSchema = z.object({
  paises: z.array(z.enum(RADAR_COUNTRY_CODES)).max(20).default([]),
  termos: z.array(z.string().trim().min(1).max(80)).max(80).default([]),
  observacoes: z.string().trim().max(2000).default(""),
  itens: z.array(radarItemSchema).max(150),
});
export type RadarRunInput = z.infer<typeof radarRunSchema>;

/** Domínio da landing page, sem "www." (null quando não há link válido). */
export function landingDomain(url: string | null): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return host || null;
  } catch {
    return null;
  }
}

// Hosts que não identificam uma oferta (encurtadores, redes sociais, WhatsApp, links da própria Meta).
const GENERIC_HOSTS = /(^|\.)(facebook\.com|fb\.me|instagram\.com|wa\.me|whatsapp\.com|api\.whatsapp\.com|linktr\.ee|bit\.ly|l\.facebook\.com|youtube\.com|youtu\.be|tiktok\.com|t\.me)$/;

/**
 * Identidade da oferta entre rodadas: o site (domínio + primeiro trecho do caminho,
 * pois páginas de plataformas como Hotmart e Kiwify dividem o domínio) no país;
 * sem site próprio, o anunciante no país.
 */
export function radarFingerprint(item: Pick<RadarItemInput, "anunciante" | "pais" | "landing">): string {
  const domain = landingDomain(item.landing);
  if (domain && !GENERIC_HOSTS.test(domain)) {
    let first = "";
    try {
      first = new URL(item.landing as string).pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? "";
    } catch {
      first = "";
    }
    return `${item.pais}:site:${domain}${first ? `/${first.slice(0, 60)}` : ""}`.slice(0, 300);
  }
  const name = item.anunciante
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${item.pais}:anunciante:${name || "sem-nome"}`.slice(0, 300);
}

/** A oferta tem site próprio (não é só perfil, WhatsApp ou link de rede social). */
export function hasOwnSite(landing: string | null): boolean {
  const domain = landingDomain(landing);
  return Boolean(domain && !GENERIC_HOSTS.test(domain));
}

export function isLowTicket(priceBrlCents: number | null): boolean {
  return priceBrlCents != null && priceBrlCents > 0 && priceBrlCents <= LOW_TICKET_MAX_BRL_CENTS;
}

function daysSince(date: string | null, today: Date): number {
  if (!date) return 0;
  const start = new Date(`${date}T12:00:00Z`).getTime();
  return Math.max(0, Math.floor((today.getTime() - start) / 86_400_000));
}

/**
 * Pontuação de escala (0 a 100):
 *   anúncios no mesmo criativo (até 45) · tempo rodando, 7 dias ou mais pesa (até 20) ·
 *   crescimento desde a rodada anterior (até 15) · anúncios ativos da página (até 10) ·
 *   low ticket (5) · site próprio (5).
 */
export function radarScore(
  item: { ads_count: number | null; page_ads: number | null; active_since: string | null; prev_ads_count: number | null; price_brl_cents: number | null; landing_url: string | null },
  today: Date = new Date(),
): number {
  const ads = Math.max(0, item.ads_count ?? 0);
  const adsPart = Math.min(45, Math.round(Math.log10(ads + 1) * 22.5));
  const days = daysSince(item.active_since, today);
  const daysPart = days >= 7 ? Math.min(20, 8 + Math.round(days / 3)) : Math.round(days);
  let growthPart = 0;
  if (item.prev_ads_count != null && ads > item.prev_ads_count) {
    const growth = (ads - item.prev_ads_count) / Math.max(1, item.prev_ads_count);
    growthPart = Math.min(15, Math.round(growth * 15) + 3);
  }
  const pagePart = Math.min(10, Math.round(Math.log10(Math.max(0, item.page_ads ?? 0) + 1) * 5));
  const ticketPart = isLowTicket(item.price_brl_cents) ? 5 : 0;
  const sitePart = hasOwnSite(item.landing_url) ? 5 : 0;
  return Math.min(100, adsPart + daysPart + growthPart + pagePart + ticketPart + sitePart);
}

/** Variação de anúncios desde a rodada anterior, para a tela ("+12", "−3", "nova"). */
export function adsTrend(current: number | null, previous: number | null): { kind: "nova" | "subiu" | "caiu" | "igual"; delta: number } {
  if (previous == null) return { kind: "nova", delta: 0 };
  const delta = (current ?? 0) - previous;
  return { kind: delta > 0 ? "subiu" : delta < 0 ? "caiu" : "igual", delta };
}

/** Pontuação a partir da qual a oferta nova vira aviso no sino. */
export const RADAR_ALERT_SCORE = 60;

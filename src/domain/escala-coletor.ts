// Pedidos de busca do Radar: o botão "Buscar ofertas" vira um plano de passos
// (país + termo + nicho) que o agente (a skill /escala do Claude) executa um por
// um na Biblioteca de Anúncios. Regras puras: catálogo de nichos e termos, montagem do plano,
// rodízio de países da rodada agendada e o que a API do coletor aceita.
import { z } from "zod";
import { RADAR_COUNTRY_CODES, radarItemSchema, type RadarCountry } from "./escala-radar";

/** Nichos do radar, com os termos de low ticket em português (Brasil) e em espanhol (América Latina). */
export const RADAR_NICHES = {
  receitas: { label: "Receitas e culinária", pt: ["receitas por apenas R$", "receitas ebook", "receitas pdf acesso imediato"], es: ["recetas pdf", "recetario por solo", "recetas ebook"] },
  emagrecimento: { label: "Emagrecimento", pt: ["emagrecer guia R$", "dieta pdf", "cardápio emagrecer por apenas"], es: ["bajar de peso guía", "dieta pdf", "plan de comidas por solo"] },
  "renda extra": { label: "Renda extra", pt: ["renda extra por apenas R$", "vender e lucrar apostila", "renda extra R$ 19,90"], es: ["ingresos extra guía", "emprender desde casa pdf", "ganar dinero por solo"] },
  relacionamento: { label: "Relacionamento", pt: ["reconquistar guia", "relacionamento ebook", "casamento pdf"], es: ["reconquistar guía", "relación de pareja ebook", "pareja pdf"] },
  "maternidade e bebê": { label: "Maternidade e bebê", pt: ["bebê ebook R$", "receitas para bebê", "maternidade guia"], es: ["bebé guía pdf", "recetas para bebé", "maternidad ebook"] },
  "educação infantil e atividades": { label: "Educação infantil e atividades", pt: ["atividades pdf R$", "atividades para imprimir", "alfabetização kit pdf"], es: ["actividades para imprimir", "fichas pdf niños", "kit educativo pdf"] },
  pets: { label: "Pets", pt: ["cachorro guia pdf", "adestramento por apenas", "pet ebook"], es: ["perro guía pdf", "adiestramiento por solo", "mascotas ebook"] },
  "espiritualidade e oração": { label: "Espiritualidade e oração", pt: ["oração por apenas", "devocional pdf", "terço guia"], es: ["oración pdf", "devocional por solo", "rosario guía"] },
  "artesanato e crochê": { label: "Artesanato e crochê", pt: ["crochê apostila", "artesanato pdf", "moldes por apenas R$"], es: ["crochet patrones pdf", "manualidades pdf", "moldes por solo"] },
  "beleza e cuidados": { label: "Beleza e cuidados", pt: ["skincare guia", "cabelo ebook", "unhas apostila"], es: ["cuidado de la piel guía", "cabello ebook", "uñas curso por solo"] },
  "saúde natural": { label: "Saúde natural", pt: ["chás naturais pdf", "remédios caseiros ebook", "saúde natural guia"], es: ["remedios caseros pdf", "tés naturales guía", "salud natural ebook"] },
  "fitness em casa": { label: "Fitness em casa", pt: ["treino em casa pdf", "pilates em casa", "exercícios guia R$"], es: ["ejercicios en casa pdf", "rutina por solo", "pilates en casa"] },
  idiomas: { label: "Idiomas", pt: ["inglês pdf", "aprender inglês por apenas", "espanhol ebook"], es: ["inglés pdf", "aprender inglés por solo", "inglés mapas mentales"] },
  "finanças pessoais": { label: "Finanças pessoais", pt: ["planilha financeira", "sair das dívidas guia", "finanças ebook"], es: ["finanzas personales pdf", "salir de deudas guía", "planilla de gastos"] },
  "minisséries e doramas": { label: "Minisséries e doramas", pt: ["dorama completo", "minissérie completa", "série dublada completa"], es: ["dorama completo", "miniserie completa", "novela corta completa"] },
  "datas sazonais": { label: "Datas sazonais", pt: ["natal pdf", "kit natal por apenas", "lembrancinha pdf"], es: ["navidad pdf", "kit navideño por solo", "imprimibles navidad"] },
} as const satisfies Record<string, { label: string; pt: readonly string[]; es: readonly string[] }>;
export type RadarNiche = keyof typeof RADAR_NICHES;
export const RADAR_NICHE_KEYS = Object.keys(RADAR_NICHES) as [RadarNiche, ...RadarNiche[]];

/** Rodízio da rodada agendada: o Brasil todo dia e mais dois países por dia da semana (0 = domingo). */
export const RADAR_ROTATION: Record<number, [RadarCountry, RadarCountry]> = {
  0: ["BO", "DO"],
  1: ["MX", "CO"],
  2: ["AR", "CL"],
  3: ["PE", "EC"],
  4: ["MX", "AR"],
  5: ["CO", "CL"],
  6: ["UY", "PY"],
};

/** Limite de passos por busca: cada passo leva 1 a 2 minutos com o Claude. */
export const MAX_PLAN_STEPS = 40;

/** Minutos que o Claude leva, em média, por pesquisa (abre a Biblioteca e os sites). */
export const MINUTES_PER_STEP = 1.5;

/** De quanto em quanto tempo a tarefa agendada do Claude confere a fila. */
export const AGENT_CHECK_MINUTES = 30;

export type PlanStep = { pais: RadarCountry; termo: string; nicho: RadarNiche };

/**
 * Plano de uma busca: para cada país e nicho, os termos no idioma do país.
 * Com muitos países e nichos, usa menos termos por nicho para caber no limite.
 */
export function buildPlan(countries: RadarCountry[], niches: RadarNiche[], termsPerNiche = 1): PlanStep[] {
  const pairs = countries.length * niches.length;
  if (pairs === 0) return [];
  const perNiche = Math.max(1, Math.min(termsPerNiche, Math.floor(MAX_PLAN_STEPS / pairs)));
  const byCountry = countries.map((pais) => {
    const lang = pais === "BR" ? "pt" : "es";
    return niches.flatMap((nicho) => RADAR_NICHES[nicho][lang].slice(0, perNiche).map((termo) => ({ pais, termo, nicho })));
  });
  // Intercala os países: se passar do limite, corta um pouco de cada um, não um país inteiro.
  const steps: PlanStep[] = [];
  for (let i = 0; steps.length < MAX_PLAN_STEPS && byCountry.some((list) => i < list.length); i++) {
    for (const list of byCountry) if (i < list.length && steps.length < MAX_PLAN_STEPS) steps.push(list[i]);
  }
  // Agrupa de novo por país (o coletor pesquisa um país de cada vez).
  return countries.flatMap((pais) => steps.filter((s) => s.pais === pais));
}

/** Nichos da rodada agendada: 8 por dia, girando para cobrir todos durante a semana. */
export function scheduledNiches(day: Date): RadarNiche[] {
  const all = RADAR_NICHE_KEYS;
  const start = (day.getUTCDay() * 8) % all.length;
  return Array.from({ length: 8 }, (_, i) => all[(start + i) % all.length]);
}

export function scheduledCountries(day: Date): RadarCountry[] {
  return ["BR", ...RADAR_ROTATION[day.getUTCDay()]];
}

export const jobRequestSchema = z.object({
  countries: z.array(z.enum(RADAR_COUNTRY_CODES)).min(1, "Escolha ao menos um país.").max(6, "No máximo 6 países por busca."),
  niches: z.array(z.enum(RADAR_NICHE_KEYS)).min(1, "Escolha ao menos um nicho.").max(16),
});
export type JobRequest = z.infer<typeof jobRequestSchema>;

export const JOB_STATUS = {
  pendente: "Na fila",
  rodando: "Buscando",
  concluida: "Concluída",
  falhou: "Falhou",
  cancelada: "Cancelada",
} as const;
export type JobStatus = keyof typeof JOB_STATUS;

/** O Claude conta como ativo se conferiu a fila há menos de 40 minutos (a tarefa roda a cada 30). */
export const COLLECTOR_ONLINE_MS = (AGENT_CHECK_MINUTES + 10) * 60_000;

export function collectorOnline(lastSeenAt: string | null | undefined, now: number = Date.now()): boolean {
  if (!lastSeenAt) return false;
  return now - new Date(lastSeenAt).getTime() < COLLECTOR_ONLINE_MS;
}

// --- API do coletor ------------------------------------------------------------

export const heartbeatSchema = z.object({
  nome: z.string().trim().min(1).max(80).default("coletor"),
  versao: z.string().trim().max(40).default(""),
  buscando: z.boolean().default(false),
});

/** Andamento de um passo e as ofertas que ele achou. */
export const jobProgressSchema = z.object({
  passo: z.number().int().min(0).max(MAX_PLAN_STEPS),
  mensagem: z.string().trim().max(300).default(""),
  itens: z.array(radarItemSchema.extend({ texto_anuncio: z.string().trim().max(2000).default("") })).max(80).default([]),
});

export const jobFinishSchema = z.object({
  status: z.enum(["concluida", "falhou"]),
  mensagem: z.string().trim().max(300).default(""),
  observacoes: z.string().trim().max(2000).default(""),
});

/** Fotos: JPEG, PNG ou WebP de até 1,5 MB. */
export const THUMB_MAX_BYTES = 1_500_000;
export const THUMB_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** Conferida de uma oferta acompanhada: contagem e, se o Claude viu, os dados que faltavam. */
export const countSchema = z.object({
  anuncios_criativo: z.number().int().min(0).max(100_000).nullable().default(null),
  anuncios_pagina: z.number().int().min(0).max(100_000).nullable().default(null),
  anunciante: z.string().trim().max(160).optional(),
  landing: z.string().trim().max(1000).regex(/^https?:\/\/\S+$/).nullable().optional(),
  pagina: z.string().trim().max(1000).regex(/^https:\/\/\S+$/).nullable().optional(),
  biblioteca: z.string().trim().max(1000).regex(/^https:\/\/(www\.)?facebook\.com\/ads\/library\/\S*$/).nullable().optional(),
  ativo_desde: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  preco_texto: z.string().trim().max(200).optional(),
  moeda: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  preco_brl: z.number().min(0).max(1_000_000).nullable().optional(),
  gancho: z.string().trim().max(500).optional(),
  resumo: z.string().trim().max(2000).optional(),
  texto_anuncio: z.string().trim().max(2000).optional(),
  formato: z.string().trim().max(200).optional(),
});

/** Marcos da linha do tempo de uma oferta acompanhada (dias depois de salvar). */
export const FOLLOW_MARKS = [0, 1, 3, 6] as const;

export type CountPoint = { ads_count: number | null; captured_at: string };
export type FollowMark = { day: number; due: boolean; ads: number | null; at: string | null; delta: number | null };

/**
 * Linha do tempo de anúncios desde que a oferta foi salva: para cada marco
 * (dia 0, 1, 3 e 6), a primeira contagem a partir dele (com 6 horas de folga,
 * porque o Claude confere uma vez por dia em horários que variam). O dia 0 usa
 * a última contagem até o momento de salvar, ou a primeira depois.
 */
export function followTimeline(followedAt: string, points: CountPoint[], now: Date = new Date()): FollowMark[] {
  const start = new Date(followedAt).getTime();
  const pts = points
    .filter((p) => p.ads_count != null)
    .map((p) => ({ ads: p.ads_count as number, t: new Date(p.captured_at).getTime(), at: p.captured_at }))
    .sort((a, b) => a.t - b.t);
  const before = pts.filter((p) => p.t <= start).at(-1);
  const base = before ?? pts.find((p) => p.t > start) ?? null;
  return FOLLOW_MARKS.map((day) => {
    if (day === 0) return { day, due: true, ads: base?.ads ?? null, at: base?.at ?? null, delta: null };
    const target = start + day * 86_400_000 - 6 * 3_600_000;
    const due = now.getTime() >= target;
    const hit = pts.find((p) => p.t >= target && p.t <= target + 2 * 86_400_000) ?? null;
    return { day, due, ads: hit?.ads ?? null, at: hit?.at ?? null, delta: hit && base ? hit.ads - base.ads : null };
  });
}

/** Leitura simples do crescimento: vale escalar se subiu bem desde que foi salva. */
export function followVerdict(marks: FollowMark[]): "subindo" | "parada" | "caindo" | "cedo" {
  const last = [...marks].reverse().find((m) => m.day > 0 && m.ads != null && m.delta != null);
  if (!last) return "cedo";
  const base = marks[0].ads ?? 0;
  if (last.delta! > 0 && last.delta! >= Math.max(2, Math.round(base * 0.2))) return "subindo";
  if (last.delta! < 0) return "caindo";
  return "parada";
}

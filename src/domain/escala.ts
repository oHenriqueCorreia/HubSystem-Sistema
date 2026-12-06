// Regras puras do Escala (ofertas do kit /escala): validação, etapas e a montagem
// das páginas públicas. Sem banco: usadas no servidor, na API da skill e nos testes.
import { z } from "zod";
import { slugify } from "@/domain/reviews";

export { slugify };

export const OFFER_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
export const FILE_PATH_RE = /^[A-Za-z0-9_][A-Za-z0-9_.()-]*(\/[A-Za-z0-9_][A-Za-z0-9_.()-]*)*$/;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export const OFFER_KINDS = {
  produto_digital: "Produto digital",
  minisserie: "Minissérie",
  outro: "Outro",
} as const;
export type OfferKind = keyof typeof OFFER_KINDS;

/** Etapas do kit, na ordem em que a oferta anda. "pausada" fica fora da sequência. */
export const OFFER_STAGES = {
  mineracao: "Mineração",
  produto: "Produto",
  paginas: "Páginas",
  criativos: "Criativos",
  no_ar: "No ar",
  pausada: "Pausada",
} as const;
export type OfferStage = keyof typeof OFFER_STAGES;
export const STAGE_SEQUENCE: OfferStage[] = ["mineracao", "produto", "paginas", "criativos", "no_ar"];

export const FILE_AREAS = {
  vendas: "Página de vendas",
  entrega: "Página de entrega",
  criativos: "Criativos",
  produto: "Produto",
} as const;
export type FileArea = keyof typeof FILE_AREAS;

/** Checklist final do modelo "oferta completa". */
export const CHECKLIST = [
  { key: "produto", label: "PDFs e capas prontos" },
  { key: "paginas", label: "Página de vendas (com VSL) e página de entrega no ar" },
  { key: "testes", label: "Testado no ar: imagens, vídeo, popup e links de checkout com UTM" },
  { key: "checkout", label: "Links de checkout colocados na página" },
  { key: "criativos", label: "3 vídeos, 2 imagens e texto do anúncio prontos" },
] as const;
export type ChecklistKey = (typeof CHECKLIST)[number]["key"];

export const CHECKOUT_MARKERS = {
  main: "{{LINK_CHECKOUT_PRINCIPAL}}",
  popup: "{{LINK_CHECKOUT_POPUP}}",
} as const;

const optionalHttps = z
  .string()
  .trim()
  .max(1000)
  .refine((v) => v === "" || /^https:\/\/[^\s"'<>]+$/.test(v), "Use um link completo, começando com https://")
  .transform((v) => v || null);

const optionalCents = z.number().int().min(0).max(100_000_000).nullable();

export const offerSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome à oferta.").max(120),
  niche: z.string().trim().max(80).default(""),
  kind: z.enum(["produto_digital", "minisserie", "outro"]).default("produto_digital"),
  stage: z.enum(["mineracao", "produto", "paginas", "criativos", "no_ar", "pausada"]).default("mineracao"),
  slug: z.string().trim().toLowerCase().regex(OFFER_SLUG_RE, "Use de 3 a 60 letras minúsculas, números e hífen."),
  productName: z.string().trim().max(160).default(""),
  mainPriceCents: optionalCents.default(null),
  upsellName: z.string().trim().max(160).default(""),
  upsellPriceCents: optionalCents.default(null),
  checkoutMainUrl: optionalHttps.prefault(""),
  checkoutPopupUrl: optionalHttps.prefault(""),
  metaPixelId: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[0-9]{6,20}$/.test(v), "O ID do pixel da Meta tem só números.")
    .transform((v) => v || null)
    .prefault(""),
  gtmId: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^GTM-[A-Z0-9]{4,12}$/.test(v), "O ID do Tag Manager começa com GTM-.")
    .transform((v) => v || null)
    .prefault(""),
  winnerReason: z.string().trim().max(2000).default(""),
  notes: z.string().trim().max(8000).default(""),
});
export type OfferInput = z.infer<typeof offerSchema>;

export const candidateSchema = z.object({
  advertiser: z.string().trim().min(1, "Informe a página ou o anunciante.").max(160),
  landingUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Use um link completo.")
    .transform((v) => v || null)
    .prefault(""),
  adsCount: z.number().int().min(0).max(100_000).nullable().default(null),
  activeSince: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.")
    .transform((v) => v || null)
    .prefault(""),
  format: z.string().trim().max(200).default(""),
  hook: z.string().trim().max(500).default(""),
  summary: z.string().trim().max(2000).default(""),
  priceText: z.string().trim().max(200).default(""),
  funnel: z.string().trim().max(500).default(""),
});
export type CandidateInput = z.infer<typeof candidateSchema>;

/** Pontuação da oferta minerada pelos sinais do kit: anúncios no mesmo criativo pesam mais, depois o tempo rodando. */
export function candidateScore(c: { ads_count: number | null; active_since: string | null }, today: Date = new Date()): number {
  const ads = Math.max(0, c.ads_count ?? 0);
  let days = 0;
  if (c.active_since) {
    const start = new Date(`${c.active_since}T12:00:00Z`).getTime();
    days = Math.max(0, Math.floor((today.getTime() - start) / 86_400_000));
  }
  const adsPart = Math.min(70, Math.round(Math.log10(ads + 1) * 35));
  const daysPart = days >= 7 ? Math.min(30, 10 + Math.round(days / 3)) : Math.round(days * 1.4);
  return adsPart + daysPart;
}

/** Caminho relativo seguro para o armazenamento, ou null. */
export function safeFilePath(path: string): string | null {
  const p = path.replace(/\\/g, "/").replace(/^\.\/+/, "").trim();
  if (!p || p.length > 300 || p.includes("..") || !FILE_PATH_RE.test(p)) return null;
  return p;
}

/** Tira a pasta escolhida no navegador ("minha-pagina/img/a.jpg" → "img/a.jpg"). */
export function stripRootFolder(relative: string): string {
  const parts = relative.replace(/\\/g, "/").split("/").filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join("/") : parts.join("/");
}

const MIME: Record<string, string> = {
  html: "text/html",
  htm: "text/html",
  css: "text/css",
  js: "text/javascript",
  json: "application/json",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m3u8: "application/vnd.apple.mpegurl",
  ts: "video/mp2t",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  pdf: "application/pdf",
  zip: "application/zip",
  txt: "text/plain",
  md: "text/markdown",
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
};

export function contentTypeFor(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return MIME[ext] ?? "application/octet-stream";
}

export function creativeKindFor(path: string): "video" | "imagem" | null {
  const t = contentTypeFor(path);
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("image/")) return "imagem";
  return null;
}

/** HTML guardado no banco: o armazenamento não serve páginas (só os arquivos delas). */
export function isPageEntry(path: string): boolean {
  return /^index\.html?$/i.test(path);
}

export function storagePath(orgId: string, offerId: string, area: FileArea, path: string): string {
  return `${orgId}/${offerId}/${area}/${path}`;
}

export function publicFileUrl(supabaseUrl: string, objectPath: string): string {
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/escala/${objectPath.split("/").map(encodeURIComponent).join("/")}`;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Marcadores de checkout que ainda não têm link (a página não pode ir ao ar assim). */
export function missingCheckoutMarkers(html: string | null, links: { main: string | null; popup: string | null }): string[] {
  if (!html) return [];
  const missing: string[] = [];
  if (html.includes(CHECKOUT_MARKERS.main) && !links.main) missing.push(CHECKOUT_MARKERS.main);
  if (html.includes(CHECKOUT_MARKERS.popup) && !links.popup) missing.push(CHECKOUT_MARKERS.popup);
  return missing;
}

function trackingSnippet(metaPixelId: string | null, gtmId: string | null): string {
  let out = "";
  if (metaPixelId && /^[0-9]{6,20}$/.test(metaPixelId)) {
    out += `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${metaPixelId}');fbq('track','PageView');</script>`;
  }
  if (gtmId && /^GTM-[A-Z0-9]{4,12}$/.test(gtmId)) {
    out += `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');</script>`;
  }
  return out;
}

export type RenderOptions = {
  /** Arquivos enviados da página: caminho relativo no HTML → endereço público. */
  files: { path: string; url: string }[];
  checkoutMainUrl: string | null;
  checkoutPopupUrl: string | null;
  pageUrl: string;
  filesBaseUrl: string;
  metaPixelId: string | null;
  gtmId: string | null;
};

/**
 * Monta a página pública a partir do HTML do kit: troca os caminhos relativos
 * pelos endereços dos arquivos, preenche os links de checkout e as URLs, e põe
 * o pixel ou o Tag Manager no <head>, quando houver.
 */
export function renderOfferPage(html: string, opts: RenderOptions): string {
  let out = html;
  const files = [...opts.files].sort((a, b) => b.path.length - a.path.length);
  for (const f of files) {
    if (isPageEntry(f.path)) continue;
    let url = f.url;
    if (/\.pdf$/i.test(f.path)) url += `?download=${encodeURIComponent(f.path.split("/").pop() ?? "arquivo.pdf")}`;
    const re = new RegExp(`(["'(=])(?:\\./)?${escapeRegExp(f.path)}(?=["')?#\\s>])`, "g");
    out = out.replace(re, (_m, open: string) => `${open}${open === "=" ? escapeAttr(url) : url}`);
  }
  const page = opts.pageUrl.replace(/\/$/, "");
  const base = opts.filesBaseUrl.endsWith("/") ? opts.filesBaseUrl : `${opts.filesBaseUrl}/`;
  out = out
    .split("{{URL_PAGINA}}").join(escapeAttr(page))
    .split("{{URL_ARQUIVOS}}").join(escapeAttr(base));
  if (opts.checkoutMainUrl) out = out.split(CHECKOUT_MARKERS.main).join(escapeAttr(opts.checkoutMainUrl));
  if (opts.checkoutPopupUrl) out = out.split(CHECKOUT_MARKERS.popup).join(escapeAttr(opts.checkoutPopupUrl));
  const tracking = trackingSnippet(opts.metaPixelId, opts.gtmId);
  if (tracking) {
    out = /<\/head>/i.test(out) ? out.replace(/<\/head>/i, `${tracking}</head>`) : tracking + out;
  }
  return out;
}

/**
 * Cabeçalhos das páginas públicas. O "sandbox" sem allow-same-origin dá à página
 * uma origem própria: o HTML enviado não alcança os cookies nem a sessão do sistema.
 */
export const PUBLIC_PAGE_HEADERS: Record<string, string> = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals allow-downloads allow-top-navigation-by-user-activation",
  "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
  "X-Robots-Tag": "noindex",
};

export function formatChecklist(raw: unknown): Record<ChecklistKey, boolean> {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(CHECKLIST.map((c) => [c.key, src[c.key] === true])) as Record<ChecklistKey, boolean>;
}

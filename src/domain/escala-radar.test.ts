import { describe, expect, it } from "vitest";
import { adsTrend, hasOwnSite, isLowTicket, landingDomain, radarFingerprint, radarRunSchema, radarScore } from "./escala-radar";

const today = new Date("2026-12-08T12:00:00Z");
const base = { ads_count: null, page_ads: null, active_since: null, prev_ads_count: null, price_brl_cents: null, landing_url: null };

describe("radarFingerprint", () => {
  it("identifica pelo site e o primeiro trecho do caminho, no país", () => {
    expect(radarFingerprint({ anunciante: "X", pais: "BR", landing: "https://www.Loja.com/ebook-receitas?utm_source=fb" })).toBe("BR:site:loja.com/ebook-receitas");
    expect(radarFingerprint({ anunciante: "Y", pais: "BR", landing: "https://loja.com/ebook-receitas/obrigado" })).toBe("BR:site:loja.com/ebook-receitas");
    expect(radarFingerprint({ anunciante: "X", pais: "MX", landing: "https://loja.com/ebook-receitas" })).toBe("MX:site:loja.com/ebook-receitas");
  });

  it("sem site próprio, usa o anunciante sem acentos", () => {
    expect(radarFingerprint({ anunciante: "Receitas da Vovó!", pais: "BR", landing: "https://wa.me/5511999" })).toBe("BR:anunciante:receitas-da-vovo");
    expect(radarFingerprint({ anunciante: "Página", pais: "AR", landing: null })).toBe("AR:anunciante:pagina");
  });
});

describe("site e ticket", () => {
  it("WhatsApp, Instagram e encurtadores não contam como site", () => {
    expect(hasOwnSite("https://wa.me/55")).toBe(false);
    expect(hasOwnSite("https://www.instagram.com/x")).toBe(false);
    expect(hasOwnSite("https://bit.ly/abc")).toBe(false);
    expect(hasOwnSite("https://pay.kiwify.com.br/abc")).toBe(true);
    expect(landingDomain("não é link")).toBeNull();
  });

  it("low ticket vai até R$ 50", () => {
    expect(isLowTicket(1990)).toBe(true);
    expect(isLowTicket(5000)).toBe(true);
    expect(isLowTicket(5001)).toBe(false);
    expect(isLowTicket(null)).toBe(false);
    expect(isLowTicket(0)).toBe(false);
  });
});

describe("radarScore", () => {
  it("fica entre 0 e 100 e sobe com anúncios, tempo, crescimento, ticket e site", () => {
    expect(radarScore(base, today)).toBe(0);
    const weak = radarScore({ ...base, ads_count: 3, active_since: "2026-12-06" }, today);
    const strong = radarScore(
      { ads_count: 80, page_ads: 120, active_since: "2026-11-10", prev_ads_count: 30, price_brl_cents: 1990, landing_url: "https://loja.com/x" },
      today,
    );
    expect(weak).toBeLessThan(30);
    expect(strong).toBeGreaterThanOrEqual(85);
    expect(strong).toBeLessThanOrEqual(100);
  });

  it("crescimento só pontua quando os anúncios aumentam", () => {
    const same = radarScore({ ...base, ads_count: 20, prev_ads_count: 20 }, today);
    const up = radarScore({ ...base, ads_count: 40, prev_ads_count: 20 }, today);
    const down = radarScore({ ...base, ads_count: 10, prev_ads_count: 20 }, today);
    expect(up).toBeGreaterThan(same);
    expect(down).toBeLessThan(same);
  });
});

describe("adsTrend", () => {
  it("diz se é nova, subiu, caiu ou ficou igual", () => {
    expect(adsTrend(10, null)).toEqual({ kind: "nova", delta: 0 });
    expect(adsTrend(15, 10)).toEqual({ kind: "subiu", delta: 5 });
    expect(adsTrend(8, 10)).toEqual({ kind: "caiu", delta: -2 });
    expect(adsTrend(10, 10)).toEqual({ kind: "igual", delta: 0 });
  });
});

describe("radarRunSchema", () => {
  it("aceita uma rodada típica e normaliza país, nicho e links vazios", () => {
    const r = radarRunSchema.parse({
      paises: ["BR"],
      itens: [{ anunciante: "Loja", pais: "br", nicho: "Receitas", landing: "", anuncios_criativo: 12, preco_brl: 19.9 }],
    });
    expect(r.itens[0]).toMatchObject({ pais: "BR", nicho: "receitas", landing: null, biblioteca: null, ativo_desde: null, anuncios_criativo: 12 });
  });

  it("recusa país fora da lista e link da Biblioteca de outro site", () => {
    expect(radarRunSchema.safeParse({ itens: [{ anunciante: "A", pais: "FR" }] }).success).toBe(false);
    expect(radarRunSchema.safeParse({ itens: [{ anunciante: "A", pais: "BR", biblioteca: "https://evil.com/ads/library/" }] }).success).toBe(false);
  });
});

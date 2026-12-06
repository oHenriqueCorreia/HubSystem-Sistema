import { describe, expect, it } from "vitest";
import {
  candidateScore,
  contentTypeFor,
  creativeKindFor,
  formatChecklist,
  missingCheckoutMarkers,
  offerSchema,
  publicFileUrl,
  renderOfferPage,
  safeFilePath,
  stripRootFolder,
} from "./escala";

const base = {
  files: [] as { path: string; url: string }[],
  checkoutMainUrl: null as string | null,
  checkoutPopupUrl: null as string | null,
  pageUrl: "https://hub.test/oferta/kit-natal",
  filesBaseUrl: "https://cdn.test/escala/org/offer/vendas",
  metaPixelId: null as string | null,
  gtmId: null as string | null,
};

describe("renderOfferPage", () => {
  it("troca caminhos relativos pelos endereços dos arquivos", () => {
    const html = `<img src="capa.jpg"><img src='./img/a.jpg'><div style="background:url(img/a.jpg)"></div><script>var F = "video/completo/serie.m3u8";</script>`;
    const out = renderOfferPage(html, {
      ...base,
      files: [
        { path: "capa.jpg", url: "https://cdn.test/capa.jpg" },
        { path: "img/a.jpg", url: "https://cdn.test/img/a.jpg" },
        { path: "video/completo/serie.m3u8", url: "https://cdn.test/video/completo/serie.m3u8" },
      ],
    });
    expect(out).toContain(`src="https://cdn.test/capa.jpg"`);
    expect(out).toContain(`src='https://cdn.test/img/a.jpg'`);
    expect(out).toContain(`url(https://cdn.test/img/a.jpg)`);
    expect(out).toContain(`"https://cdn.test/video/completo/serie.m3u8"`);
  });

  it("não troca nomes que só começam igual", () => {
    const out = renderOfferPage(`<img src="capa.jpg.bak"><img src="minha-capa.jpg">`, { ...base, files: [{ path: "capa.jpg", url: "https://cdn.test/capa.jpg" }] });
    expect(out).toBe(`<img src="capa.jpg.bak"><img src="minha-capa.jpg">`);
  });

  it("PDFs baixam com o nome do arquivo", () => {
    const out = renderOfferPage(`<a href="arquivos/Kit_Natal.pdf" download>`, { ...base, files: [{ path: "arquivos/Kit_Natal.pdf", url: "https://cdn.test/k.pdf" }] });
    expect(out).toContain(`href="https://cdn.test/k.pdf?download=Kit_Natal.pdf"`);
  });

  it("preenche checkout e URLs, escapando aspas", () => {
    const html = `<meta property="og:image" content="{{URL_ARQUIVOS}}capa.jpg"><a data-checkout href="{{LINK_CHECKOUT_PRINCIPAL}}"></a><a href="{{LINK_CHECKOUT_POPUP}}"></a>`;
    const out = renderOfferPage(html, { ...base, checkoutMainUrl: `https://pay.test/a?x=1&y="2"`, checkoutPopupUrl: "https://pay.test/b" });
    expect(out).toContain(`content="https://cdn.test/escala/org/offer/vendas/capa.jpg"`);
    expect(out).toContain(`href="https://pay.test/a?x=1&amp;y=&quot;2&quot;"`);
    expect(out).toContain(`href="https://pay.test/b"`);
  });

  it("mantém o marcador quando falta o link", () => {
    expect(renderOfferPage(`<a href="{{LINK_CHECKOUT_POPUP}}">`, base)).toContain("{{LINK_CHECKOUT_POPUP}}");
  });

  it("põe pixel e Tag Manager no head só com IDs válidos", () => {
    const html = "<html><head><title>x</title></head><body></body></html>";
    const out = renderOfferPage(html, { ...base, metaPixelId: "123456789", gtmId: "GTM-ABC123" });
    expect(out.indexOf("fbq('init','123456789')")).toBeGreaterThan(-1);
    expect(out.indexOf("GTM-ABC123")).toBeGreaterThan(out.indexOf("fbq('init'"));
    expect(out.indexOf("GTM-ABC123")).toBeLessThan(out.indexOf("</head>"));
    const bad = renderOfferPage(html, { ...base, metaPixelId: "1');alert(1)//", gtmId: "x" });
    expect(bad).toBe(html);
  });
});

describe("missingCheckoutMarkers", () => {
  it("lista os marcadores sem link", () => {
    const html = "{{LINK_CHECKOUT_PRINCIPAL}} {{LINK_CHECKOUT_POPUP}}";
    expect(missingCheckoutMarkers(html, { main: null, popup: null })).toHaveLength(2);
    expect(missingCheckoutMarkers(html, { main: "https://a", popup: null })).toEqual(["{{LINK_CHECKOUT_POPUP}}"]);
    expect(missingCheckoutMarkers("sem marcador", { main: null, popup: null })).toEqual([]);
    expect(missingCheckoutMarkers(null, { main: null, popup: null })).toEqual([]);
  });
});

describe("caminhos de arquivo", () => {
  it("aceita caminhos simples e recusa os perigosos", () => {
    expect(safeFilePath("img/a.jpg")).toBe("img/a.jpg");
    expect(safeFilePath("./capa.jpg")).toBe("capa.jpg");
    expect(safeFilePath("video\\completo\\parte_001.ts")).toBe("video/completo/parte_001.ts");
    expect(safeFilePath("../x.jpg")).toBeNull();
    expect(safeFilePath("Kit Natal.pdf")).toBeNull();
    expect(safeFilePath("/abs.jpg")).toBeNull();
    expect(safeFilePath("img/.hidden")).toBeNull();
  });
  it("tira a pasta escolhida no navegador", () => {
    expect(stripRootFolder("pagina/img/a.jpg")).toBe("img/a.jpg");
    expect(stripRootFolder("index.html")).toBe("index.html");
  });
  it("descobre o tipo do arquivo", () => {
    expect(contentTypeFor("video/completo/serie.m3u8")).toBe("application/vnd.apple.mpegurl");
    expect(contentTypeFor("parte_000.ts")).toBe("video/mp2t");
    expect(contentTypeFor("x.PDF")).toBe("application/pdf");
    expect(creativeKindFor("c1.mp4")).toBe("video");
    expect(creativeKindFor("f1.jpg")).toBe("imagem");
    expect(creativeKindFor("texto.md")).toBeNull();
  });
  it("monta o endereço público codificado", () => {
    expect(publicFileUrl("https://x.supabase.co/", "org/off/vendas/img/a b.jpg")).toBe("https://x.supabase.co/storage/v1/object/public/escala/org/off/vendas/img/a%20b.jpg");
  });
});

describe("offerSchema", () => {
  it("normaliza campos opcionais", () => {
    const v = offerSchema.parse({ name: "Kit Natal", slug: "kit-natal", gtmId: "gtm-abcd12", checkoutMainUrl: " " });
    expect(v.gtmId).toBe("GTM-ABCD12");
    expect(v.checkoutMainUrl).toBeNull();
    expect(v.metaPixelId).toBeNull();
    expect(v.stage).toBe("mineracao");
  });
  it("recusa link sem https e slug inválido", () => {
    expect(offerSchema.safeParse({ name: "Kit", slug: "kit-natal", checkoutMainUrl: "http://a.com" }).success).toBe(false);
    expect(offerSchema.safeParse({ name: "Kit", slug: "Kit Natal" }).success).toBe(false);
  });
});

describe("candidateScore", () => {
  const today = new Date("2026-12-06T12:00:00Z");
  it("mais anúncios e mais tempo rodando pontuam mais", () => {
    const a = candidateScore({ ads_count: 80, active_since: "2026-11-20" }, today);
    const b = candidateScore({ ads_count: 5, active_since: "2026-12-04" }, today);
    expect(a).toBeGreaterThan(b);
    expect(candidateScore({ ads_count: null, active_since: null }, today)).toBe(0);
    expect(candidateScore({ ads_count: 100000, active_since: "2020-01-01" }, today)).toBeLessThanOrEqual(100);
  });
});

describe("formatChecklist", () => {
  it("só aceita true", () => {
    expect(formatChecklist({ produto: true, paginas: "sim" })).toMatchObject({ produto: true, paginas: false, criativos: false });
    expect(formatChecklist(null).testes).toBe(false);
  });
});

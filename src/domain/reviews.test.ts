import { describe, expect, it } from "vitest";
import { googleReviewUrlFromPlaceId, normalizeGoogleReviewInput, reviewSettingsSchema, slugify, usesReviewLink } from "./reviews";
import { fillQuickReply } from "./whatsapp/quick-replies";

describe("slugify", () => {
  it("remove acentos, espaços e símbolos", () => {
    expect(slugify("Climatiza Ar-Condicionado LTDA")).toBe("climatiza-ar-condicionado-ltda");
    expect(slugify("  Dedetização São José!! ")).toBe("dedetizacao-sao-jose");
  });
  it("corta em 50 caracteres sem terminar em hífen", () => {
    const s = slugify("a".repeat(49) + " bcd");
    expect(s.length).toBeLessThanOrEqual(50);
    expect(s.endsWith("-")).toBe(false);
  });
});

describe("link do Google", () => {
  it("monta a partir do Place ID", () => {
    expect(googleReviewUrlFromPlaceId("ChIJN1t_tDeuEmsRUsoyG83frY4")).toBe("https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4");
    expect(googleReviewUrlFromPlaceId("x y")).toBeNull();
  });
  it("aceita links do Google e recusa outros sites", () => {
    expect(normalizeGoogleReviewInput("https://g.page/r/CabcDEF/review")).toBe("https://g.page/r/CabcDEF/review");
    expect(normalizeGoogleReviewInput("https://search.google.com/local/writereview?placeid=ChIJ123456789")).toContain("search.google.com");
    expect(normalizeGoogleReviewInput("https://avaliacoes-falsas.com/x")).toBeNull();
    expect(normalizeGoogleReviewInput("http://g.page/r/x")).toBeNull();
    expect(normalizeGoogleReviewInput("ChIJN1t_tDeuEmsRUsoyG83frY4")).toContain("placeid=ChIJ");
  });
});

describe("configurações", () => {
  it("valida o endereço da página", () => {
    expect(reviewSettingsSchema.safeParse({ slug: "Climatiza", businessName: "Climatiza", google: "" }).success).toBe(true);
    expect(reviewSettingsSchema.safeParse({ slug: "-x", businessName: "Climatiza", google: "" }).success).toBe(false);
    expect(reviewSettingsSchema.safeParse({ slug: "ok-slug", businessName: "C", google: "" }).success).toBe(false);
  });
});

describe("variável {link_avaliacao}", () => {
  it("é detectada e preenchida", () => {
    expect(usesReviewLink("Avalie: {link_avaliacao}")).toBe(true);
    expect(usesReviewLink("Oi {nome}")).toBe(false);
    expect(fillQuickReply("Oi {nome}, avalie: {link_avaliacao}", { name: "Ana Souza", reviewLink: "https://x.y/avaliar/a" })).toBe("Oi Ana, avalie: https://x.y/avaliar/a");
  });
  it("sem link, a variável fica para o envio bloquear", () => {
    expect(fillQuickReply("{link_avaliacao}", { name: "Ana" })).toBe("{link_avaliacao}");
  });
});

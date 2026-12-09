import { describe, expect, it } from "vitest";
import { buildPlan, collectorOnline, jobRequestSchema, MAX_PLAN_STEPS, RADAR_NICHE_KEYS, scheduledCountries, scheduledNiches } from "./escala-coletor";

describe("buildPlan", () => {
  it("usa termos em português no Brasil e em espanhol fora", () => {
    const plan = buildPlan(["BR", "AR"], ["receitas"], 2);
    expect(plan.filter((s) => s.pais === "BR").every((s) => /receitas/.test(s.termo))).toBe(true);
    expect(plan.filter((s) => s.pais === "AR").every((s) => /recet/.test(s.termo))).toBe(true);
    expect(plan).toHaveLength(4);
  });

  it("nunca passa do limite de passos", () => {
    const plan = buildPlan(["BR", "MX", "AR", "CO", "CL", "PE"], [...RADAR_NICHE_KEYS]);
    expect(plan.length).toBeLessThanOrEqual(MAX_PLAN_STEPS);
    expect(new Set(plan.map((s) => s.pais)).size).toBe(6);
  });

  it("sem país ou nicho, plano vazio", () => {
    expect(buildPlan([], ["receitas"])).toEqual([]);
  });
});

describe("rodada agendada", () => {
  it("tem o Brasil e dois países do rodízio", () => {
    const tuesday = new Date("2026-12-08T12:00:00Z");
    expect(scheduledCountries(tuesday)).toEqual(["BR", "AR", "CL"]);
  });

  it("gira os nichos e cobre todos na semana", () => {
    const seen = new Set<string>();
    for (let d = 6; d < 13; d++) for (const n of scheduledNiches(new Date(`2026-12-${String(d).padStart(2, "0")}T12:00:00Z`))) seen.add(n);
    expect(seen.size).toBe(RADAR_NICHE_KEYS.length);
  });
});

describe("pedido e coletor", () => {
  it("limita países por busca", () => {
    expect(jobRequestSchema.safeParse({ countries: ["BR", "MX", "AR", "CO", "CL", "PE", "EC"], niches: ["receitas"] }).success).toBe(false);
    expect(jobRequestSchema.safeParse({ countries: ["BR"], niches: ["receitas"] }).success).toBe(true);
  });

  it("coletor ligado só com sinal recente", () => {
    const now = Date.parse("2026-12-08T12:00:00Z");
    expect(collectorOnline("2026-12-08T11:59:30Z", now)).toBe(true);
    expect(collectorOnline("2026-12-08T11:10:00Z", now)).toBe(false);
    expect(collectorOnline(null, now)).toBe(false);
  });
});

describe("acompanhamento", () => {
  const saved = "2026-12-10T12:00:00Z";
  const pts = [
    { ads_count: 5, captured_at: "2026-12-09T20:00:00Z" },
    { ads_count: 8, captured_at: "2026-12-11T10:00:00Z" },
    { ads_count: 15, captured_at: "2026-12-13T09:00:00Z" },
  ];

  it("monta os marcos de 0, 1, 3 e 6 dias", async () => {
    const { followTimeline } = await import("./escala-coletor");
    const t = followTimeline(saved, pts, new Date("2026-12-14T12:00:00Z"));
    expect(t.map((m) => m.ads)).toEqual([5, 8, 15, null]);
    expect(t.map((m) => m.delta)).toEqual([null, 3, 10, null]);
    expect(t[3].due).toBe(false);
  });

  it("diz se está subindo", async () => {
    const { followTimeline, followVerdict } = await import("./escala-coletor");
    expect(followVerdict(followTimeline(saved, pts, new Date("2026-12-14T12:00:00Z")))).toBe("subindo");
    expect(followVerdict(followTimeline(saved, pts.slice(0, 1), new Date("2026-12-10T13:00:00Z")))).toBe("cedo");
    expect(followVerdict(followTimeline(saved, [pts[0], { ads_count: 4, captured_at: "2026-12-11T12:00:00Z" }], new Date("2026-12-12T00:00:00Z")))).toBe("caindo");
  });
});

import { describe, expect, it } from "vitest";
import { billingAnchor, billingStatusFromSubscription, civilNoonUnix, nextDueDate, stripeInterval, subscriptionChange, unixToCivil } from "./stripe";

describe("stripeInterval", () => {
  it("mapeia a recorrência do contrato", () => {
    expect(stripeInterval("mensal")).toEqual({ interval: "month", interval_count: 1 });
    expect(stripeInterval("trimestral")).toEqual({ interval: "month", interval_count: 3 });
    expect(stripeInterval("semestral")).toEqual({ interval: "month", interval_count: 6 });
    expect(stripeInterval("anual")).toEqual({ interval: "year", interval_count: 1 });
    expect(stripeInterval("unica")).toBeNull();
  });
});

describe("nextDueDate", () => {
  it("usa o mês atual quando o dia ainda não chegou", () => {
    expect(nextDueDate(20, "2026-11-09")).toBe("2026-11-20");
  });
  it("vai para o mês seguinte quando o dia é hoje ou já passou", () => {
    expect(nextDueDate(9, "2026-11-09")).toBe("2026-12-09");
    expect(nextDueDate(5, "2026-11-09")).toBe("2026-12-05");
  });
  it("ajusta o dia 31 ao fim do mês e vira o ano", () => {
    expect(nextDueDate(31, "2026-11-09")).toBe("2026-11-30");
    expect(nextDueDate(31, "2027-02-01")).toBe("2027-02-28");
    expect(nextDueDate(10, "2026-12-15")).toBe("2027-01-10");
  });
});

describe("datas civis e Unix", () => {
  it("ida e volta preservam a data em São Paulo", () => {
    expect(unixToCivil(civilNoonUnix("2026-11-20"))).toBe("2026-11-20");
    expect(unixToCivil(civilNoonUnix("2027-01-01"))).toBe("2027-01-01");
  });
  it("instante de madrugada UTC ainda é o dia anterior em São Paulo", () => {
    expect(unixToCivil(Date.parse("2026-11-10T02:00:00Z") / 1000)).toBe("2026-11-09");
  });
});

describe("billingAnchor", () => {
  it("sem dia de vencimento cobra na hora", () => {
    expect(billingAnchor(null, "2026-11-09")).toBeNull();
  });
  it("vencimento amanhã cobra na hora", () => {
    expect(billingAnchor(10, "2026-11-09")).toBeNull();
  });
  it("ancora no próximo vencimento", () => {
    expect(billingAnchor(20, "2026-11-09")).toBe(civilNoonUnix("2026-11-20"));
  });
});

describe("billingStatusFromSubscription", () => {
  it("traduz os status da Stripe", () => {
    expect(billingStatusFromSubscription("active")).toBe("em_dia");
    expect(billingStatusFromSubscription("past_due")).toBe("atrasado");
    expect(billingStatusFromSubscription("unpaid")).toBe("atrasado");
    expect(billingStatusFromSubscription("incomplete")).toBe("aguardando_pagamento");
    expect(billingStatusFromSubscription("canceled")).toBe("cancelado");
    expect(billingStatusFromSubscription("paused")).toBeNull();
  });
});

describe("subscriptionChange", () => {
  it("cancela quando o contrato termina ou é excluído", () => {
    expect(subscriptionChange("cancelado", false, false)).toEqual({ kind: "cancel" });
    expect(subscriptionChange("encerrado", false, true)).toEqual({ kind: "cancel" });
    expect(subscriptionChange("ativo", true, false)).toEqual({ kind: "cancel" });
  });
  it("pausa e retoma junto com o contrato", () => {
    expect(subscriptionChange("pausado", false, false)).toEqual({ kind: "pause" });
    expect(subscriptionChange("pausado", false, true)).toEqual({ kind: "none" });
    expect(subscriptionChange("ativo", false, true)).toEqual({ kind: "resume" });
    expect(subscriptionChange("ativo", false, false)).toEqual({ kind: "none" });
  });
});

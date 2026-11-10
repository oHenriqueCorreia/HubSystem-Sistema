// Regras puras da cobrança pela Stripe (sem SDK): usadas pelo servidor e testadas isoladamente.
import { addMonthsCivil } from "@/domain/finance";

export type BillingStatus = "nao_se_aplica" | "aguardando_pagamento" | "em_dia" | "atrasado" | "cancelado";

export const BILLING_STATUS_LABEL: Record<BillingStatus, string> = {
  nao_se_aplica: "Cobrança manual",
  aguardando_pagamento: "Aguardando o primeiro pagamento",
  em_dia: "Em dia",
  atrasado: "Pagamento atrasado",
  cancelado: "Assinatura cancelada",
};

type ContractRecurrence = "unica" | "mensal" | "trimestral" | "semestral" | "anual";

/** Recorrência do contrato → intervalo da assinatura. Cobrança única não vira assinatura. */
export function stripeInterval(recurrence: ContractRecurrence): { interval: "month" | "year"; interval_count: number } | null {
  switch (recurrence) {
    case "mensal":
      return { interval: "month", interval_count: 1 };
    case "trimestral":
      return { interval: "month", interval_count: 3 };
    case "semestral":
      return { interval: "month", interval_count: 6 };
    case "anual":
      return { interval: "year", interval_count: 1 };
    default:
      return null;
  }
}

/**
 * Próximo vencimento no dia do contrato (data civil), sempre depois de hoje.
 * Dia 31 em mês curto vira o último dia do mês.
 */
export function nextDueDate(dueDay: number, today: string): string {
  const [y, m] = today.split("-").map(Number);
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  for (let i = 0; i < 3; i++) {
    const month = addMonthsCivil(first, i);
    const [yy, mm] = month.split("-").map(Number);
    const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    const candidate = `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(dueDay, last)).padStart(2, "0")}`;
    if (candidate > today) return candidate;
  }
  return addMonthsCivil(first, 1);
}

/** Data civil → instante às 12h de São Paulo (Unix, segundos): longe da virada do dia em qualquer fuso. */
export function civilNoonUnix(date: string): number {
  return Math.floor(new Date(`${date}T12:00:00-03:00`).getTime() / 1000);
}

/** Instante Unix (segundos) → data civil em São Paulo. */
export function unixToCivil(seconds: number): string {
  return new Date(seconds * 1000 - 3 * 3600_000).toISOString().slice(0, 10);
}

/**
 * Âncora de cobrança: o primeiro pagamento sai no dia de vencimento do contrato.
 * Sem dia de vencimento, ou se o próximo vencimento é hoje/amanhã, cobra na hora.
 */
export function billingAnchor(dueDay: number | null, today: string): number | null {
  if (!dueDay) return null;
  const next = nextDueDate(dueDay, today);
  const days = (Date.parse(next) - Date.parse(today)) / 86_400_000;
  return days >= 2 ? civilNoonUnix(next) : null;
}

/** Status da assinatura na Stripe → situação da cobrança no contrato. */
export function billingStatusFromSubscription(status: string): BillingStatus | null {
  switch (status) {
    case "active":
    case "trialing":
      return "em_dia";
    case "past_due":
    case "unpaid":
      return "atrasado";
    case "incomplete":
      return "aguardando_pagamento";
    case "canceled":
    case "incomplete_expired":
      return "cancelado";
    default:
      return null;
  }
}

/** O que mudar na assinatura quando o contrato muda no HubSystem. */
export type SubscriptionChange = { kind: "cancel" } | { kind: "pause" } | { kind: "resume" } | { kind: "none" };

export function subscriptionChange(contractStatus: string, deleted: boolean, paused: boolean): SubscriptionChange {
  if (deleted || contractStatus === "cancelado" || contractStatus === "encerrado") return { kind: "cancel" };
  if (contractStatus === "pausado" || contractStatus === "rascunho") return paused ? { kind: "none" } : { kind: "pause" };
  return paused ? { kind: "resume" } : { kind: "none" };
}

import "server-only";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";
import { todayLocal } from "@/domain/shared/dates";
import { billingAnchor, stripeInterval, subscriptionChange } from "@/domain/finance/stripe";

// Cliente criado sob demanda: sem STRIPE_SECRET_KEY a integração fica "não configurada"
// e o restante do sistema continua funcionando.
let client: Stripe | null = null;

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function stripeTestMode() {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
}

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new StripeNotConfigured();
  client ??= new Stripe(key, { maxNetworkRetries: 2, appInfo: { name: "HubSystem" } });
  return client;
}

export class StripeNotConfigured extends Error {
  constructor() {
    super("A Stripe não está configurada. Preencha STRIPE_SECRET_KEY nas variáveis de ambiente.");
  }
}

/** Erro de negócio com mensagem para a pessoa (sem detalhes internos da Stripe). */
export class BillingError extends Error {}

type ContractForBilling = {
  id: string;
  organization_id: string;
  client_id: string;
  title: string;
  amount_cents: number;
  recurrence: "unica" | "mensal" | "trimestral" | "semestral" | "anual";
  due_day: number | null;
  status: string;
  deleted_at: string | null;
  billing_provider: "manual" | "stripe";
  billing_status: string;
  stripe_subscription_id: string | null;
};

const CONTRACT_FIELDS =
  "id, organization_id, client_id, title, amount_cents, recurrence, due_day, status, deleted_at, billing_provider, billing_status, stripe_subscription_id";

/**
 * Lê o contrato com a chave de servidor. Só chame depois de conferir, com a sessão
 * da pessoa, que ela enxerga o contrato e tem permissão (a action faz isso).
 */
async function loadContract(contractId: string, organizationId: string) {
  const { data, error } = await createAdminClient().from("contracts").select(CONTRACT_FIELDS).eq("id", contractId).eq("organization_id", organizationId).maybeSingle();
  if (error) throw error;
  return data as ContractForBilling | null;
}

/** Garante o customer da Stripe do cliente (cria na primeira vez, com CPF/CNPJ e contatos de cobrança). */
async function ensureCustomer(clientId: string, organizationId: string): Promise<string> {
  const admin = createAdminClient();
  const { data: c, error } = await admin
    .from("clients")
    .select("id, legal_name, document, billing_email, billing_phone_e164, stripe_customer_id, lead:leads(name, email, phone_e164)")
    .eq("id", clientId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw error;
  if (!c) throw new BillingError("Cliente não encontrado.");
  if (c.stripe_customer_id) return c.stripe_customer_id as string;

  const lead = (Array.isArray(c.lead) ? c.lead[0] : c.lead) as { name: string; email: string | null; phone_e164: string | null } | null;
  const document = c.document as string | null;
  const customer = await getStripe().customers.create(
    {
      name: (c.legal_name as string | null) || lead?.name || undefined,
      email: (c.billing_email as string | null) || lead?.email || undefined,
      phone: (c.billing_phone_e164 as string | null) || lead?.phone_e164 || undefined,
      preferred_locales: ["pt-BR"],
      tax_id_data: document ? [{ type: document.length === 14 ? "br_cnpj" : "br_cpf", value: document }] : undefined,
      metadata: { hub_client_id: clientId, hub_org_id: organizationId },
    },
    // Repetir o clique não cria dois customers.
    { idempotencyKey: `hub-customer-${clientId}` },
  );
  const { error: linkError } = await admin.rpc("stripe_link_customer", { p_client: clientId, p_customer: customer.id });
  if (linkError) throw linkError;
  return customer.id;
}

/**
 * Link de pagamento (Stripe Checkout) para iniciar a assinatura do contrato.
 * O primeiro pagamento fica para o dia de vencimento do contrato quando houver.
 */
export async function createCheckoutLink(contractId: string, organizationId: string): Promise<string> {
  const k = await loadContract(contractId, organizationId);
  if (!k || k.deleted_at) throw new BillingError("Contrato não encontrado.");
  if (k.status !== "ativo") throw new BillingError("Só contratos ativos podem ser cobrados.");
  if (k.stripe_subscription_id && k.billing_status !== "cancelado") throw new BillingError("Este contrato já tem uma assinatura na Stripe.");
  const interval = stripeInterval(k.recurrence);
  if (!interval) throw new BillingError("A cobrança pela Stripe é para contratos recorrentes. Para pagamento único, use o Pix.");
  if (!k.amount_cents || k.amount_cents < 100) throw new BillingError("O contrato precisa ter valor de pelo menos R$ 1,00.");

  const customer = await ensureCustomer(k.client_id, organizationId);
  const anchor = billingAnchor(k.due_day, todayLocal());
  const metadata = { hub_contract_id: k.id, hub_org_id: organizationId };
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    locale: "pt-BR",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "brl",
          unit_amount: k.amount_cents,
          recurring: interval,
          product_data: { name: k.title.slice(0, 250), metadata },
        },
      },
    ],
    subscription_data: {
      metadata,
      description: k.title.slice(0, 500),
      ...(anchor ? { billing_cycle_anchor: anchor, proration_behavior: "none" as const } : {}),
    },
    metadata,
    success_url: `${site}/pagamento/concluido`,
    cancel_url: `${site}/pagamento/cancelado`,
  });
  if (!session.url) throw new BillingError("A Stripe não devolveu o link de pagamento. Tente de novo.");

  const { error } = await createAdminClient().rpc("stripe_set_contract_billing", {
    p_contract: k.id,
    p_status: "aguardando_pagamento",
    p_subscription: null,
    p_open_invoice_url: session.url,
  });
  if (error) throw error;
  return session.url;
}

/** Portal da Stripe para o cliente trocar o cartão e ver as faturas. */
export async function createPortalLink(clientId: string, organizationId: string): Promise<string> {
  const customer = await ensureCustomer(clientId, organizationId);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const session = await getStripe().billingPortal.sessions.create({ customer, locale: "pt-BR", return_url: `${site}/pagamento/concluido` });
  return session.url;
}

/**
 * Leva para a assinatura as mudanças feitas no contrato: valor, pausa, retomada e
 * cancelamento. Sem assinatura, não faz nada. Falhas viram aviso, sem desfazer o
 * que já foi salvo no HubSystem.
 */
export async function syncSubscriptionFromContract(contractId: string, organizationId: string): Promise<string | null> {
  if (!stripeConfigured()) return null;
  const k = await loadContract(contractId, organizationId);
  if (!k?.stripe_subscription_id || k.billing_status === "cancelado") return null;

  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(k.stripe_subscription_id);
  if (sub.status === "canceled") return null;

  const change = subscriptionChange(k.status, Boolean(k.deleted_at), Boolean(sub.pause_collection));
  if (change.kind === "cancel") {
    await stripe.subscriptions.cancel(sub.id);
    // O webhook customer.subscription.deleted fecha o contrato e o financeiro.
    return "Assinatura cancelada na Stripe.";
  }

  const notes: string[] = [];
  const item = sub.items.data[0];
  const interval = stripeInterval(k.recurrence);
  const product = item ? (typeof item.price.product === "string" ? item.price.product : item.price.product.id) : null;
  const priceChanged =
    item && interval && product && (item.price.unit_amount !== k.amount_cents || item.price.recurring?.interval !== interval.interval || item.price.recurring?.interval_count !== interval.interval_count);
  if (priceChanged && item && interval && product) {
    // Vale a partir da próxima fatura, sem cobrança proporcional.
    await stripe.subscriptions.update(sub.id, {
      items: [{ id: item.id, price_data: { currency: "brl", unit_amount: k.amount_cents, recurring: interval, product } }],
      proration_behavior: "none",
    });
    notes.push("Novo valor vale a partir da próxima fatura na Stripe.");
  }
  if (change.kind === "pause") {
    await stripe.subscriptions.update(sub.id, { pause_collection: { behavior: "void" } });
    notes.push("Cobrança pausada na Stripe.");
  } else if (change.kind === "resume") {
    await stripe.subscriptions.update(sub.id, { pause_collection: "" });
    notes.push("Cobrança retomada na Stripe.");
  }
  return notes.length ? notes.join(" ") : null;
}

/** Taxa cobrada pela Stripe no pagamento da fatura (centavos). Sem dado disponível, null. */
export async function invoiceFeeCents(invoiceId: string): Promise<number | null> {
  try {
    const stripe = getStripe();
    const payments = await stripe.invoicePayments.list({ invoice: invoiceId, limit: 5 });
    let total = 0;
    let found = false;
    for (const p of payments.data) {
      if (p.status !== "paid") continue;
      const piId = typeof p.payment.payment_intent === "string" ? p.payment.payment_intent : p.payment.payment_intent?.id;
      const chargeId = typeof p.payment.charge === "string" ? p.payment.charge : p.payment.charge?.id;
      let chargeRef = chargeId ?? null;
      if (!chargeRef && piId) {
        const pi = await stripe.paymentIntents.retrieve(piId);
        chargeRef = typeof pi.latest_charge === "string" ? pi.latest_charge : (pi.latest_charge?.id ?? null);
      }
      if (!chargeRef) continue;
      const charge = await stripe.charges.retrieve(chargeRef, { expand: ["balance_transaction"] });
      const bt = charge.balance_transaction;
      if (bt && typeof bt !== "string") {
        total += bt.fee;
        found = true;
      }
    }
    return found ? total : null;
  } catch (err) {
    console.error("[stripe] taxa da fatura", (err as Error).message);
    return null;
  }
}

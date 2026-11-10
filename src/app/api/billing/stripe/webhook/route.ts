import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, invoiceFeeCents, stripeConfigured } from "@/lib/stripe/server";
import { billingStatusFromSubscription, unixToCivil } from "@/domain/finance/stripe";

export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Admin = ReturnType<typeof createAdminClient>;

/**
 * Eventos da Stripe. A assinatura (Stripe-Signature) é validada sobre o corpo bruto.
 * Cada evento é reservado por id em private.stripe_events: reentregas não repetem nada,
 * e um erro deixa o evento pendente para a Stripe tentar de novo (resposta 500).
 */
export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeConfigured() || !secret) return new NextResponse(null, { status: 503 });

  const raw = await request.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(raw, request.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: fresh, error: claimError } = await admin.rpc("stripe_claim_event", { p_id: event.id, p_type: event.type });
  if (claimError) {
    console.error("[stripe-webhook] reservar evento", claimError.code);
    return new NextResponse(null, { status: 500 });
  }
  if (!fresh) return NextResponse.json({ ok: true, duplicate: true });

  let contractId: string | null = null;
  try {
    contractId = await handle(admin, event);
    await admin.rpc("stripe_finish_event", { p_id: event.id, p_contract: contractId, p_error: null });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = (err as Error)?.message ?? "falha";
    console.error("[stripe-webhook]", event.type, message);
    await admin.rpc("stripe_finish_event", { p_id: event.id, p_contract: contractId, p_error: message.slice(0, 500) });
    return new NextResponse(null, { status: 500 });
  }
}

/** Contrato do HubSystem ligado ao objeto da Stripe (metadados ou id da assinatura). */
async function findContract(admin: Admin, metadataId: unknown, subscriptionId: string | null) {
  if (typeof metadataId === "string" && UUID.test(metadataId)) {
    const { data } = await admin.from("contracts").select("id, organization_id, title, stripe_subscription_id").eq("id", metadataId).maybeSingle();
    // Assinatura antiga de um contrato que já tem outra: ignora.
    if (data && (!subscriptionId || !data.stripe_subscription_id || data.stripe_subscription_id === subscriptionId)) return data;
  }
  if (subscriptionId) {
    const { data } = await admin.from("contracts").select("id, organization_id, title, stripe_subscription_id").eq("stripe_subscription_id", subscriptionId).maybeSingle();
    if (data) return data;
  }
  return null;
}

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

function invoiceSubscription(invoice: Stripe.Invoice) {
  const details = invoice.parent?.subscription_details ?? null;
  return { subscriptionId: idOf(details?.subscription), metadata: details?.metadata ?? {} };
}

async function rpc(admin: Admin, fn: string, args: Record<string, unknown>) {
  const { error } = await admin.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.code ?? ""} ${error.message}`);
}

async function handle(admin: Admin, event: Stripe.Event): Promise<string | null> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode !== "subscription") return null;
      const subscriptionId = idOf(session.subscription);
      const k = await findContract(admin, session.metadata?.hub_contract_id, null);
      if (!k || !subscriptionId) return null;
      const sub = await getStripe().subscriptions.retrieve(subscriptionId);
      await rpc(admin, "stripe_set_contract_billing", {
        p_contract: k.id,
        p_status: billingStatusFromSubscription(sub.status) ?? "em_dia",
        p_subscription: subscriptionId,
        p_open_invoice_url: null,
      });
      return k.id;
    }

    case "invoice.paid": {
      const invoice = event.data.object;
      if (!invoice.id || invoice.amount_paid <= 0) return null; // fatura de R$ 0 (âncora no dia do vencimento)
      const { subscriptionId, metadata } = invoiceSubscription(invoice);
      const k = await findContract(admin, metadata.hub_contract_id, subscriptionId);
      if (!k) return null;
      const paidAt = invoice.status_transitions.paid_at ?? event.created;
      await rpc(admin, "stripe_invoice_paid", {
        p_contract: k.id,
        p_invoice: invoice.id,
        p_amount_cents: invoice.amount_paid,
        p_fee_cents: await invoiceFeeCents(invoice.id),
        p_paid_on: unixToCivil(paidAt),
        p_period_on: unixToCivil(invoice.created),
      });
      return k.id;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object;
      const { subscriptionId, metadata } = invoiceSubscription(invoice);
      const k = await findContract(admin, metadata.hub_contract_id, subscriptionId);
      if (!k) return null;
      await rpc(admin, "stripe_set_contract_billing", {
        p_contract: k.id,
        p_status: "atrasado",
        p_subscription: null,
        p_open_invoice_url: invoice.hosted_invoice_url ?? null,
      });
      await rpc(admin, "notify_users", {
        p_org: k.organization_id,
        p_perm: "finance.company.read",
        p_kind: "pagamento_falhou",
        p_title: "Pagamento recusado na Stripe",
        p_body: `${k.title}. O link da fatura está no contrato para reenviar ao cliente.`.slice(0, 1000),
        p_href: `/contratos/${k.id}`,
        p_key: `stripe_failed:${invoice.id}`,
      });
      return k.id;
    }

    case "customer.subscription.updated": {
      const sub = event.data.object;
      const k = await findContract(admin, sub.metadata?.hub_contract_id, sub.id);
      const status = billingStatusFromSubscription(sub.status);
      if (!k || !status || status === "cancelado") return k?.id ?? null;
      await rpc(admin, "stripe_set_contract_billing", { p_contract: k.id, p_status: status, p_subscription: sub.id, p_open_invoice_url: null });
      return k.id;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object;
      const k = await findContract(admin, sub.metadata?.hub_contract_id, sub.id);
      if (!k) return null;
      await rpc(admin, "stripe_subscription_ended", { p_contract: k.id });
      return k.id;
    }

    default:
      return null;
  }
}

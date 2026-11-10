"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";
import { fail, ok } from "@/domain/shared/result";
import { BillingError, StripeNotConfigured, createCheckoutLink, createPortalLink } from "@/lib/stripe/server";

// Cobrar pela Stripe exige mexer no financeiro da empresa E ver o valor do contrato.
// A pessoa precisa enxergar o contrato com a própria sessão (RLS) antes de o servidor
// usar a chave da Stripe.

function billingFailure(err: unknown) {
  if (err instanceof StripeNotConfigured || err instanceof BillingError) return fail("business_rule", err.message);
  const stripeMessage = (err as { type?: string; message?: string }).type?.startsWith("Stripe") ? (err as Error).message : null;
  if (stripeMessage) {
    console.error("[stripe]", stripeMessage);
    return fail("business_rule", "A Stripe recusou a operação. Confira os dados do cliente e tente de novo.");
  }
  throw err;
}

export const createStripePaymentLink = defineAction(
  { schema: z.object({ contractId: z.uuid() }), permission: "finance.company.update" },
  async ({ contractId }, { user }) => {
    if (!user.permissions["contracts.values"]) return fail("forbidden", "Você não tem permissão para ver valores de contratos.");
    const supabase = await createClient();
    const { data: visible } = await supabase.from("contracts").select("id").eq("id", contractId).is("deleted_at", null).maybeSingle();
    if (!visible) return fail("not_found", "Contrato não encontrado.");
    try {
      const url = await createCheckoutLink(contractId, user.organizationId);
      revalidatePath(`/contratos/${contractId}`);
      return ok({ url }, "Link de pagamento criado. Envie para o cliente.");
    } catch (err) {
      return billingFailure(err);
    }
  },
);

export const createStripePortalLink = defineAction(
  { schema: z.object({ clientId: z.uuid() }), permission: "finance.company.update" },
  async ({ clientId }, { user }) => {
    const supabase = await createClient();
    const { data: visible } = await supabase.from("clients").select("id").eq("id", clientId).is("deleted_at", null).maybeSingle();
    if (!visible) return fail("not_found", "Cliente não encontrado.");
    try {
      const url = await createPortalLink(clientId, user.organizationId);
      return ok({ url }, "Link do portal criado. Ele vale por pouco tempo: envie agora.");
    } catch (err) {
      return billingFailure(err);
    }
  },
);

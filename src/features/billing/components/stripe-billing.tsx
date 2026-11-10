"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, CircleDashed, CircleSlash, Copy, CreditCard, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BILLING_STATUS_LABEL, type BillingStatus } from "@/domain/finance/stripe";
import { createStripePaymentLink, createStripePortalLink } from "../actions";

const STATUS_UI: Record<BillingStatus, { Icon: typeof CircleCheck; tone: string }> = {
  nao_se_aplica: { Icon: CircleDashed, tone: "text-muted-foreground" },
  aguardando_pagamento: { Icon: CircleDashed, tone: "text-warning" },
  em_dia: { Icon: CircleCheck, tone: "text-success" },
  atrasado: { Icon: CircleAlert, tone: "text-danger" },
  cancelado: { Icon: CircleSlash, tone: "text-muted-foreground" },
};

type Props = {
  contractId: string;
  clientId: string;
  status: BillingStatus;
  hasSubscription: boolean;
  /** Link do Checkout (aguardando) ou da fatura em aberto (atrasado). */
  openUrl: string | null;
  /** Contrato ativo e recorrente: pode começar a cobrar. */
  canStart: boolean;
  configured: boolean;
  testMode: boolean;
};

/** Cobrança da mensalidade pela Stripe, no detalhe do contrato. */
export function StripeBilling({ contractId, clientId, status, hasSubscription, openUrl, canStart, configured, testMode }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [link, setLink] = useState<string | null>(openUrl);
  const { Icon, tone } = STATUS_UI[status];
  const showStart = canStart && (!hasSubscription || status === "cancelado");

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  }

  function createPaymentLink() {
    startTransition(async () => {
      const res = await createStripePaymentLink({ contractId });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setLink(res.data.url);
      await copy(res.data.url);
      router.refresh();
    });
  }

  function createPortal() {
    startTransition(async () => {
      const res = await createStripePortalLink({ clientId });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      await copy(res.data.url);
    });
  }

  return (
    <section aria-labelledby="cobranca-stripe" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="cobranca-stripe" className="text-sm font-semibold">
          Cobrança automática no cartão
          {testMode && (
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              (<span translate="no">Stripe</span> em modo de teste)
            </span>
          )}
        </h2>
        {configured && hasSubscription && status !== "cancelado" && (
          <Button variant="ghost" size="sm" onClick={createPortal} disabled={pending}>
            <CreditCard aria-hidden="true" /> Copiar link para o cliente trocar o cartão
          </Button>
        )}
      </div>

      {!configured ? (
        <p className="text-sm text-muted-foreground">A Stripe ainda não está configurada. Veja o passo a passo em docs/integracoes.md, seção Stripe.</p>
      ) : (
        <div className="grid gap-3 rounded-md border bg-surface px-3 py-3">
          <p className={`flex items-center gap-2 text-sm ${tone}`} role="status">
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            <span>{BILLING_STATUS_LABEL[status]}</span>
          </p>

          {status === "atrasado" && <p className="text-sm text-muted-foreground">A Stripe tenta o cartão de novo automaticamente. Para resolver agora, envie o link da fatura ao cliente.</p>}

          {link && (status === "aguardando_pagamento" || status === "atrasado") && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => copy(link)}>
                <Copy aria-hidden="true" /> {status === "atrasado" ? "Copiar link da fatura" : "Copiar link de pagamento"}
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <a href={link} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" /> Abrir
                </a>
              </Button>
            </div>
          )}

          {showStart && (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={createPaymentLink} disabled={pending}>
                {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <CreditCard aria-hidden="true" />}
                {pending ? "Gerando link…" : status === "aguardando_pagamento" ? "Gerar novo link de pagamento" : "Gerar link de pagamento"}
              </Button>
              <p className="max-w-prose text-xs text-muted-foreground">O cliente cadastra o cartão uma vez e as mensalidades passam a ser cobradas e lançadas no financeiro sozinhas.</p>
            </div>
          )}

          {!canStart && !hasSubscription && <p className="text-sm text-muted-foreground">Disponível para contratos ativos com recorrência mensal, trimestral, semestral ou anual.</p>}
        </div>
      )}
    </section>
  );
}

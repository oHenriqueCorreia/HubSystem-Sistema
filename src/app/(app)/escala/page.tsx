import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Radar, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/dal";
import { siteUrl } from "@/lib/escala";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/states";
import { formatBRL } from "@/domain/shared/money";
import { formatRelative } from "@/domain/shared/dates";
import { OFFER_KINDS } from "@/domain/escala";
import { listOffers, listSkillKeys } from "@/features/escala/queries";
import { NewOfferDialog } from "@/features/escala/components/new-offer-dialog";
import { SkillConnect } from "@/features/escala/components/skill-connect";
import { StageRail } from "@/features/escala/components/stage-rail";

export const metadata: Metadata = { title: "Escala" };

export default async function EscalaPage() {
  const user = await requirePermission("escala.read");
  const canEdit = Boolean(user.permissions["escala.manage"]);
  const [offers, keys] = await Promise.all([listOffers(), canEdit ? listSkillKeys() : Promise.resolve([])]);
  const site = siteUrl();
  const live = offers.filter((o) => o.published).length;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Trabalho" }, { label: "Escala" }]}
        title="Escala"
        description="Ofertas mineradas na Biblioteca de Anúncios e remodeladas pelo kit: produto, página de vendas, página de entrega e criativos, com as páginas no ar aqui mesmo."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/escala/radar">
                <Radar aria-hidden="true" /> Radar
              </Link>
            </Button>
            {canEdit && (
              <>
                <SkillConnect keys={keys} siteUrl={site} />
                <NewOfferDialog siteUrl={site} />
              </>
            )}
          </>
        }
      />
      <PageBody className="grid gap-4">
        {offers.length === 0 ? (
          <EmptyState
            icon={Rocket}
            title="Nenhuma oferta ainda"
            description={
              canEdit ? (
                <>
                  Crie a primeira oferta aqui ou rode <code translate="no">/escala natal</code> no Claude Code depois de conectar a skill. Ela cria a oferta e envia tudo para cá.
                </>
              ) : (
                "Quando a equipe criar ofertas, elas aparecem aqui."
              )
            }
          />
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {offers.length === 1 ? "1 oferta" : `${offers.length} ofertas`}, {live === 1 ? "1 página no ar" : `${live} páginas no ar`}.
            </p>
            <ul className="divide-y rounded-lg border bg-surface">
              {offers.map((o) => (
                <li key={o.id} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
                  <div className="grid min-w-0 gap-1.5">
                    <Link href={`/escala/${o.id}`} className="truncate font-semibold hover:underline focus-visible:underline">
                      {o.name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {OFFER_KINDS[o.kind]}
                      {o.niche && `, ${o.niche}`}
                      {o.main_price_cents != null && `, ${formatBRL(o.main_price_cents)}`}
                      {o.upsell_price_cents != null && ` (popup ${formatBRL(o.upsell_price_cents)})`}
                    </p>
                    <StageRail stage={o.stage} compact />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground sm:justify-end">
                    <span>{o.candidates === 1 ? "1 minerada" : `${o.candidates} mineradas`}</span>
                    <span>{o.creatives === 1 ? "1 criativo" : `${o.creatives} criativos`}</span>
                    {o.published ? (
                      <a href={o.pageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-success hover:underline">
                        No ar <ExternalLink className="size-3.5" aria-hidden="true" />
                        <span className="sr-only">(abre a página de vendas)</span>
                      </a>
                    ) : (
                      <span>{o.hasSalesPage ? "Página pronta, fora do ar" : "Sem página"}</span>
                    )}
                    <span className="tabular">{formatRelative(o.updated_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </PageBody>
    </>
  );
}

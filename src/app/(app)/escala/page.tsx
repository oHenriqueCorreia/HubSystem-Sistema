import type { Metadata } from "next";
import Link from "next/link";
import { Download, ExternalLink, Globe, ImageOff, Radar, Rocket } from "lucide-react";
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
            <Button variant="outline" asChild>
              <Link href="/escala/instalar">
                <Download aria-hidden="true" /> Instalar no computador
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
                <li key={o.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 p-4 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-x-6">
                  <div className="row-span-2 aspect-[4/5] w-[4.5rem] overflow-hidden rounded-md bg-muted sm:row-span-1">
                    {o.winner?.thumb_url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- foto no armazenamento do Supabase
                      <img src={o.winner.thumb_url} alt="" width={640} height={800} loading="lazy" decoding="async" className="size-full object-cover object-top" />
                    ) : (
                      <span className="grid size-full place-items-center text-muted-foreground">
                        <ImageOff className="size-5" aria-hidden="true" />
                      </span>
                    )}
                  </div>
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
                    {o.winner && (
                      <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                        <span className="text-muted-foreground">Original:</span>
                        {o.winner.price_text && <span className="font-medium tabular">{o.winner.price_text}</span>}
                        {o.winner.landing_url && o.winner.landing_domain ? (
                          <a href={o.winner.landing_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-w-0 items-center gap-1 underline-offset-2 hover:underline">
                            <Globe className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate" translate="no">{o.winner.landing_domain}</span>
                            <span className="sr-only">(abre o site da oferta original)</span>
                          </a>
                        ) : (
                          <span className="text-muted-foreground">{o.winner.advertiser}</span>
                        )}
                      </p>
                    )}
                    <StageRail stage={o.stage} compact />
                  </div>
                  <div className="col-start-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground sm:col-start-3 sm:justify-end">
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

import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/dal";
import { siteUrl } from "@/lib/escala";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { OFFER_KINDS } from "@/domain/escala";
import { formatBRL } from "@/domain/shared/money";
import { getOffer } from "@/features/escala/queries";
import { StageRail } from "@/features/escala/components/stage-rail";
import { OfferChecklist, OfferForm } from "@/features/escala/components/offer-form";
import { CandidatesPanel } from "@/features/escala/components/candidates-panel";
import { PagesPanel } from "@/features/escala/components/pages-panel";
import { AdTextPanel, CreativesPanel } from "@/features/escala/components/creatives-panel";
import { DeleteOffer, OfferTabs, PublishControl, type OfferTab } from "@/features/escala/components/offer-actions";

export const metadata: Metadata = { title: "Oferta · Escala" };

const TABS: OfferTab[] = ["oferta", "mineracao", "paginas", "criativos", "anuncio"];

export default async function OfertaPage({ params, searchParams }: PageProps<"/escala/[id]">) {
  const user = await requirePermission("escala.read");
  const canEdit = Boolean(user.permissions["escala.manage"]);
  const { id } = await params;
  const aba = (await searchParams).aba;
  const tab: OfferTab = TABS.includes(aba as OfferTab) ? (aba as OfferTab) : "oferta";
  const data = await getOffer(id);
  if (!data) notFound();
  const { offer, candidates, files, creatives } = data;
  const site = siteUrl();

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Escala", href: "/escala" }, { label: offer.name }]}
        title={offer.name}
        description={[
          OFFER_KINDS[offer.kind],
          offer.niche,
          offer.main_price_cents != null ? formatBRL(offer.main_price_cents) : null,
          offer.upsell_price_cents != null ? `popup ${formatBRL(offer.upsell_price_cents)}` : null,
        ]
          .filter(Boolean)
          .join(", ")}
        actions={canEdit && <DeleteOffer offer={offer} />}
      />
      <PageBody className="grid gap-5">
        <div className="grid gap-4 rounded-lg border bg-surface p-4">
          <StageRail offerId={offer.id} stage={offer.stage} canEdit={canEdit} />
          <div className="border-t pt-3">
            <PublishControl offer={offer} canEdit={canEdit} />
          </div>
        </div>

        <Suspense>
          <OfferTabs counts={{ mineracao: candidates.length, criativos: creatives.length }} />
        </Suspense>

        {tab === "oferta" && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <OfferForm offer={offer} canEdit={canEdit} siteUrl={site} />
            <OfferChecklist offer={offer} canEdit={canEdit} />
          </div>
        )}
        {tab === "mineracao" && <CandidatesPanel offerId={offer.id} candidates={candidates} canEdit={canEdit} />}
        {tab === "paginas" && <PagesPanel offer={offer} orgId={offer.organization_id} files={files} canEdit={canEdit} />}
        {tab === "criativos" && <CreativesPanel offerId={offer.id} orgId={offer.organization_id} creatives={creatives} files={files} canEdit={canEdit} />}
        {tab === "anuncio" && <AdTextPanel offerId={offer.id} adText={offer.ad_text} canEdit={canEdit} />}
      </PageBody>
    </>
  );
}

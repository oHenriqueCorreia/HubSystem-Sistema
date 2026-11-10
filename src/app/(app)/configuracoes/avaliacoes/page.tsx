import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/dal";
import { publicEnv } from "@/lib/env";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { getReviewPage, getReviewStats, listReviewFeedback } from "@/features/reviews/queries";
import { FeedbackList, ReviewSettingsForm, ReviewStatsRow } from "@/features/reviews/components/review-settings";

export const metadata: Metadata = { title: "Avaliações" };

export default async function AvaliacoesPage() {
  const user = await requirePermission("crm.leads.read");
  const [page, stats, feedback] = await Promise.all([getReviewPage(), getReviewStats(30), listReviewFeedback()]);
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Configurações" }, { label: "Avaliações" }]}
        title="Avaliações no Google"
        description="Uma página para seus clientes darem nota e irem direto à avaliação no Google. Recados de quem não gostou chegam só para você."
      />
      <PageBody className="grid gap-8">
        {page && <ReviewStatsRow stats={stats} />}
        <ReviewSettingsForm page={page} orgName={user.organizationName} siteUrl={publicEnv.NEXT_PUBLIC_SITE_URL} canEdit={Boolean(user.permissions["admin.settings"])} />
        <FeedbackList items={feedback} canHandle={Boolean(user.permissions["crm.leads.update"])} />
      </PageBody>
    </>
  );
}

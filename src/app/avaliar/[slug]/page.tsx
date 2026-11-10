import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SLUG_RE } from "@/domain/reviews";
import { getPublicReviewPage } from "@/features/reviews/queries";
import { PublicReview } from "@/features/reviews/components/public-review";

// Página do cliente final da empresa: sem marca do HubSystem, sem login, fora da busca.
export async function generateMetadata({ params }: PageProps<"/avaliar/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = SLUG_RE.test(slug) ? await getPublicReviewPage(slug) : null;
  return { title: { absolute: page ? `Avalie ${page.business_name}` : "Avaliação" }, robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function AvaliarPage({ params }: PageProps<"/avaliar/[slug]">) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) notFound();
  const page = await getPublicReviewPage(slug);
  if (!page) notFound();
  return (
    <main id="conteudo" className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-6 px-4 py-10">
      <header className="grid gap-2 text-center">
        <h1 className="text-2xl font-semibold break-words text-balance">{page.business_name}</h1>
        {page.intro && <p className="text-pretty text-muted-foreground">{page.intro}</p>}
      </header>
      <PublicReview slug={page.slug} businessName={page.business_name} googleUrl={page.google_review_url} />
    </main>
  );
}

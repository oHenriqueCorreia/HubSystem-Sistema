import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Bookmark, Download, Radar } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/dal";
import { siteUrl } from "@/lib/escala";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/states";
import { formatDateTime } from "@/domain/shared/dates";
import { RADAR_COUNTRIES } from "@/domain/escala-radar";
import { listSkillKeys } from "@/features/escala/queries";
import { listRadar, parseRadarFilters, radarLive, type RadarTab } from "@/features/escala/radar-queries";
import { RadarSearch } from "@/features/escala/components/radar-search";
import { RadarFilters } from "@/features/escala/components/radar-filters";
import { RadarList } from "@/features/escala/components/radar-list";
import { SaveOfferDialog } from "@/features/escala/components/save-offer-dialog";
import { SkillConnect } from "@/features/escala/components/skill-connect";

export const metadata: Metadata = { title: "Escala" };

const TABS: { key: RadarTab; label: string }[] = [
  { key: "encontradas", label: "Encontradas" },
  { key: "salvas", label: "Salvas" },
  { key: "descartadas", label: "Descartadas" },
];

export default async function EscalaPage({ searchParams }: PageProps<"/escala">) {
  const user = await requirePermission("escala.read");
  const canEdit = Boolean(user.permissions["escala.manage"]);
  const filters = parseRadarFilters(await searchParams);
  const [{ items, runs, niches, savedCount }, live, keys] = await Promise.all([listRadar(filters), radarLive(), canEdit ? listSkillKeys() : Promise.resolve([])]);
  // A rodada da busca em andamento ainda não tem contagem: mostra a última fechada.
  const openRun = live.job && (live.job.status === "pendente" || live.job.status === "rodando") ? live.job.run_id : null;
  const last = runs.find((r) => r.id !== openRun);
  const saved = filters.aba === "salvas";

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Trabalho" }, { label: "Escala" }]}
        title="Escala"
        description="Ofertas escaladas que o Claude acha na Biblioteca de Anúncios, no Brasil e na América Latina, com a foto do criativo, o site e o preço. Salve as que interessam: ele conta os anúncios delas todo dia para você ver se compensa escalar."
        actions={
          <>
            {canEdit && <SaveOfferDialog />}
            <Button variant="outline" asChild>
              <Link href="/escala/instalar">
                <Download aria-hidden="true" /> Instalar no computador
              </Link>
            </Button>
            {canEdit && <SkillConnect keys={keys} siteUrl={siteUrl()} />}
          </>
        }
      />
      <PageBody className="grid gap-5">
        <RadarSearch initialJob={live.job} initialCollectors={live.collectors} canEdit={canEdit} />

        <nav aria-label="Ofertas" className="flex gap-1 border-b">
          {TABS.map((t) => {
            const active = filters.aba === t.key;
            return (
              <Link
                key={t.key}
                href={t.key === "encontradas" ? "/escala" : `/escala?aba=${t.key}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "border-signal text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.key === "salvas" && <Bookmark className="size-3.5" aria-hidden="true" />}
                {t.label}
                {t.key === "salvas" && savedCount > 0 && <span className="rounded-full bg-signal-soft px-1.5 text-xs text-signal tabular">{savedCount}</span>}
              </Link>
            );
          })}
        </nav>

        {!saved && last ? (
          <p className="text-sm text-muted-foreground">
            Última varredura em <span className="text-foreground">{formatDateTime(last.created_at)}</span>: {last.found === 1 ? "1 oferta vista" : `${last.found} ofertas vistas`},{" "}
            {last.new_count === 1 ? "1 nova" : `${last.new_count} novas`}
            {last.countries.length > 0 && `, em ${last.countries.map((c) => RADAR_COUNTRIES[c as keyof typeof RADAR_COUNTRIES] ?? c).join(", ")}`}.
          </p>
        ) : null}

        <Suspense>
          <RadarFilters niches={niches} saved={saved} />
        </Suspense>

        {saved && items.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="Nenhuma oferta salva ainda"
            description="Clique em Salvar numa oferta encontrada, ou em Salvar oferta pelo link para uma que você viu no Instagram. O Claude conta os anúncios dela todo dia e aqui aparece quanto ela subiu em 1, 3 e 6 dias."
          />
        ) : !saved && !last && !openRun ? (
          <EmptyState
            icon={Radar}
            title="O Radar ainda não rodou"
            description={
              <>
                Conecte o Claude (Instalar no computador) e clique em <strong>Buscar ofertas agora</strong>. Ele também faz uma rodada sozinho todo dia às 8h enquanto o computador estiver ligado com o app do Claude aberto.
              </>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Radar}
            title="Nenhuma oferta com estes filtros"
            description="Tente outro período, todos os países ou desligue “Low ticket” e “Com site próprio”. Uma busca em andamento vai somando ofertas aqui."
          />
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {items.length === 1 ? "1 oferta" : `${items.length} ofertas`}
              {saved
                ? ", da salva mais recente para a mais antiga. O Claude confere cada uma uma vez por dia."
                : ", da mais escalada para a menos. A pontuação soma anúncios no mesmo criativo, tempo rodando, crescimento, anúncios da página, low ticket e site próprio."}
            </p>
            <RadarList items={items} canEdit={canEdit} />
          </>
        )}
      </PageBody>
    </>
  );
}

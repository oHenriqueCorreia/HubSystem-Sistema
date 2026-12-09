import type { Metadata } from "next";
import { Suspense } from "react";
import { Radar } from "lucide-react";
import { requirePermission } from "@/lib/auth/dal";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/states";
import { formatDateTime } from "@/domain/shared/dates";
import { RADAR_COUNTRIES } from "@/domain/escala-radar";
import { listRadar, parseRadarFilters, radarLive } from "@/features/escala/radar-queries";
import { RadarSearch } from "@/features/escala/components/radar-search";
import { RadarFilters } from "@/features/escala/components/radar-filters";
import { RadarList } from "@/features/escala/components/radar-list";

export const metadata: Metadata = { title: "Radar · Escala" };

export default async function RadarPage({ searchParams }: PageProps<"/escala/radar">) {
  const user = await requirePermission("escala.read");
  const canEdit = Boolean(user.permissions["escala.manage"]);
  const filters = parseRadarFilters(await searchParams);
  const [{ items, runs, niches }, live] = await Promise.all([listRadar(filters), radarLive()]);
  // A rodada da busca em andamento ainda não tem contagem: mostra a última fechada.
  const openRun = live.job && (live.job.status === "pendente" || live.job.status === "rodando") ? live.job.run_id : null;
  const last = runs.find((r) => r.id !== openRun);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Escala", href: "/escala" }, { label: "Radar" }]}
        title="Radar de ofertas escaladas"
        description="O Claude varre a Biblioteca de Anúncios no Brasil e na América Latina e traz para cá as ofertas que estão escalando, com a foto do criativo, o site e o preço. Foco em low ticket com site próprio."
      />
      <PageBody className="grid gap-5">
        <RadarSearch initialJob={live.job} initialCollectors={live.collectors} canEdit={canEdit} />

        {last ? (
          <p className="text-sm text-muted-foreground">
            Última varredura em <span className="text-foreground">{formatDateTime(last.created_at)}</span>: {last.found === 1 ? "1 oferta vista" : `${last.found} ofertas vistas`},{" "}
            {last.new_count === 1 ? "1 nova" : `${last.new_count} novas`}
            {last.countries.length > 0 && `, em ${last.countries.map((c) => RADAR_COUNTRIES[c as keyof typeof RADAR_COUNTRIES] ?? c).join(", ")}`}.
          </p>
        ) : null}

        <Suspense>
          <RadarFilters niches={niches} />
        </Suspense>

        {!last && !openRun ? (
          <EmptyState
            icon={Radar}
            title="O radar ainda não rodou"
            description={
              <>
                Conecte o Claude (Escala → Instalar no computador) e clique em <strong>Buscar ofertas agora</strong>. Ele também faz uma rodada sozinho todo dia às 8h enquanto o computador estiver ligado com o app do Claude aberto.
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
              {items.length === 1 ? "1 oferta" : `${items.length} ofertas`}, da mais escalada para a menos. A pontuação soma anúncios no mesmo criativo, tempo rodando, crescimento desde a última rodada, anúncios da página, low ticket e site próprio.
            </p>
            <RadarList items={items} canEdit={canEdit} />
          </>
        )}
      </PageBody>
    </>
  );
}

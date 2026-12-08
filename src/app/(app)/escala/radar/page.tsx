import type { Metadata } from "next";
import { Suspense } from "react";
import { Radar } from "lucide-react";
import { requirePermission } from "@/lib/auth/dal";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/states";
import { formatDateTime } from "@/domain/shared/dates";
import { RADAR_COUNTRIES } from "@/domain/escala-radar";
import { listRadar, parseRadarFilters } from "@/features/escala/radar-queries";
import { RadarFilters } from "@/features/escala/components/radar-filters";
import { RadarList } from "@/features/escala/components/radar-list";

export const metadata: Metadata = { title: "Radar · Escala" };

export default async function RadarPage({ searchParams }: PageProps<"/escala/radar">) {
  const user = await requirePermission("escala.read");
  const canEdit = Boolean(user.permissions["escala.manage"]);
  const filters = parseRadarFilters(await searchParams);
  const { items, runs, niches } = await listRadar(filters);
  const last = runs[0];

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Escala", href: "/escala" }, { label: "Radar" }]}
        title="Radar de ofertas escaladas"
        description="A skill /escala varre a Biblioteca de Anúncios todo dia de manhã, no Brasil e na América Latina, e traz para cá as ofertas que estão escalando. Foco em low ticket com site próprio."
      />
      <PageBody className="grid gap-5">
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

        {!last ? (
          <EmptyState
            icon={Radar}
            title="O radar ainda não rodou"
            description={
              <>
                Depois de conectar a skill (Escala → Conectar a skill), rode <code translate="no">/escala radar</code> no Claude Code. Para rodar sozinho todo dia, peça{" "}
                <code translate="no">/escala radar agendar</code>: a varredura fica marcada para as 8h no seu computador.
              </>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Radar}
            title="Nenhuma oferta com estes filtros"
            description="Tente outro período, todos os países ou desligue “Low ticket” e “Com site próprio”."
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

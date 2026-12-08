"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Eye, EyeOff, ExternalLink, Library, LoaderCircle, Rocket, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { formatBRL } from "@/domain/shared/money";
import { adsTrend, isLowTicket, RADAR_COUNTRIES, RADAR_STATUS } from "@/domain/escala-radar";
import { radarToOffer, setRadarStatus } from "../radar-actions";
import type { RadarItem } from "../radar-queries";

function daysRunning(since: string | null): number | null {
  if (!since) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(`${since}T12:00:00Z`).getTime()) / 86_400_000));
}

function Trend({ item }: { item: RadarItem }) {
  const t = adsTrend(item.ads_count, item.prev_ads_count);
  if (t.kind === "nova")
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-signal">
        <Sparkles className="size-3" aria-hidden="true" /> Nova no radar
      </span>
    );
  if (t.kind === "igual") return <span className="text-xs text-muted-foreground">Estável desde a última rodada</span>;
  const up = t.kind === "subiu";
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("text-xs font-medium tabular", up ? "text-success" : "text-muted-foreground")}>
      <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        {up ? "+" : "−"}
        {Math.abs(t.delta)}
      </span>{" "}
      desde a última rodada
    </span>
  );
}

function RadarRow({ item, canEdit, rank }: { item: RadarItem; canEdit: boolean; rank: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const days = daysRunning(item.active_since);

  function status(next: "novo" | "acompanhando" | "descartado") {
    startTransition(async () => {
      const res = await setRadarStatus({ id: item.id, status: next });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      router.refresh();
    });
  }

  function toOffer() {
    startTransition(async () => {
      const res = await radarToOffer({ id: item.id });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      router.push(`/escala/${res.data.id}?aba=mineracao`);
    });
  }

  return (
    <li className={cn("grid gap-4 p-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_9rem] sm:items-start", pending && "opacity-60")}>
      <div className="flex items-center gap-3 sm:grid sm:justify-items-center sm:gap-0.5">
        <span className="text-xs text-muted-foreground tabular" aria-label={`Posição ${rank}`}>
          {rank}º
        </span>
        <span
          className={cn(
            "grid size-11 place-items-center rounded-full border-2 text-sm font-semibold tabular",
            item.score >= 70 ? "border-signal text-foreground" : item.score >= 45 ? "border-signal/50 text-foreground" : "border-border text-muted-foreground",
          )}
          title="Pontuação de escala (0 a 100)"
        >
          {item.score}
        </span>
      </div>

      <div className="grid min-w-0 gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="truncate font-semibold">{item.advertiser}</p>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{RADAR_COUNTRIES[item.country] ?? item.country}</span>
          {item.niche && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{item.niche}</span>}
          {item.status !== "novo" && (
            <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", item.status === "acompanhando" ? "bg-signal-soft text-signal" : "bg-muted text-muted-foreground")}>
              {RADAR_STATUS[item.status]}
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {item.landing_domain ? (
            <span translate="no">{item.landing_domain}</span>
          ) : (
            <span>Sem site próprio</span>
          )}
          {item.price_text && <>, {item.price_text}</>}
          {item.price_brl_cents != null && isLowTicket(item.price_brl_cents) && !item.price_text.includes("R$") && <> (≈ {formatBRL(item.price_brl_cents)})</>}
          {item.format && <>, {item.format}</>}
        </p>
        {item.hook && <p className="text-sm">“{item.hook}”</p>}
        {item.summary && <p className="line-clamp-2 text-sm text-muted-foreground">{item.summary}</p>}
        <div className="mt-1 flex flex-wrap gap-1.5">
          {item.library_url && (
            <Button variant="ghost" size="sm" asChild>
              <a href={item.library_url} target="_blank" rel="noopener noreferrer nofollow">
                <Library aria-hidden="true" /> Ver na Biblioteca
              </a>
            </Button>
          )}
          {item.landing_url && (
            <Button variant="ghost" size="sm" asChild>
              <a href={item.landing_url} target="_blank" rel="noopener noreferrer nofollow">
                <ExternalLink aria-hidden="true" /> Abrir site
              </a>
            </Button>
          )}
          {item.offer_id ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/escala/${item.offer_id}`}>
                <Rocket aria-hidden="true" /> Abrir oferta
              </Link>
            </Button>
          ) : (
            canEdit && (
              <>
                <Button variant="outline" size="sm" onClick={toOffer} disabled={pending}>
                  {pending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Rocket aria-hidden="true" />} Remodelar esta oferta
                </Button>
                {item.status === "acompanhando" ? (
                  <Button variant="ghost" size="sm" onClick={() => status("novo")} disabled={pending}>
                    <EyeOff aria-hidden="true" /> Parar de acompanhar
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => status("acompanhando")} disabled={pending}>
                    <Eye aria-hidden="true" /> Acompanhar
                  </Button>
                )}
                {item.status === "descartado" ? (
                  <Button variant="ghost" size="sm" onClick={() => status("novo")} disabled={pending}>
                    Restaurar
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => status("descartado")} disabled={pending}>
                    Descartar
                  </Button>
                )}
              </>
            )
          )}
        </div>
      </div>

      <div className="grid gap-0.5 sm:text-right">
        <p className="text-2xl font-semibold leading-none tabular">{item.ads_count ?? "—"}</p>
        <p className="text-xs text-muted-foreground">anúncios no mesmo criativo</p>
        <Trend item={item} />
        <p className="text-xs text-muted-foreground tabular">
          {days != null ? (days >= 7 ? `Rodando há ${days} dias` : `Começou há ${days} ${days === 1 ? "dia" : "dias"}`) : "Início não informado"}
        </p>
        {item.page_ads != null && <p className="text-xs text-muted-foreground tabular">{item.page_ads} ativos na página</p>}
      </div>
    </li>
  );
}

export function RadarList({ items, canEdit }: { items: RadarItem[]; canEdit: boolean }) {
  return (
    <ol className="divide-y rounded-lg border bg-surface" aria-label="Ofertas escaladas, da mais forte para a mais fraca">
      {items.map((item, i) => (
        <RadarRow key={item.id} item={item} canEdit={canEdit} rank={i + 1} />
      ))}
    </ol>
  );
}

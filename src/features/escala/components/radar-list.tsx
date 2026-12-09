"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Eye, EyeOff, Globe, ImageOff, Library, LoaderCircle, MoreHorizontal, Rocket, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatBRL } from "@/domain/shared/money";
import { adsTrend, RADAR_COUNTRIES, RADAR_STATUS } from "@/domain/escala-radar";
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

  const price = item.price_text
    ? item.price_text
    : item.price_brl_cents != null
      ? formatBRL(item.price_brl_cents)
      : null;
  const approx = item.price_brl_cents != null && item.price_text && !item.price_text.includes("R$") ? formatBRL(item.price_brl_cents) : null;

  return (
    <li className={cn("flex flex-col overflow-hidden rounded-lg border bg-surface", pending && "opacity-60")}>
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        {item.thumb_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto no armazenamento do Supabase, tamanho já reduzido pela skill
          <img src={item.thumb_url} alt={`Criativo de ${item.advertiser}`} width={640} height={800} loading="lazy" decoding="async" className="size-full object-cover object-top" />
        ) : (
          <div className="grid size-full place-items-center p-6 text-center text-sm text-muted-foreground">
            <span>
              <ImageOff className="mx-auto mb-2 size-6" aria-hidden="true" />
              Sem foto do criativo ainda. A próxima busca traz.
            </span>
          </div>
        )}
        <span
          className={cn(
            "absolute left-2 top-2 grid size-10 place-items-center rounded-full border-2 bg-surface/95 text-sm font-semibold tabular shadow-sm",
            item.score >= 70 ? "border-signal" : item.score >= 45 ? "border-signal/50" : "border-border text-muted-foreground",
          )}
          title="Pontuação de escala (0 a 100)"
          aria-label={`${rank}º lugar, pontuação ${item.score} de 100`}
        >
          {item.score}
        </span>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2.5 pt-10 text-white">
          <p className="text-2xl font-semibold leading-none tabular">{item.ads_count ?? "—"}</p>
          <p className="text-xs text-white/85">anúncios no mesmo criativo</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="grid gap-1">
          <p className="truncate font-semibold" title={item.advertiser}>
            {item.advertiser}
          </p>
          <div className="flex flex-wrap gap-1">
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{RADAR_COUNTRIES[item.country] ?? item.country}</span>
            {item.niche && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{item.niche}</span>}
            {item.status !== "novo" && (
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", item.status === "acompanhando" ? "bg-signal-soft text-signal" : "bg-muted text-muted-foreground")}>
                {RADAR_STATUS[item.status]}
              </span>
            )}
          </div>
        </div>

        <div className="grid gap-0.5">
          {price ? (
            <p className="text-lg font-semibold leading-tight tabular">
              {price}
              {approx && <span className="ml-1 text-sm font-normal text-muted-foreground">(≈ {approx})</span>}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Preço não encontrado</p>
          )}
          {item.landing_url && item.landing_domain ? (
            <a
              href={item.landing_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex min-w-0 items-center gap-1 text-sm text-foreground underline-offset-2 hover:underline"
            >
              <Globe className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate" translate="no">
                {item.landing_domain}
              </span>
              <span className="sr-only">(abre o site da oferta)</span>
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">Sem site próprio</p>
          )}
        </div>

        <div className="grid gap-0.5 text-xs text-muted-foreground">
          <Trend item={item} />
          <p className="tabular">
            {days != null ? (days >= 7 ? `Rodando há ${days} dias` : `Começou há ${days} ${days === 1 ? "dia" : "dias"}`) : "Início não informado"}
            {item.page_ads != null && `, ${item.page_ads} ativos na página`}
          </p>
        </div>

        {(item.hook || item.summary || item.ad_text) && <p className="line-clamp-3 text-sm text-muted-foreground">{item.hook ? `“${item.hook}”` : item.summary || item.ad_text}</p>}

        <div className="mt-auto flex flex-wrap gap-1 pt-1">
          {item.offer_id ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/escala/${item.offer_id}`}>
                <Rocket aria-hidden="true" /> Abrir oferta
              </Link>
            </Button>
          ) : (
            canEdit && (
              <Button variant="outline" size="sm" onClick={toOffer} disabled={pending}>
                {pending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Rocket aria-hidden="true" />} Remodelar
              </Button>
            )
          )}
          {item.library_url && (
            <Button variant="ghost" size="sm" asChild>
              <a href={item.library_url} target="_blank" rel="noopener noreferrer nofollow">
                <Library aria-hidden="true" /> Biblioteca
              </a>
            </Button>
          )}
          {canEdit && !item.offer_id && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" aria-label={`Mais ações para ${item.advertiser}`} disabled={pending}>
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {item.status === "acompanhando" ? (
                  <DropdownMenuItem onSelect={() => status("novo")}>
                    <EyeOff aria-hidden="true" /> Parar de acompanhar
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => status("acompanhando")}>
                    <Eye aria-hidden="true" /> Acompanhar
                  </DropdownMenuItem>
                )}
                {item.status === "descartado" ? (
                  <DropdownMenuItem onSelect={() => status("novo")}>Restaurar</DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => status("descartado")}>Descartar</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </li>
  );
}

export function RadarList({ items, canEdit }: { items: RadarItem[]; canEdit: boolean }) {
  return (
    <ol className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" aria-label="Ofertas escaladas, da mais forte para a mais fraca">
      {items.map((item, i) => (
        <RadarRow key={item.id} item={item} canEdit={canEdit} rank={i + 1} />
      ))}
    </ol>
  );
}

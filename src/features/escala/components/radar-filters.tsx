"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "cn";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RADAR_COUNTRIES, RADAR_PERIODS, RADAR_STATUS } from "@/domain/escala-radar";

const ALL = "todos";

/** Filtros do radar, guardados no endereço (dá para salvar e compartilhar o link). */
export function RadarFilters({ niches }: { niches: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value == null) next.delete(key);
    else next.set(key, value);
    startTransition(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  }

  const periodo = params.get("periodo") ?? "semana";
  const low = params.get("low") !== "0";
  const site = params.get("site") !== "0";
  const novas = params.get("novas") === "1";

  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 items-center rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active ? "border-signal bg-signal-soft text-foreground" : "border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground",
    );

  return (
    <div className={cn("grid gap-3", pending && "opacity-70")} aria-busy={pending}>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Período">
        {Object.entries(RADAR_PERIODS).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={periodo === k} className={chip(periodo === k)} onClick={() => set("periodo", k === "semana" ? null : k)}>
            {label}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
        <button type="button" aria-pressed={low} className={chip(low)} onClick={() => set("low", low ? "0" : null)}>
          Low ticket (até R$ 50)
        </button>
        <button type="button" aria-pressed={site} className={chip(site)} onClick={() => set("site", site ? "0" : null)}>
          Com site próprio
        </button>
        <button type="button" aria-pressed={novas} className={chip(novas)} onClick={() => set("novas", novas ? null : "1")}>
          Só novas no período
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3 sm:max-w-2xl">
        <Select value={params.get("pais") ?? ALL} onValueChange={(v) => set("pais", v === ALL ? null : v)}>
          <SelectTrigger className="w-full" aria-label="País">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos os países</SelectItem>
            {Object.entries(RADAR_COUNTRIES).map(([code, name]) => (
              <SelectItem key={code} value={code}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={params.get("nicho") ?? ALL} onValueChange={(v) => set("nicho", v === ALL ? null : v)}>
          <SelectTrigger className="w-full" aria-label="Nicho">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos os nichos</SelectItem>
            {niches.map((n) => (
              <SelectItem key={n} value={n}>
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={params.get("status") ?? "ativas"} onValueChange={(v) => set("status", v === "ativas" ? null : v)}>
          <SelectTrigger className="w-full" aria-label="Situação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ativas">Novas e acompanhadas</SelectItem>
            {Object.entries(RADAR_STATUS).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

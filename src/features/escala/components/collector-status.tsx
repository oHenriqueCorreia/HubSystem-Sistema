"use client";

import { useEffect, useState } from "react";
import { cn } from "cn";
import { collectorOnline } from "@/domain/escala-coletor";
import { formatRelative } from "@/domain/shared/dates";
import { getRadarLive } from "../radar-actions";
import type { RadarCollector } from "../radar-queries";

/** Agentes (Claude) que conferem os pedidos do Radar e quando passaram por último. */
export function CollectorStatus({ initial }: { initial: RadarCollector[] }) {
  const [collectors, setCollectors] = useState(initial);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(async () => {
      const res = await getRadarLive({});
      if (res.ok) setCollectors(res.data.collectors);
      setNow(Date.now());
    }, 10_000);
    return () => clearInterval(timer);
  }, []);

  if (collectors.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
        <span className="size-2 rounded-full bg-muted-foreground/40" aria-hidden="true" />
        O Claude ainda não conferiu os pedidos. Esta tela avisa sozinha quando ele passar.
      </p>
    );
  }

  return (
    <ul className="grid gap-1.5" aria-live="polite">
      {collectors.map((c) => {
        const on = collectorOnline(c.last_seen_at, now);
        return (
          <li key={c.id} className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className={cn("size-2 shrink-0 rounded-full", on ? "bg-success" : "bg-muted-foreground/40")} aria-hidden="true" />
            <span className="font-medium">{c.name}</span>
            <span className="text-muted-foreground">
              {c.status === "buscando" && on ? "buscando agora" : `${on ? "ativo" : "parado"}, conferiu os pedidos ${now - new Date(c.last_seen_at).getTime() < 60_000 ? "agora mesmo" : formatRelative(c.last_seen_at)}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

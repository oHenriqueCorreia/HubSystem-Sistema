"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Pause } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { OFFER_STAGES, STAGE_SEQUENCE, type OfferStage } from "@/domain/escala";
import { setOfferStage } from "../actions";

/**
 * Trilha das etapas do kit (Mineração → No ar). Etapas feitas ficam preenchidas;
 * quem pode editar clica numa etapa para mover a oferta.
 */
export function StageRail({ offerId, stage, canEdit, compact = false }: { offerId?: string; stage: OfferStage; canEdit?: boolean; compact?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const current = STAGE_SEQUENCE.indexOf(stage);
  const paused = stage === "pausada";

  function move(next: OfferStage) {
    if (!offerId || next === stage) return;
    startTransition(async () => {
      const res = await setOfferStage({ id: offerId, stage: next });
      if (!res.ok) return void toast.error(res.message);
      router.refresh();
    });
  }

  if (compact) {
    return (
      <span className="flex items-center gap-1" aria-label={`Etapa: ${OFFER_STAGES[stage]}`}>
        {STAGE_SEQUENCE.map((s, i) => (
          <span key={s} aria-hidden="true" className={cn("h-1.5 w-5 rounded-full", paused ? "bg-warning/50" : i <= current ? "bg-signal" : "bg-muted")} />
        ))}
        <span className={cn("ml-1.5 text-xs font-medium", paused ? "text-warning" : "text-foreground")}>{OFFER_STAGES[stage]}</span>
      </span>
    );
  }

  return (
    <div className="grid gap-2">
      <ol className={cn("grid grid-cols-5 gap-1.5", pending && "opacity-60")} aria-label="Etapas da oferta">
        {STAGE_SEQUENCE.map((s, i) => {
          const done = !paused && i < current;
          const active = !paused && i === current;
          const label = (
            <>
              <span className={cn("h-1.5 rounded-full", done || active ? "bg-signal" : "bg-muted", active && "ring-2 ring-signal/25")} aria-hidden="true" />
              <span className={cn("flex items-center gap-1 text-xs sm:text-sm", active ? "font-semibold text-foreground" : done ? "text-foreground" : "text-muted-foreground")}>
                {done && <Check className="size-3.5 text-signal" aria-hidden="true" />}
                {OFFER_STAGES[s]}
              </span>
            </>
          );
          return (
            <li key={s} aria-current={active ? "step" : undefined}>
              {canEdit ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => move(s)}
                  className="grid w-full gap-1.5 rounded-md p-1 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Mover para ${OFFER_STAGES[s]}`}
                >
                  {label}
                </button>
              ) : (
                <div className="grid gap-1.5 p-1">{label}</div>
              )}
            </li>
          );
        })}
      </ol>
      {paused && (
        <p className="flex items-center gap-1.5 text-sm text-warning">
          <Pause className="size-3.5" aria-hidden="true" /> Oferta pausada. Clique numa etapa para retomar.
        </p>
      )}
    </div>
  );
}

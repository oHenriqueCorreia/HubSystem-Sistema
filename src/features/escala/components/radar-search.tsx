"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, Search, Square } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { RADAR_COUNTRIES, type RadarCountry } from "@/domain/escala-radar";
import { AGENT_CHECK_MINUTES, buildPlan, collectorOnline, JOB_STATUS, MINUTES_PER_STEP, RADAR_NICHES, RADAR_NICHE_KEYS, RADAR_ROTATION, scheduledNiches, type RadarNiche } from "@/domain/escala-coletor";
import { formatRelative } from "@/domain/shared/dates";
import { cancelRadarSearch, getRadarLive, requestRadarSearch } from "../radar-actions";
import type { RadarCollector, RadarJob } from "../radar-queries";

const POLL_MS = 3000;
const SEARCH_COUNTRIES: RadarCountry[] = ["BR", "MX", "AR", "CO", "CL", "PE", "EC", "UY", "PY", "BO", "DO", "US"];

function isOpen(job: RadarJob | null): boolean {
  return job != null && (job.status === "pendente" || job.status === "rodando");
}

/** Tempo estimado: o Claude leva 1 a 2 minutos por pesquisa (abre a Biblioteca e os sites). */
function minutes(steps: number): string {
  const m = Math.max(1, Math.round(steps * MINUTES_PER_STEP));
  return m === 1 ? "1 minuto" : `${m} minutos`;
}

function chip(active: boolean) {
  return cn(
    "inline-flex min-h-8 items-center rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    active ? "border-signal bg-signal-soft font-medium text-foreground" : "border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground",
  );
}

/** Painel do topo do Radar: quando o Claude conferiu a fila, o botão de busca e o andamento ao vivo. */
export function RadarSearch({ initialJob, initialCollectors, canEdit }: { initialJob: RadarJob | null; initialCollectors: RadarCollector[]; canEdit: boolean }) {
  const router = useRouter();
  const [job, setJob] = useState(initialJob);
  const [collectors, setCollectors] = useState(initialCollectors);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const lastFound = useRef(initialJob?.found ?? 0);
  const jobRef = useRef(initialJob);

  const today = new Date();
  const [countries, setCountries] = useState<RadarCountry[]>(() => ["BR", ...RADAR_ROTATION[today.getDay()]]);
  const [niches, setNiches] = useState<RadarNiche[]>(() => scheduledNiches(today));
  const steps = buildPlan(countries, niches).length;

  const online = collectors.find((c) => collectorOnline(c.last_seen_at, now));
  const running = isOpen(job);

  // Enquanto há busca aberta, consulta o andamento e atualiza a lista quando chegam ofertas.
  // Sem busca, confere de vez em quando se o Claude passou pela fila.
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const res = await getRadarLive({});
      if (stop || !res.ok) return;
      setNow(Date.now());
      setCollectors(res.data.collectors);
      const prev = jobRef.current;
      const next = res.data.job;
      const finishedNow = isOpen(prev) && next != null && !isOpen(next);
      if ((next && next.found !== lastFound.current) || finishedNow) {
        lastFound.current = next?.found ?? 0;
        router.refresh();
      }
      if (finishedNow && next.status === "concluida") toast.success(`Busca concluída: ${next.found} ${next.found === 1 ? "oferta vista" : "ofertas vistas"}, ${next.new_count} ${next.new_count === 1 ? "nova" : "novas"}.`);
      if (finishedNow && next.status === "falhou") toast.error(next.message || "A busca falhou.");
      jobRef.current = next;
      setJob(next);
    };
    const timer = setInterval(tick, running ? POLL_MS : POLL_MS * 5);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [running, router]);

  function toggle<T>(list: T[], value: T, set: (v: T[]) => void) {
    set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  function start() {
    startTransition(async () => {
      const res = await requestRadarSearch({ countries, niches });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      setOpen(false);
      const live = await getRadarLive({});
      if (live.ok) {
        jobRef.current = live.data.job;
        setJob(live.data.job);
        lastFound.current = live.data.job?.found ?? 0;
      }
    });
  }

  function cancel() {
    if (!job) return;
    startTransition(async () => {
      const res = await cancelRadarSearch({ id: job.id });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      const next = { ...job, status: "cancelada" as const, finished_at: new Date().toISOString() };
      jobRef.current = next;
      setJob(next);
    });
  }

  const total = job?.plan.length ?? 0;
  const current = running && job?.status === "rodando" ? job.plan[Math.min(job.steps_done, total - 1)] : null;
  const percent = total ? Math.round((Math.min(job?.steps_done ?? 0, total) / total) * 100) : 0;

  return (
    <section aria-labelledby="radar-busca" className="grid gap-4 rounded-lg border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 id="radar-busca" className="font-semibold">
            Buscar ofertas
          </h2>
          <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
            <span className={cn("size-2 shrink-0 rounded-full", online ? "bg-success" : "bg-muted-foreground/40")} aria-hidden="true" />
            {online ? (
              <>
                {online.status === "buscando" ? "O Claude está buscando agora" : `O Claude conferiu os pedidos ${now - new Date(online.last_seen_at).getTime() < 60_000 ? "agora mesmo" : formatRelative(online.last_seen_at)}`}. Ele confere a cada {AGENT_CHECK_MINUTES} minutos.
              </>
            ) : collectors.length ? (
              <>O Claude não confere os pedidos desde {formatRelative(collectors[0].last_seen_at)}. Deixe o computador ligado com o app do Claude aberto.</>
            ) : (
              <>
                O Claude ainda não está conectado ao Radar.{" "}
                <Link href="/escala/instalar" className="font-medium text-foreground underline underline-offset-2">
                  Conectar o Claude
                </Link>
              </>
            )}
          </p>
        </div>
        {canEdit && !running && (
          <Button onClick={() => setOpen(true)}>
            <Search aria-hidden="true" /> Buscar ofertas agora
          </Button>
        )}
        {canEdit && running && (
          <Button variant="outline" onClick={cancel} disabled={pending}>
            {pending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Square aria-hidden="true" />} Cancelar busca
          </Button>
        )}
      </div>

      {job && (running || (job.finished_at && now - new Date(job.finished_at).getTime() < 6 * 3_600_000)) && (
        <div className="grid gap-2" aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            <p>
              <span className="font-medium">{JOB_STATUS[job.status]}</span>
              {job.origin === "agendada" && <span className="text-muted-foreground"> (rodada do dia)</span>}
              {current && (
                <span className="text-muted-foreground">
                  : {RADAR_COUNTRIES[current.pais as RadarCountry] ?? current.pais}, “{current.termo}”
                </span>
              )}
              {!current && job.message && <span className="text-muted-foreground">: {job.message}</span>}
            </p>
            <p className="tabular text-muted-foreground">
              {Math.min(job.steps_done, total)} de {total} pesquisas, {job.found} {job.found === 1 ? "oferta" : "ofertas"}
              {job.status === "concluida" && `, ${job.new_count} ${job.new_count === 1 ? "nova" : "novas"}`}
            </p>
          </div>
          <Progress value={job.status === "concluida" ? 100 : percent} aria-label="Andamento da busca" />
          {job.status === "pendente" && <p className="text-sm text-muted-foreground">O Claude começa na próxima vez que conferir os pedidos (até {AGENT_CHECK_MINUTES} minutos).</p>}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Buscar ofertas escaladas</DialogTitle>
            <DialogDescription>
              O Claude pesquisa termos de low ticket de cada nicho na Biblioteca de Anúncios dos países escolhidos, entra nos sites para ler o preço e traz a foto do criativo. O andamento aparece aqui enquanto ele trabalha.
            </DialogDescription>
          </DialogHeader>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Países</legend>
            <div className="flex flex-wrap gap-2">
              {SEARCH_COUNTRIES.map((c) => (
                <button key={c} type="button" aria-pressed={countries.includes(c)} className={chip(countries.includes(c))} onClick={() => toggle(countries, c, setCountries)}>
                  {RADAR_COUNTRIES[c]}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Nichos</legend>
            <div className="flex flex-wrap gap-2">
              {RADAR_NICHE_KEYS.map((n) => (
                <button key={n} type="button" aria-pressed={niches.includes(n)} className={chip(niches.includes(n))} onClick={() => toggle(niches, n, setNiches)}>
                  {RADAR_NICHES[n].label}
                </button>
              ))}
            </div>
          </fieldset>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {steps === 0
              ? "Escolha ao menos um país e um nicho."
              : `${steps} ${steps === 1 ? "pesquisa" : "pesquisas"}, cerca de ${minutes(steps)}.`}
            {countries.length > 6 && " No máximo 6 países por busca."}
            {steps > 0 && ` Começa quando o Claude conferir os pedidos (até ${AGENT_CHECK_MINUTES} minutos).`}
          </p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Fechar
            </Button>
            <Button onClick={start} disabled={pending || steps === 0 || countries.length > 6}>
              {pending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Search aria-hidden="true" />} Começar a busca
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

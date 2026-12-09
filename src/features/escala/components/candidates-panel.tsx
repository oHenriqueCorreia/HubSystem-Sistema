"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Crown, ExternalLink, ImageOff, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormAlert, FormField } from "@/components/app/form-field";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/states";
import { formatDate } from "@/domain/shared/dates";
import { candidateSchema, candidateScore } from "@/domain/escala";
import { addCandidate, chooseCandidate, deleteCandidate } from "../actions";
import type { Candidate } from "../queries";

function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www./, "");
  } catch {
    return "Landing page";
  }
}

const EMPTY = { advertiser: "", landingUrl: "", adsCount: "", activeSince: "", format: "", hook: "", summary: "", priceText: "", funnel: "" };

function AddCandidateDialog({ offerId }: { offerId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [v, setV] = useState(EMPTY);
  const set = (k: keyof typeof EMPTY, value: string) => setV((s) => ({ ...s, [k]: value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...v, adsCount: v.adsCount.trim() ? Number(v.adsCount.replace(/\D/g, "")) : null };
    const parsed = candidateSchema.safeParse(payload);
    if (!parsed.success) return void setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
    setErrors({});
    startTransition(async () => {
      const res = await addCandidate({ ...payload, offerId });
      if (!res.ok) return void setError(res.message);
      toast.success(res.message);
      setV(EMPTY);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus aria-hidden="true" /> Adicionar oferta minerada
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Oferta minerada</DialogTitle>
            <DialogDescription>O que você viu na Biblioteca de Anúncios. O sinal mais forte é a quantidade de anúncios usando o mesmo criativo.</DialogDescription>
          </DialogHeader>
          <FormAlert>{error}</FormAlert>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Página ou anunciante" error={errors.advertiser} required>
              <Input autoComplete="off" value={v.advertiser} onChange={(e) => set("advertiser", e.target.value)} />
            </FormField>
            <FormField label="Landing page" optional error={errors.landingUrl}>
              <Input type="url" inputMode="url" autoComplete="off" spellCheck={false} autoCapitalize="none" placeholder="https://" value={v.landingUrl} onChange={(e) => set("landingUrl", e.target.value)} />
            </FormField>
            <FormField label="Anúncios no mesmo criativo" optional error={errors.adsCount}>
              <Input inputMode="numeric" autoComplete="off" value={v.adsCount} onChange={(e) => set("adsCount", e.target.value)} />
            </FormField>
            <FormField label="Ativo desde" optional error={errors.activeSince}>
              <Input type="date" value={v.activeSince} onChange={(e) => set("activeSince", e.target.value)} />
            </FormField>
            <FormField label="Formato e duração" optional error={errors.format}>
              <Input placeholder="Ex.: vídeo 9:16, 2 min…" value={v.format} onChange={(e) => set("format", e.target.value)} />
            </FormField>
            <FormField label="Preço e funil" optional error={errors.priceText}>
              <Input placeholder="Ex.: R$ 9,90 + popup R$ 19…" value={v.priceText} onChange={(e) => set("priceText", e.target.value)} />
            </FormField>
          </div>
          <FormField label="Gancho dos 3 primeiros segundos" optional error={errors.hook}>
            <Input autoComplete="off" value={v.hook} onChange={(e) => set("hook", e.target.value)} />
          </FormField>
          <FormField label="Resumo do texto e do funil" optional error={errors.summary}>
            <Textarea rows={3} value={v.summary} onChange={(e) => set("summary", e.target.value)} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />} Adicionar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CandidatesPanel({ offerId, candidates, canEdit }: { offerId: string; candidates: Candidate[]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const ranked = [...candidates].map((c) => ({ ...c, score: candidateScore(c) })).sort((a, b) => Number(b.chosen) - Number(a.chosen) || b.score - a.score);

  function choose(id: string) {
    startTransition(async () => {
      const res = await chooseCandidate({ id, offerId });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">
          Ranking pelos sinais de escala do kit: anúncios no mesmo criativo e tempo rodando (7 dias ou mais). Marque uma como vencedora para remodelar.
        </p>
        {canEdit && <AddCandidateDialog offerId={offerId} />}
      </div>
      {ranked.length === 0 ? (
        <EmptyState title="Nada minerado ainda" description="A skill /escala registra aqui o que encontrar na Biblioteca de Anúncios. Você também pode adicionar à mão." />
      ) : (
        <ol className={cn("grid gap-3", pending && "opacity-70")}>
          {ranked.map((c, i) => (
            <li key={c.id} className={cn("grid grid-cols-[5rem_minmax(0,1fr)] gap-4 rounded-lg border bg-surface p-4 sm:grid-cols-[7rem_minmax(0,1fr)]", c.chosen && "border-signal ring-1 ring-signal/30")}>
              <div className="aspect-[4/5] overflow-hidden rounded-md bg-muted">
                {c.thumb_url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- foto no armazenamento do Supabase
                  <img src={c.thumb_url} alt={`Criativo de ${c.advertiser}`} width={640} height={800} loading="lazy" decoding="async" className="size-full object-cover object-top" />
                ) : (
                  <span className="grid size-full place-items-center text-muted-foreground">
                    <ImageOff className="size-5" aria-hidden="true" />
                    <span className="sr-only">Sem foto do criativo</span>
                  </span>
                )}
              </div>
              <div className="grid min-w-0 content-start gap-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="grid gap-0.5">
                  <p className="flex items-center gap-2 font-semibold">
                    <span className="text-sm text-muted-foreground tabular">{i + 1}.</span>
                    {c.advertiser}
                    {c.chosen && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-signal-soft px-2 py-0.5 text-xs font-medium text-signal">
                        <Crown className="size-3" aria-hidden="true" /> Vencedora
                      </span>
                    )}
                  </p>
                  {c.price_text && <p className="text-lg font-semibold leading-tight tabular">{c.price_text}</p>}
                  <p className="text-sm text-muted-foreground">
                    {c.ads_count != null ? `${c.ads_count} anúncios no criativo` : "Anúncios não informados"}
                    {c.active_since && `, ativo desde ${formatDate(c.active_since)}`}
                  </p>
                </div>
                <span className="text-sm font-medium tabular" title="Pontuação pelos sinais de escala (0 a 100)">
                  {c.score} pts
                </span>
              </div>
              {(c.hook || c.summary || c.format) && (
                <dl className="grid gap-1 text-sm">
                  {c.hook && (
                    <div>
                      <dt className="inline font-medium">Gancho: </dt>
                      <dd className="inline">{c.hook}</dd>
                    </div>
                  )}
                  {c.format && (
                    <div>
                      <dt className="inline font-medium">Formato: </dt>
                      <dd className="inline">{c.format}</dd>
                    </div>
                  )}
                  {c.summary && (
                    <div>
                      <dt className="sr-only">Resumo</dt>
                      <dd className="text-muted-foreground">{c.summary}</dd>
                    </div>
                  )}
                </dl>
              )}
              <div className="flex flex-wrap gap-2">
                {c.landing_url && (
                  <Button variant="ghost" size="sm" asChild>
                    <a href={c.landing_url} target="_blank" rel="noopener noreferrer nofollow">
                      <ExternalLink aria-hidden="true" /> <span translate="no">{siteName(c.landing_url)}</span>
                    </a>
                  </Button>
                )}
                {canEdit && !c.chosen && (
                  <Button variant="outline" size="sm" onClick={() => choose(c.id)} disabled={pending}>
                    <Crown aria-hidden="true" /> Marcar como vencedora
                  </Button>
                )}
                {canEdit && (
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="sm" aria-label={`Remover ${c.advertiser}`}>
                        <Trash2 aria-hidden="true" /> Remover
                      </Button>
                    }
                    title="Remover esta oferta minerada?"
                    description={`${c.advertiser} sai do ranking.`}
                    confirmLabel="Remover"
                    onConfirm={async () => {
                      const res = await deleteCandidate({ id: c.id, offerId });
                      if (!res.ok) {
                        toast.error(res.message);
                        return false;
                      }
                      router.refresh();
                    }}
                  />
                )}
              </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

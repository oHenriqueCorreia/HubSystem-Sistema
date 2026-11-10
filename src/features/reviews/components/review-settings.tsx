"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleCheck, Copy, ExternalLink, LoaderCircle, Phone, Star } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { FormAlert, FormField } from "@/components/app/form-field";
import { formatDateTime } from "@/domain/shared/dates";
import { reviewSettingsSchema, slugify } from "@/domain/reviews";
import { saveReviewPage, setFeedbackHandled } from "../actions";
import type { ReviewFeedback, ReviewPage } from "../queries";

type FormValues = z.input<typeof reviewSettingsSchema>;

export function ReviewSettingsForm({ page, orgName, siteUrl, canEdit }: { page: ReviewPage | null; orgName: string; siteUrl: string; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(reviewSettingsSchema),
    defaultValues: {
      slug: page?.slug ?? slugify(orgName),
      businessName: page?.business_name ?? orgName,
      google: page?.google_review_url ?? "",
      intro: page?.intro ?? "",
      enabled: page?.enabled ?? true,
    },
  });
  const link = page ? `${siteUrl.replace(/\/$/, "")}/avaliar/${page.slug}` : null;

  function submit(v: FormValues) {
    setError(null);
    startTransition(async () => {
      const res = await saveReviewPage(v);
      if (!res.ok) {
        setError(res.message);
        for (const [k, msgs] of Object.entries(res.fieldErrors ?? {})) form.setError(k as keyof FormValues, { message: msgs[0] });
        return;
      }
      toast.success(res.message);
      router.refresh();
    });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  }

  return (
    <div className="grid gap-6">
      {link && (
        <section aria-labelledby="link-avaliacao" className="grid gap-2 rounded-md border bg-surface p-4">
          <h2 id="link-avaliacao" className="text-sm font-semibold">
            Link para enviar aos clientes
          </h2>
          <p className="text-sm break-all">{link}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={copy}>
              <Copy aria-hidden="true" /> Copiar link
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <a href={link} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" /> Abrir página
              </a>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Nas campanhas, automações e respostas rápidas, escreva <code translate="no">{"{link_avaliacao}"}</code> para o sistema colocar este link. Para reativar a base de clientes: importe a lista em CRM → Importar marcando a autorização e crie uma campanha com essa variável.
          </p>
        </section>
      )}

      <form onSubmit={form.handleSubmit(submit)} noValidate className="grid max-w-lg gap-4">
        <FormAlert>{error}</FormAlert>
        <fieldset disabled={!canEdit || pending} className="grid gap-4">
          <FormField label="Nome da empresa na página" error={form.formState.errors.businessName?.message} required>
            <Input autoComplete="organization" {...form.register("businessName")} />
          </FormField>
          <FormField label="Endereço da página" hint={`${siteUrl.replace(/\/$/, "")}/avaliar/…`} error={form.formState.errors.slug?.message} required>
            <Input spellCheck={false} autoCapitalize="none" autoComplete="off" {...form.register("slug")} />
          </FormField>
          <FormField
            label="Link de avaliação do Google"
            hint="No Perfil da Empresa no Google, use “Pedir avaliações” e cole o link. Também aceita o Place ID (começa com ChIJ)."
            error={form.formState.errors.google?.message}
          >
            <Input spellCheck={false} autoCapitalize="none" autoComplete="off" inputMode="url" placeholder="https://g.page/r/…/review" {...form.register("google")} />
          </FormField>
          <FormField label="Mensagem no topo da página" optional error={form.formState.errors.intro?.message}>
            <Textarea rows={3} placeholder="Ex.: Obrigado por escolher a gente! Como foi o atendimento…" {...form.register("intro")} />
          </FormField>
          <Controller
            control={form.control}
            name="enabled"
            render={({ field }) => (
              <div className="flex items-center gap-3">
                <Switch id="review-enabled" checked={field.value} onCheckedChange={field.onChange} />
                <Label htmlFor="review-enabled">Página no ar</Label>
              </div>
            )}
          />
        </fieldset>
        {canEdit ? (
          <Button type="submit" disabled={pending} className="justify-self-start">
            {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />} Salvar página
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">Só administradores alteram a página.</p>
        )}
        <p className="max-w-prose text-xs text-muted-foreground">
          Todas as notas veem o botão de avaliar no Google, como exige a política do Google. Quem dá nota baixa pode também deixar um recado direto para a empresa, que aparece abaixo.
        </p>
      </form>
    </div>
  );
}

export function ReviewStatsRow({ stats }: { stats: { opened: number; rated: number; average: number | null; googleClicks: number; days: number } }) {
  const items = [
    { label: "Visitas à página", value: String(stats.opened) },
    { label: "Notas dadas", value: String(stats.rated) },
    { label: "Média das notas", value: stats.average === null ? "—" : stats.average.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) },
    { label: "Foram ao Google", value: String(stats.googleClicks) },
  ];
  return (
    <section aria-labelledby="resultado-avaliacoes" className="grid gap-2">
      <h2 id="resultado-avaliacoes" className="text-sm font-semibold">
        Últimos {stats.days} dias
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((i) => (
          <div key={i.label} className="rounded-md border bg-surface p-3">
            <dt className="text-xs text-muted-foreground">{i.label}</dt>
            <dd className="tabular text-xl font-semibold">{i.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function FeedbackList({ items, canHandle }: { items: ReviewFeedback[]; canHandle: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function toggle(id: string, handled: boolean) {
    startTransition(async () => {
      const res = await setFeedbackHandled({ id, handled });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="recados" className="grid gap-2">
      <h2 id="recados" className="text-sm font-semibold">
        Recados dos clientes
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum recado ainda. Quando alguém der nota baixa e escrever para a empresa, aparece aqui e você recebe um aviso.</p>
      ) : (
        <ul className="grid gap-2">
          {items.map((f) => (
            <li key={f.id} className={`grid gap-1 rounded-md border bg-surface p-3 text-sm ${f.handled_at ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1" aria-label={`${f.rating} de 5 estrelas`}>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} aria-hidden="true" className={`size-4 ${i < f.rating ? "fill-warning text-warning" : "text-muted-foreground"}`} />
                  ))}
                </span>
                <span className="text-xs text-muted-foreground">{formatDateTime(f.created_at)}</span>
              </div>
              {f.comment && <p className="break-words whitespace-pre-wrap">{f.comment}</p>}
              {(f.name || f.phone) && (
                <p className="flex flex-wrap items-center gap-2 break-words text-muted-foreground">
                  {f.name}
                  {f.phone && (
                    <a href={`tel:${f.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                      <Phone aria-hidden="true" className="size-3.5" /> {f.phone}
                    </a>
                  )}
                </p>
              )}
              {canHandle && (
                <div>
                  {f.handled_at ? (
                    <Button variant="ghost" size="sm" disabled={pending} onClick={() => toggle(f.id, false)}>
                      <CircleCheck aria-hidden="true" className="text-success" /> Resolvido · reabrir
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled={pending} onClick={() => toggle(f.id, true)}>
                      Marcar como resolvido
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormAlert, FormField } from "@/components/app/form-field";
import { MoneyInput } from "@/components/app/money-input";
import { CHECKLIST, formatChecklist, OFFER_KINDS, offerSchema, type OfferKind } from "@/domain/escala";
import { setChecklistItem, updateOffer } from "../actions";
import type { Offer } from "../queries";
import { useUnsavedGuard } from "../use-unsaved-guard";

export function OfferForm({ offer, canEdit, siteUrl }: { offer: Offer; canEdit: boolean; siteUrl: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [initial] = useState(() => ({
    name: offer.name,
    niche: offer.niche,
    kind: offer.kind,
    stage: offer.stage,
    slug: offer.slug,
    productName: offer.product_name,
    mainPriceCents: offer.main_price_cents,
    upsellName: offer.upsell_name,
    upsellPriceCents: offer.upsell_price_cents,
    checkoutMainUrl: offer.checkout_main_url ?? "",
    checkoutPopupUrl: offer.checkout_popup_url ?? "",
    metaPixelId: offer.meta_pixel_id ?? "",
    gtmId: offer.gtm_id ?? "",
    winnerReason: offer.winner_reason,
    notes: offer.notes,
  }));
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  useUnsavedGuard(canEdit && JSON.stringify(v) !== JSON.stringify(saved));
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((s) => ({ ...s, [k]: value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = offerSchema.safeParse(v);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      setError("Revise os campos destacados.");
      return;
    }
    setErrors({});
    setError(null);
    startTransition(async () => {
      const res = await updateOffer({ ...v, id: offer.id });
      if (!res.ok) {
        setError(res.message);
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, m]) => [k, m[0]])));
        return;
      }
      setSaved(v);
      toast.success(res.message);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} noValidate className="grid max-w-2xl gap-6">
      <FormAlert>{error}</FormAlert>
      <fieldset disabled={!canEdit || pending} className="grid gap-6">
        <section aria-labelledby="sec-produto" className="grid gap-4">
          <h2 id="sec-produto" className="text-base font-semibold">
            Produto e preços
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nome da oferta" error={errors.name} required>
              <Input autoComplete="off" value={v.name} onChange={(e) => set("name", e.target.value)} />
            </FormField>
            <FormField label="Nicho" optional error={errors.niche}>
              <Input autoComplete="off" value={v.niche} onChange={(e) => set("niche", e.target.value)} />
            </FormField>
            <FormField label="Tipo">
              <Select value={v.kind} onValueChange={(k) => set("kind", k as OfferKind)} disabled={!canEdit}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(OFFER_KINDS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Endereço da página" hint={`${siteUrl}/oferta/${v.slug}`} error={errors.slug} required>
              <Input spellCheck={false} autoCapitalize="none" autoComplete="off" value={v.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} />
            </FormField>
            <FormField label="Produto principal" optional error={errors.productName}>
              <Input autoComplete="off" placeholder="Ex.: Kit Brincadeiras de Natal em Família…" value={v.productName} onChange={(e) => set("productName", e.target.value)} />
            </FormField>
            <FormField label="Preço do principal" optional error={errors.mainPriceCents}>
              <MoneyInput value={v.mainPriceCents} onChange={(c) => set("mainPriceCents", c)} />
            </FormField>
            <FormField label="Upgrade do popup" optional error={errors.upsellName}>
              <Input autoComplete="off" placeholder="Ex.: Kit Natal Completo…" value={v.upsellName} onChange={(e) => set("upsellName", e.target.value)} />
            </FormField>
            <FormField label="Preço do upgrade" optional error={errors.upsellPriceCents}>
              <MoneyInput value={v.upsellPriceCents} onChange={(c) => set("upsellPriceCents", c)} />
            </FormField>
          </div>
        </section>

        <section aria-labelledby="sec-checkout" className="grid gap-4">
          <div className="grid gap-1">
            <h2 id="sec-checkout" className="text-base font-semibold">
              Checkout
            </h2>
            <p className="text-sm text-muted-foreground">
              Links da sua plataforma de pagamento. Entram no lugar de <code translate="no">{"{{LINK_CHECKOUT_PRINCIPAL}}"}</code> e <code translate="no">{"{{LINK_CHECKOUT_POPUP}}"}</code> na página, já com as UTMs de quem chegou pelo anúncio.
            </p>
          </div>
          <div className="grid gap-4">
            <FormField label="Checkout do principal" optional error={errors.checkoutMainUrl}>
              <Input type="url" inputMode="url" autoComplete="off" spellCheck={false} autoCapitalize="none" placeholder="https://" value={v.checkoutMainUrl} onChange={(e) => set("checkoutMainUrl", e.target.value)} />
            </FormField>
            <FormField label="Checkout do upgrade (popup)" optional error={errors.checkoutPopupUrl}>
              <Input type="url" inputMode="url" autoComplete="off" spellCheck={false} autoCapitalize="none" placeholder="https://" value={v.checkoutPopupUrl} onChange={(e) => set("checkoutPopupUrl", e.target.value)} />
            </FormField>
          </div>
        </section>

        <section aria-labelledby="sec-rastreio" className="grid gap-4">
          <div className="grid gap-1">
            <h2 id="sec-rastreio" className="text-base font-semibold">
              Rastreamento
            </h2>
            <p className="text-sm text-muted-foreground">Opcional. Vai só na página de vendas; a de entrega fica sem rastreamento.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="ID do pixel da Meta" optional error={errors.metaPixelId}>
              <Input inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="Ex.: 123456789012345" value={v.metaPixelId} onChange={(e) => set("metaPixelId", e.target.value)} />
            </FormField>
            <FormField label="ID do Google Tag Manager" optional error={errors.gtmId}>
              <Input autoComplete="off" spellCheck={false} autoCapitalize="characters" placeholder="GTM-XXXXXXX" value={v.gtmId} onChange={(e) => set("gtmId", e.target.value)} />
            </FormField>
          </div>
        </section>

        <section aria-labelledby="sec-notas" className="grid gap-4">
          <h2 id="sec-notas" className="text-base font-semibold">
            Anotações
          </h2>
          <FormField label="Por que esta oferta foi escolhida" optional error={errors.winnerReason}>
            <Textarea rows={3} value={v.winnerReason} onChange={(e) => set("winnerReason", e.target.value)} />
          </FormField>
          <FormField label="Notas da equipe" optional error={errors.notes}>
            <Textarea rows={4} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
          </FormField>
        </section>
      </fieldset>
      {canEdit && (
        <Button type="submit" disabled={pending} className="justify-self-start">
          {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />} Salvar oferta
        </Button>
      )}
    </form>
  );
}

export function OfferChecklist({ offer, canEdit }: { offer: Offer; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState(() => formatChecklist(offer.checklist));
  const doneCount = Object.values(state).filter(Boolean).length;

  function toggle(key: (typeof CHECKLIST)[number]["key"], done: boolean) {
    setState((s) => ({ ...s, [key]: done }));
    startTransition(async () => {
      const res = await setChecklistItem({ id: offer.id, key, done });
      if (!res.ok) {
        setState((s) => ({ ...s, [key]: !done }));
        toast.error(res.message);
        return;
      }
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="checklist" className="grid content-start gap-3 rounded-lg border bg-surface p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="checklist" className="text-base font-semibold">
          Checklist final
        </h2>
        <span className="text-sm text-muted-foreground tabular">
          {doneCount} de {CHECKLIST.length}
        </span>
      </div>
      <ul className="grid gap-2.5">
        {CHECKLIST.map((c) => (
          <li key={c.key} className="flex items-start gap-2.5">
            <Checkbox id={`ck-${c.key}`} checked={state[c.key]} disabled={!canEdit || pending} onCheckedChange={(v) => toggle(c.key, v === true)} className="mt-0.5" />
            <Label htmlFor={`ck-${c.key}`} className="text-sm leading-snug font-normal">
              {c.label}
            </Label>
          </li>
        ))}
      </ul>
    </section>
  );
}

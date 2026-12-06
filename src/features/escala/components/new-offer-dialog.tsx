"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormAlert, FormField } from "@/components/app/form-field";
import { OFFER_KINDS, slugify, type OfferKind } from "@/domain/escala";
import { createOffer } from "../actions";

// Preços sugeridos pelo kit; dá para mudar depois na aba Oferta.
const DEFAULT_PRICES: Record<OfferKind, { main: number | null; upsell: number | null }> = {
  produto_digital: { main: 299, upsell: 1000 },
  minisserie: { main: 500, upsell: 1000 },
  outro: { main: null, upsell: null },
};

export function NewOfferDialog({ siteUrl }: { siteUrl: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [niche, setNiche] = useState("");
  const [kind, setKind] = useState<OfferKind>("produto_digital");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createOffer({
        name,
        niche,
        kind,
        slug: slug || slugify(name),
        mainPriceCents: DEFAULT_PRICES[kind].main,
        upsellPriceCents: DEFAULT_PRICES[kind].upsell,
      });
      if (!res.ok) {
        setError(res.message);
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, v[0]])));
        return;
      }
      toast.success(res.message);
      setOpen(false);
      router.push(`/escala/${res.data.id}`);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden="true" /> Nova oferta
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Nova oferta</DialogTitle>
            <DialogDescription>Comece pelo nicho. A mineração, o produto, as páginas e os criativos entram depois, aqui ou pela skill /escala.</DialogDescription>
          </DialogHeader>
          <FormAlert>{error}</FormAlert>
          <FormField label="Nome da oferta" error={errors.name} required>
            <Input
              autoComplete="off"
              placeholder="Ex.: Kit Brincadeiras de Natal…"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nicho" optional error={errors.niche}>
              <Input autoComplete="off" placeholder="Ex.: natal, dorama…" value={niche} onChange={(e) => setNiche(e.target.value)} />
            </FormField>
            <FormField label="Tipo">
              <Select value={kind} onValueChange={(v) => setKind(v as OfferKind)}>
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
          </div>
          <FormField label="Endereço da página de vendas" hint={`${siteUrl}/oferta/${slug || "…"}`} error={errors.slug} required>
            <Input
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />} Criar oferta
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

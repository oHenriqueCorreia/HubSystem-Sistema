"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FormAlert, FormField } from "@/components/app/form-field";
import { RADAR_COUNTRIES, RADAR_COUNTRY_CODES, type RadarCountry } from "@/domain/escala-radar";
import { RADAR_NICHES, RADAR_NICHE_KEYS } from "@/domain/escala-coletor";
import { addRadarOffer } from "../radar-actions";

const NO_NICHE = "sem";

/**
 * Salvar uma oferta vista fora do Radar (por exemplo, no Instagram) para
 * acompanhar: basta o link do anúncio na Biblioteca de Anúncios.
 */
export function SaveOfferDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | undefined>();
  const [link, setLink] = useState("");
  const [nome, setNome] = useState("");
  const [pais, setPais] = useState<RadarCountry>("BR");
  const [nicho, setNicho] = useState(NO_NICHE);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLinkError(undefined);
    startTransition(async () => {
      const res = await addRadarOffer({ link, pais, nome, nicho: nicho === NO_NICHE ? "" : nicho });
      if (!res.ok) {
        if (res.fieldErrors?.link) return void setLinkError(res.fieldErrors.link[0]);
        return void setError(res.message);
      }
      toast.success(res.message);
      setOpen(false);
      setLink("");
      setNome("");
      router.push("/escala?aba=salvas");
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <BookmarkPlus aria-hidden="true" /> Salvar oferta pelo link
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Salvar oferta pelo link</DialogTitle>
            <DialogDescription>
              Viu um anúncio no Instagram ou no Facebook? Abra “Ver na Biblioteca de Anúncios” no menu do anúncio e cole o link aqui. Também serve o link da página de vendas. O Claude completa a foto, o site, o preço e conta os anúncios todo dia.
            </DialogDescription>
          </DialogHeader>
          <FormAlert>{error}</FormAlert>
          <FormField label="Link do anúncio ou da página de vendas" error={linkError} required>
            <Input
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              placeholder="https://www.facebook.com/ads/library/?id=…"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="País do anúncio" required>
              <Select value={pais} onValueChange={(v) => setPais(v as RadarCountry)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RADAR_COUNTRY_CODES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {RADAR_COUNTRIES[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Nicho" optional>
              <Select value={nicho} onValueChange={setNicho}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_NICHE}>Sem nicho</SelectItem>
                  {RADAR_NICHE_KEYS.map((n) => (
                    <SelectItem key={n} value={n}>
                      {RADAR_NICHES[n].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          </div>
          <FormField label="Nome do anunciante" optional>
            <Input autoComplete="off" placeholder="Ex.: Receitas da Vovó…" value={nome} onChange={(e) => setNome(e.target.value)} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Fechar
            </Button>
            <Button type="submit" disabled={pending || link.trim().length < 10}>
              {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />} Salvar oferta
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

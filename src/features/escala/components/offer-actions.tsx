"use client";

import { useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { deleteOffer, setOfferPublished } from "../actions";
import type { Offer } from "../queries";

export function PublishControl({ offer, canEdit }: { offer: Offer; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const blocked = !offer.hasSalesHtml || offer.missingMarkers.length > 0;

  function toggle(published: boolean) {
    startTransition(async () => {
      const res = await setOfferPublished({ id: offer.id, published });
      if (!res.ok) return void toast.error(res.message);
      toast.success(res.message);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2">
        {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
        <Switch id="pagina-no-ar" checked={offer.published} disabled={!canEdit || pending || (!offer.published && blocked)} onCheckedChange={toggle} />
        <Label htmlFor="pagina-no-ar">Página de vendas no ar</Label>
      </div>
      {offer.published ? (
        <a href={offer.pageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-success hover:underline">
          Abrir página <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      ) : (
        blocked && (
          <span className="text-sm text-muted-foreground">
            {!offer.hasSalesHtml ? "Envie a página na aba Páginas para publicar." : "Preencha os links de checkout para publicar."}
          </span>
        )
      )}
    </div>
  );
}

export function DeleteOffer({ offer }: { offer: Offer }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost">
          <Trash2 aria-hidden="true" /> Excluir oferta
        </Button>
      }
      title={`Excluir “${offer.name}”?`}
      description="A oferta, as páginas, os arquivos e os criativos são apagados e os links deixam de funcionar. Não dá para desfazer."
      confirmLabel="Excluir oferta"
      onConfirm={async () => {
        const res = await deleteOffer({ id: offer.id });
        if (!res.ok) {
          toast.error(res.message);
          return false;
        }
        toast.success(res.message);
        router.push("/escala");
      }}
    />
  );
}

export const OFFER_TABS = [
  { key: "oferta", label: "Oferta" },
  { key: "mineracao", label: "Mineração" },
  { key: "paginas", label: "Páginas" },
  { key: "criativos", label: "Criativos" },
  { key: "anuncio", label: "Texto do anúncio" },
] as const;
export type OfferTab = (typeof OFFER_TABS)[number]["key"];

export function OfferTabs({ counts }: { counts: Partial<Record<OfferTab, number>> }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get("aba") ?? "oferta";
  return (
    <nav aria-label="Seções da oferta" className="-mx-1 flex gap-1 overflow-x-auto border-b px-1">
      {OFFER_TABS.map((t) => {
        const active = current === t.key;
        return (
          <Link
            key={t.key}
            href={t.key === "oferta" ? pathname : `${pathname}?aba=${t.key}`}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {counts[t.key] ? <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular">{counts[t.key]}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

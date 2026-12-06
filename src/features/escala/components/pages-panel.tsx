"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, Copy, ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { deleteFiles, savePageHtml } from "../actions";
import type { Offer, OfferFile } from "../queries";
import { AreaUploader } from "./area-uploader";

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Link copiado.");
  } catch {
    toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
  }
}

function PageArea({
  offer,
  orgId,
  area,
  files,
  canEdit,
}: {
  offer: Offer;
  orgId: string;
  area: "vendas" | "entrega";
  files: OfferFile[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const hasHtml = area === "vendas" ? offer.hasSalesHtml : offer.hasDeliveryHtml;
  const url = area === "vendas" ? offer.pageUrl : offer.deliveryUrl;
  const total = files.reduce((s, f) => s + f.size_bytes, 0);
  const title = area === "vendas" ? "Página de vendas" : "Página de entrega";

  function removeAll() {
    return new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const res = await deleteFiles({ offerId: offer.id, area });
        if (!res.ok) {
          toast.error(res.message);
          return resolve(false);
        }
        toast.success(res.message ?? "Arquivos excluídos.");
        router.refresh();
        resolve(true);
      }),
    );
  }

  return (
    <section aria-labelledby={`area-${area}`} className="grid gap-3 rounded-lg border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <h2 id={`area-${area}`} className="text-base font-semibold">
            {title}
          </h2>
          <p className="flex items-center gap-1.5 text-sm">
            {hasHtml ? <CircleCheck className="size-4 text-success" aria-hidden="true" /> : <CircleAlert className="size-4 text-muted-foreground" aria-hidden="true" />}
            <span>
              {hasHtml ? "Página enviada" : "Página ainda não enviada"}
              <span className="text-muted-foreground">
                , {files.length === 1 ? "1 arquivo" : `${files.length} arquivos`}
                {files.length > 0 && ` (${formatSize(total)})`}
              </span>
            </span>
          </p>
        </div>
        {hasHtml && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" asChild>
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" /> {offer.published || area === "entrega" ? "Abrir página" : "Ver prévia"}
              </a>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => copy(url)}>
              <Copy aria-hidden="true" /> Copiar link
            </Button>
          </div>
        )}
      </div>

      {area === "vendas" && offer.missingMarkers.length > 0 && (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          A página usa {offer.missingMarkers.map((m) => m.replace(/[{}]/g, "")).join(" e ")}, mas o link ainda não foi preenchido na aba Oferta. Sem ele, a página não pode ir ao ar.
        </p>
      )}
      {area === "entrega" && (
        <p className="text-sm text-muted-foreground">
          Este é o link que vai como entrega na sua plataforma de pagamento. O endereço é difícil de adivinhar e não entra em buscadores. Ele funciona mesmo com a página de vendas fora do ar.
        </p>
      )}

      {canEdit && (
        <div className="grid gap-2">
          <AreaUploader orgId={orgId} offerId={offer.id} area={area} />
          <p className="text-xs text-muted-foreground">
            Escolha a pasta da página: o <code translate="no">index.html</code> vira a página e o resto (capa, imagens, vídeo em HLS, PDFs) vai junto com os mesmos caminhos. Nomes sem espaços nem acentos.
          </p>
        </div>
      )}

      {files.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="link" size="sm" className="justify-self-start px-0">
              Ver arquivos
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-1 grid max-h-64 gap-0.5 overflow-y-auto text-sm">
              {files.map((f) => (
                <li key={f.id} className="flex justify-between gap-3">
                  <a href={f.url} target="_blank" rel="noopener noreferrer" className="truncate font-mono text-xs hover:underline" translate="no">
                    {f.path}
                  </a>
                  <span className="shrink-0 text-xs text-muted-foreground tabular">{formatSize(f.size_bytes)}</span>
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}

      {canEdit && (hasHtml || files.length > 0) && (
        <div className="flex flex-wrap gap-2 border-t pt-3">
          {files.length > 0 && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="sm" disabled={pending}>
                  <Trash2 aria-hidden="true" /> Excluir arquivos
                </Button>
              }
              title={`Excluir os arquivos da ${title.toLowerCase()}?`}
              description="Imagens, vídeo e PDFs desta página são apagados. O HTML fica; envie a pasta de novo para repor os arquivos."
              confirmLabel="Excluir arquivos"
              onConfirm={removeAll}
            />
          )}
          {hasHtml && !(area === "vendas" && offer.published) && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="sm" disabled={pending}>
                  <Trash2 aria-hidden="true" /> Remover página
                </Button>
              }
              title={`Remover a ${title.toLowerCase()}?`}
              description="O HTML da página é apagado. Os arquivos continuam."
              confirmLabel="Remover página"
              onConfirm={async () => {
                const res = await savePageHtml({ offerId: offer.id, area, html: null });
                if (!res.ok) {
                  toast.error(res.message);
                  return false;
                }
                toast.success(res.message ?? "Página removida.");
                router.refresh();
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}

export function PagesPanel({ offer, orgId, files, canEdit }: { offer: Offer; orgId: string; files: OfferFile[]; canEdit: boolean }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <PageArea offer={offer} orgId={orgId} area="vendas" files={files.filter((f) => f.area === "vendas")} canEdit={canEdit} />
      <PageArea offer={offer} orgId={orgId} area="entrega" files={files.filter((f) => f.area === "entrega")} canEdit={canEdit} />
    </div>
  );
}

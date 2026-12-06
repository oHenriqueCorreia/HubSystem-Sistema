"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Download, LoaderCircle, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { EmptyState } from "@/components/app/states";
import { FormAlert, FormField } from "@/components/app/form-field";
import { deleteFiles, saveAdText, updateCreative } from "../actions";
import type { Creative, OfferFile } from "../queries";
import { useUnsavedGuard } from "../use-unsaved-guard";
import { AreaUploader } from "./area-uploader";

function formatDuration(s: number | null) {
  if (s == null) return null;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function EditCreative({ creative, offerId }: { creative: Creative; offerId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(creative.title);
  const [hook, setHook] = useState(creative.hook);

  function save() {
    startTransition(async () => {
      const res = await updateCreative({ id: creative.id, offerId, title, hook });
      if (!res.ok) return void setError(res.message);
      toast.success(res.message);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Editar ${creative.title}`}>
          <Pencil aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Criativo</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <FormAlert>{error}</FormAlert>
          <FormField label="Nome" required>
            <Input autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>
          <FormField label="Gancho" optional>
            <Textarea rows={2} value={hook} onChange={(e) => setHook(e.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CreativesPanel({ offerId, orgId, creatives, files, canEdit }: { offerId: string; orgId: string; creatives: Creative[]; files: OfferFile[]; canEdit: boolean }) {
  const router = useRouter();
  const videos = creatives.filter((c) => c.kind === "video").length;
  const images = creatives.length - videos;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          O kit entrega 3 vídeos e 2 imagens em 9:16. Aqui: {videos === 1 ? "1 vídeo" : `${videos} vídeos`} e {images === 1 ? "1 imagem" : `${images} imagens`}.
        </p>
        {canEdit && <AreaUploader orgId={orgId} offerId={offerId} area="criativos" folder={false} accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp" label="Enviar criativos" />}
      </div>
      {creatives.length === 0 ? (
        <EmptyState title="Nenhum criativo ainda" description="Os vídeos e imagens que a skill renderizar aparecem aqui, prontos para baixar e subir nos anúncios." />
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
          {creatives.map((c) => {
            const file = files.find((f) => f.area === "criativos" && f.path === c.file_path);
            return (
              <li key={c.id} className="grid content-start gap-2">
                <div className="aspect-[9/16] overflow-hidden rounded-lg border bg-muted">
                  {c.url && c.kind === "video" && <video src={c.url} controls preload="metadata" playsInline className="size-full object-cover" aria-label={c.title} />}
                  {c.url && c.kind === "imagem" && (
                    // eslint-disable-next-line @next/next/no-img-element -- arquivo do armazenamento, tamanho livre
                    <img src={c.url} alt={c.hook || c.title} width={1080} height={1920} loading="lazy" className="size-full object-cover" />
                  )}
                </div>
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium" title={c.title}>
                      {c.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {c.kind === "video" ? "Vídeo" : "Imagem"}
                      {formatDuration(c.duration_seconds) && `, ${formatDuration(c.duration_seconds)}`}
                    </p>
                  </div>
                  <div className="flex shrink-0">
                    {c.url && (
                      <Button variant="ghost" size="icon-sm" asChild>
                        <a href={`${c.url}?download=${encodeURIComponent(c.file_path?.split("/").pop() ?? "criativo")}`} aria-label={`Baixar ${c.title}`}>
                          <Download aria-hidden="true" />
                        </a>
                      </Button>
                    )}
                    {canEdit && <EditCreative creative={c} offerId={offerId} />}
                    {canEdit && file && (
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${c.title}`}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        }
                        title="Excluir este criativo?"
                        description={`${c.title} e o arquivo dele são apagados.`}
                        confirmLabel="Excluir criativo"
                        onConfirm={async () => {
                          const res = await deleteFiles({ offerId, area: "criativos", ids: [file.id] });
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
                {c.hook && <p className="text-xs text-muted-foreground">{c.hook}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AdTextPanel({ offerId, adText, canEdit }: { offerId: string; adText: string; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(adText);
  useUnsavedGuard(canEdit && text !== adText);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Texto copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.");
    }
  }

  return (
    <section aria-labelledby="texto-anuncio" className="grid max-w-2xl gap-3">
      <div className="grid gap-1">
        <h2 id="texto-anuncio" className="text-base font-semibold">
          Texto do anúncio
        </h2>
        <p className="text-sm text-muted-foreground">O mesmo nos 5 criativos: gancho da dor, o que vem, como usar, preço com garantia e “Toque em Saiba mais”. Só fatos da página.</p>
      </div>
      <Textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} disabled={!canEdit} aria-labelledby="texto-anuncio" maxLength={4000} />
      <div className="flex flex-wrap gap-2">
        {canEdit && (
          <Button
            disabled={pending || text === adText}
            onClick={() =>
              startTransition(async () => {
                const res = await saveAdText({ id: offerId, adText: text });
                if (!res.ok) return void toast.error(res.message);
                toast.success(res.message);
                router.refresh();
              })
            }
          >
            {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />} Salvar texto
          </Button>
        )}
        <Button variant="outline" onClick={copy} disabled={!text}>
          <Copy aria-hidden="true" /> Copiar texto
        </Button>
      </div>
    </section>
  );
}

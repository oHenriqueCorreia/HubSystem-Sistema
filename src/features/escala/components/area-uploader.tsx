"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderUp, LoaderCircle, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { FileArea } from "@/domain/escala";
import { uploadToArea, type UploadProgress } from "../upload";

/** Botões "Enviar pasta" e "Enviar arquivos" de uma área da oferta. */
export function AreaUploader({ orgId, offerId, area, folder = true, accept, label }: { orgId: string; offerId: string; area: FileArea; folder?: boolean; accept?: string; label?: string }) {
  const router = useRouter();
  const folderRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const busy = progress !== null;

  async function send(list: FileList | null, input: HTMLInputElement | null) {
    if (!list?.length) return;
    setProgress({ done: 0, total: list.length });
    const res = await uploadToArea({ orgId, offerId, area, files: Array.from(list), onProgress: setProgress });
    setProgress(null);
    if (input) input.value = "";
    if (!res.ok) return void toast.error(res.message);
    toast.success(res.message);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {folder && (
        <>
          <input
            ref={folderRef}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            // Atributos de pasta: o React não os conhece pelo nome em camelCase.
            {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
            multiple
            onChange={(e) => send(e.target.files, e.target)}
          />
          <Button variant="outline" disabled={busy} onClick={() => folderRef.current?.click()}>
            <FolderUp aria-hidden="true" /> Enviar pasta
          </Button>
        </>
      )}
      <input ref={filesRef} type="file" className="sr-only" tabIndex={-1} aria-hidden="true" multiple accept={accept} onChange={(e) => send(e.target.files, e.target)} />
      <Button variant={folder ? "ghost" : "outline"} disabled={busy} onClick={() => filesRef.current?.click()}>
        <Upload aria-hidden="true" /> {label ?? "Enviar arquivos"}
      </Button>
      {progress && (
        <span role="status" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground tabular">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Enviando {progress.done} de {progress.total}…
        </span>
      )}
    </div>
  );
}

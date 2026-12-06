"use client";

import { createClient } from "@/lib/supabase/client";
import { contentTypeFor, isPageEntry, MAX_FILE_BYTES, safeFilePath, storagePath, stripRootFolder, type FileArea } from "@/domain/escala";
import { registerFiles, savePageHtml } from "./actions";

export type UploadProgress = { done: number; total: number };

/**
 * Envia os arquivos escolhidos (uma pasta inteira ou arquivos soltos) direto ao
 * armazenamento e registra no sistema. O index.html da pasta vira a página.
 */
export async function uploadToArea(opts: {
  orgId: string;
  offerId: string;
  area: FileArea;
  files: File[];
  onProgress?: (p: UploadProgress) => void;
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const { orgId, offerId, area, files } = opts;
  const items: { file: File; path: string }[] = [];
  const invalid: string[] = [];
  let pageHtml: string | null = null;

  for (const file of files) {
    const rel = stripRootFolder(file.webkitRelativePath || file.name);
    if (rel.split("/").some((part) => part.startsWith("."))) continue; // .DS_Store e afins
    if ((area === "vendas" || area === "entrega") && isPageEntry(rel)) {
      pageHtml = await file.text();
      continue;
    }
    const path = safeFilePath(rel);
    if (!path) invalid.push(rel);
    else if (file.size > MAX_FILE_BYTES) return { ok: false, message: `${rel} passa de 50 MB. Para vídeo, use o HLS em partes (preparar_video.sh).` };
    else items.push({ file, path });
  }
  if (invalid.length) {
    return { ok: false, message: `Renomeie sem espaços nem acentos (use letras, números, _ e -): ${invalid.slice(0, 3).join(", ")}${invalid.length > 3 ? "…" : ""}` };
  }
  if (!items.length && pageHtml === null) return { ok: false, message: "Nenhum arquivo para enviar." };

  const supabase = createClient();
  const total = items.length;
  let done = 0;
  opts.onProgress?.({ done, total });
  const queue = [...items];
  const failures: string[] = [];
  async function worker() {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const { error } = await supabase.storage
        .from("escala")
        .upload(storagePath(orgId, offerId, area, item.path), item.file, { upsert: true, contentType: contentTypeFor(item.path), cacheControl: "300" });
      if (error) failures.push(item.path);
      done++;
      opts.onProgress?.({ done, total });
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, Math.max(1, total)) }, worker));
  if (failures.length) return { ok: false, message: `Não foi possível enviar ${failures.length} arquivo(s), por exemplo ${failures[0]}. Tente de novo.` };

  const ok = items.filter((i) => !failures.includes(i.path));
  for (let i = 0; i < ok.length; i += 400) {
    const res = await registerFiles({ offerId, area, files: ok.slice(i, i + 400).map((x) => ({ path: x.path, size: x.file.size })) });
    if (!res.ok) return { ok: false, message: res.message };
  }
  if (pageHtml !== null && (area === "vendas" || area === "entrega")) {
    const res = await savePageHtml({ offerId, area, html: pageHtml });
    if (!res.ok) return { ok: false, message: res.message };
  }
  const parts = [];
  if (pageHtml !== null) parts.push("página atualizada");
  if (ok.length) parts.push(ok.length === 1 ? "1 arquivo enviado" : `${ok.length} arquivos enviados`);
  const message = parts.join(", ");
  return { ok: true, message: message.charAt(0).toUpperCase() + message.slice(1) + "." };
}

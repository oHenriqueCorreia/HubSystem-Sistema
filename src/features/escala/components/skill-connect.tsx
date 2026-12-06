"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, KeyRound, LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { formatDateTime } from "@/domain/shared/dates";
import { createSkillKey, revokeSkillKey } from "../actions";
import type { SkillKey } from "../queries";

async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.");
  }
}

/** Liga a skill /escala do computador ao sistema: uma chave por computador. */
export function SkillConnect({ keys, siteUrl }: { keys: SkillKey[]; siteUrl: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [token, setToken] = useState<string | null>(null);
  const config = token ? JSON.stringify({ hub_url: siteUrl, hub_token: token }, null, 2) : "";

  function create() {
    startTransition(async () => {
      const res = await createSkillKey({});
      if (!res.ok) return void toast.error(res.message);
      setToken(res.data.token);
      router.refresh();
    });
  }

  return (
    <Dialog onOpenChange={(open) => !open && setToken(null)}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <KeyRound aria-hidden="true" /> Conectar a skill
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Conectar a skill /escala</DialogTitle>
          <DialogDescription>
            A skill roda no Claude Code do seu computador: minera a Biblioteca de Anúncios, gera os PDFs, a VSL e os criativos e manda tudo para cá. As páginas ficam no ar neste sistema.
          </DialogDescription>
        </DialogHeader>

        {token ? (
          <div className="grid gap-3">
            <p className="text-sm">
              Cole isto no arquivo <code translate="no">~/.claude/escala/config.json</code> (mantendo as outras chaves que já estiverem lá). A chave aparece só agora.
            </p>
            <pre className="overflow-x-auto rounded-md border bg-muted/50 p-3 text-xs" translate="no">
              {config}
            </pre>
            <Button variant="outline" onClick={() => copyText(config, "Configuração copiada.")} className="justify-self-start">
              <Copy aria-hidden="true" /> Copiar configuração
            </Button>
          </div>
        ) : (
          <Button onClick={create} disabled={pending} className="justify-self-start">
            {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />} Gerar chave
          </Button>
        )}

        {keys.length > 0 && (
          <section aria-labelledby="chaves-ativas" className="grid gap-2 border-t pt-3">
            <h3 id="chaves-ativas" className="text-sm font-semibold">
              Chaves ativas
            </h3>
            <ul className="grid gap-1.5">
              {keys.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-mono text-xs" translate="no">
                      {k.hint}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Criada em {formatDateTime(k.created_at)}
                      {k.last_used_at ? `, usada em ${formatDateTime(k.last_used_at)}` : ", ainda não usada"}
                    </span>
                  </span>
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Desativar a chave ${k.hint}`}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    }
                    title="Desativar esta chave?"
                    description="A skill que usa esta chave para de conseguir enviar ofertas. As ofertas já enviadas continuam."
                    confirmLabel="Desativar chave"
                    onConfirm={async () => {
                      const res = await revokeSkillKey({ id: k.id });
                      if (!res.ok) {
                        toast.error(res.message);
                        return false;
                      }
                      toast.success(res.message);
                      router.refresh();
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}

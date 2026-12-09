import type { Metadata } from "next";
import Link from "next/link";
import { Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/dal";
import { PageBody, PageHeader } from "@/components/app/page-header";
import { radarLive } from "@/features/escala/radar-queries";
import { CollectorStatus } from "@/features/escala/components/collector-status";

export const metadata: Metadata = { title: "Instalar no computador · Escala" };

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-4 gap-y-2">
      <span className="grid size-8 place-items-center rounded-full border-2 border-signal text-sm font-semibold tabular" aria-hidden="true">
        {n}
      </span>
      <div className="grid gap-2 pb-2">
        <h3 className="font-semibold leading-8">
          <span className="sr-only">Passo {n}: </span>
          {title}
        </h3>
        <div className="grid max-w-prose gap-2 text-sm text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group border-b py-3 last:border-b-0">
      <summary className="cursor-pointer list-none font-medium marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span className="mr-2 inline-block text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true">
          ›
        </span>
        {q}
      </summary>
      <div className="mt-2 grid max-w-prose gap-2 pl-5 text-sm text-muted-foreground">{children}</div>
    </details>
  );
}

export default async function InstalarPage() {
  const user = await requirePermission("escala.read");
  const canDownload = Boolean(user.permissions["escala.manage"]);
  const { collectors } = await radarLive();

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Escala", href: "/escala" }, { label: "Instalar no computador" }]}
        title="Instalar no computador"
        description="Algumas partes do sistema rodam num computador da empresa: o Claude, que faz as buscas do Radar na Biblioteca de Anúncios, e, pelo Docker, o WhatsApp por QR Code e o Prospectador do Google Maps. Um instalador liga tudo."
      />
      <PageBody className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <ol className="grid gap-5" aria-label="Passo a passo da instalação">
          <Step n={1} title="Baixe o kit">
            <p>Um arquivo .zip com o instalador e uma chave de acesso da sua empresa já preenchida. Cada download cria uma chave nova; as antigas continuam valendo até você apagá-las em Escala → Conectar a skill.</p>
            {canDownload ? (
              <form method="post" action="/escala/instalar/kit">
                <Button type="submit">
                  <Download aria-hidden="true" /> Baixar kit
                </Button>
              </form>
            ) : (
              <p className="text-foreground">Peça a um gestor para baixar o kit: precisa da permissão “Criar e publicar ofertas do Escala”.</p>
            )}
          </Step>

          <Step n={2} title="Extraia e dê dois cliques em Instalar.bat">
            <p>Botão direito no .zip, Extrair tudo, e abra Instalar.bat na pasta HubSystem. Se o Windows avisar que protegeu o computador, clique em Mais informações e Executar assim mesmo.</p>
            <p>O instalador pergunta o que você quer ligar neste computador:</p>
            <ul className="grid list-disc gap-1 pl-5">
              <li>
                <span className="text-foreground">Skill do Claude</span>: faz as buscas do Radar. Precisa do app do Claude e instala o Python se faltar.
              </li>
              <li>
                <span className="text-foreground">WhatsApp por QR Code</span> e <span className="text-foreground">Prospectador</span>: rodam no Docker Desktop. Se ele não estiver instalado, o instalador oferece instalar.
              </li>
            </ul>
            <div>
              <Button variant="outline" size="sm" asChild>
                <a href="https://www.docker.com/products/docker-desktop/" target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden="true" /> Baixar o Docker Desktop
                </a>
              </Button>
            </div>
          </Step>

          <Step n={3} title="Agende o Claude">
            <p>
              No app do Claude, abra um chat novo e peça <code translate="no" className="rounded bg-muted px-1.5 py-0.5 text-foreground">/escala radar agendar</code>. Ele passa a conferir os pedidos do Radar a cada 30 minutos e faz a rodada do dia às 8h, enquanto o computador estiver ligado com o app aberto.
            </p>
          </Step>

          <Step n={4} title="Confira aqui">
            <p>Quando o Claude conferir os pedidos pela primeira vez, ele aparece ao lado. A partir daí:</p>
            <ul className="grid list-disc gap-1 pl-5">
              <li>
                <Link href="/escala/radar" className="text-foreground underline underline-offset-2">
                  Escala → Radar
                </Link>
                : clique em Buscar ofertas agora e acompanhe o andamento.
              </li>
              <li>
                <Link href="/atendimento" className="text-foreground underline underline-offset-2">
                  Atendimento
                </Link>
                : em Números conectados, Conectar por QR Code, use o endereço e a chave que o instalador mostrou.
              </li>
              <li>
                <Link href="/crm/prospectador" className="text-foreground underline underline-offset-2">
                  Comercial → Prospectador
                </Link>
                : as buscas no Google Maps rodam neste computador.
              </li>
            </ul>
          </Step>
        </ol>

        <aside className="grid gap-6 lg:sticky lg:top-6">
          <section aria-labelledby="computadores" className="grid gap-3 rounded-lg border bg-surface p-4">
            <h2 id="computadores" className="font-semibold">
              Claude no Radar
            </h2>
            <CollectorStatus initial={collectors} />
          </section>

          <section aria-labelledby="duvidas" className="grid rounded-lg border bg-surface px-4 py-1">
            <h2 id="duvidas" className="sr-only">
              Dúvidas comuns
            </h2>
            <Faq q="O computador precisa ficar ligado?">
              <p>Sim, para o Claude buscar ofertas e para o WhatsApp por QR Code e o Prospectador funcionarem. Ofertas, leads e conversas já gravados ficam no sistema mesmo com ele desligado.</p>
            </Faq>
            <Faq q="O Docker diz que falta o WSL ou a virtualização">
              <p>Abra o PowerShell como administrador, rode wsl --install, reinicie e abra o Docker Desktop de novo. Se ainda falhar, ative a virtualização na BIOS do computador.</p>
            </Faq>
            <Faq q="Como atualizo?">
              <p>Baixe o kit de novo e rode o Instalar.bat. Ele atualiza o que já está instalado e mantém a configuração do WhatsApp.</p>
            </Faq>
            <Faq q="Como paro as buscas automáticas?">
              <p>No app do Claude, pause a tarefa agendada “Radar Escala”. Os pedidos feitos no sistema ficam na fila até ela voltar.</p>
            </Faq>
            <Faq q="A chave vazou">
              <p>Apague a chave em Escala → Conectar a skill. Ela para de funcionar na hora. Depois baixe o kit de novo e rode o instalador.</p>
            </Faq>
          </section>
        </aside>
      </PageBody>
    </>
  );
}

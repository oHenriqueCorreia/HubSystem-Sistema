import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CircleCheck, CircleX } from "lucide-react";

// Página pública de retorno do Stripe Checkout e do portal de pagamento.
// Quem chega aqui é o cliente da agência, sem login no sistema.

const PAGES = {
  concluido: {
    title: "Pagamento confirmado",
    text: "Tudo certo. Você recebe o recibo por e-mail, e as próximas mensalidades são cobradas automaticamente no cartão cadastrado. Já pode fechar esta página.",
    Icon: CircleCheck,
    tone: "text-success",
  },
  cancelado: {
    title: "Pagamento não concluído",
    text: "Nada foi cobrado. Se quiser tentar de novo, use o mesmo link que você recebeu ou peça um novo para quem enviou.",
    Icon: CircleX,
    tone: "text-muted-foreground",
  },
} as const;

type Resultado = keyof typeof PAGES;

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(PAGES).map((resultado) => ({ resultado }));
}

export async function generateMetadata({ params }: PageProps<"/pagamento/[resultado]">): Promise<Metadata> {
  const { resultado } = await params;
  const page = PAGES[resultado as Resultado];
  return { title: page?.title ?? "Pagamento", robots: { index: false } };
}

export default async function PagamentoPage({ params }: PageProps<"/pagamento/[resultado]">) {
  const { resultado } = await params;
  const page = PAGES[resultado as Resultado];
  if (!page) notFound();
  const { Icon } = page;
  return (
    <section className="mx-auto grid max-w-md justify-items-center gap-4 py-10 text-center">
      <Icon aria-hidden="true" className={`size-12 ${page.tone}`} />
      <h1 className="text-2xl font-semibold text-balance">{page.title}</h1>
      <p className="text-pretty text-muted-foreground">{page.text}</p>
    </section>
  );
}

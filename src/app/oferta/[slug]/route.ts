import { servePublicPage } from "@/lib/escala";

// Página de vendas de uma oferta do Escala (HTML do kit, servido em origem isolada).
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return servePublicPage("vendas", slug);
}

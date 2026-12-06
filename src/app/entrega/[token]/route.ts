import { servePublicPage } from "@/lib/escala";

// Página de entrega (link que vai na plataforma de pagamento como entrega do produto).
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return servePublicPage("entrega", token);
}

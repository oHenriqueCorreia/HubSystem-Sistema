import { prepareUploads } from "@/lib/escala";
import { apiError, findOffer, readJson, requireSkill, uploadsBodySchema, zodIssues } from "@/lib/escala-api";
import { isPageEntry } from "@/domain/escala";

/**
 * Devolve links de envio para os arquivos de uma área (vendas, entrega, criativos, produto).
 * O index.html não vai para o armazenamento: mande o HTML no PATCH da oferta (salesHtml / deliveryHtml).
 * Envio: PUT no uploadUrl com o corpo do arquivo e o Content-Type devolvido.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const offer = await findOffer(auth.orgId, (await params).id);
  if (!offer) return apiError(404, "oferta_nao_encontrada");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = uploadsBodySchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  const files = parsed.data.arquivos.filter((f) => !isPageEntry(f.caminho)).map((f) => ({ path: f.caminho, size: f.tamanho, contentType: f.tipo }));
  const { results, rejected } = await prepareUploads(auth.orgId, offer.id as string, parsed.data.area, files);
  return Response.json({
    envios: results.map((r) => ({ caminho: r.path, upload_url: r.uploadUrl, url_publica: r.publicUrl, tipo: r.contentType })),
    recusados: rejected,
    dica: rejected.length ? "Use só letras, números, _ - . ( ) nos nomes, sem espaços nem acentos." : undefined,
  });
}

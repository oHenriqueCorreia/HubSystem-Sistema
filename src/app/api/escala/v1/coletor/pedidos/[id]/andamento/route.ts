import { jobProgressSchema } from "@/domain/escala-coletor";
import { apiError, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { jobProgress } from "@/lib/escala-coletor";

type Ctx = { params: Promise<{ id: string }> };

// Agente do Radar (skill /escala do Claude): andamento de um passo e as ofertas que ele achou.
// Devolve o id gravado de cada oferta (para mandar a foto) e se a busca foi cancelada.
export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = jobProgressSchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  try {
    const res = await jobProgress(auth.orgId, (await params).id, parsed.data.passo, parsed.data.mensagem, parsed.data.itens);
    if (res.status === 404) return apiError(404, "pedido_nao_encontrado");
    if (res.status === 409) return apiError(409, "pedido_fechado");
    return Response.json(res.body);
  } catch {
    return apiError(500, "erro_banco");
  }
}

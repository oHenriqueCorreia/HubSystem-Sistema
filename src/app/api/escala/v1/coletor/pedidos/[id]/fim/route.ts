import { jobFinishSchema } from "@/domain/escala-coletor";
import { apiError, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { finishJob } from "@/lib/escala-coletor";

type Ctx = { params: Promise<{ id: string }> };

// Agente do Radar (skill /escala do Claude): fecha o pedido (concluída ou falhou) e a rodada dele.
export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = jobFinishSchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  try {
    const res = await finishJob(auth.orgId, (await params).id, parsed.data.status, parsed.data.mensagem, parsed.data.observacoes);
    if (res.status === 404) return apiError(404, "pedido_nao_encontrado");
    if (res.status === 409) return apiError(409, "pedido_fechado");
    return Response.json(res.body);
  } catch {
    return apiError(500, "erro_banco");
  }
}

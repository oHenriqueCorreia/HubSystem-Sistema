import { radarRunSchema } from "@/domain/escala-radar";
import { apiError, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { ingestRadarRun, radarSnapshot } from "@/lib/escala-radar";

// Radar: a skill /escala envia aqui cada varredura agendada da Biblioteca de Anúncios.

/** O que o radar já viu nos últimos dias (padrão 14), para a skill pular repetidos. */
export async function GET(request: Request) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const dias = Number(new URL(request.url).searchParams.get("dias") ?? 14);
  const days = Number.isFinite(dias) ? Math.min(90, Math.max(1, Math.round(dias))) : 14;
  return Response.json({ itens: await radarSnapshot(auth.orgId, days) });
}

/** Grava uma rodada: { paises, termos, observacoes, itens: [...] }. */
export async function POST(request: Request) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = radarRunSchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  try {
    return Response.json(await ingestRadarRun(auth.orgId, parsed.data), { status: 201 });
  } catch {
    return apiError(500, "erro_banco");
  }
}

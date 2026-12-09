import { z } from "zod";
import { apiError, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { claimJob } from "@/lib/escala-coletor";

// Agente do Radar (skill /escala do Claude): pega o próximo pedido de busca da fila (204 quando não há).
const bodySchema = z.object({ coletor: z.uuid() });

export async function POST(request: Request) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  try {
    const job = await claimJob(auth.orgId, parsed.data.coletor);
    if (!job) return new Response(null, { status: 204 });
    return Response.json({ pedido: { id: job.id, origem: job.origin, passos: job.plan, feitos: job.steps_done } });
  } catch {
    return apiError(500, "erro_banco");
  }
}

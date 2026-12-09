import { z } from "zod";
import { heartbeatSchema } from "@/domain/escala-coletor";
import { apiError, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { collectorHeartbeat } from "@/lib/escala-coletor";

// Agente do Radar (skill /escala do Claude): sinal de vida a cada poucos segundos. Com "hora", também
// coloca na fila a rodada agendada do dia quando passa da hora (Brasília).
const bodySchema = heartbeatSchema.extend({ hora: z.number().int().min(0).max(23).nullable().default(null) });

export async function POST(request: Request) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = bodySchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  try {
    return Response.json({ coletor: await collectorHeartbeat(auth.orgId, auth.keyId, parsed.data) });
  } catch {
    return apiError(500, "erro_banco");
  }
}

import { countSchema } from "@/domain/escala-coletor";
import { apiError, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { recordCount } from "@/lib/escala-coletor";

type Ctx = { params: Promise<{ id: string }> };

// Agente do Radar: nova contagem de anúncios de uma oferta (conferida diária
// das acompanhadas), e o que mais ele leu na Biblioteca (anunciante, site, preço).
export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = countSchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  try {
    const res = await recordCount(auth.orgId, (await params).id, parsed.data);
    if (res === "not_found") return apiError(404, "oferta_nao_encontrada");
    return Response.json({ ok: true });
  } catch {
    return apiError(500, "erro_banco");
  }
}

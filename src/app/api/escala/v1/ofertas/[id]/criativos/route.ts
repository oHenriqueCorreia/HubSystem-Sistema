import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, creativesBodySchema, findOffer, readJson, requireSkill, zodIssues } from "@/lib/escala-api";
import { safeFilePath } from "@/domain/escala";

// Registra os criativos (o arquivo vai antes pela rota de arquivos, área "criativos").
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const offer = await findOffer(auth.orgId, (await params).id);
  if (!offer) return apiError(404, "oferta_nao_encontrada");
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = creativesBodySchema.safeParse(body.data);
  if (!parsed.success) return apiError(422, "dados_invalidos", { campos: zodIssues(parsed.error) });
  const admin = createAdminClient();
  if (parsed.data.substituir) await admin.from("escala_creatives").delete().eq("offer_id", offer.id as string);
  const rows = [];
  for (const [i, c] of parsed.data.criativos.entries()) {
    const path = c.caminho ? safeFilePath(c.caminho) : null;
    if (c.caminho && !path) return apiError(422, "caminho_invalido", { caminho: c.caminho });
    rows.push({ organization_id: auth.orgId, offer_id: offer.id, kind: c.tipo, title: c.titulo, hook: c.gancho, file_path: path, duration_seconds: c.duracao, position: i });
  }
  const { data, error } = await admin.from("escala_creatives").insert(rows).select("id");
  if (error) return apiError(500, "erro_banco");
  return Response.json({ criados: data?.length ?? 0 }, { status: 201 });
}

import { requireSkill } from "@/lib/escala-api";
import { radarTodo } from "@/lib/escala-coletor";

// Agente do Radar (skill /escala do Claude): o que conferir agora. Ofertas
// acompanhadas sem contagem há mais de 20 horas ("contar") e ofertas recentes
// ainda sem foto do criativo ("foto").
export async function GET(request: Request) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  return Response.json({ itens: await radarTodo(auth.orgId) });
}

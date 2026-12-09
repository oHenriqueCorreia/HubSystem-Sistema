import { THUMB_MAX_BYTES } from "@/domain/escala-coletor";
import { apiError, requireSkill } from "@/lib/escala-api";
import { saveRadarThumb } from "@/lib/escala-coletor";

type Ctx = { params: Promise<{ id: string }> };

// Foto do criativo de uma oferta do radar: corpo é a imagem (JPEG, PNG ou WebP, até 1,5 MB).
export async function PUT(request: Request, { params }: Ctx) {
  const auth = await requireSkill(request);
  if (!auth.ok) return auth.response;
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > THUMB_MAX_BYTES) return apiError(413, "foto_grande");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return apiError(422, "foto_vazia");
  if (bytes.byteLength > THUMB_MAX_BYTES) return apiError(413, "foto_grande");
  const res = await saveRadarThumb(auth.orgId, (await params).id, type, bytes);
  if (res === "not_found") return apiError(404, "oferta_ou_tipo_invalido", { tipos: ["image/jpeg", "image/png", "image/webp"] });
  if (res === "erro") return apiError(500, "erro_armazenamento");
  return Response.json({ ok: true });
}

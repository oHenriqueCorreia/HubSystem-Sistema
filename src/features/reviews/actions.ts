"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defineAction, must } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, RATE_LIMIT_MESSAGE, withinRateLimit } from "@/lib/rate-limit";
import { fail, ok, type ActionResult } from "@/domain/shared/result";
import { normalizeGoogleReviewInput, reviewSettingsSchema, SLUG_RE } from "@/domain/reviews";

export const saveReviewPage = defineAction({ schema: reviewSettingsSchema, permission: "admin.settings" }, async (input, { user }) => {
  const supabase = await createClient();
  const { error } = await supabase.from("review_pages").upsert(
    {
      organization_id: user.organizationId,
      slug: input.slug,
      business_name: input.businessName,
      google_review_url: input.google ? normalizeGoogleReviewInput(input.google) : null,
      intro: input.intro || null,
      enabled: input.enabled,
    },
    { onConflict: "organization_id" },
  );
  if (error?.code === "23505") return fail("conflict", "Este endereço já está em uso. Escolha outro.", { slug: ["Endereço em uso."] });
  if (error) throw error;
  revalidatePath("/configuracoes/avaliacoes");
  return ok(null, "Página de avaliação salva.");
});

export const setFeedbackHandled = defineAction(
  { schema: z.object({ id: z.uuid(), handled: z.boolean() }), permission: "crm.leads.update" },
  async ({ id, handled }, { user }) => {
    const supabase = await createClient();
    const res = must(
      await supabase
        .from("review_feedback")
        .update({ handled_at: handled ? new Date().toISOString() : null, handled_by: handled ? user.id : null })
        .eq("id", id)
        .select("id"),
    ) as { id: string }[];
    if (!res.length) return fail("not_found", "Recado não encontrado.");
    revalidatePath("/configuracoes/avaliacoes");
    return ok(null, handled ? "Marcado como resolvido." : "Voltou para pendentes.");
  },
);

// --- Página pública (sem login) -------------------------------------------------------

const publicSchema = z.discriminatedUnion("kind", [
  z.object({ slug: z.string().regex(SLUG_RE), kind: z.literal("aberto") }),
  z.object({ slug: z.string().regex(SLUG_RE), kind: z.literal("google") }),
  z.object({ slug: z.string().regex(SLUG_RE), kind: z.literal("nota"), rating: z.number().int().min(1).max(5) }),
  z.object({
    slug: z.string().regex(SLUG_RE),
    kind: z.literal("feedback"),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).default(""),
    name: z.string().trim().max(120).default(""),
    phone: z.string().trim().max(40).default(""),
  }),
]);

/** Registro vindo da página /avaliar/{slug}: limite por IP, gravação pelo servidor. */
export async function recordPublicReview(raw: unknown): Promise<ActionResult<null>> {
  const parsed = publicSchema.safeParse(raw);
  if (!parsed.success) return fail("validation", "Revise os campos.");
  const input = parsed.data;
  const ip = await clientIp();
  // Recados pedem um limite mais curto que cliques e aberturas.
  const allowed = input.kind === "feedback" ? await withinRateLimit(`avaliar-recado:${ip}`, 5, 3600) : await withinRateLimit(`avaliar:${ip}`, 60, 600);
  if (!allowed) return fail("business_rule", RATE_LIMIT_MESSAGE);
  if (input.kind === "feedback" && !input.comment && !input.phone) return fail("validation", "Escreva o que aconteceu ou deixe um telefone para retorno.", { comment: ["Escreva a mensagem ou deixe um telefone."] });

  const { error } = await createAdminClient().rpc("review_record", {
    p_slug: input.slug,
    p_kind: input.kind,
    p_rating: "rating" in input ? input.rating : null,
    p_comment: input.kind === "feedback" ? input.comment : null,
    p_name: input.kind === "feedback" ? input.name : null,
    p_phone: input.kind === "feedback" ? input.phone : null,
  });
  if (error) {
    console.error("[avaliar]", error.code);
    return fail("unknown", "Não foi possível registrar agora. Tente de novo em instantes.");
  }
  return ok(null, input.kind === "feedback" ? "Recado enviado. Obrigado por contar!" : undefined);
}

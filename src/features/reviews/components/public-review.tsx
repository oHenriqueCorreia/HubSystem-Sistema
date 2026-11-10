"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { CircleCheck, ExternalLink, LoaderCircle, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormAlert, FormField } from "@/components/app/form-field";
import { LOW_RATING_MAX } from "@/domain/reviews";
import { recordPublicReview } from "../actions";

const LABELS = ["Muito ruim", "Ruim", "Regular", "Bom", "Excelente"];

/**
 * Avaliação pública. Toda nota vê o botão do Google (sem filtrar quem é
 * convidado, como exige a política do Google). Nota baixa ganha também a opção
 * de falar direto com a empresa.
 */
export function PublicReview({ slug, businessName, googleUrl }: { slug: string; businessName: string; googleUrl: string | null }) {
  const [rating, setRating] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ comment: "", name: "", phone: "" });
  const [pending, startTransition] = useTransition();
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void recordPublicReview({ slug, kind: "aberto" });
  }, [slug]);

  function choose(value: number) {
    setRating(value);
    void recordPublicReview({ slug, kind: "nota", rating: value });
  }

  function sendFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) return;
    setError(null);
    startTransition(async () => {
      const res = await recordPublicReview({ slug, kind: "feedback", rating, ...form });
      if (!res.ok) return void setError(res.message);
      setSent(true);
    });
  }

  const shown = hover ?? rating ?? 0;

  return (
    <div className="grid gap-6">
      <fieldset className="grid justify-items-center gap-2">
        <legend className="mb-2 text-center text-lg font-medium">Como foi sua experiência com {businessName}?</legend>
        <div className="flex gap-1" onMouseLeave={() => setHover(null)}>
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              type="button"
              aria-label={`${v} ${v === 1 ? "estrela" : "estrelas"}: ${LABELS[v - 1]}`}
              aria-pressed={rating === v}
              onClick={() => choose(v)}
              onMouseEnter={() => setHover(v)}
              onFocus={() => setHover(v)}
              onBlur={() => setHover(null)}
              className="grid size-12 touch-manipulation place-items-center rounded-md transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-safe:hover:scale-110"
            >
              <Star aria-hidden="true" className={`size-9 ${v <= shown ? "fill-warning text-warning" : "text-muted-foreground"}`} />
            </button>
          ))}
        </div>
        <p className="h-5 text-sm text-muted-foreground" aria-live="polite">
          {shown ? LABELS[shown - 1] : "Toque nas estrelas"}
        </p>
      </fieldset>

      {rating !== null && (
        <div className="grid gap-5" aria-live="polite">
          {googleUrl ? (
            <div className="grid justify-items-center gap-2 text-center">
              <p className="text-pretty">
                {rating > LOW_RATING_MAX ? "Que bom! Você pode contar isso no Google? Leva menos de um minuto e ajuda muito." : "Você também pode deixar sua avaliação no Google."}
              </p>
              <Button asChild size="lg">
                <a href={googleUrl} target="_blank" rel="noopener noreferrer" onClick={() => void recordPublicReview({ slug, kind: "google" })}>
                  <ExternalLink aria-hidden="true" /> Avaliar no Google
                </a>
              </Button>
            </div>
          ) : (
            <p className="text-center">Obrigado pela nota!</p>
          )}

          {rating <= LOW_RATING_MAX &&
            (sent ? (
              <p className="flex items-center justify-center gap-2 text-success" role="status">
                <CircleCheck aria-hidden="true" className="size-5" /> Recado enviado. Obrigado por contar!
              </p>
            ) : (
              <form onSubmit={sendFeedback} noValidate className="grid gap-3 rounded-lg border bg-surface p-4">
                <p className="text-sm font-medium">Quer falar direto com {businessName}? A empresa recebe na hora.</p>
                <FormAlert>{error}</FormAlert>
                <FormField label="O que aconteceu?">
                  <Textarea name="comment" autoComplete="off" rows={4} maxLength={2000} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
                </FormField>
                <FormField label="Seu nome" optional>
                  <Input name="name" autoComplete="name" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </FormField>
                <FormField label="Telefone para retorno" optional>
                  <Input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={40} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </FormField>
                <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">
                  {pending && <LoaderCircle aria-hidden="true" className="animate-spin" />} Enviar para a empresa
                </Button>
              </form>
            ))}
        </div>
      )}
    </div>
  );
}

import { redirect } from "next/navigation";

// O Radar virou a página inicial da Escala; links antigos (e os avisos do sino) continuam valendo.
export default async function RadarPage({ searchParams }: PageProps<"/escala/radar">) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") qs.set(k, v);
  redirect(`/escala${qs.size ? `?${qs}` : ""}`);
}

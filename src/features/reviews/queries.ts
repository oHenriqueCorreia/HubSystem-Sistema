import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayLocal } from "@/domain/shared/dates";
import { addDays } from "@/domain/calendar/agenda";

export type ReviewPage = {
  slug: string;
  business_name: string;
  google_review_url: string | null;
  intro: string | null;
  enabled: boolean;
};

export type ReviewFeedback = {
  id: string;
  rating: number;
  comment: string | null;
  name: string | null;
  phone: string | null;
  created_at: string;
  handled_at: string | null;
};

export type ReviewStats = { opened: number; rated: number; average: number | null; googleClicks: number; days: number };

export async function getReviewPage(): Promise<ReviewPage | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("review_pages").select("slug, business_name, google_review_url, intro, enabled").maybeSingle();
  if (error) throw error;
  return data as ReviewPage | null;
}

export async function listReviewFeedback(limit = 50): Promise<ReviewFeedback[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("review_feedback")
    .select("id, rating, comment, name, phone, created_at, handled_at")
    .order("handled_at", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as ReviewFeedback[];
}

/** Resultado da página nos últimos dias (aberturas, notas, média, cliques no Google). */
export async function getReviewStats(days = 30): Promise<ReviewStats> {
  const supabase = await createClient();
  const since = addDays(todayLocal(), -(days - 1));
  const { data, error } = await supabase.from("review_daily").select("opened, rated, stars_sum, google_clicks").gte("day", since);
  if (error) throw error;
  const rows = (data ?? []) as { opened: number; rated: number; stars_sum: number; google_clicks: number }[];
  const sum = (k: keyof (typeof rows)[number]) => rows.reduce((s, r) => s + Number(r[k]), 0);
  const rated = sum("rated");
  return { opened: sum("opened"), rated, average: rated ? sum("stars_sum") / rated : null, googleClicks: sum("google_clicks"), days };
}

/** Página pública: lida pelo servidor, sem sessão. */
export async function getPublicReviewPage(slug: string): Promise<Pick<ReviewPage, "slug" | "business_name" | "google_review_url" | "intro"> | null> {
  const { data } = await createAdminClient()
    .from("review_pages")
    .select("slug, business_name, google_review_url, intro, enabled")
    .eq("slug", slug.toLowerCase())
    .maybeSingle();
  if (!data?.enabled) return null;
  return { slug: data.slug, business_name: data.business_name, google_review_url: data.google_review_url, intro: data.intro };
}

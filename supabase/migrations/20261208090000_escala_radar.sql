-- =============================================================================
-- Escala: Radar de ofertas escaladas
-- =============================================================================
--   * escala_radar_runs: cada varredura automática da skill /escala (a agendada
--     todo dia ou uma rodada manual), com países, termos e quantas ofertas viu.
--   * escala_radar_items: cada oferta vista, identificada entre rodadas pelo
--     site (ou pelo anunciante) no país. A cada rodada guarda a contagem anterior
--     de anúncios, para mostrar quem está crescendo.
-- A skill grava pela API (/api/escala/v1/radar, com a chave da skill); a equipe
-- lê com escala.read e muda o status (acompanhar, descartar, virar oferta) com
-- escala.manage.
-- =============================================================================

create table public.escala_radar_runs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  countries        text[] not null default '{}',
  terms            text[] not null default '{}',
  found            int not null default 0 check (found >= 0),
  new_count        int not null default 0 check (new_count >= 0),
  notes            text not null default '' check (char_length(notes) <= 2000),
  created_at       timestamptz not null default now()
);
create index escala_radar_runs_org_idx on public.escala_radar_runs (organization_id, created_at desc);
alter table public.escala_radar_runs enable row level security;
create policy escala_radar_runs_select on public.escala_radar_runs for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
revoke insert, update, delete on public.escala_radar_runs from authenticated;

create table public.escala_radar_items (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  fingerprint      text not null check (char_length(fingerprint) between 3 and 300),
  advertiser       text not null check (char_length(advertiser) between 1 and 160),
  country          text not null check (country ~ '^[A-Z]{2}$'),
  niche            text not null default '' check (char_length(niche) <= 80),
  landing_url      text check (landing_url ~ '^https?://' and char_length(landing_url) <= 1000),
  landing_domain   text check (char_length(landing_domain) <= 200),
  library_url      text check (library_url ~ '^https://' and char_length(library_url) <= 1000),
  page_url         text check (page_url ~ '^https://' and char_length(page_url) <= 1000),
  ads_count        int check (ads_count between 0 and 100000),
  page_ads         int check (page_ads between 0 and 100000),
  prev_ads_count   int check (prev_ads_count between 0 and 100000),
  peak_ads_count   int check (peak_ads_count between 0 and 100000),
  active_since     date,
  price_text       text not null default '' check (char_length(price_text) <= 200),
  currency         text not null default '' check (currency = '' or currency ~ '^[A-Z]{3}$'),
  price_brl_cents  int check (price_brl_cents between 0 and 100000000),
  format           text not null default '' check (char_length(format) <= 200),
  hook             text not null default '' check (char_length(hook) <= 500),
  summary          text not null default '' check (char_length(summary) <= 2000),
  funnel           text not null default '' check (char_length(funnel) <= 500),
  score            int not null default 0 check (score between 0 and 100),
  status           text not null default 'novo' check (status in ('novo', 'acompanhando', 'descartado', 'virou_oferta')),
  offer_id         uuid references public.escala_offers (id) on delete set null,
  seen_count       int not null default 1 check (seen_count >= 1),
  first_seen_at    timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  last_run_id      uuid references public.escala_radar_runs (id) on delete set null,
  updated_at       timestamptz not null default now(),
  unique (organization_id, fingerprint)
);
create index escala_radar_items_org_seen_idx on public.escala_radar_items (organization_id, last_seen_at desc);
create index escala_radar_items_org_score_idx on public.escala_radar_items (organization_id, score desc);
create index escala_radar_items_offer_idx on public.escala_radar_items (offer_id);
create index escala_radar_items_run_idx on public.escala_radar_items (last_run_id);
create trigger escala_radar_items_updated_at before update on public.escala_radar_items
  for each row execute function private.set_updated_at();
alter table public.escala_radar_items enable row level security;
create policy escala_radar_items_select on public.escala_radar_items for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
-- A equipe só muda o status e o vínculo com a oferta; o resto vem da skill.
create policy escala_radar_items_update on public.escala_radar_items for update to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')))
  with check (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage'))
              and (offer_id is null or exists (select 1 from public.escala_offers o where o.id = offer_id and o.organization_id = (select private.org_id()))));
revoke insert, delete on public.escala_radar_items from authenticated;
revoke update on public.escala_radar_items from authenticated;
grant update (status, offer_id) on public.escala_radar_items to authenticated;

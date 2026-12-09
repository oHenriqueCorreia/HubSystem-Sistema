-- =============================================================================
-- Escala: acompanhar ofertas do Radar ao longo dos dias
-- =============================================================================
--   * escala_radar_items.followed_at: quando a equipe salvou a oferta para
--     acompanhar (status "acompanhando"). É o "dia 0" da linha do tempo.
--   * escala_radar_items.source: "radar" (achada numa busca) ou "manual"
--     (salva pela equipe a partir de um link da Biblioteca, por exemplo de um
--     anúncio visto no Instagram).
--   * escala_radar_counts: cada contagem de anúncios de uma oferta (nas buscas
--     e nas conferidas diárias do Claude), para mostrar quanto ela subiu em 1, 3
--     e 6 dias e decidir se compensa escalar.
-- =============================================================================

alter table public.escala_radar_items
  add column followed_at timestamptz,
  add column source text not null default 'radar' check (source in ('radar', 'manual')),
  add column checked_at timestamptz;

-- Ofertas já marcadas como acompanhando começam a contar de agora.
update public.escala_radar_items set followed_at = now() where status = 'acompanhando' and followed_at is null;

create index escala_radar_items_follow_idx on public.escala_radar_items (organization_id, status, checked_at);

create table public.escala_radar_counts (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  item_id          uuid not null references public.escala_radar_items (id) on delete cascade,
  ads_count        int check (ads_count between 0 and 100000),
  page_ads         int check (page_ads between 0 and 100000),
  source           text not null default 'busca' check (source in ('busca', 'conferida')),
  captured_at      timestamptz not null default now()
);
create index escala_radar_counts_item_idx on public.escala_radar_counts (item_id, captured_at);
create index escala_radar_counts_org_idx on public.escala_radar_counts (organization_id);
alter table public.escala_radar_counts enable row level security;
create policy escala_radar_counts_select on public.escala_radar_counts for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
revoke insert, update, delete on public.escala_radar_counts from authenticated;

-- A contagem que já existe vira o primeiro ponto da linha do tempo.
insert into public.escala_radar_counts (organization_id, item_id, ads_count, page_ads, source, captured_at)
select organization_id, id, ads_count, page_ads, 'busca', last_seen_at from public.escala_radar_items where ads_count is not null;

-- A equipe muda o status, o dia em que começou a acompanhar e o vínculo com a oferta.
grant update (followed_at) on public.escala_radar_items to authenticated;

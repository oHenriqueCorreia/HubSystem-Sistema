-- =============================================================================
-- Escala: pedidos de busca do Radar, agente que busca e fotos das ofertas
-- =============================================================================
--   * escala_radar_jobs: pedidos de busca feitos pelo botão "Buscar ofertas" (ou
--     a rodada agendada do dia). O agente (a skill /escala do Claude, rodando no
--     computador da empresa) pega o próximo pedido, varre a Biblioteca de
--     Anúncios e vai gravando o andamento e as ofertas na mesma rodada.
--   * escala_collectors: agentes que conferem a fila (último sinal), para a tela
--     mostrar quando o Claude passou por último.
--   * Fotos: o criativo de cada oferta do radar e de cada minerada fica no bucket
--     "escala" ({org}/radar/{item}.jpg), porque o link do Facebook expira.
-- O agente usa a chave da skill (escala_keys) e grava pela API com o cliente
-- administrativo; a equipe lê com escala.read e pede buscas com escala.manage.
-- =============================================================================

alter table public.escala_radar_items
  add column thumb_path text check (thumb_path is null or (char_length(thumb_path) <= 300 and thumb_path !~ '\.\.')),
  add column ad_text   text not null default '' check (char_length(ad_text) <= 2000);

alter table public.escala_candidates
  add column thumb_path      text check (thumb_path is null or (char_length(thumb_path) <= 300 and thumb_path !~ '\.\.')),
  add column price_brl_cents int check (price_brl_cents between 0 and 100000000);

-- -----------------------------------------------------------------------------
-- Coletores
-- -----------------------------------------------------------------------------
create table public.escala_collectors (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  key_id           uuid not null references public.escala_keys (id) on delete cascade,
  name             text not null default '' check (char_length(name) <= 80),
  version          text not null default '' check (char_length(version) <= 40),
  status           text not null default 'livre' check (status in ('livre', 'buscando')),
  last_seen_at     timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  unique (key_id, name)
);
create index escala_collectors_org_idx on public.escala_collectors (organization_id, last_seen_at desc);
alter table public.escala_collectors enable row level security;
create policy escala_collectors_select on public.escala_collectors for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
revoke insert, update, delete on public.escala_collectors from authenticated;

-- -----------------------------------------------------------------------------
-- Pedidos de busca
-- -----------------------------------------------------------------------------
create table public.escala_radar_jobs (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null default private.org_id() references public.organizations (id) on delete cascade,
  origin           text not null default 'botao' check (origin in ('botao', 'agendada')),
  status           text not null default 'pendente' check (status in ('pendente', 'rodando', 'concluida', 'falhou', 'cancelada')),
  -- Cada passo: { "pais": "BR", "termo": "receitas por apenas R$", "nicho": "receitas" }.
  plan             jsonb not null check (jsonb_typeof(plan) = 'array' and jsonb_array_length(plan) between 1 and 120),
  countries        text[] not null default '{}',
  niches           text[] not null default '{}',
  steps_done       int not null default 0 check (steps_done >= 0),
  found            int not null default 0 check (found >= 0),
  new_count        int not null default 0 check (new_count >= 0),
  message          text not null default '' check (char_length(message) <= 300),
  run_id           uuid references public.escala_radar_runs (id) on delete set null,
  collector_id     uuid references public.escala_collectors (id) on delete set null,
  requested_by     uuid references auth.users (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  heartbeat_at     timestamptz,
  finished_at      timestamptz
);
create index escala_radar_jobs_org_idx on public.escala_radar_jobs (organization_id, created_at desc);
create index escala_radar_jobs_pending_idx on public.escala_radar_jobs (organization_id, created_at) where status = 'pendente';
create index escala_radar_jobs_run_idx on public.escala_radar_jobs (run_id);
create index escala_radar_jobs_collector_idx on public.escala_radar_jobs (collector_id);
create index escala_radar_jobs_requested_by_idx on public.escala_radar_jobs (requested_by);
-- Uma busca por vez em cada empresa: pedir de novo enquanto há uma na fila não duplica.
create unique index escala_radar_jobs_one_open on public.escala_radar_jobs (organization_id) where status in ('pendente', 'rodando');
alter table public.escala_radar_jobs enable row level security;
create policy escala_radar_jobs_select on public.escala_radar_jobs for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
create policy escala_radar_jobs_insert on public.escala_radar_jobs for insert to authenticated
  with check (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage'))
              and status = 'pendente' and origin = 'botao' and run_id is null and collector_id is null
              and steps_done = 0 and found = 0 and new_count = 0 and requested_by = (select auth.uid()));
-- A equipe só pode cancelar; o andamento vem do coletor.
create policy escala_radar_jobs_cancel on public.escala_radar_jobs for update to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')) and status in ('pendente', 'rodando'))
  with check (organization_id = (select private.org_id()) and status = 'cancelada');
revoke update, delete on public.escala_radar_jobs from authenticated;
grant update (status, finished_at) on public.escala_radar_jobs to authenticated;

-- O coletor pega o próximo pedido da empresa sem disputar com outro coletor.
-- Pedidos "rodando" sem sinal há mais de 20 minutos (Claude fechado no meio)
-- voltam para quem pedir, continuando do passo em que pararam.
create or replace function public.escala_claim_radar_job(p_org uuid, p_collector uuid)
returns setof public.escala_radar_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select j.id into v_id
  from public.escala_radar_jobs j
  where j.organization_id = p_org
    and (j.status = 'pendente' or (j.status = 'rodando' and coalesce(j.heartbeat_at, j.started_at, j.created_at) < now() - interval '20 minutes'))
  order by j.created_at
  limit 1
  for update skip locked;
  if v_id is null then
    return;
  end if;
  return query
  update public.escala_radar_jobs
     set status = 'rodando', collector_id = p_collector, started_at = coalesce(started_at, now()), heartbeat_at = now(),
         message = case when status = 'rodando' then 'Retomando a busca.' else 'Abrindo a Biblioteca de Anúncios.' end
   where id = v_id
  returning *;
end;
$$;
revoke all on function public.escala_claim_radar_job(uuid, uuid) from public, anon, authenticated;
grant execute on function public.escala_claim_radar_job(uuid, uuid) to service_role;

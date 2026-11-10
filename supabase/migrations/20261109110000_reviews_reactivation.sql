-- =============================================================================
-- Avaliações no Google + reativação da base
-- =============================================================================
--   * review_pages: página pública /avaliar/{slug} de cada organização, com o
--     link de avaliação do Google. TODA nota vê o botão do Google (a política do
--     Google proíbe filtrar quem é convidado a avaliar); nota baixa ganha, além
--     disso, a opção de falar direto com a empresa.
--   * review_feedback: o que o cliente escreveu para a empresa (privado).
--   * review_daily: contagem por dia (aberturas, notas, cliques no Google) para
--     mostrar resultado.
--   * A página pública é servida pelo servidor (service_role) com limite por IP;
--     nada aqui é acessível a anônimos pela API.
--   * mark_import_consent: ao importar a base de clientes da própria empresa, quem
--     importa declara que esses contatos autorizaram mensagens no WhatsApp. Fica
--     registrado na auditoria. Sem isso, campanhas não incluem os contatos.
-- =============================================================================

create table public.review_pages (
  organization_id   uuid primary key default private.org_id() references public.organizations (id) on delete cascade,
  slug              text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{1,48})[a-z0-9]$'),
  business_name     text not null check (char_length(business_name) between 2 and 120),
  google_review_url text check (google_review_url ~ '^https://' and char_length(google_review_url) <= 500),
  intro             text check (char_length(intro) <= 300),
  enabled           boolean not null default true,
  updated_at        timestamptz not null default now()
);
create trigger review_pages_updated_at before update on public.review_pages
  for each row execute function private.set_updated_at();
alter table public.review_pages enable row level security;
create policy review_pages_select on public.review_pages for select to authenticated
  using (organization_id = (select private.org_id()) and ((select private.has_perm('crm.leads.read')) or (select private.has_perm('admin.settings'))));
create policy review_pages_write on public.review_pages for all to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('admin.settings')))
  with check (organization_id = (select private.org_id()) and (select private.has_perm('admin.settings')));

create table public.review_feedback (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  rating          int not null check (rating between 1 and 5),
  comment         text check (char_length(comment) <= 2000),
  name            text check (char_length(name) <= 120),
  phone           text check (char_length(phone) <= 40),
  created_at      timestamptz not null default now(),
  handled_at      timestamptz,
  handled_by      uuid references auth.users (id) on delete set null
);
create index review_feedback_org_idx on public.review_feedback (organization_id, created_at desc);
create index review_feedback_handled_by_idx on public.review_feedback (handled_by);
alter table public.review_feedback enable row level security;
create policy review_feedback_select on public.review_feedback for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('crm.leads.read')));
create policy review_feedback_update on public.review_feedback for update to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('crm.leads.update')))
  with check (organization_id = (select private.org_id()) and (select private.has_perm('crm.leads.update')));
revoke insert, delete on public.review_feedback from authenticated;
-- Só marcar como resolvido; o conteúdo escrito pelo cliente não muda.
revoke update on public.review_feedback from authenticated;
grant update (handled_at, handled_by) on public.review_feedback to authenticated;

create table public.review_daily (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  day             date not null,
  opened          int not null default 0,
  rated           int not null default 0,
  stars_sum       int not null default 0,
  google_clicks   int not null default 0,
  primary key (organization_id, day)
);
alter table public.review_daily enable row level security;
create policy review_daily_select on public.review_daily for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('crm.leads.read')));
revoke insert, update, delete on public.review_daily from authenticated;

-- Registro vindo da página pública (somente servidor). Devolve false se a página não existe/está desligada.
create or replace function public.review_record(
  p_slug text, p_kind text, p_rating int default null, p_comment text default null, p_name text default null, p_phone text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page public.review_pages;
  v_day date := (now() at time zone 'America/Sao_Paulo')::date;
  v_comment text := nullif(trim(coalesce(p_comment, '')), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  select * into v_page from public.review_pages where slug = lower(p_slug) and enabled;
  if v_page.organization_id is null then
    return false;
  end if;
  if p_kind not in ('aberto', 'nota', 'google', 'feedback') then
    raise exception 'Evento inválido.' using errcode = 'P0001';
  end if;
  if p_kind in ('nota', 'feedback') and (p_rating is null or p_rating not between 1 and 5) then
    raise exception 'Nota inválida.' using errcode = 'P0001';
  end if;

  if p_kind = 'feedback' then
    if v_comment is null and v_phone is null then
      raise exception 'Escreva a mensagem ou deixe um telefone.' using errcode = 'P0001';
    end if;
    insert into public.review_feedback (organization_id, rating, comment, name, phone)
    values (v_page.organization_id, p_rating, left(v_comment, 2000), left(nullif(trim(coalesce(p_name, '')), ''), 120), left(v_phone, 40));
    perform public.notify_users(v_page.organization_id, 'crm.leads.read', 'avaliacao_feedback',
      'Um cliente deixou um recado (' || p_rating || ' de 5 estrelas)', left(coalesce(v_comment, 'Pediu contato.'), 300),
      '/configuracoes/avaliacoes', 'review_fb:' || gen_random_uuid());
    return true;
  end if;

  insert into public.review_daily as d (organization_id, day, opened, rated, stars_sum, google_clicks)
  values (v_page.organization_id, v_day,
          (p_kind = 'aberto')::int, (p_kind = 'nota')::int, case when p_kind = 'nota' then p_rating else 0 end, (p_kind = 'google')::int)
  on conflict (organization_id, day) do update
     set opened = d.opened + excluded.opened,
         rated = d.rated + excluded.rated,
         stars_sum = d.stars_sum + excluded.stars_sum,
         google_clicks = d.google_clicks + excluded.google_clicks;
  return true;
end;
$$;
revoke execute on function public.review_record(text, text, int, text, text, text) from public, anon, authenticated;
grant execute on function public.review_record(text, text, int, text, text, text) to service_role;

-- Base de clientes importada: declarar a autorização de WhatsApp de uma vez (auditado).
create or replace function public.mark_import_consent(p_import uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.org_id();
  v_count int;
begin
  if not private.has_perm('crm.leads.import') then
    raise exception 'Você não tem permissão para importar leads.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.imports where id = p_import and organization_id = v_org) then
    raise exception 'Importação não encontrada.' using errcode = 'P0002';
  end if;
  perform set_config('hub.trusted_op', 'on', true);
  update public.leads
     set whatsapp_consent_at = now()
   where import_id = p_import and organization_id = v_org and deleted_at is null
     and whatsapp_consent_at is null and contact_opt_out_at is null;
  get diagnostics v_count = row_count;
  perform set_config('hub.trusted_op', 'off', true);
  perform private.log_event('consentimento_whatsapp_importacao', 'imports', p_import::text,
    jsonb_build_object('contatos', v_count, 'base', 'clientes da própria empresa, declarado por quem importou'), v_org);
  return v_count;
end;
$$;
revoke execute on function public.mark_import_consent(uuid) from public, anon;
grant execute on function public.mark_import_consent(uuid) to authenticated;

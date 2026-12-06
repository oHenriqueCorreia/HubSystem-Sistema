-- =============================================================================
-- Escala: ofertas de produto digital e minissérie (kit /escala)
-- =============================================================================
--   * escala_offers: a oferta remodelada (produto, preços, checkout, páginas,
--     texto do anúncio, checklist). A página de vendas fica em /oferta/{slug} e
--     a de entrega em /entrega/{delivery_token}, servidas pelo próprio sistema.
--   * escala_candidates: ofertas mineradas na Biblioteca de Anúncios (ranking).
--   * escala_files: arquivos das páginas e dos criativos no bucket público
--     "escala", no caminho {org}/{oferta}/{area}/{caminho}.
--   * escala_creatives: os 5 criativos (vídeos e imagens) de cada oferta.
--   * escala_keys: chaves da skill /escala (só o hash fica no banco).
-- =============================================================================

insert into public.permissions (key, module, label, position) values
  ('escala.read', 'Escala', 'Ver ofertas do Escala', 90),
  ('escala.manage', 'Escala', 'Criar e publicar ofertas do Escala', 91)
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key, scope)
select r.id, x.key, 'all'
from public.roles r
join (values
  ('admin', 'escala.read'), ('admin', 'escala.manage'),
  ('gestor', 'escala.read'), ('gestor', 'escala.manage')
) as x(role_key, key) on x.role_key = r.key
on conflict do nothing;

create or replace function private.seed_module_permissions(p_org uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.role_permissions (role_id, permission_key, scope)
  select r.id, p.key, x.scope::public.permission_scope
  from public.roles r
  join (values
    ('gestor', 'tags.manage', 'all'), ('gestor', 'ads.read', 'all'),
    ('gestor', 'inbox.read', 'all'), ('gestor', 'inbox.reply', 'all'), ('gestor', 'inbox.manage', 'all'),
    ('gestor', 'content.read', 'all'), ('gestor', 'content.manage', 'all'), ('gestor', 'content.publish', 'all'),
    ('gestor', 'escala.read', 'all'), ('gestor', 'escala.manage', 'all'),
    ('admin', 'escala.read', 'all'), ('admin', 'escala.manage', 'all'),
    ('vendedor', 'inbox.read', 'own'), ('vendedor', 'inbox.reply', 'own'),
    ('atendente', 'inbox.read', 'own'), ('atendente', 'inbox.reply', 'own'),
    ('leitura', 'inbox.read', 'all'), ('leitura', 'ads.read', 'all'), ('leitura', 'content.read', 'all')
  ) as x(role_key, key, scope) on x.role_key = r.key
  join public.permissions p on p.key = x.key
  where r.organization_id = p_org
  on conflict (role_id, permission_key) do nothing;
$$;

-- -----------------------------------------------------------------------------
-- Ofertas
-- -----------------------------------------------------------------------------
create table public.escala_offers (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null default private.org_id() references public.organizations (id) on delete cascade,
  name                text not null check (char_length(name) between 2 and 120),
  niche               text not null default '' check (char_length(niche) <= 80),
  kind                text not null default 'produto_digital' check (kind in ('produto_digital', 'minisserie', 'outro')),
  stage               text not null default 'mineracao' check (stage in ('mineracao', 'produto', 'paginas', 'criativos', 'no_ar', 'pausada')),
  product_name        text not null default '' check (char_length(product_name) <= 160),
  main_price_cents    int check (main_price_cents between 0 and 100000000),
  upsell_name         text not null default '' check (char_length(upsell_name) <= 160),
  upsell_price_cents  int check (upsell_price_cents between 0 and 100000000),
  checkout_main_url   text check (checkout_main_url ~ '^https://' and char_length(checkout_main_url) <= 1000),
  checkout_popup_url  text check (checkout_popup_url ~ '^https://' and char_length(checkout_popup_url) <= 1000),
  meta_pixel_id       text check (meta_pixel_id ~ '^[0-9]{6,20}$'),
  gtm_id              text check (gtm_id ~ '^GTM-[A-Z0-9]{4,12}$'),
  slug                text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  delivery_token      text not null unique default encode(extensions.gen_random_bytes(12), 'hex') check (delivery_token ~ '^[a-z0-9-]{12,64}$'),
  sales_html          text check (char_length(sales_html) <= 800000),
  delivery_html       text check (char_length(delivery_html) <= 400000),
  published           boolean not null default false,
  ad_text             text not null default '' check (char_length(ad_text) <= 4000),
  winner_reason       text not null default '' check (char_length(winner_reason) <= 2000),
  notes               text not null default '' check (char_length(notes) <= 8000),
  checklist           jsonb not null default '{}'::jsonb,
  created_by          uuid references auth.users (id) on delete set null default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index escala_offers_org_idx on public.escala_offers (organization_id, updated_at desc);
create index escala_offers_created_by_idx on public.escala_offers (created_by);
create trigger escala_offers_updated_at before update on public.escala_offers
  for each row execute function private.set_updated_at();
alter table public.escala_offers enable row level security;
create policy escala_offers_select on public.escala_offers for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
create policy escala_offers_write on public.escala_offers for all to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')))
  with check (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')));
create trigger audit_escala_offers after insert or update or delete on public.escala_offers
  for each row execute function private.audit_row('sales_html,delivery_html', 'name,stage,published,slug,checkout_main_url,checkout_popup_url,main_price_cents,upsell_price_cents');

-- -----------------------------------------------------------------------------
-- Ofertas mineradas (Biblioteca de Anúncios)
-- -----------------------------------------------------------------------------
create table public.escala_candidates (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null default private.org_id() references public.organizations (id) on delete cascade,
  offer_id         uuid not null references public.escala_offers (id) on delete cascade,
  advertiser       text not null check (char_length(advertiser) between 1 and 160),
  landing_url      text check (landing_url ~ '^https?://' and char_length(landing_url) <= 1000),
  ads_count        int check (ads_count between 0 and 100000),
  active_since     date,
  format           text not null default '' check (char_length(format) <= 200),
  hook             text not null default '' check (char_length(hook) <= 500),
  summary          text not null default '' check (char_length(summary) <= 2000),
  price_text       text not null default '' check (char_length(price_text) <= 200),
  funnel           text not null default '' check (char_length(funnel) <= 500),
  chosen           boolean not null default false,
  created_at       timestamptz not null default now()
);
create index escala_candidates_offer_idx on public.escala_candidates (offer_id, created_at);
create index escala_candidates_org_idx on public.escala_candidates (organization_id);
alter table public.escala_candidates enable row level security;
create policy escala_candidates_select on public.escala_candidates for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
create policy escala_candidates_write on public.escala_candidates for all to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')))
  with check (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage'))
              and exists (select 1 from public.escala_offers o where o.id = offer_id and o.organization_id = (select private.org_id())));

-- -----------------------------------------------------------------------------
-- Arquivos (páginas, entrega, criativos, produto)
-- -----------------------------------------------------------------------------
create table public.escala_files (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null default private.org_id() references public.organizations (id) on delete cascade,
  offer_id         uuid not null references public.escala_offers (id) on delete cascade,
  area             text not null check (area in ('vendas', 'entrega', 'criativos', 'produto')),
  path             text not null check (path ~ '^[A-Za-z0-9_][A-Za-z0-9_.()-]*(/[A-Za-z0-9_][A-Za-z0-9_.()-]*)*$' and char_length(path) <= 300 and path !~ '\.\.'),
  size_bytes       bigint not null default 0 check (size_bytes >= 0),
  content_type     text not null default 'application/octet-stream' check (char_length(content_type) <= 120),
  created_at       timestamptz not null default now(),
  unique (offer_id, area, path)
);
create index escala_files_org_idx on public.escala_files (organization_id);
alter table public.escala_files enable row level security;
create policy escala_files_select on public.escala_files for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
create policy escala_files_write on public.escala_files for all to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')))
  with check (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage'))
              and exists (select 1 from public.escala_offers o where o.id = offer_id and o.organization_id = (select private.org_id())));

-- -----------------------------------------------------------------------------
-- Criativos
-- -----------------------------------------------------------------------------
create table public.escala_creatives (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null default private.org_id() references public.organizations (id) on delete cascade,
  offer_id         uuid not null references public.escala_offers (id) on delete cascade,
  kind             text not null check (kind in ('video', 'imagem')),
  title            text not null check (char_length(title) between 1 and 160),
  hook             text not null default '' check (char_length(hook) <= 500),
  file_path        text check (char_length(file_path) <= 300),
  duration_seconds int check (duration_seconds between 0 and 3600),
  position         int not null default 0,
  created_at       timestamptz not null default now()
);
create index escala_creatives_offer_idx on public.escala_creatives (offer_id, position);
create index escala_creatives_org_idx on public.escala_creatives (organization_id);
alter table public.escala_creatives enable row level security;
create policy escala_creatives_select on public.escala_creatives for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.read')));
create policy escala_creatives_write on public.escala_creatives for all to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')))
  with check (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage'))
              and exists (select 1 from public.escala_offers o where o.id = offer_id and o.organization_id = (select private.org_id())));

-- -----------------------------------------------------------------------------
-- Chaves da skill /escala
-- -----------------------------------------------------------------------------
create table public.escala_keys (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null default private.org_id() references public.organizations (id) on delete cascade,
  token_hash       text not null unique,
  hint             text not null,
  created_by       uuid references auth.users (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  last_used_at     timestamptz,
  revoked_at       timestamptz
);
create index escala_keys_org_idx on public.escala_keys (organization_id);
create index escala_keys_created_by_idx on public.escala_keys (created_by);
alter table public.escala_keys enable row level security;
create policy escala_keys_select on public.escala_keys for select to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')));
create policy escala_keys_insert on public.escala_keys for insert to authenticated
  with check (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')));
create policy escala_keys_update on public.escala_keys for update to authenticated
  using (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')))
  with check (organization_id = (select private.org_id()) and (select private.has_perm('escala.manage')));
revoke delete on public.escala_keys from authenticated;
create trigger audit_escala_keys after insert or update on public.escala_keys
  for each row execute function private.audit_row('token_hash', '');

-- -----------------------------------------------------------------------------
-- Armazenamento: bucket público (as páginas são públicas); escrita só da equipe
-- com escala.manage, na pasta da própria organização.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('escala', 'escala', true, 52428800)
on conflict (id) do nothing;

create policy escala_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'escala' and (storage.foldername(name))[1] = (select private.org_id())::text and (select private.has_perm('escala.manage')));
create policy escala_storage_update on storage.objects for update to authenticated
  using (bucket_id = 'escala' and (storage.foldername(name))[1] = (select private.org_id())::text and (select private.has_perm('escala.manage')))
  with check (bucket_id = 'escala' and (storage.foldername(name))[1] = (select private.org_id())::text and (select private.has_perm('escala.manage')));
create policy escala_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'escala' and (storage.foldername(name))[1] = (select private.org_id())::text and (select private.has_perm('escala.manage')));
create policy escala_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'escala' and (storage.foldername(name))[1] = (select private.org_id())::text and (select private.has_perm('escala.read')));

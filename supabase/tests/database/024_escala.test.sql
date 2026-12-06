begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into public.organizations (id, name) values
  ('d2400000-0000-4000-8000-00000000000a', 'Empresa A'),
  ('d2400000-0000-4000-8000-00000000000b', 'Empresa B');

create or replace function pg_temp.mk_user(p_id uuid, p_email text, p_org uuid, p_role_key text)
returns void language plpgsql as $$
declare
  v_inv uuid := gen_random_uuid();
begin
  insert into public.invitations (id, organization_id, email, mode, role_id, token_hash)
  values (v_inv, p_org, p_email, 'equipe', (select id from public.roles where organization_id = p_org and key = p_role_key), 'hash-' || v_inv);
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email, jsonb_build_object('invitation_id', v_inv), now(), now());
  update public.invitations set user_id = p_id where id = v_inv;
  perform public.finalize_invitation(v_inv, split_part(p_email, '@', 1));
end;
$$;
create or replace function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

select pg_temp.mk_user('d2400000-0000-4000-8000-000000000001', 'adm@a.t', 'd2400000-0000-4000-8000-00000000000a', 'admin');
select pg_temp.mk_user('d2400000-0000-4000-8000-000000000002', 'col@a.t', 'd2400000-0000-4000-8000-00000000000a', 'colaborador');
select pg_temp.mk_user('d2400000-0000-4000-8000-000000000003', 'adm@b.t', 'd2400000-0000-4000-8000-00000000000b', 'admin');

select ok(exists (select 1 from public.role_permissions rp join public.roles r on r.id = rp.role_id
                  where r.organization_id = 'd2400000-0000-4000-8000-00000000000a' and r.key = 'admin' and rp.permission_key = 'escala.manage'),
  'empresa nova: admin recebe escala.manage');

set local role authenticated;
select pg_temp.as_user('d2400000-0000-4000-8000-000000000001');
select lives_ok($$ insert into public.escala_offers (id, name, slug) values ('d2400000-0000-4000-8000-0000000000f1', 'Kit Natal', 'kit-natal-teste-024') $$, 'admin cria oferta');
select ok((select delivery_token ~ '^[a-f0-9]{24}$' from public.escala_offers where id = 'd2400000-0000-4000-8000-0000000000f1'), 'entrega ganha endereço aleatório');
select lives_ok($$ insert into public.escala_candidates (offer_id, advertiser, ads_count) values ('d2400000-0000-4000-8000-0000000000f1', 'Loja X', 40) $$, 'admin registra oferta minerada');
select lives_ok($$ insert into public.escala_files (offer_id, area, path) values ('d2400000-0000-4000-8000-0000000000f1', 'vendas', 'video/completo/serie.m3u8') $$, 'registra arquivo');
select throws_ok($$ insert into public.escala_files (offer_id, area, path) values ('d2400000-0000-4000-8000-0000000000f1', 'vendas', '../fora.jpg') $$, '23514', null, 'caminho com .. é recusado');
select throws_ok($$ insert into public.escala_offers (organization_id, name, slug) values ('d2400000-0000-4000-8000-00000000000b', 'Invasor', 'invasor-024') $$, '42501', null, 'não cria oferta em outra empresa');

select pg_temp.as_user('d2400000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.escala_offers), 0, 'sem escala.read não vê ofertas');
select throws_ok($$ insert into public.escala_offers (name, slug) values ('Col', 'colaborador-024') $$, '42501', null, 'sem escala.manage não cria');

select pg_temp.as_user('d2400000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.escala_offers), 0, 'outra empresa não vê a oferta');
select throws_ok($$ insert into public.escala_candidates (organization_id, offer_id, advertiser) values ('d2400000-0000-4000-8000-00000000000b', 'd2400000-0000-4000-8000-0000000000f1', 'X') $$,
  '42501', null, 'não pendura minerada em oferta de outra empresa');

select pg_temp.as_user('d2400000-0000-4000-8000-000000000001');
select lives_ok($$ insert into public.escala_keys (token_hash, hint) values ('h-024', 'esk_…') $$, 'admin cria chave da skill');

select * from finish();
rollback;

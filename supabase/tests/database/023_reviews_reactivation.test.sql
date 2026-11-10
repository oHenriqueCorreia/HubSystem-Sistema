begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into public.organizations (id, name) values
  ('d2300000-0000-4000-8000-00000000000a', 'Empresa A'),
  ('d2300000-0000-4000-8000-00000000000b', 'Empresa B');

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

select pg_temp.mk_user('d2300000-0000-4000-8000-000000000001', 'adm@a.t', 'd2300000-0000-4000-8000-00000000000a', 'admin');
select pg_temp.mk_user('d2300000-0000-4000-8000-000000000002', 'col@a.t', 'd2300000-0000-4000-8000-00000000000a', 'colaborador');
select pg_temp.mk_user('d2300000-0000-4000-8000-000000000003', 'adm@b.t', 'd2300000-0000-4000-8000-00000000000b', 'admin');

set local role authenticated;
select pg_temp.as_user('d2300000-0000-4000-8000-000000000001');
select lives_ok($$ insert into public.review_pages (slug, business_name, google_review_url) values ('empresa-a', 'Empresa A', 'https://search.google.com/local/writereview?placeid=ChIJ123') $$,
  'admin cria a página de avaliação');
select throws_ok($$ insert into public.review_pages (organization_id, slug, business_name) values ('d2300000-0000-4000-8000-00000000000b', 'invasor', 'X') $$,
  '42501', null, 'não cria página para outra organização');

select pg_temp.as_user('d2300000-0000-4000-8000-000000000002');
update public.review_pages set slug = 'mudou';
reset role;
select is((select slug from public.review_pages where organization_id = 'd2300000-0000-4000-8000-00000000000a'), 'empresa-a', 'colaborador não altera a página');
set local role authenticated;
select pg_temp.as_user('d2300000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.review_pages), 0, 'outra empresa não vê a página');

-- Página pública (servidor).
reset role;
select set_config('request.jwt.claims', '', true);
select is(public.review_record('empresa-a', 'aberto'), true, 'abertura registrada');
select is(public.review_record('empresa-a', 'nota', 2), true, 'nota registrada');
select is(public.review_record('empresa-a', 'google'), true, 'clique no Google registrado');
select is(public.review_record('nao-existe', 'aberto'), false, 'página inexistente não registra');
select throws_ok($$ select public.review_record('empresa-a', 'feedback', 2, '', null, '') $$, 'P0001', null, 'recado vazio é recusado');
select is(public.review_record('empresa-a', 'feedback', 2, 'Atrasaram 2 horas', 'Ana', '+5548999990000'), true, 'recado gravado');
select is((select opened || ':' || rated || ':' || stars_sum || ':' || google_clicks from public.review_daily where organization_id = 'd2300000-0000-4000-8000-00000000000a'),
  '1:1:2:1', 'contagem do dia');

set local role authenticated;
select pg_temp.as_user('d2300000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.review_feedback), 0, 'outra empresa não lê o recado');

select pg_temp.as_user('d2300000-0000-4000-8000-000000000001');
select throws_ok($$ update public.review_feedback set comment = 'mudado' $$, '42501', null, 'texto do cliente não é editável');

-- Consentimento na importação da base.
reset role;
insert into public.imports (id, organization_id, file_name) values ('d2300000-0000-4000-8000-0000000000e1', 'd2300000-0000-4000-8000-00000000000a', 'base.csv');
insert into public.leads (organization_id, name, import_id, phone_e164) values
  ('d2300000-0000-4000-8000-00000000000a', 'Cliente 1', 'd2300000-0000-4000-8000-0000000000e1', '+5548999990001'),
  ('d2300000-0000-4000-8000-00000000000a', 'Cliente 2', 'd2300000-0000-4000-8000-0000000000e1', '+5548999990002');
update public.leads set contact_opt_out_at = now() where name = 'Cliente 2' and organization_id = 'd2300000-0000-4000-8000-00000000000a';
set local role authenticated;
select pg_temp.as_user('d2300000-0000-4000-8000-000000000001');
select is(public.mark_import_consent('d2300000-0000-4000-8000-0000000000e1'), 1, 'autoriza a base importada, menos quem pediu para sair');

select * from finish();
rollback;

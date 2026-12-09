begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.organizations (id, name) values
  ('d2600000-0000-4000-8000-00000000000a', 'Empresa A'),
  ('d2600000-0000-4000-8000-00000000000b', 'Empresa B');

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

select pg_temp.mk_user('d2600000-0000-4000-8000-000000000001', 'adm@a.t', 'd2600000-0000-4000-8000-00000000000a', 'admin');
select pg_temp.mk_user('d2600000-0000-4000-8000-000000000002', 'col@a.t', 'd2600000-0000-4000-8000-00000000000a', 'colaborador');
select pg_temp.mk_user('d2600000-0000-4000-8000-000000000003', 'adm@b.t', 'd2600000-0000-4000-8000-00000000000b', 'admin');

insert into public.escala_keys (id, organization_id, token_hash, hint) values ('d2600000-0000-4000-8000-0000000000f1', 'd2600000-0000-4000-8000-00000000000a', 'h-coletor', 'esk_…');
insert into public.escala_collectors (id, organization_id, key_id, name) values ('d2600000-0000-4000-8000-0000000000c1', 'd2600000-0000-4000-8000-00000000000a', 'd2600000-0000-4000-8000-0000000000f1', 'PC-A');

set local role authenticated;
select pg_temp.as_user('d2600000-0000-4000-8000-000000000001');
select lives_ok($$ insert into public.escala_radar_jobs (id, plan, countries, niches, requested_by)
  values ('d2600000-0000-4000-8000-0000000000a1', '[{"pais":"BR","termo":"x","nicho":"receitas"}]', '{BR}', '{receitas}', 'd2600000-0000-4000-8000-000000000001') $$, 'admin pede uma busca');
select throws_ok($$ insert into public.escala_radar_jobs (plan, requested_by) values ('[{"pais":"BR","termo":"y","nicho":"receitas"}]', 'd2600000-0000-4000-8000-000000000001') $$,
  '23505', null, 'uma busca aberta por vez');
select throws_ok($$ insert into public.escala_radar_jobs (plan, status, requested_by) values ('[{"pais":"BR","termo":"y","nicho":"receitas"}]', 'concluida', 'd2600000-0000-4000-8000-000000000001') $$,
  '42501', null, 'equipe não cria pedido já concluído');
select throws_ok($$ update public.escala_radar_jobs set steps_done = 5 where id = 'd2600000-0000-4000-8000-0000000000a1' $$, '42501', null, 'equipe não mexe no andamento');
select is((select count(*)::int from public.escala_collectors), 1, 'admin vê o coletor');

select pg_temp.as_user('d2600000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.escala_radar_jobs), 0, 'outra empresa não vê a busca');
select is((select count(*)::int from public.escala_collectors), 0, 'outra empresa não vê o coletor');

select pg_temp.as_user('d2600000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.escala_radar_jobs), 0, 'sem escala.read não vê a busca');
reset role;

-- O coletor pega a busca (servidor); outra empresa não pega a busca de A.
select is((select count(*)::int from public.escala_claim_radar_job('d2600000-0000-4000-8000-00000000000b', 'd2600000-0000-4000-8000-0000000000c1')), 0, 'coletor de outra empresa não pega a busca');
select is((select status from public.escala_claim_radar_job('d2600000-0000-4000-8000-00000000000a', 'd2600000-0000-4000-8000-0000000000c1')), 'rodando', 'coletor pega a busca da fila');

set local role authenticated;
select pg_temp.as_user('d2600000-0000-4000-8000-000000000001');
select lives_ok($$ update public.escala_radar_jobs set status = 'cancelada', finished_at = now() where id = 'd2600000-0000-4000-8000-0000000000a1' $$, 'admin cancela a busca');
reset role;

select * from finish();
rollback;

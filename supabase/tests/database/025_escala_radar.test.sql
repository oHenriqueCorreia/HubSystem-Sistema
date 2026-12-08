begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into public.organizations (id, name) values
  ('d2500000-0000-4000-8000-00000000000a', 'Empresa A'),
  ('d2500000-0000-4000-8000-00000000000b', 'Empresa B');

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

select pg_temp.mk_user('d2500000-0000-4000-8000-000000000001', 'adm@a.t', 'd2500000-0000-4000-8000-00000000000a', 'admin');
select pg_temp.mk_user('d2500000-0000-4000-8000-000000000002', 'col@a.t', 'd2500000-0000-4000-8000-00000000000a', 'colaborador');
select pg_temp.mk_user('d2500000-0000-4000-8000-000000000003', 'adm@b.t', 'd2500000-0000-4000-8000-00000000000b', 'admin');

-- A skill grava pelo servidor (sem RLS): uma rodada e uma oferta da empresa A.
insert into public.escala_radar_runs (id, organization_id, countries, found, new_count)
values ('d2500000-0000-4000-8000-0000000000e1', 'd2500000-0000-4000-8000-00000000000a', '{BR}', 1, 1);
insert into public.escala_radar_items (id, organization_id, fingerprint, advertiser, country, ads_count, score, last_run_id)
values ('d2500000-0000-4000-8000-0000000000c1', 'd2500000-0000-4000-8000-00000000000a', 'BR:site:loja.com/x', 'Loja X', 'BR', 40, 72, 'd2500000-0000-4000-8000-0000000000e1');

select throws_ok($$ insert into public.escala_radar_items (organization_id, fingerprint, advertiser, country) values ('d2500000-0000-4000-8000-00000000000a', 'BR:site:loja.com/x', 'Dup', 'BR') $$,
  '23505', null, 'mesma oferta não duplica na empresa');
select throws_ok($$ insert into public.escala_radar_items (organization_id, fingerprint, advertiser, country, status) values ('d2500000-0000-4000-8000-00000000000a', 'BR:x', 'A', 'BR', 'outro') $$,
  '23514', null, 'status fora da lista é recusado');

set local role authenticated;
select pg_temp.as_user('d2500000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.escala_radar_items), 1, 'admin vê o radar da empresa');
select is((select count(*)::int from public.escala_radar_runs), 1, 'admin vê as rodadas');
select lives_ok($$ update public.escala_radar_items set status = 'acompanhando' where id = 'd2500000-0000-4000-8000-0000000000c1' $$, 'admin muda o status');
select throws_ok($$ update public.escala_radar_items set score = 100 where id = 'd2500000-0000-4000-8000-0000000000c1' $$, '42501', null, 'equipe não altera a pontuação');
select throws_ok($$ insert into public.escala_radar_items (fingerprint, advertiser, country) values ('BR:y', 'Y', 'BR') $$, '42501', null, 'equipe não insere no radar (só a skill)');

select pg_temp.as_user('d2500000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.escala_radar_items), 0, 'sem escala.read não vê o radar');

select pg_temp.as_user('d2500000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.escala_radar_items), 0, 'outra empresa não vê o radar');
update public.escala_radar_items set status = 'descartado' where id = 'd2500000-0000-4000-8000-0000000000c1';
reset role;
select is((select status from public.escala_radar_items where id = 'd2500000-0000-4000-8000-0000000000c1'), 'acompanhando', 'outra empresa não muda o status');

select * from finish();
rollback;

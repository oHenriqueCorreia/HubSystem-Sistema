begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.organizations (id, name) values
  ('d2700000-0000-4000-8000-00000000000a', 'Empresa A'),
  ('d2700000-0000-4000-8000-00000000000b', 'Empresa B');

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

select pg_temp.mk_user('d2700000-0000-4000-8000-000000000001', 'adm@a.t', 'd2700000-0000-4000-8000-00000000000a', 'admin');
select pg_temp.mk_user('d2700000-0000-4000-8000-000000000003', 'adm@b.t', 'd2700000-0000-4000-8000-00000000000b', 'admin');

insert into public.escala_radar_items (id, organization_id, fingerprint, advertiser, country, ads_count)
values ('d2700000-0000-4000-8000-0000000000c1', 'd2700000-0000-4000-8000-00000000000a', 'BR:site:x.com', 'Loja X', 'BR', 5);
insert into public.escala_radar_counts (organization_id, item_id, ads_count) values ('d2700000-0000-4000-8000-00000000000a', 'd2700000-0000-4000-8000-0000000000c1', 5);

select throws_ok($$ insert into public.escala_radar_items (organization_id, fingerprint, advertiser, country, source) values ('d2700000-0000-4000-8000-00000000000a', 'BR:y', 'Y', 'BR', 'outra') $$, '23514', null, 'origem fora da lista é recusada');

set local role authenticated;
select pg_temp.as_user('d2700000-0000-4000-8000-000000000001');
select lives_ok($$ update public.escala_radar_items set status = 'acompanhando', followed_at = now() where id = 'd2700000-0000-4000-8000-0000000000c1' $$, 'admin salva a oferta (dia 0)');
select is((select count(*)::int from public.escala_radar_counts), 1, 'admin vê as contagens');
select throws_ok($$ insert into public.escala_radar_counts (organization_id, item_id, ads_count) values ('d2700000-0000-4000-8000-00000000000a', 'd2700000-0000-4000-8000-0000000000c1', 9) $$, '42501', null, 'equipe não grava contagem (só o Claude)');
select throws_ok($$ update public.escala_radar_items set checked_at = now() where id = 'd2700000-0000-4000-8000-0000000000c1' $$, '42501', null, 'equipe não mexe na conferida');

select pg_temp.as_user('d2700000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.escala_radar_counts), 0, 'outra empresa não vê as contagens');
reset role;

select * from finish();
rollback;

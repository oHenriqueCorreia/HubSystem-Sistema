begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into public.organizations (id, name) values ('d2100000-0000-4000-8000-00000000000a', 'Stripe A');

create or replace function pg_temp.mk_user(p_id uuid, p_email text, p_role uuid)
returns void language plpgsql as $$
declare
  v_inv uuid := gen_random_uuid();
begin
  insert into public.invitations (id, organization_id, email, mode, role_id, token_hash)
  values (v_inv, 'd2100000-0000-4000-8000-00000000000a', p_email, 'equipe', p_role, 'hash-' || v_inv);
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email, jsonb_build_object('invitation_id', v_inv), now(), now());
  update public.invitations set user_id = p_id where id = v_inv;
  perform public.finalize_invitation(v_inv, split_part(p_email, '@', 1));
end;
$$;
create or replace function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

select pg_temp.mk_user('d2100000-0000-4000-8000-000000000001', 'adm@stripe.t',
  (select id from public.roles where organization_id = 'd2100000-0000-4000-8000-00000000000a' and key = 'admin'));

insert into public.leads (id, organization_id, name) values ('d2100000-0000-4000-8000-0000000000a1', 'd2100000-0000-4000-8000-00000000000a', 'Climatiza Ar');
insert into public.clients (id, organization_id, lead_id) values ('d2100000-0000-4000-8000-0000000000c1', 'd2100000-0000-4000-8000-00000000000a', 'd2100000-0000-4000-8000-0000000000a1');
insert into public.contracts (id, organization_id, client_id, title, amount_cents, start_date, recurrence, status, due_day) values
  ('d2100000-0000-4000-8000-0000000000f1', 'd2100000-0000-4000-8000-00000000000a', 'd2100000-0000-4000-8000-0000000000c1',
   'Sistema Negócio Local', 150000, current_date, 'mensal', 'ativo', 10);
insert into public.financial_transactions (id, organization_id, scope, kind, description, amount_cents, competence_date, due_date, status, client_id, contract_id) values
  ('d2100000-0000-4000-8000-0000000000e1', 'd2100000-0000-4000-8000-00000000000a', 'empresa', 'receita', 'Sistema Negócio Local', 150000,
   current_date, current_date, 'previsto', 'd2100000-0000-4000-8000-0000000000c1', 'd2100000-0000-4000-8000-0000000000f1'),
  ('d2100000-0000-4000-8000-0000000000e2', 'd2100000-0000-4000-8000-00000000000a', 'empresa', 'receita', 'Sistema Negócio Local', 150000,
   current_date + 30, current_date + 30, 'previsto', 'd2100000-0000-4000-8000-0000000000c1', 'd2100000-0000-4000-8000-0000000000f1');

-- --- Pela API (usuário administrador) -----------------------------------------
set local role authenticated;
select pg_temp.as_user('d2100000-0000-4000-8000-000000000001');

select throws_ok($$ select public.stripe_invoice_paid('d2100000-0000-4000-8000-0000000000f1', 'in_test123456', 150000, 500, current_date, current_date) $$,
  '42501', null, 'usuário não chama a baixa da Stripe pela API');
select throws_ok($$ select public.stripe_claim_event('evt_test123456', 'invoice.paid') $$, '42501', null, 'usuário não reserva eventos da Stripe');
select throws_ok($$ update public.contracts set billing_status = 'em_dia' where id = 'd2100000-0000-4000-8000-0000000000f1' $$,
  '42501', null, 'nem o administrador muda a situação da cobrança pela API');
select throws_ok($$ update public.contracts set stripe_subscription_id = 'sub_test123456' where id = 'd2100000-0000-4000-8000-0000000000f1' $$,
  '42501', null, 'nem o administrador grava a assinatura pela API');
select throws_ok($$ update public.financial_transactions set stripe_invoice_id = 'in_test123456' where id = 'd2100000-0000-4000-8000-0000000000e1' $$,
  '42501', null, 'nem o administrador grava a fatura Stripe no lançamento');
select throws_ok($$ select stripe_customer_id from public.clients $$, '42501', null, 'id do customer Stripe não é legível pela API');
select lives_ok($$ select billing_status, billing_provider, stripe_open_invoice_url from public.contracts $$, 'situação da cobrança é legível');
select lives_ok($$ update public.contracts set title = 'Sistema Negócio Local Plus' where id = 'd2100000-0000-4000-8000-0000000000f1' $$,
  'editar o contrato continua funcionando');

-- --- Servidor (service_role / webhook) ------------------------------------------
reset role;
select set_config('request.jwt.claims', '', true);

select is(public.stripe_claim_event('evt_test123456', 'invoice.paid'), true, 'evento novo é reservado');
select public.stripe_finish_event('evt_test123456', 'd2100000-0000-4000-8000-0000000000f1', null);
select is(public.stripe_claim_event('evt_test123456', 'invoice.paid'), false, 'evento já processado não é reprocessado');

select is(public.stripe_invoice_paid('d2100000-0000-4000-8000-0000000000f1', 'in_test123456', 150000, 499, current_date, current_date + 2),
  'd2100000-0000-4000-8000-0000000000e1'::uuid, 'fatura paga baixa a cobrança prevista mais próxima');
select is((select status::text || ':' || paid_amount_cents || ':' || (reconciled_at is not null) from public.financial_transactions where id = 'd2100000-0000-4000-8000-0000000000e1'),
  'pago:150000:true', 'cobrança fica paga, com valor e conciliada');
select is(public.stripe_invoice_paid('d2100000-0000-4000-8000-0000000000f1', 'in_test123456', 150000, 499, current_date, current_date + 2),
  'd2100000-0000-4000-8000-0000000000e1'::uuid, 'mesma fatura de novo não duplica');
select is((select count(*)::int from public.financial_transactions t join public.financial_categories c on c.id = t.category_id
           where t.contract_id = 'd2100000-0000-4000-8000-0000000000f1' and t.kind = 'despesa' and c.name = 'Taxas Stripe' and t.amount_cents = 499),
  1, 'taxa da Stripe vira uma única despesa em Taxas Stripe');
select is((select billing_status || ':' || billing_provider from public.contracts where id = 'd2100000-0000-4000-8000-0000000000f1'),
  'em_dia:stripe', 'contrato fica em dia e marcado como cobrado pela Stripe');

select public.stripe_set_contract_billing('d2100000-0000-4000-8000-0000000000f1', 'atrasado', 'sub_test123456', 'https://invoice.stripe.com/i/teste');
select is((select stripe_open_invoice_url from public.contracts where id = 'd2100000-0000-4000-8000-0000000000f1'),
  'https://invoice.stripe.com/i/teste', 'pagamento recusado guarda o link da fatura');

select public.stripe_subscription_ended('d2100000-0000-4000-8000-0000000000f1');
select is((select status::text || ':' || billing_status from public.contracts where id = 'd2100000-0000-4000-8000-0000000000f1'),
  'cancelado:cancelado', 'assinatura cancelada cancela o contrato');
select is((select deleted_at is not null from public.financial_transactions where id = 'd2100000-0000-4000-8000-0000000000e2'),
  true, 'cobrança futura em aberto sai do financeiro; a paga continua');

select * from finish();
rollback;

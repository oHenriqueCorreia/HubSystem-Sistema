begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.organizations (id, name, settings) values ('d2200000-0000-4000-8000-00000000000a', 'Agência A', jsonb_build_object('billing_grace_days', 5));
insert into public.leads (id, organization_id, name) values ('d2200000-0000-4000-8000-0000000000a1', 'd2200000-0000-4000-8000-00000000000a', 'Dedetiza Já');
insert into public.clients (id, organization_id, lead_id) values ('d2200000-0000-4000-8000-0000000000c1', 'd2200000-0000-4000-8000-00000000000a', 'd2200000-0000-4000-8000-0000000000a1');
insert into public.contracts (id, organization_id, client_id, title, amount_cents, start_date, recurrence, status) values
  ('d2200000-0000-4000-8000-0000000000f1', 'd2200000-0000-4000-8000-00000000000a', 'd2200000-0000-4000-8000-0000000000c1', 'Hub Clientes', 150000, current_date, 'mensal', 'ativo');

select public.stripe_set_contract_billing('d2200000-0000-4000-8000-0000000000f1', 'em_dia', 'sub_test222222', null);
select is((select payload ->> 'situacao' from public.hub_events where kind = 'cobranca_alterada' and payload ->> 'contrato_id' = 'd2200000-0000-4000-8000-0000000000f1' order by id desc limit 1),
  'em_dia', 'contrato em dia gera aviso');

select public.stripe_set_contract_billing('d2200000-0000-4000-8000-0000000000f1', 'atrasado', null, 'https://invoice.stripe.com/i/teste');
select is((select payload ->> 'situacao' || ':' || (payload ->> 'carencia_dias') || ':' || (payload ->> 'cliente') || ':' || (payload ->> 'link_pagamento')
           from public.hub_events where kind = 'cobranca_alterada' order by id desc limit 1),
  'atrasado:5:Dedetiza Já:https://invoice.stripe.com/i/teste', 'atraso vai com carência, nome do cliente e link');
select ok((select (payload ->> 'atrasado_desde') is not null from public.hub_events where kind = 'cobranca_alterada' order by id desc limit 1), 'atraso informa desde quando');

-- Mesma situação de novo: sem aviso repetido.
select public.stripe_set_contract_billing('d2200000-0000-4000-8000-0000000000f1', 'atrasado', null, null);
select is((select count(*)::int from public.hub_events where kind = 'cobranca_alterada' and payload ->> 'contrato_id' = 'd2200000-0000-4000-8000-0000000000f1'), 2, 'sem aviso quando nada muda');

update public.contracts set billing_overdue_since = now() - interval '30 days' where id = 'd2200000-0000-4000-8000-0000000000f1';
select ok((select billing_overdue_since > now() - interval '1 day' from public.contracts where id = 'd2200000-0000-4000-8000-0000000000f1'), 'data do atraso não é ajustável à mão');

select public.stripe_invoice_paid('d2200000-0000-4000-8000-0000000000f1', 'in_test222222', 150000, null, current_date, current_date);
select is((select payload ->> 'situacao' || ':' || coalesce(payload ->> 'atrasado_desde', 'nulo') from public.hub_events where kind = 'cobranca_alterada' order by id desc limit 1),
  'em_dia:nulo', 'pagamento avisa que voltou a ficar em dia');

select * from finish();
rollback;

-- =============================================================================
-- Cobrança recorrente pela Stripe
-- =============================================================================
--   * O contrato continua mandando no que é cobrado (valor, recorrência, status).
--     billing_provider = 'stripe' indica que a mensalidade sai por assinatura Stripe.
--   * O financeiro continua sendo a fonte da verdade: cada fatura paga marca como
--     paga (e conciliada) a ocorrência prevista do contrato. Nada é duplicado:
--     stripe_invoice_id é único.
--   * Taxa da Stripe vira despesa separada ("Taxas Stripe").
--   * Identificadores Stripe só são gravados pelo servidor (service_role) através
--     das funções stripe_*; o usuário não consegue alterá-los pela API.
--   * private.stripe_events guarda cada evento do webhook por id: reentrega não
--     reprocessa.
-- =============================================================================

-- --- Colunas -------------------------------------------------------------------

alter table public.clients
  add column stripe_customer_id text unique check (stripe_customer_id ~ '^cus_[A-Za-z0-9]{6,64}$');

alter table public.contracts
  add column billing_provider text not null default 'manual' check (billing_provider in ('manual', 'stripe')),
  add column stripe_subscription_id text unique check (stripe_subscription_id ~ '^sub_[A-Za-z0-9]{6,64}$'),
  add column billing_status text not null default 'nao_se_aplica'
    check (billing_status in ('nao_se_aplica', 'aguardando_pagamento', 'em_dia', 'atrasado', 'cancelado')),
  add column stripe_open_invoice_url text check (stripe_open_invoice_url ~ '^https://' and char_length(stripe_open_invoice_url) <= 500);

alter table public.financial_transactions
  add column stripe_invoice_id text unique check (stripe_invoice_id ~ '^in_[A-Za-z0-9]{6,64}$'),
  add column stripe_fee_cents bigint check (stripe_fee_cents >= 0);

create index contracts_billing_status_idx on public.contracts (organization_id, billing_status) where billing_provider = 'stripe';

-- Leitura por coluna (a tabela usa privilégio por coluna desde 20261105110000).
-- stripe_customer_id é dado de cobrança: segue a regra de clients.billing (sai só pela função client_billing).
grant select (billing_provider, stripe_subscription_id, billing_status, stripe_open_invoice_url) on public.contracts to authenticated;

-- --- Trava: só o servidor grava os campos da Stripe ---------------------------

create or replace function private.stripe_fields_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or current_setting('hub.trusted_op', true) = 'on' then
    return new;
  end if;
  if tg_table_name = 'contracts' then
    if (case when tg_op = 'INSERT'
          then new.stripe_subscription_id is not null or new.billing_status <> 'nao_se_aplica' or new.stripe_open_invoice_url is not null or new.billing_provider <> 'manual'
          else (new.stripe_subscription_id, new.billing_status, new.stripe_open_invoice_url, new.billing_provider)
               is distinct from (old.stripe_subscription_id, old.billing_status, old.stripe_open_invoice_url, old.billing_provider) end) then
      raise exception 'A cobrança pela Stripe é controlada pelo sistema.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'clients' then
    if (case when tg_op = 'INSERT' then new.stripe_customer_id is not null
          else new.stripe_customer_id is distinct from old.stripe_customer_id end) then
      raise exception 'A cobrança pela Stripe é controlada pelo sistema.' using errcode = '42501';
    end if;
  elsif tg_table_name = 'financial_transactions' then
    if (case when tg_op = 'INSERT' then new.stripe_invoice_id is not null or new.stripe_fee_cents is not null
          else (new.stripe_invoice_id, new.stripe_fee_cents) is distinct from (old.stripe_invoice_id, old.stripe_fee_cents) end) then
      raise exception 'A cobrança pela Stripe é controlada pelo sistema.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger contracts_stripe_guard before insert or update on public.contracts
  for each row execute function private.stripe_fields_guard();
create trigger clients_stripe_guard before insert or update on public.clients
  for each row execute function private.stripe_fields_guard();
create trigger fin_txn_stripe_guard before insert or update on public.financial_transactions
  for each row execute function private.stripe_fields_guard();

-- --- Eventos do webhook ---------------------------------------------------------

create table private.stripe_events (
  id               text primary key check (id ~ '^evt_[A-Za-z0-9]{6,64}$'),
  type             text not null check (char_length(type) <= 80),
  organization_id  uuid references public.organizations (id) on delete cascade,
  contract_id      uuid references public.contracts (id) on delete set null,
  received_at      timestamptz not null default now(),
  processed_at     timestamptz,
  error            text check (char_length(error) <= 500)
);
create index stripe_events_received_idx on private.stripe_events (received_at desc);
alter table private.stripe_events enable row level security;
revoke all on private.stripe_events from public, anon, authenticated;

-- --- Funções (somente service_role) ---------------------------------------------

-- Reserva o evento. Devolve false quando já foi processado (reentrega da Stripe).
create or replace function public.stripe_claim_event(p_id text, p_type text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_done timestamptz;
begin
  insert into private.stripe_events (id, type) values (p_id, left(p_type, 80))
  on conflict (id) do nothing;
  select processed_at into v_done from private.stripe_events where id = p_id for update;
  return v_done is null;
end;
$$;

create or replace function public.stripe_finish_event(p_id text, p_contract uuid, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.stripe_events
     set processed_at = case when p_error is null then now() else null end,
         error = left(p_error, 500),
         contract_id = coalesce(p_contract, contract_id),
         organization_id = coalesce((select organization_id from public.contracts where id = p_contract), organization_id)
   where id = p_id;
$$;

-- Liga o cliente ao customer da Stripe.
create or replace function public.stripe_link_customer(p_client uuid, p_customer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('hub.trusted_op', 'on', true);
  update public.clients set stripe_customer_id = p_customer where id = p_client;
  perform set_config('hub.trusted_op', 'off', true);
end;
$$;

-- Estado da cobrança no contrato. p_subscription nulo mantém o atual.
create or replace function public.stripe_set_contract_billing(p_contract uuid, p_status text, p_subscription text default null, p_open_invoice_url text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contracts;
begin
  select * into k from public.contracts where id = p_contract;
  if k.id is null then
    raise exception 'Contrato não encontrado.' using errcode = 'P0002';
  end if;
  perform set_config('hub.trusted_op', 'on', true);
  update public.contracts
     set billing_provider = 'stripe',
         billing_status = p_status,
         stripe_subscription_id = coalesce(p_subscription, stripe_subscription_id),
         stripe_open_invoice_url = case when p_status in ('em_dia', 'cancelado') then null else coalesce(p_open_invoice_url, stripe_open_invoice_url) end
   where id = p_contract;
  perform set_config('hub.trusted_op', 'off', true);
  if p_status is distinct from k.billing_status then
    perform private.log_event('stripe_billing_' || p_status, 'contracts', p_contract::text,
      jsonb_build_object('anterior', k.billing_status), k.organization_id);
  end if;
end;
$$;

-- Fatura paga → ocorrência do financeiro paga e conciliada + taxa como despesa.
-- Idempotente pelo id da fatura. Devolve o id do lançamento de receita.
create or replace function public.stripe_invoice_paid(
  p_contract uuid, p_invoice text, p_amount_cents bigint, p_fee_cents bigint, p_paid_on date, p_period_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contracts;
  v_txn uuid;
  v_rec public.financial_recurrences;
  v_category uuid;
  v_fee_category uuid;
  v_account uuid;
begin
  select id into v_txn from public.financial_transactions where stripe_invoice_id = p_invoice;
  if v_txn is not null then
    return v_txn;
  end if;
  select * into k from public.contracts where id = p_contract;
  if k.id is null then
    raise exception 'Contrato não encontrado.' using errcode = 'P0002';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Valor pago inválido.' using errcode = 'P0001';
  end if;

  select * into v_rec from public.financial_recurrences
   where organization_id = k.organization_id and scope = 'empresa'
     and template ->> 'contract_id' = k.id::text
   order by ended_at nulls first, created_at desc limit 1;
  v_category := nullif(v_rec.template ->> 'category_id', '')::uuid;
  v_account := nullif(v_rec.template ->> 'account_id', '')::uuid;

  perform set_config('hub.trusted_op', 'on', true);

  -- Ocorrência em aberto mais próxima do período da fatura (até 40 dias de distância).
  select t.id into v_txn
    from public.financial_transactions t
   where t.contract_id = k.id and t.organization_id = k.organization_id and t.scope = 'empresa'
     and t.kind = 'receita' and t.status = 'previsto' and t.deleted_at is null and t.stripe_invoice_id is null
     and abs(t.due_date - p_period_on) <= 40
   order by abs(t.due_date - p_period_on), t.due_date
   limit 1
   for update;

  if v_txn is not null then
    update public.financial_transactions
       set status = 'pago', paid_at = p_paid_on, paid_amount_cents = p_amount_cents,
           payment_method = 'cartao_credito', stripe_invoice_id = p_invoice, stripe_fee_cents = p_fee_cents,
           reconciled_at = now()
     where id = v_txn;
  else
    insert into public.financial_transactions (
      organization_id, scope, kind, description, amount_cents, category_id, account_id, payment_method,
      competence_date, due_date, paid_at, paid_amount_cents, status, client_id, contract_id,
      stripe_invoice_id, stripe_fee_cents, reconciled_at, notes)
    values (
      k.organization_id, 'empresa', 'receita', left(k.title, 200), p_amount_cents, v_category, v_account, 'cartao_credito',
      p_period_on, p_period_on, p_paid_on, p_amount_cents, 'pago', k.client_id, k.id,
      p_invoice, p_fee_cents, now(), 'Recebido pela Stripe')
    returning id into v_txn;
  end if;

  if coalesce(p_fee_cents, 0) > 0 then
    select id into v_fee_category from public.financial_categories
     where organization_id = k.organization_id and scope = 'empresa' and kind = 'despesa' and name = 'Taxas Stripe'
     limit 1;
    if v_fee_category is null then
      insert into public.financial_categories (organization_id, scope, name, kind)
      values (k.organization_id, 'empresa', 'Taxas Stripe', 'despesa')
      returning id into v_fee_category;
    end if;
    insert into public.financial_transactions (
      organization_id, scope, kind, description, amount_cents, category_id, account_id, payment_method,
      competence_date, due_date, paid_at, paid_amount_cents, status, client_id, contract_id, reconciled_at, notes)
    values (
      k.organization_id, 'empresa', 'despesa', left('Taxa Stripe · ' || k.title, 200), p_fee_cents, v_fee_category, v_account, 'cartao_credito',
      p_paid_on, p_paid_on, p_paid_on, p_fee_cents, 'pago', k.client_id, k.id, now(), 'Fatura ' || p_invoice);
  end if;

  update public.contracts
     set billing_provider = 'stripe', billing_status = 'em_dia', stripe_open_invoice_url = null
   where id = k.id;

  perform set_config('hub.trusted_op', 'off', true);

  perform private.log_event('stripe_invoice_paid', 'financial_transactions', v_txn::text,
    jsonb_build_object('contrato', k.id, 'fatura', p_invoice), k.organization_id);
  perform public.notify_users(k.organization_id, 'finance.company.read', 'pagamento_recebido',
    'Pagamento recebido pela Stripe', left(k.title, 200), '/contratos/' || k.id, 'stripe_paid:' || p_invoice);
  return v_txn;
end;
$$;

-- Assinatura cancelada na Stripe → contrato cancelado, série encerrada e
-- cobranças futuras removidas (pagas e conciliadas nunca mudam).
create or replace function public.stripe_subscription_ended(p_contract uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contracts;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into k from public.contracts where id = p_contract;
  if k.id is null then
    return;
  end if;
  perform set_config('hub.trusted_op', 'on', true);
  update public.contracts
     set billing_status = 'cancelado', stripe_open_invoice_url = null,
         status = case when status in ('ativo', 'pausado', 'rascunho') then 'cancelado'::public.contract_status else status end
   where id = k.id;
  update public.financial_transactions t
     set deleted_at = now()
   where t.contract_id = k.id and t.status = 'previsto' and t.reconciled_at is null
     and t.deleted_at is null and t.due_date > v_today;
  update public.financial_recurrences r
     set is_active = false, ended_at = now(), end_date = greatest(v_today, r.start_date)
   where r.organization_id = k.organization_id and r.template ->> 'contract_id' = k.id::text and r.ended_at is null;
  perform set_config('hub.trusted_op', 'off', true);
  perform private.log_event('stripe_subscription_ended', 'contracts', k.id::text, '{}'::jsonb, k.organization_id);
  perform public.notify_users(k.organization_id, 'finance.company.read', 'assinatura_cancelada',
    'Assinatura cancelada na Stripe', left(k.title, 200), '/contratos/' || k.id, 'stripe_ended:' || k.id);
end;
$$;

revoke execute on function
  public.stripe_claim_event(text, text),
  public.stripe_finish_event(text, uuid, text),
  public.stripe_link_customer(uuid, text),
  public.stripe_set_contract_billing(uuid, text, text, text),
  public.stripe_invoice_paid(uuid, text, bigint, bigint, date, date),
  public.stripe_subscription_ended(uuid)
from public, anon, authenticated;
grant execute on function
  public.stripe_claim_event(text, text),
  public.stripe_finish_event(text, uuid, text),
  public.stripe_link_customer(uuid, text),
  public.stripe_set_contract_billing(uuid, text, text, text),
  public.stripe_invoice_paid(uuid, text, bigint, bigint, date, date),
  public.stripe_subscription_ended(uuid)
to service_role;

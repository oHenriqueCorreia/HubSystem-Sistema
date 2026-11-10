-- =============================================================================
-- Aviso de cobrança para sistemas externos (Hub Clientes)
-- =============================================================================
--   * Quando a situação de cobrança Stripe de um contrato muda (aguardando, em dia,
--     atrasado, cancelado), grava o evento 'cobranca_alterada' em hub_events.
--   * Os webhooks de saída (Atendimento → Ajustes → Webhooks) que assinarem esse
--     evento recebem o aviso assinado (X-Hub-Signature-256), com novas tentativas.
--     É assim que o Hub Clientes libera ou pausa o acesso do cliente.
--   * billing_overdue_since: desde quando o contrato está atrasado (derivado da
--     situação; ninguém ajusta à mão). Vai no aviso junto com a carência.
-- =============================================================================

alter table public.contracts add column billing_overdue_since timestamptz;
grant select (billing_overdue_since) on public.contracts to authenticated;

create or replace function private.contracts_billing_overdue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.billing_overdue_since := case when new.billing_status = 'atrasado' then coalesce(old.billing_overdue_since, now()) else null end;
  return new;
end;
$$;
create trigger contracts_billing_overdue before update on public.contracts
  for each row execute function private.contracts_billing_overdue();

create or replace function private.contracts_billing_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client_name text;
  v_grace int;
begin
  if new.billing_status is not distinct from old.billing_status or new.billing_provider <> 'stripe' then
    return null;
  end if;
  select coalesce(nullif(c.legal_name, ''), l.name) into v_client_name
    from public.clients c left join public.leads l on l.id = c.lead_id
   where c.id = new.client_id;
  select coalesce((o.settings ->> 'billing_grace_days')::int, 7) into v_grace
    from public.organizations o where o.id = new.organization_id;
  insert into public.hub_events (organization_id, kind, payload)
  values (new.organization_id, 'cobranca_alterada', jsonb_build_object(
    'contrato_id', new.id,
    'contrato', new.title,
    'cliente_id', new.client_id,
    'cliente', v_client_name,
    'situacao', new.billing_status,
    'situacao_anterior', old.billing_status,
    'contrato_situacao', new.status,
    'atrasado_desde', new.billing_overdue_since,
    'carencia_dias', greatest(v_grace, 0),
    'link_pagamento', new.stripe_open_invoice_url
  ));
  return null;
end;
$$;
create trigger contracts_billing_event after update of billing_status on public.contracts
  for each row execute function private.contracts_billing_event();

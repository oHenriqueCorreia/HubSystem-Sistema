# Sistema Negócio Local + Cobrança Stripe — especificação integrada

Status: **em implementação** · Data: 09/11/2026

| Etapa | Situação |
|---|---|
| 1 Stripe na agência | Implementada: migration `20261109090000_stripe_billing`, webhook `/api/billing/stripe/webhook`, link de pagamento e portal no contrato, baixa no financeiro e taxa como despesa. Testada no banco local e de ponta a ponta com eventos assinados |
| 2 Agência ↔ ambiente do cliente | Mudou em 09/11/2026: os clientes usam um sistema separado (**Hub Clientes**). No HubSystem ficou só o aviso `cobranca_alterada` (migration `20261109100000_billing_events`) pelos webhooks de saída |
| 3 Avaliações + reativação | Implementada: migration `20261109110000_reviews_reactivation`, Configurações → Avaliações, página pública `/avaliar/{endereço}`, variável `{link_avaliacao}`, consentimento declarado na importação |
| 4–10 | Pendentes. A etapa 5 (agente de IA) depende de decisão: em 02/11/2026 o agente de IA no Atendimento foi descartado |

Detalhes de uso e configuração: [integracoes.md](integracoes.md) (seções Stripe, Sistema do cliente, Avaliações).
Origem: vídeo "Monte 1 Vez, Venda Pra Todo Negócio Local (R$1.500/mês)" (O Almanaque de Gábriel Oliveira), material do método SPP e pedido de cobrança recorrente pela Stripe.

Este documento diz **onde cada peça entra no HubSystem que já existe**. Nada aqui cria um módulo paralelo: tudo reaproveita organizações, CRM, Atendimento, Automações, Campanhas, Contratos, Financeiro, Notificações e Anúncios, e segue as mesmas regras de [fase-0-arquitetura.md](fase-0-arquitetura.md) (regra no banco, RLS, centavos `bigint`, auditoria, permissões `módulo.recurso.ação`).

---

## 1. A ideia em uma frase

O HubSystem passa a ter **dois níveis**:

| Nível | Quem usa | O que faz ali |
|---|---|---|
| **Agência** (sua organização) | Você e sua equipe | Prospecta (Prospectador), vende (CRM/funil), converte em cliente, cria o contrato de R$ 1.500/mês, **cobra pela Stripe**, recebe no financeiro da empresa, dá suporte |
| **Ambiente do cliente** (uma organização por cliente) | O dono do negócio local e a equipe dele | Recebe leads, conversa no WhatsApp/chat, IA responde, ligação perdida vira mensagem, pede avaliações, reativa a base, vê resultados no celular |

O "snapshot" do GoHighLevel vira **um modelo de ambiente por nicho**, aplicado quando o cliente é convertido. A cobrança Stripe é ligada ao **contrato**, e o pagamento cai no **financeiro da empresa** como receita paga e conciliada. Se o cliente não paga, o **ambiente dele é suspenso** automaticamente.

```mermaid
flowchart LR
  P[Prospectador / Google Maps] --> L[Lead + negócio no funil]
  L -->|Cliente fechado| C[convert_lead: cliente + contrato R$1.500/mês]
  C --> S[Stripe: customer + assinatura]
  C --> T[Ambiente do cliente criado a partir do modelo do nicho]
  S -->|invoice.paid| F[Financeiro empresa: receita paga + taxa Stripe]
  S -->|payment_failed| R[Lembrete WhatsApp + aviso + carência]
  R -->|carência vencida| X[Ambiente do cliente suspenso]
  T --> A[Site, automações, IA, avaliações, reativação, app]
```

---

## 2. O que já existe e é reaproveitado

| Necessidade do vídeo | Já existe no HubSystem | Ajuste necessário |
|---|---|---|
| Subconta por cliente | Convite "Ambiente próprio" cria organização nova com padrões (`20261102150000_new_org_defaults.sql`) | Ligar a organização ao cliente da agência, aplicar modelo do nicho, permitir suporte da agência (seção 4) |
| Snapshot | `private.organizations_after_insert` + seeds de funis, colunas e categorias | Tabela de **modelos de ambiente** versionados (seção 5) |
| Prospecção Google Maps | Prospectador local + importador com dedupe por `place_id` | Filtros dos 5 sinais (sem site, poucas avaliações) e segmento = nicho |
| Inbox WhatsApp | Atendimento (Cloud API + WAHA), respostas rápidas, anexos, áudio | Novo canal `webchat` e `ligacao` na mesma conversa |
| Automações | `automations` (gatilho → condição → ações com atraso), `automation_runs`, `hub_events` | Novos gatilhos e ações (seção 6) |
| Formulário do site → lead | `inbound_hooks` (URL com token cria lead no funil) | Usar como destino do formulário do site |
| Reativação de base | Importador CSV/XLSX + `campaigns` / `campaign_recipients` com opt-out e horário | Registro de consentimento na importação da base do cliente |
| Cadências / follow-up | `cadence_templates`, `cadence_runs`, pausa quando o lead responde | Nenhum |
| App no celular | PWA + Web Push (`/api/push/dispatch`, `pg_cron` a cada minuto) | Tela "Resultados" e atalhos para o dono |
| Relatórios ao cliente | Relatórios por cliente às 8h30 no WhatsApp (anúncios) | Novo relatório "Resultados do sistema" |
| Google Ads (oferta Brasil) | Módulo Anúncios completo (Google e Meta, palavras-chave, ROAS real) | Nenhum; entra como item da oferta |
| Contrato mensal | `contracts` (recorrência, `due_day`) + `sync_contract_finance` gera a recorrência no financeiro | Novo `payment_method = 'stripe'` e vínculo com a assinatura (seção 3) |
| Cobrança | `payment_profiles` (Pix), `charge_messages`, `billing_reminders` | Passam a usar o link da fatura Stripe |

---

## 3. Stripe ligada ao contrato e ao financeiro

### 3.1 Princípios

1. **O contrato continua sendo a fonte da verdade comercial.** A Stripe é a forma de cobrar. Valor, início, dia de vencimento e status vêm do contrato; alterar o contrato atualiza a assinatura.
2. **O financeiro continua sendo a fonte da verdade contábil.** Cada fatura Stripe corresponde a **uma** ocorrência em `financial_transactions` (a que `sync_contract_finance` já gera). O webhook só marca como paga, nunca cria lançamento duplicado.
3. **Webhook idempotente.** Todo evento Stripe é gravado por `event.id` único antes de ser processado; reprocessar não duplica nada.
4. **Segredos só no servidor.** `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` em variáveis de ambiente da Vercel; nada em `NEXT_PUBLIC_`.
5. **Modo teste primeiro.** Chaves `sk_test_` até o fluxo inteiro passar de ponta a ponta.

### 3.2 Variáveis de ambiente (adicionar em `.env.example`)

| Variável | Uso |
|---|---|
| `STRIPE_SECRET_KEY` | API Stripe, só servidor |
| `STRIPE_WEBHOOK_SECRET` | Assinatura do webhook (`whsec_...`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Só se houver Stripe Elements; com Checkout/Portal hospedados não é necessária |

Dependência: pacote oficial `stripe` (Node), usado apenas em `src/lib/stripe/server.ts` com `import 'server-only'`.

### 3.3 Banco (migration nova `…_stripe_billing.sql`)

```sql
-- forma de pagamento nova
alter type public.payment_method add value if not exists 'stripe';

-- cliente da agência ↔ customer Stripe
alter table public.clients add column stripe_customer_id text unique;

-- contrato ↔ assinatura Stripe
alter table public.contracts
  add column stripe_subscription_id text unique,
  add column stripe_price_id        text,
  add column billing_status text not null default 'nao_se_aplica'
    check (billing_status in ('nao_se_aplica','aguardando_pagamento','em_dia','atrasado','suspenso','cancelado'));

-- fatura Stripe ↔ ocorrência do financeiro
alter table public.financial_transactions
  add column stripe_invoice_id text unique,
  add column stripe_fee_cents  bigint check (stripe_fee_cents >= 0);

-- produto/preço por serviço (ex.: "Sistema Negócio Local" R$ 1.500/mês)
alter table public.services add column stripe_product_id text, add column stripe_price_id text;

-- log idempotente de eventos (sem acesso pela API; só service role)
create table private.stripe_events (
  id            text primary key,            -- evt_...
  type          text not null,
  organization_id uuid references public.organizations(id) on delete cascade,
  payload       jsonb not null,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz,
  error         text
);
```
Colunas novas em `clients`/`contracts` precisam do `grant select (coluna)` exigido pela regra de campos sensíveis (`contracts.values`, `clients.billing`). `stripe_customer_id` entra no grupo `clients.billing`.

Permissões novas no catálogo: `finance.company.billing` (criar/cancelar assinatura, gerar link de pagamento, abrir portal) e `admin.integrations.stripe` (configurar).

### 3.4 Fluxo de ponta a ponta

**A. Ativar cobrança de um contrato** (Contratos → detalhe → "Cobrar pela Stripe", ou automaticamente quando `payment_method = 'stripe'` na conversão)
1. Server Action valida permissão `finance.company.billing`.
2. Se o cliente não tem `stripe_customer_id`: cria **Customer** com `legal_name`, `billing_email`, `billing_phone_e164`, CPF/CNPJ como `tax_id` (`br_cpf` / `br_cnpj`) e `metadata.hub_client_id`.
3. Cria **Checkout Session** em modo `subscription` com o `stripe_price_id` do serviço (ou `price_data` com `amount_cents` do contrato quando o valor for negociado), `billing_cycle_anchor` no `due_day` do contrato, `metadata.hub_contract_id` e `metadata.hub_org_id`.
4. Salva o link e permite **enviar pelo WhatsApp** (reusa `charge_messages`) ou copiar.
5. `contracts.billing_status = 'aguardando_pagamento'`.

**B. Webhook `/api/billing/stripe/webhook`** (Route Handler, `runtime = 'nodejs'`, lê o corpo cru e valida a assinatura)

| Evento Stripe | Efeito no HubSystem |
|---|---|
| `checkout.session.completed` | Grava `stripe_subscription_id` no contrato; `billing_status = 'em_dia'` |
| `invoice.paid` | Localiza a ocorrência prevista do contrato com competência do período da fatura (ou cria se não houver) → `status = 'pago'`, `paid_at`, `paid_amount_cents`, `stripe_invoice_id`, `reconciled_at` + lançamento de **despesa "Taxas Stripe"** com `stripe_fee_cents` (lido do `balance_transaction`). Contrato `em_dia`; se o ambiente do cliente estava suspenso, reativa |
| `invoice.payment_failed` | Contrato `atrasado`; notificação para quem tem `finance.company.read`; dispara `billing_reminders` com o `hosted_invoice_url` da fatura pelo WhatsApp (mesmas regras de horário e opt-out) |
| `customer.subscription.updated` | Reflete pausa/retomada/troca de preço no contrato (sem loop: só atualiza se diferente) |
| `customer.subscription.deleted` | Contrato `cancelado` → `sync_contract_finance` encerra a recorrência e cancela cobranças futuras; ambiente do cliente entra em carência |
| `charge.refunded` | Lança estorno como despesa vinculada ao contrato; auditoria |

Todo evento: `insert into private.stripe_events … on conflict do nothing`; se já processado, responde 200 e sai. O processamento usa RPCs `security definer` com `hub.trusted_op`, igual ao padrão de `sync_contract_finance`.

**C. Mudanças feitas no HubSystem que vão para a Stripe**

| Ação no contrato | Chamada Stripe |
|---|---|
| Alterar valor | `subscriptions.update` com novo preço, `proration_behavior: 'none'` (vale a partir da próxima fatura) |
| Pausar | `pause_collection: { behavior: 'void' }` |
| Retomar | `pause_collection: null` |
| Cancelar / encerrar | `subscriptions.cancel` (ou `cancel_at` = `end_date`) |

**D. Portal do cliente** — botão "Gerenciar pagamento" gera sessão do **Stripe Customer Portal** (trocar cartão, ver faturas). Esse botão aparece **dentro do ambiente do cliente** (Configurações → Assinatura), não só na agência.

### 3.5 Inadimplência e suspensão do ambiente

| Dia após vencimento | Ação |
|---|---|
| 0 | `invoice.payment_failed` → lembrete WhatsApp com link + aviso no Início da agência |
| 3 | Segundo lembrete (cadência de cobrança) |
| 7 (configurável em `organizations.settings.billing_grace_days`) | Ambiente do cliente `suspenso`: login mostra a tela "Assinatura pendente" com o link de pagamento; automações e campanhas daquele ambiente param; **dados preservados**; webhooks de entrada (WhatsApp, formulários) continuam gravando para o cliente não perder leads |
| Pagou | `invoice.paid` reativa na hora |

O retry automático de cartão da Stripe ("Smart Retries") fica ligado; a régua acima roda em paralelo.

### 3.6 Formas de pagamento

- **Cartão** é a forma recomendada para a mensalidade: cobra sozinho todo mês.
- **Boleto** na Stripe exige `collection_method: 'send_invoice'` (a fatura é enviada e o cliente paga). Pix tem disponibilidade e regras de recorrência próprias na Stripe Brasil — **conferir no painel da sua conta antes de oferecer**.
- O Pix manual atual (`payment_profiles`) continua existindo para quem não quer Stripe; nesse caso a baixa segue manual/conciliação por extrato.

### 3.7 Dashboards financeiros (acréscimos)

MRR (soma dos contratos `em_dia` + `atrasado` recorrentes), nº de clientes ativos, churn do mês, inadimplência (valor e quantidade), receita líquida de taxas, LTV médio. Tudo calculado a partir de `contracts` e `financial_transactions` — a Stripe não é consultada para relatório.

---

## 4. Agência ↔ ambiente do cliente

### 4.1 Banco

```sql
alter table public.organizations
  add column kind text not null default 'agencia' check (kind in ('agencia','cliente')),
  add column parent_organization_id uuid references public.organizations(id) on delete restrict,
  add column agency_client_id uuid unique references public.clients(id) on delete set null,
  add column status text not null default 'ativa' check (status in ('ativa','suspensa','encerrada')),
  add column template_id uuid,               -- modelo aplicado (seção 5)
  add column template_version int;
```
- `agency_client_id` liga o ambiente ao **cliente da agência** (e, por ele, ao contrato e à assinatura).
- `status` é alterado **só** por RPC chamada pelo webhook Stripe ou por admin da agência (auditado).

### 4.2 Acesso de suporte

A agência **não** enxerga os dados do cliente por padrão (isolamento atual mantido). Para suporte, a RPC `agency_enter_client_workspace(org_id)` — mesmo padrão de `admin_read_personal_finance` — confere que quem pede é admin da organização-mãe, registra auditoria visível ao cliente e devolve acesso temporário. Isso também é um argumento de venda (LGPD, transparência).

### 4.3 Criação do ambiente

Ao converter o lead (fluxo `convert_lead` existente) com serviço "Sistema Negócio Local":
1. Cria cliente + contrato (já existe).
2. Pergunta: modelo do nicho, e-mail do dono, cor/logo (pré-preenchidos com dados do lead: nome, telefone, endereço, `place_id`, nota, nº de avaliações — já vêm do Google Maps).
3. Cria a organização `kind = 'cliente'`, aplica o modelo e envia convite "Ambiente próprio" ao dono.
4. Abre checklist de implantação como **tarefas** no HubSystem da agência (padrão "tarefa é a unidade de coisa a fazer"): conectar WhatsApp, configurar número de ligação, revisar site, importar base, disparar reativação, enviar link de pagamento.

---

## 5. Modelos de ambiente por nicho (o "snapshot")

```sql
create table public.workspace_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade, -- dono = agência
  niche text not null,               -- 'ar_condicionado', 'energia_solar', ...
  name text not null,
  version int not null default 1,
  content jsonb not null,            -- funis/etapas, automations, message_templates, campanhas-modelo,
                                     -- agente de IA (prompt + base), site (seções + textos), formulário de avaliação
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, niche, version)
);
```
- `apply_workspace_template(org, template)` copia o conteúdo trocando variáveis `{empresa}`, `{telefone}`, `{cidade}`, `{link_avaliacao}`.
- Nova versão do modelo **não** sobrescreve ambientes existentes; a tela mostra "Atualização disponível" e aplica só o que o cliente não alterou (fase 3).

### Nichos iniciais (método SPP)

| Nicho | Ênfase do modelo |
|---|---|
| Energia solar | Ligação perdida + IA qualificadora (conta de luz, tipo de imóvel, cidade) + follow-up de orçamento |
| Segurança eletrônica | Ligação perdida + resposta imediata |
| Dedetizadoras | Ligação perdida + lembrete de reaplicação/garantia |
| Ar-condicionado / climatização | Ligação perdida + reativação para limpeza/manutenção periódica |
| Portões, esquadrias, vidraçarias, serralherias | Ligação perdida + follow-up de orçamento (já há leads importados desses nichos em `csv leads/`) |
| Piscinas | Follow-up + agendamento + manutenção recorrente |
| Clínicas de estética e depilação | Agendamento, confirmação, reativação de pacientes |
| Pet shops com banho e tosa | Agenda + confirmação + reativação de quem sumiu (oferta de entrada) |

Os 5 sinais (pequena/familiar, ticket alto, pouco digital, depende de ligação, depende do Google) viram **filtros e pontuação no Prospectador** (`compute_lead_score` já existe: somar pontos para "sem site" e "menos de N avaliações").

---

## 6. Automações: o que muda no motor existente

Tabela `automations` hoje: gatilhos `mensagem_recebida, conversa_nova, conversa_encerrada, conversa_esfriou, etapa_alterada, lead_criado`; ações `enviar_texto, criar_tarefa, atribuir, etiquetar, notificar, nota`.

**Gatilhos novos:** `ligacao_perdida`, `formulario_enviado`, `chat_iniciado`, `servico_concluido` (negócio movido para etapa `won` ou etapa marcada como "concluído"), `avaliacao_recebida`, `sem_contato_ha_dias` (recorrência: manutenção, reaplicação).

**Ações novas:** `ativar_ia` / `pausar_ia`, `enviar_modelo` (template aprovado da Cloud API), `pedir_avaliacao`, `pedir_indicacao`, `aguardar_resposta` (condição com tempo limite, para "espera 2 min, se não respondeu manda o segundo").

Como ficam as automações do vídeo:

| Automação | Configuração no HubSystem |
|---|---|
| A1 Ligação perdida | `ligacao_perdida` → atraso 1 min → `enviar_texto` → `aguardar_resposta` 2 min → `enviar_texto` → `ativar_ia` |
| A2 Chat do site | `chat_iniciado` → `ativar_ia` + `notificar` dono |
| A3 Formulário | `formulario_enviado` (via `inbound_hooks`) → `enviar_texto` WhatsApp → `ativar_ia` |
| A4 Reativação | Campanha sobre a lista importada com o modelo "pedido de avaliação/indicação" |
| A5 Avaliação pós-serviço | `servico_concluido` → atraso 2 h → `pedir_avaliacao` |
| A6 Indicação | `avaliacao_recebida` com nota ≥ 4 → `pedir_indicacao` |
| Recorrência | `sem_contato_ha_dias` (ex.: 180 dias após limpeza de ar) → `enviar_modelo` |

### Peças novas que alimentam esses gatilhos

**Telefonia (ligação perdida).** Provedor VoIP com webhook de status (Twilio, Zenvia ou PABX em nuvem). O número do provedor encaminha para o celular do dono; status `busy/no-answer/canceled/voicemail` grava `call_logs` e emite `hub_events.kind = 'ligacao_perdida'`. Só funciona para chamadas que passam por esse número — ligações pelo próprio app do WhatsApp não geram o evento. Custo por número e por minuto entra no controle de margem do cliente.

**Agente de IA.** `ai_agents` por organização (prompt, objetivo, base de conhecimento: serviços, faixas de preço, área atendida, horários, perguntas de qualificação). Responde em conversas do Atendimento com flag `ai_active`; passa para humano quando pedido ou quando não sabe; nunca envia fora das regras de 24 h da Cloud API. Chave da API do modelo só no servidor; consumo de tokens registrado por organização.

**Chat do site.** Widget JS (`/widget/{org}.js`) que abre conversa com canal `webchat` dentro do mesmo Atendimento; pede nome e WhatsApp antes; a conversa pode continuar no WhatsApp.

**Avaliações.** Página pública `/avaliar/{slug}` por ambiente, com o link do Google montado pelo `place_id` (`https://search.google.com/local/writereview?placeid=…`). Tabelas `review_requests` (quem, quando, canal, clicou) e `review_feedback` (nota e texto internos).
> ⚠️ O vídeo manda só notas 4–5 para o Google e as baixas para um formulário interno. Isso é **"review gating"**, proibido pela política do Google, e pode derrubar avaliações do seu cliente. No HubSystem: **todos** veem o botão do Google; quem dá nota ≤ 3 vê também "Fale direto com o dono", que gera `review_feedback` + notificação. O dono resolve antes e você não coloca o perfil do cliente em risco.

**Site.** Fase posterior (seção 8). No início, sites feitos fora (o serviço "Site institucional" que a agência já vende) apontando o formulário para o `inbound_hook` e com o widget embutido.

---

## 7. O que o dono vê no celular (PWA do ambiente do cliente)

Navegação enxuta para o papel **Dono do negócio** (novo papel-modelo, baseado em "Atendente" + leitura de resultados):
- **Conversas** (Atendimento já existente, com selo IA/humano e "Assumir conversa")
- **Leads** (funil simples: Novo → Em atendimento → Orçamento → Fechado → Concluído)
- **Resultados**: leads do mês, ligações recuperadas, avaliações novas (antes × depois), estimativa de valor salvo (`ligações recuperadas × ticket médio do nicho`)
- **Assinatura**: status e botão "Gerenciar pagamento" (Stripe Portal)
- Push para: lead novo, mensagem, ligação perdida, avaliação, feedback negativo.

Relatório semanal "Resultados do sistema" no WhatsApp do dono, reaproveitando o agendador de relatórios de Anúncios. É ele que segura o 2º mês.

---

## 8. Ordem de implementação

Cada etapa termina como as fases da Fase 0: migration + pgTAP + lint/typecheck/test/build.

| # | Etapa | Depende de | Por quê nesta ordem |
|---|---|---|---|
| 1 | **Stripe na agência**: variáveis, `lib/stripe`, migration de cobrança, link de pagamento do contrato, webhook idempotente, baixa automática no financeiro, taxa Stripe, régua de inadimplência | — | Você já vende; passa a receber automático e conciliado |
| 2 | **Agência ↔ ambiente do cliente**: colunas em `organizations`, criação pelo `convert_lead`, papel Dono, suspensão por status, acesso de suporte auditado | 1 (suspensão) | Base para entregar o sistema |
| 3 | **Avaliações + reativação**: página `/avaliar`, `review_*`, consentimento na importação, campanha-modelo | 2 | É o que mostra resultado na 1ª semana |
| 4 | **Motor de automações**: gatilhos/ações novos, `aguardar_resposta` | 2 | Desbloqueia 5–7 |
| 5 | **Agente de IA** no Atendimento | 4 | |
| 6 | **Chat do site** (`webchat`) + formulário via `inbound_hooks` | 4, 5 | |
| 7 | **Telefonia / ligação perdida** | 4 | Precisa contratar provedor |
| 8 | **Modelos por nicho** + wizard de implantação | 2–7 | Só faz sentido com as peças prontas |
| 9 | **Resultados + relatório semanal** + dashboards de MRR/churn | 1–8 | |
| 10 | Site por modelo (builder) e atualização de modelos em ambientes existentes | 8 | Maior esforço, menor urgência |

---

## 9. Riscos e regras

| Risco | Tratamento |
|---|---|
| Webhook Stripe duplicado ou fora de ordem | `private.stripe_events` por `event.id`; decisões pelo estado atual da assinatura, não pela ordem de chegada |
| Contrato e Stripe divergirem | Mudança só por Server Action que chama a Stripe primeiro e grava depois; webhook reconcilia; cron diário compara `status` das assinaturas ativas |
| Pix/boleto recorrente na Stripe Brasil | Confirmar disponibilidade na conta; cartão como padrão |
| Taxas | Despesa "Taxas Stripe" separada da receita bruta, para o MRR não ficar inflado nem o caixa subestimado |
| WhatsApp em massa | Reativação pela Cloud API com modelos aprovados; WAHA/QR Code não recomendado para campanhas (risco de bloqueio, já documentado em [integracoes.md](integracoes.md)) |
| LGPD | A base de clientes antigos é do seu cliente: termo de operador de dados no contrato e consentimento registrado na importação; opt-out já aplicado |
| Review gating | Seção 6 |
| Custos variáveis por ambiente (mensagens, minutos, tokens de IA) | Registrar consumo por organização; alerta quando passar de X% da mensalidade |

---

## 10. Critérios de pronto

- [ ] Contrato com forma de pagamento Stripe gera link; pagamento de teste marca a ocorrência como paga e conciliada, com a taxa lançada, sem duplicar
- [ ] Reenviar o mesmo evento do webhook não altera nada
- [ ] Falha de pagamento manda lembrete e, após a carência, suspende o ambiente; pagar reativa na hora
- [ ] Cancelar o contrato cancela a assinatura e encerra a recorrência
- [ ] Converter um lead "Sistema Negócio Local" cria cliente, contrato, assinatura e ambiente com o modelo do nicho, e as tarefas de implantação
- [ ] A agência só entra no ambiente do cliente pela RPC auditada
- [ ] Pedido de avaliação leva ao Google para todos; nota baixa notifica o dono
- [ ] Ligação perdida gera WhatsApp em ~1 min e a IA assume
- [ ] O dono vê conversas, leads, resultados e assinatura no celular, com push
- [ ] pgTAP cobre: ambiente de cliente isolado da agência e de outros clientes; `stripe_events` sem acesso pela API; colunas de cobrança só para quem tem permissão

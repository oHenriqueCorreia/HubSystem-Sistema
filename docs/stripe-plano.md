# Stripe no HubSystem — plano e revisão

Negócio: prestação de serviços online (gestão de tráfego pago, desenvolvimento de sites, Hub Clientes por R$ 1.500/mês). Produtos Stripe: **Payments** e **Invoicing**. A cobrança fica no **HubSystem**. O Hub Clientes só recebe o aviso `cobranca_alterada` para liberar ou pausar o acesso de cada empresa.

## 1. Como cada serviço é cobrado

| Serviço | Tipo | Na Stripe | Situação |
|---|---|---|---|
| Hub Clientes, gestão de tráfego, manutenção (mensal, trimestral, semestral ou anual) | Recorrente | Assinatura criada pelo **Checkout** (`mode: subscription`). O cliente cadastra o cartão uma vez | **Pronto** (contrato → "Gerar link de pagamento") |
| Desenvolvimento de site, implantação, serviço avulso | Único (à vista ou parcelado no financeiro) | **Fatura** (Invoicing, `collection_method: send_invoice`) com link para cartão ou boleto | **A fazer** (seção 4) |
| Troca de cartão e 2ª via | — | **Customer Portal** | **Pronto** (contrato → "Copiar link para o cliente trocar o cartão") |

## 2. Revisão do que já está implementado

Está de acordo com as práticas recomendadas:
- **Webhook:** confere a assinatura sobre o corpo bruto e grava cada evento por `event.id`, então reentrega não duplica nada. Em erro, responde 500 e a Stripe reenvia.
- **Repetição de clique:** a criação do customer usa `idempotencyKey`, então dois cliques não criam dois customers.
- **Customer:** é criado com CPF/CNPJ (`br_cpf`/`br_cnpj`), idioma `pt-BR` e `metadata` ligando ao cliente do HubSystem.
- **Primeira cobrança no vencimento:** `billing_cycle_anchor` no dia de vencimento do contrato, sem cobrança proporcional.
- **Financeiro:** a fatura paga marca a cobrança prevista do contrato, sem criar outra. A taxa da Stripe vira despesa separada.
- **Segredos:** chaves só no servidor; os campos `stripe_*` só são gravados pelo servidor.

Melhorias recomendadas, em ordem:
1. **Catálogo de produtos:** cadastrar na Stripe os produtos fixos, como "Hub Clientes Mensal R$ 1.500", e usar o `price` deles quando o valor do contrato for o de tabela. Hoje cada contrato cria um preço próprio (`price_data`). Funciona, mas os relatórios da Stripe ficam espalhados. Valores negociados continuam com `price_data`.
2. **Faturas avulsas (Invoicing):** seção 4.
3. **Chave restrita:** em produção, usar uma chave restrita (`rk_live_…`) só com o que o sistema usa, em vez da chave secreta completa. As permissões são escrita em Customers, Checkout Sessions, Subscriptions, Invoices, Billing Portal e Prices, e leitura em Charges, Balance Transactions, Payment Intents e Invoice Payments.
4. **Métodos de pagamento no Brasil:** ativar cartão e boleto em Configurações → Métodos de pagamento. Boleto só funciona com fatura enviada (`send_invoice`), não com cobrança automática. Confira na sua conta se o Pix está disponível e em quais fluxos.
5. **Eventos extras do webhook:** `invoice.payment_action_required` (cartão que pede autenticação), para avisar o cliente com o link da fatura.

## 3. Configurar (modo de teste primeiro)

A Stripe CLI já está instalada nesta máquina (`stripe version`).

1. Crie a conta em dashboard.stripe.com e entre no **modo de teste**.
2. No terminal, rode `stripe login`. O navegador abre para você autorizar.
3. Em **Desenvolvedores → Chaves de API**, copie a chave secreta de teste (`sk_test_…`). **Você mesmo** cola em `STRIPE_SECRET_KEY` no `.env.local` do HubSystem. Não mande a chave pelo chat.
4. Para testar o webhook localmente, rode:
   ```bash
   stripe listen --forward-to localhost:3000/api/billing/stripe/webhook
   ```
   O comando mostra um `whsec_…`. Coloque esse valor em `STRIPE_WEBHOOK_SECRET` no `.env.local`.
5. Rode `npm run dev`. Abra um contrato ativo e mensal, clique em **Gerar link de pagamento** e pague com o cartão `4242 4242 4242 4242`, qualquer data futura e qualquer CVC.
6. Confira o resultado: o contrato fica "Em dia" e a cobrança do mês aparece paga e conciliada no financeiro.
7. Simule uma falha com `stripe trigger invoice.payment_failed` ou com o cartão `4000 0000 0000 0341`, e confira o aviso de "Pagamento atrasado".
8. Para a produção: na Vercel, cadastre a chave de produção e o segredo de um webhook criado no painel (Desenvolvedores → Webhooks) para `https://SEU-DOMINIO/api/billing/stripe/webhook`, com os eventos listados em [integracoes.md](integracoes.md).

## 4. A fazer: faturas avulsas (Invoicing)

Para sites e serviços avulsos:
1. No financeiro, uma cobrança prevista ganha o botão **Cobrar pela Stripe**.
2. O botão cria uma fatura (`collection_method: send_invoice`, vencimento = vencimento da cobrança, `metadata.hub_txn_id`) com o valor e a descrição da cobrança.
3. O link da fatura é copiado para enviar ao cliente. A Stripe também manda por e-mail, se você ativar.
4. No webhook, `invoice.paid` com `metadata.hub_txn_id` marca **aquela** cobrança como paga e conciliada e lança a taxa.
5. Parcelado no financeiro = uma fatura por parcela, cada uma no seu vencimento.

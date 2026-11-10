# Configuração, integrações e implantação

Guia para o responsável técnico do Hub System. Cada integração funciona de forma independente: o sistema mostra "não configurado" e continua funcionando enquanto as variáveis de uma integração estiverem vazias.

## 1. Banco de dados (aplicar as migrations)

Todas as mudanças de estrutura ficam em `supabase/migrations/` e nunca são editadas depois de aplicadas.

**Automático no deploy:** em produção, a Vercel roda `scripts/vercel-build.mjs`, que aplica as migrations pendentes antes do build. Se uma falhar, o deploy para e a versão atual continua no ar; pré-visualizações não alteram o banco. Exige `SUPABASE_DB_URL` no ambiente Production da Vercel, com a URL do **Session pooler** e os caracteres especiais da senha codificados (`$` vira `%24`, `#` vira `%23`).

Para aplicar à mão, escolha **uma** das formas:

| Forma | Quando usar |
|---|---|
| `npm run db:migrate` | `SUPABASE_DB_URL` preenchida com a URL do **Session pooler** (com a senha do banco) |
| MCP do Supabase | Pelo Claude Code, aprovando cada `apply_migration` |

Depois de aplicar, rode os testes do banco (sempre com ROLLBACK, não alteram dados): `npm run db:test`.

**Reversão.** As migrations são aditivas. Para desfazer uma mudança, crie uma migration nova com o inverso (por exemplo, `drop policy …`). Não apague linhas de `supabase_migrations.schema_migrations` à mão.

## 2. Login com Google e "manter conectado"

Contas novas só nascem de um convite pendente e válido para o e-mail (gatilho `handle_new_user`). Quem foi convidado pode entrar com a conta Google do mesmo e-mail; quem não foi recebe "Esta conta Google não tem convite".

1. Google Cloud → APIs e serviços → Credenciais → o cliente OAuth já usado (`GOOGLE_CLIENT_ID`) → URIs de redirecionamento autorizados: adicione `https://<ref-do-projeto>.supabase.co/auth/v1/callback`.
2. Supabase → Authentication → Sign In / Providers → **Google**: ative, cole o Client ID e o Client Secret e salve.
3. Supabase → Authentication → URL Configuration → Redirect URLs: adicione `https://SEU-DOMINIO/auth/confirm` (e `http://localhost:3000/auth/confirm` para testes).
4. Supabase → Authentication → Sign In / Providers → desative **Allow new users to sign up** (os convites continuam funcionando; é uma segunda trava além do gatilho).

O botão "Entrar com Google" só aparece no login quando o provedor está ativo no Supabase (consulta a cada 5 minutos).

**Manter conectado:** marcado (padrão), a sessão dura até a pessoa sair. Desmarcado, o cookie `hub_sessao` some ao fechar o navegador e o proxy encerra a sessão. O e-mail usado fica lembrado no aparelho.

## 3. E-mail de convite personalizado

O envio exige SMTP próprio no Supabase (Authentication → Emails → SMTP Settings): sem ele, o modelo não pode ser editado e o serviço padrão só envia poucos e-mails por hora. Com Gmail: servidor `smtp.gmail.com`, porta `465`, usuário igual ao e-mail completo e, como senha, uma senha de app de 16 letras.

1. Supabase → Authentication → Email Templates → **Invite user**.
2. Assunto: `{{ .Data.inviter_name }} convidou você para o Hub System`.
3. Corpo: cole o conteúdo de `supabase/templates/convite.html`.
4. Authentication → URL Configuration: confira o **Site URL** (o logo do e-mail é carregado de `{{ .SiteURL }}/brand/logo-dark.png`).

O link do e-mail é do próprio Hub System (`/convite/<token>`): token de uso único, válido por 7 dias, guardado só como hash. O Supabase só envia HTML; o template já traz o endereço do link escrito por extenso para clientes de e-mail que bloqueiam botões.

## 4. Google Agenda

1. Google Cloud → APIs: ative **Google Calendar API**.
2. Google Auth platform → Data Access: escopos `calendar.events`, `calendar.freebusy` e `calendar.calendarlist.readonly` (além de `openid` e `email`).
3. Clients → Web application → URIs de redirecionamento:
   - `https://SEU-DOMINIO/api/google/oauth/callback`
   - `http://localhost:3000/api/google/oauth/callback`
4. Preencha `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `SUPABASE_SECRET_KEY`.
5. Cada usuário conecta a própria conta em **Configurações → Integrações**. Quem conectou antes desta versão vê o aviso “Reconectar com as novas permissões” (necessário para horários livres).

**Sincronização:** eventos e tarefas com prazo vão para o Google logo após serem salvos. O Google avisa o sistema a cada alteração por **notificações push** (`/api/google/webhook`, exige HTTPS público); o cron diário renova os canais e faz uma sincronização de segurança. Convidados por e-mail recebem convite e atualizações pelo próprio Google (`sendUpdates=all`).

## 5. Meta Ads e WhatsApp (mesmo app da Meta)

Em developers.facebook.com, crie um app do tipo **Empresa** e preencha `META_APP_ID` e `META_APP_SECRET`.

Em **Configurações do app → Básico**, use as páginas públicas do sistema (o texto e o contato ficam em `src/features/legal/config.ts`):
- URL da Política de Privacidade: `https://SEU-DOMINIO/privacidade`
- URL dos Termos de Serviço: `https://SEU-DOMINIO/termos`
- Exclusão de dados do usuário → URL de instruções: `https://SEU-DOMINIO/exclusao-de-dados`
- Ícone do app (1024 × 1024): `public/brand/app-icon-1024.png`

### Meta Ads
1. Adicione o produto **Marketing API** e o **Facebook Login para Empresas**.
2. URI de redirecionamento OAuth válida: `https://SEU-DOMINIO/api/ads/meta/callback`.
3. Permissões solicitadas: `ads_read` e `business_management` (somente leitura). Para uso por contas de terceiros, essas permissões passam pela **análise do app** da Meta.
   - Em **Login do Facebook para Empresas → Configurações**, crie uma configuração do tipo **Token de acesso do usuário** com essas duas permissões e o ativo **Contas de anúncios**, e preencha `META_LOGIN_CONFIG_ID` com o ID dela. Sem essa variável o sistema envia as permissões pelo parâmetro `scope`.
4. Em **Trabalho → Anúncios → Contas e alertas**, clique em Conectar, escolha as contas que entram nos relatórios e crie alertas de saldo/gasto.

O token da Meta dura cerca de 60 dias; antes de expirar, o sistema avisa na central de notificações para reconectar.

### Área de Anúncios (Meta e Google)
- **Visão geral:** investimento, impressões, cliques, conversões, valor das conversões, CTR, CPC, CPM, custo por conversão e ROAS, comparados ao período anterior; gráfico por dia/semana/mês e comparativo Meta × Google.
- **Campanhas:** tabela com métricas e exportação CSV. Clicar numa campanha abre o detalhe com gráfico diário, conjuntos/grupos e os anúncios de cada um.
- **Conjuntos e grupos:** conjuntos de anúncios (Meta) e grupos de anúncios (Google), com a soma dos seus anúncios.
- **Anúncios:** cada anúncio com o criativo e suas métricas. A Meta fornece a miniatura; o Google Ads não fornece miniatura pela API, então mostramos títulos, descrições e o link de destino.
- **ROAS** depende de valor de conversão configurado na plataforma (valor no pixel/API de Conversões da Meta ou valor nas ações de conversão do Google). Sem isso, aparece “—”.
- Na primeira sincronização de cada conta são trazidos 90 dias; depois, os últimos 7 (as plataformas ajustam dias recentes).

### Clientes e UTMs
- **Clientes:** agrupe as contas de anúncio de cada cliente (Anúncios → Clientes → Novo cliente, ou o seletor "Cliente" em cada conta). Cada cliente tem cartão com investimento, conversões, cliques, CTR, CPC e campanhas ativas, e um painel completo (filtro `cliente` em todas as abas).
- **Ativar uma conta** em "Nos relatórios" sincroniza na hora: campanhas, conjuntos, anúncios e 90 dias de métricas.
- **UTMs:** gerador com modelos da Meta (`{{campaign.name}}`, `{{ad.name}}`…) e do Google (`{campaignid}`, `{creative}`…), campanha sincronizada como `utm_campaign`, cópia do link completo ou só dos parâmetros (para "Parâmetros de URL" na Meta e "Sufixo do URL final" no Google) e links salvos por cliente.

### Do anúncio à venda (Clique para WhatsApp)
Quando alguém clica num anúncio "Clique para WhatsApp" da Meta e chama um número conectado em **Atendimento**, a Meta envia na mensagem o anúncio de origem (`referral`). O sistema:
1. grava a origem (`ad_referrals`) e mostra na conversa “Veio de um anúncio: …”, com link para a campanha;
2. ao criar o lead pela conversa, preenche a origem como “Anúncio Meta (WhatsApp)”;
3. em **Anúncios**, mostra conversas, leads, vendas (negócios ganhos no funil depois do contato), valor vendido, custo por conversa, custo por venda e **ROAS real** (valor vendido ÷ investimento), por campanha, conjunto e anúncio. O CSV de campanhas traz as mesmas colunas.

Atribuição pelo primeiro contato: a conversa pertence ao primeiro anúncio que a trouxe. Requisitos: o número conectado no Atendimento e a conta de anúncio sincronizada (para ligar o ID do anúncio à campanha). A Cloud API recebe a origem diretamente da Meta; no QR Code, o dado depende do evento enviado pelo WAHA. O valor de cada venda é o valor do negócio no funil.

### WhatsApp (Cloud API oficial)
1. Adicione o produto **WhatsApp** ao app e vincule a conta do WhatsApp Business (WABA) e o número.
2. Gerenciador de Negócios → Usuários do sistema: crie um usuário do sistema, dê acesso ao app e à WABA e gere um **token permanente** com `whatsapp_business_messaging` e `whatsapp_business_management`.
3. WhatsApp → Configuração → Webhook:
   - URL de retorno: `https://SEU-DOMINIO/api/whatsapp/webhook`
   - Token de verificação: o mesmo valor de `WHATSAPP_VERIFY_TOKEN`
   - Assine o campo **messages**.
4. No Hub System, **Comercial → Atendimento → Números conectados → Conectar número**: informe o ID do número, o ID da WABA e o token. O sistema valida na Meta antes de salvar e guarda o token cifrado.
5. Clique em **Sincronizar modelos** para trazer os modelos aprovados.

### WhatsApp por QR Code (servidor WAHA)

1. Instale o [WAHA](https://waha.devlike.pro/docs/overview/quick-start/) em um servidor seu, com HTTPS público e chave de API. Configure persistência da sessão no servidor para não perder a conexão quando o processo reiniciar.
2. Configure `WAHA_URL` e `WAHA_API_KEY` nas variáveis de Production da Vercel e faça um novo deploy. No Hub System, abra **Comercial → Atendimento → Números conectados → Conectar por QR Code** e escaneie o código com o WhatsApp do aparelho. O Hub configura o webhook assinado automaticamente. Sem essas variáveis, o gestor pode informar o endereço e a chave diretamente na tela.
3. Se a conexão cair, use **Reconectar** na mesma sessão. As conversas anteriores permanecem no atendimento. Para parar de usar o número, escolha **Desconectar**.

O QR Code usa a conexão não oficial do WAHA. A Meta pode limitar ou bloquear o número; use com cuidado, especialmente em campanhas. A API oficial acima segue disponível em paralelo. No QR Code, o envio livre depende de a sessão estar conectada; a janela de 24 horas e os modelos aprovados são regras da Cloud API.

**Atendimento ampliado:** as abas Radar, Indicadores, Automações, Campanhas e Ajustes usam as migrations `20261103110000` e `20261103120000`. Respostas rápidas, anexos e áudio ficam na conversa. Campanhas e cobrança automática exigem autorização de WhatsApp registrada no lead, respeitam o pedido de saída e só enviam de segunda a sábado, das 8h às 20h. Cobrança e retorno de conversões para a Meta começam desligados. O banco chama `/api/inbox/jobs` quando há trabalho pendente; ele usa o mesmo relógio de um minuto das notificações.

**Regras de envio aplicadas pelo sistema:**
- Na Cloud API, mensagem livre só até 24 horas após a última mensagem do cliente; depois, só modelos aprovados.
- Quem pede para parar (“parar”, “sair”, “não quero mais receber mensagens”…) tem os envios bloqueados.
- Quando o lead responde, a cadência ativa é pausada.
- Toda mensagem é única por `wamid`; envios do sistema têm `client_ref` único (cliques ou reprocessamentos repetidos não duplicam).

## 6. Google Ads

1. Google Cloud: ative a **Google Ads API** no mesmo projeto do OAuth e adicione o escopo `https://www.googleapis.com/auth/adwords`. Não há mais token de desenvolvedor: o acesso vem desse projeto.
2. Na página de visão geral da Google Ads API, peça o nível de acesso. O de teste só alcança contas de teste; para contas reais é preciso o **Explorer** (até 2.880 operações por dia) ou o **Básico** (até 15.000, exige a verificação da marca).
3. URI de redirecionamento: `https://SEU-DOMINIO/api/ads/google/callback`.
4. Se as contas são acessadas por um MCC, informe `GOOGLE_ADS_LOGIN_CUSTOMER_ID`.

O Google Ads não informa saldo nem limite de faturamento pela API de relatórios; a tela mostra “Indisponível pela API” em vez de inventar valores.

## 7. Clima e passagem do dia

- **Clima:** Open-Meteo (gratuita, sem chave). Cache de 30 minutos. Padrão: Araranguá/SC; cada usuário pode trocar a cidade ou usar a localização (pede permissão do navegador).
- **Passagem bíblica e mensagem:** trocam a cada 2 horas no horário de Brasília (00h, 02h, 04h…), sem repetir até percorrer a lista, inclusive com a tela aberta. Os textos da Bíblia Portuguesa Mundial (domínio público, eBible.org) ficam em `src/features/home/content.ts`, sem depender de serviço externo.

## Notificações

O banco gera os lembretes a cada minuto (`pg_cron` → `private.notifications_tick`), sem depender do plano da Vercel: tarefas, agenda, contas, retornos de leads, fim de contrato e convites parados, além dos avisos na hora (tarefa ou lead atribuído, mensagem recebida, convite aceito). Havendo notificação nova para um aparelho inscrito, ele chama `/api/push/dispatch`, que envia por Web Push. As chaves VAPID são criadas no primeiro uso e ficam no banco (a privada, cifrada com `TOKEN_ENCRYPTION_KEY`); não há variável para configurar. Se o domínio mudar, atualize `site_url` em `private.app_settings`.

Cada pessoa ativa em **Configurações → Notificações**, em cada aparelho. No Android, o Chrome basta. No iPhone (iOS 16.4 ou mais novo), é preciso antes **Adicionar à Tela de Início** pelo Safari e abrir por esse ícone.

## 8. Tarefas agendadas (Vercel Cron)

| Rota | Horário (UTC) | O que faz |
|---|---|---|
| `/api/cron/google-sync` | 09:00 | Sincroniza agendas e renova canais push |
| `/api/cron/ads-sync` | 10:00 | Atualiza contas, campanhas, métricas e alertas de anúncios |
| `/api/cron/cadences` | 12:00 (09:00 em Brasília) | Executa etapas automáticas das cadências |

Todas exigem `CRON_SECRET`. No plano Hobby da Vercel, crons rodam no máximo uma vez por dia; para processar cadências com mais frequência, use o botão **Executar automações agora** ou um plano Pro.

## 9. Funções e permissões

| Papel | Resumo |
|---|---|
| Administrador | Tudo. Papel fixo; sempre existe ao menos um ativo |
| Gestor | CRM, atendimento, tarefas, agenda e dashboards de toda a equipe |
| Vendedor | Os próprios leads, conversas, tarefas e agenda |
| Atendente | Conversas e leads atribuídos, tarefas e agenda próprias |
| Financeiro | Financeiro da empresa |
| Colaborador | Tarefas e agenda próprias |
| Somente leitura | Consulta CRM, clientes, tarefas, agenda e anúncios |

Permissões podem ser ajustadas por papel (Configurações → Papéis) e por usuário (Usuários → Permissões). A interface esconde botões, mas a garantia é sempre a RLS no banco.

**Novos usuários.** Convite “Entrar na minha equipe” coloca a pessoa na sua organização com o papel escolhido. Convite “Ambiente próprio” cria uma organização nova e vazia para ela (funis, colunas e categorias padrão); ela não vê nada da sua. Só contas em `private.workspace_creators` veem e usam a opção “Ambiente próprio”; os demais administradores convidam apenas para a própria equipe.

## 10. Solução de problemas

| Sintoma | Causa provável |
|---|---|
| `npm run db:*` mostra “Erro:” vazio | `SUPABASE_DB_URL` não é a URL do Session pooler com senha |
| Convite não chega | SMTP do Supabase ou limite de e-mails por hora; use **Reenviar** depois |
| Google: “Reconectar com as novas permissões” | Conexão feita antes dos escopos de disponibilidade |
| Google não atualiza sozinho | `NEXT_PUBLIC_SITE_URL` sem HTTPS (push exige HTTPS público) |
| WhatsApp não recebe mensagens | Webhook não assinado no campo `messages` ou `META_APP_SECRET` diferente do app |
| Mensagem bloqueada por 24 h | Envie um modelo aprovado para reabrir a conversa |
| Anúncios “Acesso expirado” | Token da Meta (60 dias) ou acesso revogado no Google; clique em Reconectar |

## Publicação no Facebook e Instagram (Conteúdo)

Usa o mesmo app da Meta dos anúncios (`META_APP_ID` e `META_APP_SECRET`), com outra conexão, feita em **Conteúdo → Contas**.

1. Em **Login do Facebook → Configurações**, adicione `https://SEU-DOMINIO/api/content/meta/callback` às URIs de redirecionamento válidas.
2. App do tipo Empresa: crie uma configuração do Login do Facebook para Empresas com as permissões abaixo e grave o ID em `META_PUBLISH_CONFIG_ID`.
3. Permissões: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `pages_manage_engagement`, `instagram_basic`, `instagram_content_publish`, `publish_video` e `business_management`.
4. Para contas fora do time do app, é preciso **Acesso avançado** (revisão do app) e a verificação da empresa.
5. O Instagram precisa ser conta profissional ligada a uma Página do Facebook.

Regras aplicadas: o Instagram aceita só JPEG (o sistema converte ao enviar), carrossel de até 10 imagens aqui e limite de publicações em 24 horas consultado antes de publicar. Vídeo vem do Google Drive e o arquivo precisa estar em **Qualquer pessoa com o link**; a Meta baixa o arquivo diretamente, e arquivos muito grandes podem ser recusados.

A publicação sai pelo relógio de um minuto (pg_cron → `/api/inbox/jobs`).

## Importação de extrato

PDF é lido por texto, sem OCR: PDF escaneado não funciona. Até 4 MB por arquivo. O layout varia por banco, então linhas sem certeza ficam marcadas para conferência. OFX é a opção mais confiável.

## Stripe (cobrança recorrente dos contratos)

A mensalidade de um contrato pode ser cobrada no cartão pela Stripe. O contrato continua mandando no valor, na recorrência e na situação; a Stripe só cobra. Cada fatura paga marca como **paga e conciliada** a cobrança prevista do contrato no financeiro da empresa, e a taxa da Stripe entra como despesa na categoria **Taxas Stripe** (criada sozinha).

### Configurar
1. Em dashboard.stripe.com, comece em **modo de teste**. Em **Desenvolvedores → Chaves de API**, copie a chave secreta (`sk_test_...`) para `STRIPE_SECRET_KEY`.
2. Em **Desenvolvedores → Webhooks → Adicionar destino**, use `https://SEU-DOMINIO/api/billing/stripe/webhook` e marque os eventos:
   `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`.
   Copie o **segredo de assinatura** (`whsec_...`) para `STRIPE_WEBHOOK_SECRET`.
3. Em **Configurações → Faturamento → Portal do cliente**, ative o portal (troca de cartão e histórico de faturas).
4. Em **Configurações → Faturamento → Assinaturas e e-mails**, deixe ligadas as novas tentativas automáticas (Smart Retries) e os e-mails de cartão recusado.
5. Cadastre as variáveis na Vercel (Production) e faça um novo deploy. A migration `20261109090000_stripe_billing` é aplicada no deploy.
6. Para testar localmente: `stripe listen --forward-to localhost:3000/api/billing/stripe/webhook` (Stripe CLI) e use o `whsec_` que o comando mostrar. Cartão de teste: `4242 4242 4242 4242`, qualquer data futura e CVC.
7. Com tudo validado, troque para as chaves de produção (`sk_live_...` e o segredo do webhook de produção).

### Usar
- **Contratos → contrato → Cobrança automática no cartão → Gerar link de pagamento.** O link é copiado para enviar ao cliente (WhatsApp ou e-mail). Exige as permissões “Editar lançamentos da empresa” e “Ver e definir valores de contratos”. Só contratos **ativos e recorrentes**; pagamento único continua pelo Pix.
- Com **dia de vencimento** no contrato, o cliente cadastra o cartão agora e a primeira cobrança sai no próximo vencimento. Sem dia de vencimento, cobra na hora.
- **Editar o contrato** leva a mudança para a Stripe: novo valor vale a partir da próxima fatura (sem cobrança proporcional); pausado/rascunho pausa a cobrança; ativo de novo retoma; cancelado, encerrado ou excluído cancela a assinatura.
- **Cartão recusado:** o contrato fica “Pagamento atrasado”, quem tem acesso ao financeiro recebe aviso e o link da fatura aparece no contrato para reenviar. A Stripe tenta de novo sozinha; quando pagar, volta para “Em dia”.
- **Assinatura cancelada na Stripe** (pelo painel ou pelo portal): o contrato vira cancelado, a recorrência é encerrada e as cobranças futuras saem do financeiro. Pagas e conciliadas nunca mudam.
- O lembrete automático de cobrança do Atendimento **não** é enviado para contratos cobrados pela Stripe.

### Garantias
- O webhook valida a assinatura da Stripe sobre o corpo bruto e grava cada evento por id (`private.stripe_events`): reentregas não duplicam nada; erro devolve 500 e a Stripe reenvia.
- Os campos da Stripe (`stripe_*`, `billing_status`, `billing_provider`) só são gravados pelo servidor; tentativa pela API é recusada pelo banco.
- O id do customer Stripe é dado de cobrança: não é legível pela API.

| Sintoma | Causa provável |
|---|---|
| “A Stripe não está configurada” | `STRIPE_SECRET_KEY` vazia no ambiente |
| Pagamento feito, contrato continua “Aguardando” | Webhook sem o evento `invoice.paid`/`checkout.session.completed` ou `STRIPE_WEBHOOK_SECRET` de outro endpoint (veja as tentativas em Desenvolvedores → Webhooks) |
| Pago, mas lançado como receita nova | Não havia cobrança prevista do contrato até 40 dias da fatura (gere as cobranças do contrato no financeiro) |

## Aviso de cobrança para o Hub Clientes

O sistema que os clientes usam (Hub Clientes) é separado do HubSystem. A cobrança continua aqui. Quando a situação de cobrança Stripe de um contrato muda (aguardando, em dia, atrasado, cancelado), o HubSystem grava o evento `cobranca_alterada`.

1. Em **Atendimento → Ajustes → Webhooks de saída**, crie um webhook com o endereço do Hub Clientes e marque “A cobrança de um contrato mudar (Stripe)”. Guarde o segredo mostrado no Hub Clientes.
2. Cada aviso vai assinado no cabeçalho `X-Hub-Signature-256` (HMAC SHA-256 do corpo, com o segredo), com até 3 novas tentativas. Em `dados` seguem: `contrato_id`, `contrato`, `cliente_id`, `cliente`, `situacao`, `situacao_anterior`, `contrato_situacao`, `atrasado_desde`, `carencia_dias` e `link_pagamento`.
3. A carência padrão é de 7 dias e se ajusta em `organizations.settings.billing_grace_days`. O Hub Clientes pausa o acesso quando `atrasado_desde` passar da carência, e libera quando chegar `em_dia`.

## Avaliações no Google e reativação da base

**Configurações → Avaliações** cria a página pública `https://SEU-DOMINIO/avaliar/{endereço}` da empresa:

1. Informe o nome que o cliente reconhece e o endereço da página.
2. Cole o link de avaliação do Google: no Perfil da Empresa no Google, use “Pedir avaliações” e copie o link. O campo também aceita o Place ID (`ChIJ…`), que vem nos leads do Google Maps.
3. Use `{link_avaliacao}` nas mensagens de campanhas, automações, respostas rápidas e cadências (QR Code). Se a página não estiver no ar, o sistema recusa salvar a campanha ou automação, e os envios automáticos com a variável são bloqueados.

**Política do Google:** toda nota vê o botão “Avaliar no Google”. O sistema não filtra quem é convidado a avaliar, porque o Google proíbe essa prática (“review gating”). Quem dá nota de 1 a 3 também pode deixar um recado para a empresa. O recado chega como notificação e aparece na mesma tela, com “Marcar como resolvido”. A tela também mostra visitas, notas, média e cliques no Google dos últimos 30 dias.

**Reativação da base (primeira semana do cliente):**
1. Peça ao cliente a lista de clientes atendidos, só com nome e telefone.
2. Em **CRM → Importar**, envie a planilha com a etiqueta ou funil desejado. Marque “São clientes da própria empresa e autorizaram receber mensagens no WhatsApp” somente se for verdade. A declaração vale só para os contatos novos daquela importação, fica na auditoria e não inclui quem já pediu para sair.
3. Em **Atendimento → Campanhas**, crie a campanha para essa etiqueta com uma mensagem pedindo avaliação ou indicação, usando `{link_avaliacao}`. Na API oficial, a campanha usa um modelo aprovado pela Meta. Nesse caso, coloque o link fixo da página no próprio modelo, porque modelos só aceitam as variáveis de nome e empresa.

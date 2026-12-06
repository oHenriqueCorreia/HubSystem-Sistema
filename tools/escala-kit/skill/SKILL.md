---
name: escala
description: Minerar na Biblioteca de Anúncios as ofertas mais escaladas de um nicho (ex. "/escala natal", "/escala dorama") e montar a oferta remodelada pelos modelos do kit — produto, página de vendas, página de entrega e 5 criativos (3 vídeos + 2 imagens) com o texto do anúncio — enviando tudo para o módulo Escala do HubSystem, onde as páginas ficam no ar.
argument-hint: <nicho, ex. natal, dorama, dia das mães>
---

# /escala — minerar oferta escalada e montar a oferta no HubSystem

O usuário digita `/escala <nicho>` e você faz o ciclo pelos modelos do kit em `~/.claude/escala/`. O nicho é o texto depois do comando (`$ARGUMENTS`). Se vier vazio, pergunte qual nicho.

Tudo o que você produz vai para o módulo **Escala** do HubSystem pela ponte `hub.py`: a oferta, o ranking da mineração, as páginas (que ficam no ar no próprio sistema), os arquivos do produto, os criativos, o texto do anúncio e o checklist. Plataforma de pagamento e anúncios ficam a critério do usuário.

Neste computador (Windows), **hub** = `~/.claude/escala/.venv/Scripts/python.exe ~/.claude/escala/hub/hub.py` e **python** = `~/.claude/escala/.venv/Scripts/python.exe`. Scripts `.sh` rodam no Git Bash.

## Antes de tudo

1. Leia `~/.claude/escala/REGRAS.md` e `~/.claude/escala/config.json`.
2. Rode `hub listar`. Se der erro de chave, pare e peça ao usuário para abrir **Escala → Conectar a skill** no sistema, gerar a chave e colar no `config.json` (você não digita a chave).
3. Para a Biblioteca de Anúncios, use o navegador disponível na sessão (o navegador embutido ou o Claude in Chrome). Carregue antes a skill do navegador, se existir. A Biblioteca é pública e não precisa de login.
4. Mantenha uma lista de tarefas com as 5 etapas abaixo e avise o usuário em uma linha ao terminar cada uma.

## Etapa 1: minerar na Biblioteca de Anúncios

1. Crie a oferta no sistema logo no início: `hub criar --nome "<nicho> (mineração)" --slug <nicho>-<algo-curto> --nicho <nicho>`. Guarde o `id`. O nome e o endereço mudam depois.
2. Abra uma aba nova em `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&media_type=all&search_type=keyword_unordered&q=<termo>`.
3. Use de 3 a 5 termos do nicho em português. Exemplos:
   - natal: "kit natal pdf", "brincadeiras de natal", "lembrancinhas de natal";
   - dorama: "minissérie", "dorama completo", "série dublada".
4. **Sinais de oferta escalada** (anote para cada anunciante e landing page):
   - **muitos anúncios no mesmo criativo** ("X anúncios usam esse criativo e esse texto"). É o sinal mais forte;
   - muitos anúncios ativos da mesma página ou do mesmo domínio ao mesmo tempo;
   - anúncio ativo há 7 dias ou mais e ainda rodando;
   - criativos novos entrando no mesmo funil.
5. Abra as 3 a 5 melhores candidatas e guarde de cada uma: página e landing page; quantidade de anúncios e data de início; formato e duração dos criativos; gancho dos 3 primeiros segundos; resumo do texto; preço e funil (popup, extras, upsell). Visite a landing page e o checkout só para ler; não preencha nada.
6. Escolha **1 oferta vencedora**. Grave o ranking: um JSON com as candidatas (campos em `REGRAS.md`) e `hub mineradas <id> mineradas.json --vencedora <índice>`. Grave o porquê: `hub atualizar <id> winnerReason="..." stage=produto`.
7. Mostre ao usuário uma tabela curta com o ranking e o porquê, e siga sem esperar, salvo empate real ou risco de licença. Feche as abas que você abriu.

## Etapa 2: tipo de oferta e produto

- **Produto digital** (kit em PDF, pack, ebook etc.): siga `~/.claude/escala/modelos/oferta_completa/MODELO.md` do começo ao fim.
  - Crie o nosso próprio produto, com PDFs reais, usando os motores em `motor/`. Copie `motor/` para uma pasta de trabalho, mantendo as subpastas `natal/` e `natal2/`.
  - Preços sugeridos: principal R$ 2,99 e completo no popup R$ 10. Ajuste à faixa da oferta escalada e avise.
- **Minissérie / dorama:** siga `~/.claude/escala/modelos/pagina_minisserie/MODELO.md` e `~/.claude/escala/modelos/criativos_minisserie.md`.
  - O vídeo e a capa da série **vêm do usuário**, com licença: peça os dois e adiante o resto enquanto isso.
  - Nunca baixe o vídeo do concorrente.
  - Preços sugeridos: R$ 5 pela série e R$ 10 pelo Premium.
- Outros nichos: use o modelo mais próximo e diga qual usou.
- Atualize a oferta com os dados finais: `hub atualizar <id> --json oferta.json` com `name`, `slug`, `kind`, `productName`, `mainPriceCents`, `upsellName`, `upsellPriceCents`.
- Envie os PDFs e as capas: `hub arquivos <id> produto pasta_dos_pdfs/`. Depois `hub checklist <id> produto=sim` e `hub atualizar <id> stage=paginas`.

## Etapa 3: página de vendas e página de entrega

- Página no modelo do tipo de oferta, com o tema do nicho: VSL própria com a voz do kit (produto digital), popup de upgrade e repasse de UTMs para os links de checkout.
- Mantenha os marcadores `{{LINK_CHECKOUT_PRINCIPAL}}` e `{{LINK_CHECKOUT_POPUP}}` no HTML e use `{{URL_ARQUIVOS}}capa.jpg` no `og:image`.
- **Links de checkout:** pergunte ao usuário os links dele (principal e popup). Quando ele mandar: `hub atualizar <id> checkoutMainUrl=https://... checkoutPopupUrl=https://...`. Se ainda não tiver, siga e avise que falta.
- **Rastreamento:** opcional, configurado no sistema (aba Oferta: ID do pixel da Meta ou do Tag Manager). Não cole scripts no HTML.
- Produto digital: uma página de entrega com todos os PDFs. O sistema dá a ela um endereço secreto; o usuário usa esse link como entrega na plataforma dele.
- Envie: `hub pagina <id> vendas pasta_vendas/` e `hub pagina <id> entrega pasta_entrega/`.
- Prévia: o link `pagina_vendas` de `hub ver <id>` abre só para quem está logado no sistema enquanto a página está fora do ar.
- Publique com `hub publicar <id>` quando os links de checkout estiverem preenchidos e teste no ar (imagens, vídeo, popup e links com `?utm_source=teste`). Marque `hub checklist <id> paginas=sim testes=sim checkout=sim` e `hub atualizar <id> stage=criativos`.

## Etapa 4: 5 criativos

Siga a etapa de criativos de `oferta_completa/MODELO.md`:
- **3 vídeos 9:16** no estilo da nossa VSL, com duração parecida, e ganchos nos ângulos que estão escalando, escritos por nós;
- **2 imagens 9:16**;
- **texto do anúncio**, de 3 a 5 frases curtas, só com fatos da página.

Para minissérie, use `criativos_minisserie.md`, com cenas reais da série enviada pelo usuário.

Entregue em `~/Downloads/<Oferta>/Criativos/`, envie ao sistema com `hub criativos <id> ~/Downloads/<Oferta>/Criativos/` e `hub anuncio <id> Texto_do_Anuncio.md`, e marque `hub checklist <id> criativos=sim`. Mostre os arquivos ao usuário.

## Etapa 5: resumo final

Rode `hub ver <id>` e feche com:
- a oferta minerada e por que foi escolhida;
- os links da página de vendas e da página de entrega (e se a página já está no ar);
- onde estão os PDFs, as capas e os criativos (no sistema, em Escala → a oferta, e em Downloads);
- o que falta o usuário fazer: cadastrar o produto na plataforma de pagamento dele, preencher os links de checkout no sistema (se ainda não mandou), publicar e subir os anúncios do jeito que ele preferir.

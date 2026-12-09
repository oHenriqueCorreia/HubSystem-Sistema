---
name: escala
description: Minerar na Biblioteca de Anúncios as ofertas mais escaladas de um nicho (ex. "/escala natal", "/escala dorama") e montar a oferta remodelada pelos modelos do kit — produto, página de vendas, página de entrega e 5 criativos (3 vídeos + 2 imagens) com o texto do anúncio — enviando tudo para o módulo Escala do HubSystem, onde as páginas ficam no ar. Com "/escala radar", faz as buscas do Radar pedidas no sistema (botão Buscar ofertas e a rodada do dia), gravando o andamento, as ofertas, os preços e as fotos dos criativos; "/escala radar agendar" deixa conferindo a fila a cada 30 minutos.
argument-hint: <nicho, ex. natal, dorama> | radar | radar agendar
---

# /escala — minerar oferta escalada e montar a oferta no HubSystem

**Se o argumento começar com `radar`, siga a seção "Modo radar" no fim deste arquivo e ignore as etapas 1 a 5 (e a seção "Antes de tudo").**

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

## Modo radar (`/escala radar`)

O Claude é o agente do Radar: as buscas são pedidas no sistema (botão **Buscar ofertas agora** na Escala, ou a rodada automática do dia) e ficam numa fila. Neste modo você pega o próximo pedido, faz as pesquisas e vai gravando o andamento, as ofertas e as fotos. Depois confere as ofertas que a equipe salvou, contando os anúncios de novo uma vez por dia. Quem está no sistema vê tudo chegando ao vivo (pesquisa atual, quantas ofertas já achou).

Pode estar rodando sozinho, agendado, sem ninguém olhando: nunca pergunte nada ao usuário. Se algo travar (site pedindo login, aprovação de site, captcha), pule aquele item e siga. Não crie oferta, não gere arquivos no sistema além do Radar, não preencha formulários, não clique em comprar.

### 1. Pegar o pedido
Rode `hub radar fila`.
- Erro de chave: pare e escreva só "Radar parado: falta conectar a skill (Escala → Instalar no computador)".
- `{"pedido": null}`: não há busca pedida. Vá direto para o passo 4 (conferir as salvas). A rodada do dia entra na fila sozinha depois das 8h, quando este comando roda.
- Com pedido: guarde `id`, `passos` (lista de `{pais, termo, nicho}`) e `feitos` (de onde continuar, quando um pedido foi interrompido).

### 2. Cada passo, a partir de `feitos`
Use o navegador da sessão (embutido ou Claude in Chrome; carregue a skill dele antes) numa aba nova. Para o passo de índice `i` (começando em 0):

1. Avise que começou: `hub radar andamento <id> <i> --msg "Pesquisando <País>, “<termo>”."`. Se a resposta trouxer `"cancelada": true`, pare tudo e vá para o resumo (sem chamar `fim`).
2. Abra `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=<PAÍS>&media_type=all&search_type=keyword_unordered&q=<termo>` (termo codificado para URL). A Biblioteca é pública: não faça login.
3. Role a página umas 5 vezes (esperando 1 a 2 segundos entre elas) e leia os anúncios com este script (ferramenta de JavaScript do navegador):
```js
(() => {
  const ID = /^(Identificação da biblioteca|Library ID|Identificador de la biblioteca): (\d+)$/;
  const marks = [...document.querySelectorAll('span,div')].filter(e => e.childElementCount === 0 && ID.test(e.textContent.trim()));
  const n = el => (el.innerText.match(/Identificação da biblioteca|Library ID|Identificador de la biblioteca/g) || []).length;
  return JSON.stringify(marks.map(m => {
    let c = m; while (c.parentElement && n(c.parentElement) < 2) c = c.parentElement;
    const t = c.innerText, L = t.split('\n').map(s => s.trim()).filter(Boolean);
    const k = L.findIndex(l => /^(Ver resumo|Ver detalhes do anúncio|See summary details|See ad details|Ver detalles del anuncio|Ver resumen)$/.test(l));
    const a = c.querySelector('a[href*="l.facebook.com/l.php"]'); let landing = '';
    try { landing = a ? new URL(a.href).searchParams.get('u') || '' : ''; } catch (e) {}
    const imgs = [...c.querySelectorAll('img')].filter(i => i.naturalWidth >= 120).sort((x, y) => y.naturalWidth * y.naturalHeight - x.naturalWidth * x.naturalHeight);
    const v = c.querySelector('video');
    return { id: m.textContent.trim().match(ID)[2],
      anuncios: +((t.match(/(\d+) (anúncios usam esse criativo|ads use this creative|anuncios usan)/) || [])[1] || 1),
      inicio: (t.match(/(Veiculação iniciada em|Started running on|Comenzó a circular el) ([^\n]+)/) || [])[2] || '',
      anunciante: k >= 0 ? L[k + 1] : '', texto: k >= 0 ? L.slice(k + 3).join(' ').slice(0, 1500) : '', landing,
      pagina: [...c.querySelectorAll('a[href^="https://www.facebook.com/"]')].map(x => x.href).find(h => !h.includes('/ads/library')) || '',
      imagem: (imgs[0] && imgs[0].src) || (v && v.poster) || '', video: !!v };
  }).filter(x => x.anunciante));
})()
```
4. Fique com os escalados: **5 ou mais anúncios no mesmo criativo** (4 se o passo vier fraco), uma linha por oferta (mesmo site ou, sem site, mesmo anunciante, ficando a de mais anúncios), até 20 por passo.
5. Preço: se o texto do anúncio traz o preço, use. Se a oferta tem site próprio (não WhatsApp, perfil ou link de rede social), abra o site numa aba **só para ler** o preço da oferta principal e feche a aba. Converta para reais de forma aproximada (`preco_brl`) e anote a cotação usada.
6. Grave o passo: escreva `itens.json` (numa pasta temporária) com a lista no formato abaixo e rode `hub radar andamento <id> <i+1> itens.json --msg "<País>, “<termo>”: N ofertas."`. Sem ofertas no passo, rode o mesmo comando sem o arquivo.
7. A resposta traz `ids` (um por item, na mesma ordem). Para cada item com imagem: `hub radar foto <id do item> "<link da imagem>"`.

Formato de cada item (campos que você não viu ficam de fora; `nicho` e `pais` vêm do passo):
```json
{ "anunciante": "Receitas da Vovó", "pais": "BR", "nicho": "receitas",
  "landing": "https://exemplo.com/ebook", "biblioteca": "https://www.facebook.com/ads/library/?id=123",
  "pagina": "https://www.facebook.com/receitasdavovo", "anuncios_criativo": 34, "ativo_desde": "2026-11-20",
  "preco_texto": "R$ 19,90", "moeda": "BRL", "preco_brl": 19.9, "formato": "vídeo",
  "gancho": "Primeira frase do anúncio", "resumo": "Resumo curto da oferta", "funil": "popup de R$ 9,90",
  "texto_anuncio": "Texto do anúncio, até 1.500 caracteres" }
```
Datas como "15 de jul de 2026" viram "2026-07-15". Tire os parâmetros de rastreamento (`?utm_...`, `fbclid`) do link da landing.

### 3. Fechar o pedido
Depois do último passo: `hub radar fim <id> concluida --obs "Cotações: 1 ARS = R$ 0,0055; ..."`. Se a Biblioteca não abriu em nenhum passo: `hub radar fim <id> falhou --msg "<o que aconteceu>"`. Feche as abas que abriu.

Depois rode `hub radar fila` mais uma vez: se houver outro pedido, faça também (no máximo 2 pedidos por vez).

### 4. Conferir as ofertas salvas e completar fotos
Depois dos pedidos (ou direto, quando a fila veio vazia), rode `hub radar acompanhar`. Ele lista ofertas com `fazer`:
- `"contar"`: oferta salva pela equipe, sem contagem há mais de 20 horas. É o que mostra no sistema quanto ela subiu em 1, 3 e 6 dias, então não pule.
- `"foto"`: oferta ainda sem a foto do criativo.

Faça no máximo 15 por vez, as de `contar` primeiro. Para cada uma, abra o link `biblioteca` (o anúncio na Biblioteca de Anúncios; sem ele, use `pagina` ou `landing` para achar o anúncio pela busca do nome do anunciante) e rode o script do passo 2.3. O anúncio da oferta é o primeiro cartão (o mesmo `id` do link).
- Para `contar`: `hub radar contagem <id> <anuncios> [dados.json]`, com `anuncios` = "N anúncios usam esse criativo" daquele cartão (1 se não aparecer). Se a oferta veio com `manual: true` ou faltam dados, mande em `dados.json` o que leu: `anunciante`, `landing`, `pagina`, `ativo_desde`, `preco_texto`, `moeda`, `preco_brl`, `gancho`, `formato`, `texto_anuncio` (preço lido no site, só para ler).
- Para `foto`: `hub radar foto <id> "<link da imagem>"`.
- Se o anúncio saiu do ar (a Biblioteca diz que não está mais ativo ou não acha), grave `hub radar contagem <id> 0`.

Se a fila veio vazia e não havia nada para conferir, escreva só "Nada na fila do Radar." e pare.

### 5. Resumo
Escreva em português, curto: quantas ofertas viu e quantas novas, quantas salvas conferiu (e as que mais subiram) (a resposta do `fim` traz `vistas`, `novas` e `destaques`) e as 5 mais fortes (anunciante, país, anúncios no criativo, preço). O link para ver tudo é `<hub_url>/escala/radar`.

### Agendar (`/escala radar agendar`)
Crie (ou atualize, se já existir) uma tarefa agendada local do Claude Code chamada "Radar Escala" que roda **a cada 30 minutos**, com o prompt: "Rode a skill escala com args radar e siga a seção Modo radar do começo ao fim. É uma rodada automática: não pergunte nada." Confirme e lembre que o computador precisa ficar ligado com o app do Claude aberto. Cada conferida sem pedido é rápida; a rodada do dia entra na fila sozinha depois das 8h.

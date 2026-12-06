# Modelo: oferta completa de produto digital (do produto aos criativos)

Modelo testado com a oferta **Kit Brincadeiras de Natal em Família**. Toda oferta nova de produto digital (kit em PDF, pack etc.) segue este fluxo. Muda o tema e o produto; o estilo, a estrutura e as regras continuam iguais, salvo pedido do usuário.

Plataforma de pagamento, rastreamento e anúncios ficam por conta do usuário: o modelo entrega o produto, as páginas e os criativos prontos.

Motores, fontes e referências: `~/.claude/escala/modelos/oferta_completa/motor/`. Copie a pasta `motor/` inteira para o scratchpad e trabalhe na cópia, mantendo as subpastas `natal/` e `natal2/`, porque `visual.py` procura as fontes em `../natal/fontes`. Python: `~/.claude/escala/.venv/Scripts/python.exe`.

## Visão geral da oferta (referência Natal)

| Peça | Natal (referência) |
|---|---|
| Produto principal | Kit Brincadeiras de Natal em Família, **R$ 2,99** (6 jogos em PDF A4) |
| Popup de upgrade na página | Kit Natal Completo, **R$ 10** (principal + 4 extras) |
| Extras opcionais no checkout | 3 extras a **R$ 2,99** cada, se a plataforma do usuário tiver order bump |
| Entrega | 1 página só com todos os PDFs, para todos os produtos |
| Página de vendas | referência em `motor/natal2/referencias/pagina_vendas.html` (VSL 3D horizontal de cerca de 2 min); no ar em `/oferta/<slug>` do sistema |
| Criativos | 3 vídeos 9:16 no estilo da VSL (cerca de 2 min) + 2 fotos 9:16 |

## Etapa 1: produto (PDFs)

- Escrever `conteudo.py` (textos) e `kit.py` (gera os PDFs A4 e as prévias em `prev/`, usadas nas cenas 3D). Uma série de PDFs: o principal mais os extras do completo.
- Os PDFs são reais e completos. Não inventar números na página: a quantidade de cartas, perguntas etc. tem que bater com o PDF.
- PDF com mais de 10 MB: gerar uma cópia mais leve para a página de entrega ou para a plataforma do usuário (ex.: 200 dpi, qualidade 76), em `pdfs_upload/`.

## Etapa 2: capas e peças do checkout (`pecas.py`)

- Capa de cada produto (principal e completo). Opcional: banner de checkout e imagem de cada extra, para o usuário usar na plataforma dele.
- Cores do tema (no Natal: vermelho, verde e dourado, com brilhos), folhas 3D do próprio PDF e preço em destaque.

## Etapa 3: VSL da página (`vsl.py` + `roteiro.txt`)

- Vídeo horizontal 1920x1080, cerca de 2 min, uma cena por frase do roteiro.
- Estrutura do roteiro: gancho com o preço, "presta atenção", a dor (2 frases), apresentação do kit, os itens um a um, como usar (baixar, imprimir, recortar), para quais ocasiões, o kit completo por R$ 10, o preço, acesso imediato e garantia de 7 dias, CTA.
- Visual: fotos reais CC0 (Openverse, `scripts/buscar.py`, créditos em `fotos/_creditos.json`; sem fotos do Google), folhas do PDF em 3D, títulos em Bodoni itálico dourado, pílulas 3D, preço 3D dourado, selo de garantia, legenda embaixo, transição com desfoque e zoom, trilha natalina sintetizada e whoosh/ding.
- **Fotos:** rode `scripts/buscar.py fotos` com temas do nicho (edite `TEMAS`). Depois olhe as folhas `fotos/_folha_*.jpg` e descarte as que não servem: pessoas de máscara, fora do tema ou com marca. Os nomes de fotos dentro de `vsl.py`, `criativo.py` e `criativo_foto.py` são da oferta de Natal: troque pelos das fotos escolhidas.
- Ordem dos motores: `kit.py pdfs prev` → `visual.py capas` → `scripts/buscar.py fotos` → `pecas.py pecas` → narrações → `vsl.py --previa` → render.
- **Narração: voz padrão do kit** (`gerar_narracao.py`, uma frase por arquivo em `narr/n1.mp3` ...). Nunca trocar a voz.
- Áudio final em -14 LUFS.

## Etapa 4: páginas (vendas e entrega)

- Página de vendas: modelo da minissérie (`~/.claude/escala/modelos/pagina_minisserie/MODELO.md`), com o tema da oferta e a VSL em HLS. Referência: `motor/natal2/referencias/pagina_vendas.html`.
- Popup de upgrade: botão do completo (R$ 10) e botão "só o principal" (R$ 2,99), com `data-checkout`. Os links vêm do usuário (`{{LINK_CHECKOUT_POPUP}}` e `{{LINK_CHECKOUT_PRINCIPAL}}`), de qualquer plataforma. O script repassa as UTMs (`_utm_params`) para eles.
- Rastreamento: opcional. Se o usuário quiser, colar o script de pixel ou rastreador dele (ou `script_rastreamento` do config) no bloco "Rastreamento (opcional)" do `<head>`.
- Página de entrega: uma só, com todos os PDFs para baixar. O sistema dá o endereço secreto (`/entrega/<código>`). Referência: `referencias/pagina_entrega.html`.
- Enviar ao sistema com `hub pagina <id> vendas pasta` e `hub pagina <id> entrega pasta` (ver `REGRAS.md`). Se fizer banners e imagens de extras, colocar em `pagina/checkout/` dentro da pasta de vendas: o endereço público aparece em Escala → Páginas → Ver arquivos.
- No `og:image`, usar `{{URL_ARQUIVOS}}capa.jpg`.
- Testar no ar: imagens, vídeo, popup e links de checkout com UTM (e o rastreamento, se houver).
- O link da página de entrega é o que o usuário coloca como entrega na plataforma de pagamento dele.

## Etapa 5: criativos (5 no total)

**3 vídeos no estilo da VSL** (`criativo.py c1|c2|c3 saida.mp4`):
- Vertical 1080x1920, 30 fps, com **duração parecida com a da VSL** (Natal: 2:01 a 2:08).
- Mesmo miolo da VSL: reaproveita as cenas e as narrações `narr/n5..n16`.
- Muda só o gancho (as 4 primeiras falas) e o CTA final, que diz "Toque em Saiba Mais" e mostra a pílula "TOQUE EM SAIBA MAIS".
- Ganchos de referência:
  - c1: o gancho da própria VSL.
  - c2: a dor ("Depois da ceia, cada um no celular?").
  - c3: lista de itens + preço ("Bingo, Quiz, Mímica e Amigo Secreto... por menos de três reais").
- Gerar as falas novas com a voz padrão do kit em `criativos/narr/` (`c2_1..4`, `c3_1..4`, `cta`).
- Layout vertical:
  - Fotos deitadas viram um quadro nítido no meio, sobre a mesma foto desfocada ao fundo. Fotos em pé ocupam a tela cheia.
  - Textos entre y 260 e 800.
  - Legenda em y≈1455.
  - Nada importante abaixo de y≈1500, por causa dos botões do Reels.
- Fluxo: gerar as prévias (`--previa`), conferir as sobreposições e depois renderizar os 3 em paralelo, em segundo plano (cerca de 10 minutos).

**2 fotos** (`criativo_foto.py`), 1080x1920, mesmo visual:
- Foto 1: foto da família + "A ceia de Natal / mais divertida / da sua família" + folhas 3D + "por apenas R$ 2,99" + "PAGAMENTO ÚNICO • ACESSO IMEDIATO".
- Foto 2: "6 brincadeiras de Natal / prontas para imprimir" + grade das 6 folhas com nomes + "Tudo por apenas R$ 2,99" + "PDF EM A4 • IMPRIMA QUANTAS VEZES QUISER".
- Manter o conteúdo no centro, para o corte 4:5 do feed.

**Texto do anúncio** (o mesmo nos 5), de 3 a 5 frases curtas:
- gancho da dor;
- o que vem;
- como usar;
- preço, pagamento único, acesso imediato e garantia;
- "👉 Toque em Saiba mais e garanta o seu kit".

Só fatos da página. Referência: `referencias/Texto_do_Anuncio.md`.

Entregar os arquivos em `~/Downloads/<Oferta>/Criativos/`, junto com o texto do anúncio.

## Checklist final

- [ ] PDFs e capas prontos (banners e imagens de extras, se o usuário quiser)
- [ ] VSL com a voz do kit, página de vendas e página de entrega no ar
- [ ] Testes no ar feitos: imagens, vídeo, popup e links de checkout com UTM
- [ ] Links de checkout do usuário colocados na página, ou avisado o que falta
- [ ] 3 vídeos de cerca de 2 min + 2 fotos + texto do anúncio, em Downloads

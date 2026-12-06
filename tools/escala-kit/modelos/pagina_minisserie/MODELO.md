# Modelo oficial de página de vendas de minissérie

Aprovado pelo usuário em 12/11/2026. A referência é a página https://vagando-livre-pelo-mundo.pages.dev, e o código dela está em `modelo.html`, nesta pasta.

Regra: toda página nova de minissérie usa este mesmo design, estrutura, efeitos e funil. Muda só o tema (cores, fontes, partículas e textos) para combinar com a série. Para mudar o estilo, só com pedido do usuário.

## O que o usuário manda

- O vídeo da série, que pode ser o episódio completo ou um trecho.
- A capa da série.
- Os links de checkout dele, da plataforma de pagamento que ele usa (qualquer uma):
  - **Checkout R$ 5:** um por série. O nome da série aparece no checkout.
  - **Popup R$ 10:** o Premium.
- **Se faltar algum link, perguntar antes de publicar.** Nunca reaproveitar o link de checkout de outra série.
- Preços padrão: R$ 5 pela série e R$ 10 pelo Premium. Mudar só se o usuário pedir.

## Passo a passo

1. **Assistir antes de escrever.** Fazer folhas de contato do vídeo (`ffmpeg -vf fps=1/20,scale=180:-1,tile=...`) e ler as legendas queimadas para entender a história, os personagens e o gancho mais forte. Não inventar fatos da trama.
2. **Licença.** Se o vídeo tiver marca d'água ou logo de outro app (ReelShort, DramaBox, etc.), perguntar se o usuário tem licença, como na Vagando ("Sim, tenho licença"). Se o vídeo terminar com tela de "assista no app X" ou com propaganda de outro app, cortar essa parte, para não mandar o comprador para outro aplicativo. Avisar o usuário.
3. **Pasta da página.** Criar `pasta/index.html` a partir de `modelo.html`, `pasta/capa.jpg` (a capa enviada, em JPG com qualidade de 90 a 92) e `pasta/video/`.
4. **Vídeo.** Usar `preparar_video.sh video.mp4 pasta [segundos_finais_a_cortar] [segundo_do_poster]`.
   - O script gera `video/completo/serie.m3u8`, com partes `.ts` de 6 s, e `video/poster.jpg`.
   - O HLS é obrigatório: o sistema aceita no máximo 50 MB por arquivo e o HLS começa a tocar rápido.
   - Escolher para o poster um quadro bonito e sem legenda cobrindo o rosto.
   - Colocar o vídeo inteiro que o usuário mandar. Não cortar para prévia: ele pediu o vídeo completo na Vagando.
5. **Adaptar o `index.html`.** Fazer só o que está em "O que muda por série", abaixo.
6. **Conferir no navegador antes de publicar.** Ver no celular (375 px) e no desktop. Confirmar que o vídeo toca e que dá para avançar, que o popup abre e que os títulos não quebram feio.
7. **Enviar ao sistema** com `hub pagina <id> vendas pasta` (ver `REGRAS.md`) e publicar com `hub publicar <id>` quando os links de checkout estiverem preenchidos.
   - O nome do projeto é curto, baseado no título da série, em minúsculas e com hífen.
   - Ele envia também o vídeo e a capa, com os mesmos caminhos relativos.
   - Republicar sobre um projeto que já existe troca a página no ar. Só fazer isso se o pedido for atualizar aquela página.
8. **Testar no ar**, no endereço `pagina_vendas` de `hub ver <id>` (`/oferta/<slug>`):
   - capa e poster carregam;
   - o vídeo toca, inclusive avançando para o meio, no Safari (nativo) e no Chrome (hls.js);
   - o popup abre;
   - os dois links de checkout levam as UTMs (abrir com `?utm_source=teste` e conferir os hrefs);
   - o script de rastreamento carrega, se o usuário colocou algum;
   - o checkout de R$ 5 mostra o nome da série certa.
9. **Entregar** o link e dizer em uma ou duas frases o que mudou de tema.

## O que fica igual em todas as páginas

- **Ordem das seções:**
  1. Abertura com a capa em 3D.
  2. Vídeo.
  3. História, com 3 cartões.
  4. Oferta.
  5. Depoimentos.
  6. Como funciona.
  7. Garantia de 7 dias.
  8. Perguntas.
  9. Fechamento.
  10. Barra fixa no celular.
  11. Popup de upgrade.
- **Efeitos:**
  - Capa com tilt 3D (`[data-tilt]`, variáveis `--rx/--ry/--gx/--gy`). Ela segue o mouse e o dedo, balança sozinha e usa o giroscópio no Android.
  - Brilho que varre a capa e o botão.
  - Botão que "respira".
  - Selo "Só R$ 5" e chip de gênero flutuando na frente da capa.
  - Canvas `#ceu` com partículas na abertura.
  - Seções que surgem ao rolar (`.surge`).
  - Selo de garantia girando.
- **Player HLS:** o mesmo script do modelo, com o hls.js 1.5.13 do cdnjs para quem não é Safari.
- **Rastreamento:**
  - Opcional: o bloco `/* Rastreamento (opcional) */` no `<head>` recebe o script de pixel ou rastreador que o usuário quiser usar. Se ele não usar nenhum, o bloco fica vazio.
  - Repasse de UTMs (chave `_utm_params`) para todos os links `[data-checkout]`, para qualquer rastreador ler as origens.
- **Funil:** todo botão `[data-comprar]` abre o popup. O popup tem "Quero o Premium por R$ 10" (link do popup) e "Quero só a série por R$ 5" (link da série).
- **Textos fixos:**
  - Popup: "Por mais R$ 5, leve 10.000+ minisséries", com mais de 10 mil minisséries, lançamentos diários e acesso vitalício.
  - Passos e FAQ: os do modelo.
  - Garantia de 7 dias.
- **Depoimentos:** os mesmos 4 prints iili.io do modelo, que são reais e vieram das páginas do usuário. Nunca inventar depoimentos novos.
- **Celular primeiro:** gutter de 20 px, sem rolagem horizontal, barra fixa só no celular.

## O que muda por série

- **Paleta (`:root`):** tirar as cores da própria capa. Por exemplo:
  - Vagando: lilás, ouro e pôr do sol.
  - Máfia: preto, vinho e dourado.
  - Romance de CEO: champagne, rosa antigo e preto.
  - Ajustar `--noite`, `--abismo`, os gradientes `--ouro-liquido` e `--titulo-ouro`, `theme-color` e as cores `rgba(...)` dos brilhos e sombras.
- **Fontes:** escolher uma display do Google Fonts que combine com o gênero.
  - Fantasia: Grenze Gotisch.
  - Máfia e drama: Playfair Display ou Cinzel.
  - Romance leve: Cormorant ou DM Serif.
  - O texto corrido continua em Manrope.
- **Partículas do `#ceu`:** trocar pelo universo da série, mudando a forma, as cores e o modo.
  - Vagando: pétalas lilás e brasas.
  - Máfia: cinzas e faíscas vermelhas.
  - Romance: pétalas de rosa e brilhos.
  - Inverno: neve.
  - Bilionário: partículas douradas.
- **`aspect-ratio` do `.cartaz`:** usar a proporção real da capa.
- **Textos:**
  - `<title>`, `description`, `og:*` (com `og:image` em `{{URL_ARQUIVOS}}capa.jpg`) e `alt` da capa descrevendo a imagem.
  - Chip de gênero com emoji.
  - `h1` com o título exatamente como está na capa. Se tiver "(Dublado)", ele vai no `<title>` e no rodapé.
  - Gancho com uma fala ou situação real do vídeo.
  - Sinopse curta, sem spoiler do final.
  - "Assista agora · N minutos", com a duração real.
  - 3 cartões da história, com recortes de `capa.jpg` ou `video/poster.jpg` via `background-position`.
  - Pergunta e frase do fechamento.
  - FAQ "A série é dublada?": só dizer "Sim" se o vídeo for dublado. Se for legendado, trocar a pergunta e os selos "Dublado em português".
- **Links:**
  - O checkout da série vai no `href` de `.so-serie` (marcador `{{LINK_CHECKOUT_PRINCIPAL}}`).
  - O link do Premium vai no `.cta` do popup (marcador `{{LINK_CHECKOUT_POPUP}}`).

## Proibido

- Inventar números, avaliações, depoimentos, número de episódios ou contador falso de urgência.
- Prometer coisas que o checkout do usuário não entrega (por exemplo, entrega pelo WhatsApp sem que ele ofereça isso).
- Prometer conteúdo de outros aplicativos.
- Colar scripts de rastreamento no HTML: o pixel e o Tag Manager são configurados na oferta, no sistema.

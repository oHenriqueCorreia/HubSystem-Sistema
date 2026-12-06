<!-- Referência de estilo usada nos criativos de minissérie. -->
# Edição Motion Premium (padrão do usuário)

Use este estilo em TODO vídeo que o usuário pedir para editar, a menos que ele peça outro. Referência: motion design limpo, estilo app/fintech.

## 1. Análise antes de editar
1. Extraia folhas de contato (`ffmpeg -vf fps=2,scale=180:320,tile=8x6`) e leia as legendas queimadas para transcrever (sem Whisper disponível, leia os quadros).
2. Mapeie: quem fala, onde estão as provas sociais (clientes reais), onde aparece apresentador(a) ou partes a substituir, e em quais faixas Y estão as legendas antigas queimadas (para cortar acima delas).
3. Mostre ao usuário o roteiro novo (copys) e aprove antes de renderizar, se ele estiver presente.

## 2. Regras do estilo
- **Formato:** 1080x1920, 30fps, H.264 CRF 17, áudio AAC 192k, loudnorm I=-14.
- **Fundo:** branco quente (#F8F7F5) com brilho radial suave na cor do clima da cena, mais anéis concêntricos finos (5 círculos com bolinhas girando) e partículas flutuando. Nada de fundo chapado.
- **Clima por cor:** problema/dor = rosa-vermelho (#E84656); solução/marca = cor da marca (ex.: dourado #C48C48). O fundo faz a transição de cor entre as cenas.
- **Texto:** no topo da tela, centralizado, Inter Display Bold ~72px, preto (#121214), no máximo 2 linhas. Aparece palavra por palavra com desfoque→nítido e leve subida. Palavras-chave na cor do clima (sem caixa/pílula atrás).
- **Ícone central (cenas sem vídeo):** emoji 3D grande (Noto Color Emoji ~250px) com brilho atrás, 2 anéis pulsando, sombra elíptica embaixo, entrada com efeito "back" (pop) e flutuação suave. Troque o ícone a cada frase da narração.
- **Selos/pílulas 3D:** pílula arredondada com base mais escura (efeito 3D), sombra, leve inclinação de -4°, texto branco. Ex.: "✕ Sem tempo pra você" (vermelho), "✓ Um dia só pra ela" (cor da marca).
- **Provas sociais (clientes reais):** sempre com o áudio original, em quadro GRANDE (1000x1340, cantos 54px, borda branca de 12px, sombra suave), recortado no rosto e ACIMA das legendas antigas queimadas. Nunca deixar teto/vazio dominando o quadro; nunca mostrar apresentador(a) que foi substituído(a). Etiqueta branca com nome + profissão, pílula inclinada no canto inferior.
- **Partes com IA:** narração com voz feminina (a voz padrão do kit (~/.claude/escala/voz), idioma Português; voz brasileira se o plano permitir) com tags de emoção ([excited], [warmly]) e acelerada ~7% (atempo 1.07). Sempre com texto acompanhando a fala e emoji-adesivo no canto do quadro.
- **Perguntas da entrevista:** viram cenas curtas de motion (1,3–1,5s) com o texto da pergunta e um ícone (⏳ 📅 💭).
- **Gancho:** abrir com 2–3s do momento mais forte (ex.: a cliente aceitando o presente) + texto "Ela não esperava por isso..." + 😱. Depois a narração do gancho.
- **Transições:** desfoque + leve zoom (0,12s de saída, 0,16s de entrada). Sem cortes secos.
- **Logo:** círculo dourado brilhante com ícone (🪷 para spa) + nome em Inter Display ExtraBold + @ em dourado, com anéis e brilho.
- **Final (CTA):** logo, texto "Você também merece esse momento", botões 3D (📲 Agende pelo WhatsApp / 📸 Siga @...), número de telefone e um 👆 "clicando" no botão.
- **Som:** trilha suave de fundo (abaixa sob voz e entrevistas), whoosh em cada transição, "pop" em cada ícone/emoji e "ding" em selos e logo.
- **Ritmo:** cenas curtas, sempre algo se mexendo; corte silêncios e frases repetidas das entrevistas; vídeo final de 60–100s para depoimentos, 15–25s para anúncio puro.

## 3. Pipeline técnico
1. Leia os quadros de cada trecho mantido com uma grade (`drawgrid`) para escolher o recorte (x, y, w) de cada cliente: rosto no terço superior, abaixo da área de texto.
2. Gere a narração no a voz padrão do kit (~/.claude/escala/voz) pelo navegador do computador do usuário (ele já tem login), baixe o MP3 (peça permissão para baixar), encontre as frases pelas pausas longas (`silencedetect -40dB d=0.3`; use tags [long pause] entre as frases para separar).
3. Renderize com Python (PIL + numpy) gerando quadro a quadro e enviando via pipe para o ffmpeg; leia o vídeo-fonte com ffmpeg (crop → scale lanczos → unsharp → eq contrast 1.05 / saturation 1.1).
4. Monte o áudio em numpy (48 kHz): falas originais normalizadas (-16 dBFS RMS), narração (-14), trilha (-21, abafada sob voz), efeitos sintetizados.
5. Antes do render completo, gere 1 quadro de teste por cena (modo TEST) e revise visualmente; depois renderize em background e confira os quadros do resultado.
6. Entregue o MP4 com SendUserFile e liste em 1–2 frases o que mudou.

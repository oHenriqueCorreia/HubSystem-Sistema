# Kit /escala integrado ao HubSystem

Versão do kit "escala-kit" adaptada para Windows e para o módulo **Escala** do sistema.

- A skill `/escala` (Claude Code) minera ofertas escaladas na Biblioteca de Anúncios e monta a oferta remodelada: produto em PDF, VSL com a voz do kit, página de vendas, página de entrega, 3 vídeos, 2 imagens e o texto do anúncio.
- Os motores (Python + ffmpeg + edge-tts) rodam no computador. Tudo o que eles produzem vai para o sistema pela ponte `hub/hub.py`, que usa a API `/api/escala/v1`.
- As páginas ficam no ar no próprio sistema: vendas em `/oferta/<slug>` e entrega em `/entrega/<código secreto>`. Não precisa mais de Cloudflare nem de Wrangler.

## Instalar

```powershell
powershell -ExecutionPolicy Bypass -File tools/escala-kit/instalar.ps1
```

Depois, no sistema: **Escala → Conectar a skill → Gerar chave**, e cole o JSON mostrado em `~/.claude/escala/config.json`.

## O que mudou em relação ao kit original

| Original | Aqui |
|---|---|
| Cloudflare Pages (`publicar_pasta.sh`, Wrangler) | `hub pagina <id> vendas pasta` e `hub publicar <id>` |
| `.venv/bin/python` (macOS) | `.venv/Scripts/python.exe` |
| Fonte Apple Color Emoji | Segoe UI Emoji no Windows (Apple no Mac) |
| Links de checkout gravados no HTML | Marcadores no HTML; links preenchidos na oferta, no sistema |
| Script de rastreamento colado no HTML | ID do pixel da Meta ou do Tag Manager na oferta |
| `og:image` com endereço fixo | `{{URL_ARQUIVOS}}capa.jpg` |

As regras completas estão em `REGRAS.md`; o roteiro da skill, em `skill/SKILL.md`.

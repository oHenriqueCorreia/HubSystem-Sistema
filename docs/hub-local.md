# HubSystem no computador (Claude e Docker)

Algumas partes do sistema precisam de algo rodando num computador da empresa, fora da Vercel:

| Parte | O que faz | Como roda |
|---|---|---|
| Radar (skill `/escala` do Claude) | Faz as buscas na Biblioteca de Anúncios pedidas no sistema (**Buscar ofertas agora**, em Escala → Radar) e a rodada do dia | Tarefa agendada do Claude "Radar Escala", a cada 30 minutos, com o app do Claude aberto |
| WhatsApp por QR Code (opcional) | Servidor WAHA para conectar números em Atendimento | Contêineres `hub-waha` e `hub-ngrok` (perfil `whatsapp`) |
| Prospectador (opcional) | Busca empresas no Google Maps e manda para o CRM | Conector local + `gmaps-scraper` sob demanda ([prospectador-local.md](prospectador-local.md)) |

O Radar não usa um navegador automático no Docker: a Biblioteca de Anúncios devolve página em branco para ele, e disfarçar a automação não é uma opção. Quem busca é o Claude, com o navegador dele.

## Instalação para quem usa o sistema

**Escala → Instalar no computador** tem o passo a passo e o botão **Baixar kit**. O .zip traz o instalador (`Instalar.bat`), a skill do Claude (`claude/`, cópia de `tools/escala-kit`) e um `.env` com uma chave nova da empresa (tabela `escala_keys`). O instalador copia o kit para `%LOCALAPPDATA%\HubSystem\Kit` e pergunta o que ligar:

- skill do Claude: instala em `~/.claude/escala` e `~/.claude/skills/escala` e grava `config.json` com a chave. Depois, no app do Claude, a pessoa pede `/escala radar agendar`;
- WhatsApp: confere o Docker Desktop (oferece instalar pelo winget), pede o Authtoken e o domínio do ngrok e liga o WAHA;
- Prospectador: instala o Python 3.12 pelo winget se faltar e roda `prospectador/install.ps1`.

Rodar de novo atualiza e mantém a configuração do WhatsApp.

## Como o Radar conversa com o sistema

```mermaid
sequenceDiagram
  participant T as Tela do Radar
  participant S as HubSystem (Vercel + Supabase)
  participant C as Claude (skill /escala radar)
  participant M as Biblioteca de Anúncios / sites
  T->>S: Buscar ofertas (escala_radar_jobs: pendente)
  loop a cada 30 min (tarefa agendada)
    C->>S: hub radar fila (sinal + próximo pedido)
  end
  S-->>C: pedido com os passos (país + termo + nicho)
  loop cada passo
    C->>S: hub radar andamento (pesquisa atual)
    C->>M: pesquisa, lê os anúncios e o preço no site (só leitura)
    C->>S: hub radar andamento + itens.json (ofertas)
    C->>S: hub radar foto (criativo em JPEG)
    T->>S: consulta o andamento a cada 3 s
  end
  C->>S: hub radar fim (aviso no sino das novas fortes)
```

- Uma busca aberta por empresa (`escala_radar_jobs_one_open`). Se o Claude for fechado no meio, depois de 20 minutos sem sinal a próxima conferida retoma do passo em que parou (`escala_claim_radar_job`).
- A rodada do dia é criada pelo `hub radar fila` quando passa das 8h (Brasília) e ainda não há rodada agendada no dia: Brasil mais dois países em rodízio e 8 nichos que giram durante a semana.
- As fotos ficam no bucket `escala`, em `{org}/radar/{item}.jpg`, porque o link do Facebook expira. Quando uma oferta do radar vira oferta da Escala, a foto e o preço vão junto para a minerada vencedora.
- Sem preço encontrado, a tela mostra "Preço não encontrado" e o filtro de low ticket não esconde a oferta.

## Desenvolvimento

- Ponte: `tools/escala-kit/hub/hub.py` (`radar fila | andamento | foto | fim`). Roteiro do agente: seção "Modo radar" de `tools/escala-kit/skill/SKILL.md`.
- O .zip é montado em `src/app/(app)/escala/instalar/kit/route.ts` a partir de `tools/hub-local/**`, `tools/escala-kit/**` e `scripts/prospectador/` (incluídos no deploy por `outputFileTracingIncludes`). Os `.ps1` ganham BOM no .zip porque o Windows PowerShell 5.1 lê acentos errado sem ele.
- O projeto do Prospectador (`tools/hub-local/prospectador/projeto`) é cópia do repositório `prospector-de-clientes` (licença MIT). Ao atualizá-lo lá, copie de novo com `git archive HEAD`.

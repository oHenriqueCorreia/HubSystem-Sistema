# Instalador do HubSystem no computador (Windows 10/11).
# Liga, conforme você escolher:
#   - a skill /escala do Claude, que faz as buscas do Radar pedidas no sistema;
#   - o WhatsApp por QR Code (WAHA, no Docker);
#   - o Prospectador do Google Maps (Docker + conector).
# Pode rodar de novo quantas vezes quiser: atualiza o que já está instalado e não apaga dados.
#   Duplo clique em Instalar.bat (ou: powershell -ExecutionPolicy Bypass -File instalar.ps1)
param([switch]$SemPerguntas)
$ErrorActionPreference = 'Stop'
$Host.UI.RawUI.WindowTitle = 'HubSystem - instalação'

function Passo($texto) { Write-Host ''; Write-Host "== $texto" -ForegroundColor Cyan }
function Ok($texto) { Write-Host "   $texto" -ForegroundColor Green }
function Aviso($texto) { Write-Host "   $texto" -ForegroundColor Yellow }
function Pergunta($texto, $padrao = 'S') {
    if ($SemPerguntas) { return $padrao -eq 'S' }
    $r = Read-Host "$texto [S/N] (Enter = $padrao)"
    if (-not $r) { $r = $padrao }
    return $r.Trim().ToUpper().StartsWith('S')
}
function Ler-Env($arquivo) {
    $vals = @{}
    foreach ($linha in Get-Content -LiteralPath $arquivo -Encoding UTF8) {
        if ($linha -match '^\s*([A-Z_]+)\s*=\s*(.*)$') { $vals[$Matches[1]] = $Matches[2].Trim() }
    }
    return $vals
}
function Gravar-Env($arquivo, $nome, $valor) {
    $linhas = @(Get-Content -LiteralPath $arquivo -Encoding UTF8)
    $achou = $false
    for ($i = 0; $i -lt $linhas.Count; $i++) {
        if ($linhas[$i] -match "^\s*$nome\s*=") { $linhas[$i] = "$nome=$valor"; $achou = $true }
    }
    if (-not $achou) { $linhas += "$nome=$valor" }
    [IO.File]::WriteAllLines($arquivo, $linhas, (New-Object Text.UTF8Encoding($false)))
}
function Achar-Python {
    $achados = @(Get-ChildItem -LiteralPath "$env:LOCALAPPDATA\Programs\Python" -Filter 'Python3*' -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name | ForEach-Object { Join-Path $_.FullName 'python.exe' } | Where-Object { Test-Path -LiteralPath $_ })
    if ($achados.Count -gt 0) { return $achados[-1] }
    return $null
}
function Garantir-Python {
    $py = Achar-Python
    if ($py) { return $py }
    Aviso 'Falta o Python 3 neste computador.'
    if ((Get-Command winget.exe -ErrorAction SilentlyContinue) -and (Pergunta 'Instalar o Python 3.12 agora?')) {
        winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
        $py = Achar-Python
    }
    if (-not $py) { Aviso 'Instale o Python 3 (python.org, marque "Add to PATH") e rode o instalador de novo.' }
    return $py
}

# 1. Copia o kit para uma pasta fixa (a pasta de Downloads pode ser apagada depois).
$Origem = $PSScriptRoot
$Destino = Join-Path $env:LOCALAPPDATA 'HubSystem\Kit'
Passo 'Copiando o kit'
New-Item -ItemType Directory -Force $Destino | Out-Null
if ((Resolve-Path $Origem).Path -ne (Resolve-Path $Destino).Path) {
    $envAntigo = Join-Path $Destino '.env'
    $guardado = $null
    if (Test-Path -LiteralPath $envAntigo) { $guardado = Ler-Env $envAntigo }
    robocopy $Origem $Destino /E /NFL /NDL /NJH /NJS /NP /XD 'dados' | Out-Null
    # Mantém o que já estava configurado nesta máquina (túnel e chave do WhatsApp).
    if ($guardado) {
        foreach ($k in 'WAHA_API_KEY', 'WAHA_API_KEY_HASH', 'NGROK_AUTHTOKEN', 'NGROK_URL') {
            if ($guardado[$k]) { Gravar-Env (Join-Path $Destino '.env') $k $guardado[$k] }
        }
    }
}
Set-Location -LiteralPath $Destino
$EnvFile = Join-Path $Destino '.env'
$Cfg = Ler-Env $EnvFile
if (-not $Cfg['HUB_TOKEN'] -or -not $Cfg['HUB_TOKEN'].StartsWith('esk_')) { throw 'O arquivo .env está sem a chave. Baixe o kit de novo pelo sistema (Escala > Instalar no computador).' }
Ok "Kit em $Destino"

# 2. Skill do Claude: Radar e Escala.
Passo 'Skill /escala do Claude (Radar e ofertas)'
Write-Host '   O Claude faz as buscas na Biblioteca de Anúncios que você pede em Escala > Radar e grava tudo no sistema.'
Write-Host '   Precisa do app do Claude (Claude Code) neste computador.'
if (Pergunta 'Instalar ou atualizar a skill do Claude?') {
    $py = Garantir-Python
    if ($py) {
        $env:Path = (Split-Path $py) + ';' + $env:Path
        & (Join-Path $Destino 'claude\instalar.ps1')
        $config = Join-Path $HOME '.claude\escala\config.json'
        $json = @{ hub_url = $Cfg['HUB_URL']; hub_token = $Cfg['HUB_TOKEN'] } | ConvertTo-Json
        [IO.File]::WriteAllText($config, $json, (New-Object Text.UTF8Encoding($false)))
        Ok 'Skill instalada e conectada ao sistema.'
        Write-Host ''
        Write-Host '   Falta um passo no app do Claude: abra um chat novo e peça:' -ForegroundColor White
        Write-Host '     /escala radar agendar' -ForegroundColor White
        Write-Host '   Ele cria a tarefa que confere os pedidos do sistema a cada 30 minutos e faz a rodada do dia às 8h.'
    }
}

# 3. Docker, só para o WhatsApp e o Prospectador.
$querWhats = $false
$querProsp = $false
Passo 'WhatsApp por QR Code (opcional)'
Write-Host '   Liga um servidor de WhatsApp neste computador para conectar números pelo QR Code em Atendimento.'
Write-Host '   Precisa do Docker Desktop e de uma conta grátis no ngrok (ngrok.com).'
$querWhats = Pergunta 'Instalar o WhatsApp por QR Code?' 'N'
Passo 'Prospectador do Google Maps (opcional)'
Write-Host '   Busca empresas no Google Maps por cidade e manda para o CRM (Comercial > Prospectador).'
Write-Host '   Precisa do Docker Desktop e do Python 3.'
$querProsp = Pergunta 'Instalar o Prospectador?' 'N'

if ($querWhats -or $querProsp) {
    Passo 'Docker Desktop'
    $DockerDesktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (-not (Test-Path -LiteralPath $DockerDesktop)) {
        Aviso 'O Docker Desktop não está instalado.'
        if ((Get-Command winget.exe -ErrorAction SilentlyContinue) -and (Pergunta 'Instalar o Docker Desktop agora? (o Windows vai pedir permissão)')) {
            winget install -e --id Docker.DockerDesktop --accept-package-agreements --accept-source-agreements
        } else {
            Start-Process 'https://www.docker.com/products/docker-desktop/'
            Aviso 'Baixe e instale o Docker Desktop pela página que abriu.'
        }
        Write-Host ''
        Aviso 'Depois de instalar: reinicie o computador, abra o Docker Desktop uma vez, aceite os termos e rode este instalador de novo.'
        if (-not $SemPerguntas) { Read-Host 'Enter para fechar' | Out-Null }
        exit 1
    }
    if (-not (Get-Command docker.exe -ErrorAction SilentlyContinue)) {
        $env:Path += ';' + (Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin')
    }
    if (-not (Get-Command docker.exe -ErrorAction SilentlyContinue)) { throw 'O comando docker não foi encontrado. Reinicie o computador e rode o instalador de novo.' }
    function Docker-Ligado { docker info --format '{{.ServerVersion}}' 2>$null | Out-Null; return $LASTEXITCODE -eq 0 }
    if (-not (Docker-Ligado)) {
        Write-Host '   Ligando o Docker Desktop (pode levar 1 a 2 minutos)...'
        Start-Process -FilePath $DockerDesktop
        $limite = (Get-Date).AddMinutes(4)
        while (-not (Docker-Ligado)) {
            if ((Get-Date) -gt $limite) { throw 'O Docker não ligou. Abra o Docker Desktop, espere aparecer "Engine running" e rode o instalador de novo.' }
            Start-Sleep -Seconds 5
        }
    }
    Ok 'Docker ligado.'
}

if ($querWhats) {
    Passo 'Ligando o WhatsApp por QR Code'
    if (-not $Cfg['NGROK_AUTHTOKEN'] -or -not $Cfg['NGROK_URL']) {
        Write-Host '   No painel do ngrok: copie o "Authtoken" (Getting Started > Your Authtoken)'
        Write-Host '   e o seu domínio grátis (Universal Gateway > Domains, algo como nome.ngrok-free.dev).'
        Start-Process 'https://dashboard.ngrok.com/get-started/your-authtoken'
        $token = Read-Host '   Cole o Authtoken do ngrok'
        $dominio = Read-Host '   Cole o domínio (sem https://)'
        $dominio = $dominio.Trim() -replace '^https?://', '' -replace '/.*$', ''
        if (-not $token -or -not $dominio) { throw 'Faltou o Authtoken ou o domínio do ngrok.' }
        Gravar-Env $EnvFile 'NGROK_AUTHTOKEN' $token.Trim()
        Gravar-Env $EnvFile 'NGROK_URL' "https://$dominio"
        $Cfg = Ler-Env $EnvFile
    }
    docker compose --profile whatsapp up -d
    if ($LASTEXITCODE -ne 0) { throw 'Não consegui ligar o WhatsApp. Veja a mensagem acima.' }
    Ok 'WhatsApp ligado. Ele liga sozinho junto com o Docker.'
    Write-Host ''
    Write-Host '   No sistema: Atendimento > Números conectados > Conectar por QR Code, e preencha:' -ForegroundColor White
    Write-Host "     Endereço do servidor: $($Cfg['NGROK_URL'])" -ForegroundColor White
    Write-Host "     Chave do servidor:    $($Cfg['WAHA_API_KEY'])" -ForegroundColor White
    Write-Host "   (os dois também ficam no arquivo $EnvFile)"
}

if ($querProsp) {
    Passo 'Ligando o Prospectador'
    $py = Garantir-Python
    if ($py) {
        $proj = Join-Path $Destino 'prospectador\projeto'
        $envProj = Join-Path $proj '.env'
        if (-not (Test-Path -LiteralPath $envProj)) {
            # Porta livre para o motor (a 8080 costuma estar ocupada).
            $porta = 8080
            foreach ($p in 8080, 18080, 28080) {
                $ocupada = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
                if (-not $ocupada) { $porta = $p; break }
            }
            [IO.File]::WriteAllLines($envProj, @("SCRAPER_PORT=$porta"), (New-Object Text.UTF8Encoding($false)))
        }
        & (Join-Path $Destino 'prospectador\install.ps1') -ProjectPath $proj -HubOrigin $Cfg['HUB_URL'] -PythonPath $py -AutoStart
        Ok 'Prospectador instalado. Abra Comercial > Prospectador no sistema.'
    }
}

Passo 'Pronto'
Ok 'Pode fechar esta janela.'
if (-not $SemPerguntas) { Read-Host 'Enter para fechar' | Out-Null }

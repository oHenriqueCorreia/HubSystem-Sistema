# Instala o kit /escala no Windows: ~/.claude/escala (modelos, voz, ponte com o HubSystem)
# e a skill em ~/.claude/skills/escala. Rodar de dentro desta pasta:
#   powershell -ExecutionPolicy Bypass -File instalar.ps1
$ErrorActionPreference = "Stop"
$Kit = $PSScriptRoot
$E = Join-Path $HOME ".claude\escala"
$S = Join-Path $HOME ".claude\skills\escala"
New-Item -ItemType Directory -Force $E, $S | Out-Null

Write-Host "== Copiando modelos, voz e ponte com o sistema"
foreach ($d in "modelos", "voz", "hub") { Copy-Item -Recurse -Force (Join-Path $Kit $d) $E }
Copy-Item -Force (Join-Path $Kit "REGRAS.md") $E
$Cfg = Join-Path $E "config.json"
if (-not (Test-Path $Cfg)) { Copy-Item (Join-Path $Kit "config.exemplo.json") $Cfg }
$SkillFile = Join-Path $S "SKILL.md"
if (Test-Path $SkillFile) { Copy-Item -Force $SkillFile "$SkillFile.bak" }
Copy-Item -Force (Join-Path $Kit "skill\SKILL.md") $SkillFile
# Restos da versão Cloudflare, se houver.
foreach ($old in "hospedagem", "cli") { $p = Join-Path $E $old; if (Test-Path $p) { Remove-Item -Recurse -Force $p } }

Write-Host "== Python (Pillow, numpy, ffmpeg, edge-tts)"
$Py = Join-Path $E ".venv\Scripts\python.exe"
if (-not (Test-Path $Py)) {
  $Base = $null
  foreach ($c in @("py -3", "python")) {
    try { $v = & cmd /c "$c -c ""import sys;print(sys.executable)""" 2>$null; if ($LASTEXITCODE -eq 0 -and $v -and ($v -notmatch "WindowsApps")) { $Base = $v.Trim(); break } } catch {}
  }
  if (-not $Base) {
    $Found = Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
    if ($Found) { $Base = $Found.FullName }
  }
  if (-not $Base) { throw "Instale o Python 3 (python.org) e rode de novo." }
  & $Base -m venv (Join-Path $E ".venv")
}
& $Py -m pip install -q --upgrade pip
& $Py -m pip install -q "pillow>=10" numpy imageio-ffmpeg edge-tts
if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar as bibliotecas do Python." }

Write-Host "== Teste da voz"
$Teste = Join-Path $E "teste_voz.mp3"
& $Py (Join-Path $E "voz\gerar_narracao.py") "Kit instalado com sucesso." $Teste
if ($LASTEXITCODE -eq 0) { Write-Host "Voz ok: $Teste" } else { Write-Warning "A voz falhou (precisa de internet). O resto do kit está instalado." }

Write-Host ""
Write-Host "Pronto. Falta conectar ao sistema: no HubSystem, abra Escala > Conectar a skill, gere a chave e cole em $Cfg."
Write-Host "Depois, num chat novo do Claude Code: /escala natal"

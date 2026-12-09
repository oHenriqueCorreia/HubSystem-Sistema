@echo off
rem Instala o HubSystem neste computador (skill do Claude, WhatsApp e Prospectador).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1"
if errorlevel 1 pause

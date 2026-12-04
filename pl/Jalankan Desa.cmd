@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul
if not errorlevel 1 (
    node.exe server.js
) else (
    powershell -NoProfile -Command "$runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | ForEach-Object { Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1; if (-not $runtime) { Write-Error 'Node.js tidak ditemukan. Pasang Node.js lalu jalankan kembali.'; exit 1 }; & $runtime server.js; exit $LASTEXITCODE"
)
if errorlevel 1 pause

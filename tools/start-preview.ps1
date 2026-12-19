param(
  [switch]$Restart,
  [switch]$NoBrowser,
  [int]$Port = 8765
)
$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $scriptDir
$url = "http://127.0.0.1:$Port/"

$listeners = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
if ($Restart -and $listeners.Count -gt 0) {
  foreach ($c in $listeners) {
    try { Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue } catch {}
  }
  Start-Sleep -Milliseconds 400
  $listeners = @()
}

if ($listeners.Count -eq 0) {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) {
    Write-Host '未找到 Node.js。可改用：python -m http.server 8765 --bind 127.0.0.1 --directory site' -ForegroundColor Yellow
    exit 1
  }
  Start-Process -FilePath $node.Source -ArgumentList @((Join-Path $root 'tools\serve.mjs'), "$Port", '127.0.0.1') -WorkingDirectory $root -WindowStyle Hidden
  $ok = $false
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 150
    if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { $ok = $true; break }
  }
  if (-not $ok) {
    Write-Host "本地服务未能启动，请手动运行：node tools\serve.mjs $Port 127.0.0.1" -ForegroundColor Red
    exit 1
  }
}

Write-Host "雪夜来信 · 本地预览：$url"
Write-Host "验收台：${url}?demo=1"
if (-not $NoBrowser) { Start-Process $url }

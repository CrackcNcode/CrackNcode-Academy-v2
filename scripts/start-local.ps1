# CrackNCode Academy - Local Development Startup Script
$ErrorActionPreference = "Stop"

$rootDir = Split-Path -Parent $PSScriptRoot
Set-Location $rootDir

Write-Host "========================================" -ForegroundColor Cyan
Write-Host " Starting CrackNCode Academy Locally" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Start Database (PGlite on port 5492)
$dbPort = 5492
Write-Host "Starting PostgreSQL database on port $dbPort..."
Start-Process -FilePath "npx.cmd" -ArgumentList "tsx scripts/local-db.ts" -WindowStyle Hidden

# 2. Start Redis (port 6429)
$redisPort = 6429
Write-Host "Starting Redis on port $redisPort..."
Start-Process -FilePath "npx.cmd" -ArgumentList "tsx scripts/local-redis.ts" -WindowStyle Hidden

# Wait for DB and Redis to bind
Start-Sleep -Seconds 2

# 3. Start Stubs (port 5119)
$env:PORT = "5119"
$env:STUB_WEBHOOK_TARGET = "http://localhost:5026/api/webhooks/stripe"
$env:STUB_RAZORPAY_WEBHOOK_TARGET = "http://localhost:5026/api/webhooks/razorpay"
$env:STUB_EVS_WEBHOOK_TARGET = "http://localhost:5026/api/webhooks/evs"
Write-Host "Starting Stubs server on port 5119..."
Start-Process -FilePath "node.exe" -ArgumentList "apps/stubs/server.mjs" -WindowStyle Hidden

# 4. Start API Server (port 5026)
$env:DATABASE_URL = "postgres://lms:lms@127.0.0.1:5492/lms"
$env:REDIS_URL = "redis://127.0.0.1:6429"
$env:PORT = "5026"
$env:APP_WEB_URL = "http://localhost:3530"
$env:PUBLIC_API_URL = "http://localhost:5026"
$env:STORAGE = "local"
$env:DATA_DIR = "$rootDir\.local-data"
$env:MAIL_MODE = "outbox"
$env:AI_PROVIDER = "stub"
$env:AI_STUB_URL = "http://localhost:5119"
$env:STRIPE_API_BASE = "http://localhost:5119"
$env:STRIPE_SECRET_KEY = "sk_test_local_stub"
$env:STRIPE_WEBHOOK_SECRET = "whsec_local_stub"
$env:RAZORPAY_API_BASE = "http://localhost:5119"
$env:RAZORPAY_KEY_ID = "rzp_test_stub"
$env:RAZORPAY_KEY_SECRET = "rzp_stub_secret"
$env:RAZORPAY_WEBHOOK_SECRET = "rzp_stub_webhook_secret"
$env:RAZORPAY_CHECKOUT_SCRIPT_URL = "http://localhost:5119/stub/razorpay/checkout.js"
$env:EVS_BASE_URL = "http://localhost:5119"
$env:EVS_PLAYBACK_KEY = "evs_playback_key"
$env:EVS_WEBHOOK_SECRET = "evs_stub_webhook_secret"
$env:JOBS_MODE = "inline"
$env:COOKIE_SECURE = "false"
$env:RATE_LIMITS = "off"
$env:RATE_LIMIT_STORE = "memory"
Write-Host "Starting API server on port 5026..."
Start-Process -FilePath "npx.cmd" -ArgumentList "tsx apps/api/src/index.ts" -WindowStyle Hidden

# 5. Start Web Frontend (port 3530)
$env:API_INTERNAL_URL = "http://localhost:5026"
Write-Host "Starting Next.js Web frontend on port 3530..."
$pnpmExe = "C:\Users\poiso\AppData\Local\Microsoft\WinGet\Packages\pnpm.pnpm_Microsoft.Winget.Source_8wekyb3d8bbwe\pnpm.exe"
if (-not (Test-Path $pnpmExe)) { $pnpmExe = "pnpm" }
Start-Process -FilePath $pnpmExe -ArgumentList "--filter @open-lms/web dev" -WindowStyle Hidden

Write-Host "`nAll services have been started!" -ForegroundColor Green
Write-Host "Access the application at:"
Write-Host "  - Web App:       http://localhost:3530" -ForegroundColor Yellow
Write-Host "  - Catalog:       http://localhost:3530/courses" -ForegroundColor Yellow
Write-Host "  - Sign In:       http://localhost:3530/login" -ForegroundColor Yellow
Write-Host "  - Admin Panel:   http://localhost:3530/admin" -ForegroundColor Yellow
Write-Host "  - API Status:    http://localhost:5026/api/ready" -ForegroundColor Yellow
Write-Host "  - Stubs:         http://localhost:5119" -ForegroundColor Yellow

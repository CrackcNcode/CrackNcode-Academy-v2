#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# Prefer Node 22+ if installed in /tmp/node22 or ~/.local/node22
if [ -d "/tmp/node22/bin" ]; then
  export PATH="/tmp/node22/bin:$PATH"
elif [ -d "$HOME/.local/node22/bin" ]; then
  export PATH="$HOME/.local/node22/bin:$PATH"
fi

echo "========================================"
echo " Starting CrackNCode Academy Locally"
echo "========================================"

LOG_DIR="$ROOT_DIR/.local-logs"
mkdir -p "$LOG_DIR"
PID_FILE="$LOG_DIR/pids"

# Clean up any previous local stack instances before starting fresh
if [ -f "$PID_FILE" ]; then
  while read -r old_pid; do
    [ -n "$old_pid" ] && kill "$old_pid" 2>/dev/null || true
  done <"$PID_FILE"
  rm -f "$PID_FILE"
fi
pkill -f "scripts/local-db.ts" 2>/dev/null || true
pkill -f "scripts/local-redis.ts" 2>/dev/null || true
pkill -f "apps/stubs/server.mjs" 2>/dev/null || true
pkill -f "apps/api/src/index.ts" 2>/dev/null || true
pkill -f "next dev -p 3530" 2>/dev/null || true
sleep 1

# 1. Start Database (PGlite on port 5492)
echo "Starting PostgreSQL database (PGlite) on port 5492..."
npx tsx scripts/local-db.ts >"$LOG_DIR/db.log" 2>&1 &
DB_PID=$!

# 2. Start Redis (port 6429)
echo "Starting Redis on port 6429..."
npx tsx scripts/local-redis.ts >"$LOG_DIR/redis.log" 2>&1 &
REDIS_PID=$!

sleep 2

# 3. Start Stubs (port 5119)
echo "Starting Stubs server on port 5119..."
PORT=5119 \
STUB_WEBHOOK_TARGET="http://localhost:5026/api/webhooks/stripe" \
STUB_RAZORPAY_WEBHOOK_TARGET="http://localhost:5026/api/webhooks/razorpay" \
STUB_EVS_WEBHOOK_TARGET="http://localhost:5026/api/webhooks/evs" \
node apps/stubs/server.mjs >"$LOG_DIR/stubs.log" 2>&1 &
STUBS_PID=$!

# 4. Start API Server (port 5026)
echo "Starting API server on port 5026..."
DATABASE_URL="postgres://lms:lms@127.0.0.1:5492/lms" \
REDIS_URL="redis://127.0.0.1:6429" \
PORT=5026 \
APP_WEB_URL="http://localhost:3530" \
PUBLIC_API_URL="http://localhost:5026" \
STORAGE="local" \
DATA_DIR="$ROOT_DIR/.local-data" \
MAIL_MODE="outbox" \
AI_PROVIDER="stub" \
AI_STUB_URL="http://localhost:5119" \
STRIPE_API_BASE="http://localhost:5119" \
STRIPE_SECRET_KEY="sk_test_local_stub" \
STRIPE_WEBHOOK_SECRET="whsec_local_stub" \
RAZORPAY_API_BASE="http://localhost:5119" \
RAZORPAY_KEY_ID="rzp_test_stub" \
RAZORPAY_KEY_SECRET="rzp_stub_secret" \
RAZORPAY_WEBHOOK_SECRET="rzp_stub_webhook_secret" \
RAZORPAY_CHECKOUT_SCRIPT_URL="http://localhost:5119/stub/razorpay/checkout.js" \
EVS_BASE_URL="http://localhost:5119" \
EVS_PLAYBACK_KEY="evs_playback_key" \
EVS_WEBHOOK_SECRET="evs_stub_webhook_secret" \
JOBS_MODE="inline" \
COOKIE_SECURE="false" \
RATE_LIMITS="off" \
RATE_LIMIT_STORE="memory" \
npx tsx apps/api/src/index.ts >"$LOG_DIR/api.log" 2>&1 &
API_PID=$!

# 5. Start Web Frontend (port 3530)
echo "Starting Next.js Web frontend on port 3530..."
API_INTERNAL_URL="http://localhost:5026" \
MEDIA_ORIGINS="http://localhost:5026 http://localhost:5119" \
VIDEO_ORIGINS="http://localhost:5026 http://localhost:5119" \
pnpm --filter @open-lms/web dev >"$LOG_DIR/web.log" 2>&1 &
WEB_PID=$!

printf "%s\n" "$WEB_PID" "$API_PID" "$STUBS_PID" "$REDIS_PID" "$DB_PID" >"$PID_FILE"

cleanup() {
  echo ""
  echo "Stopping local services..."
  kill "$WEB_PID" "$API_PID" "$STUBS_PID" "$REDIS_PID" "$DB_PID" 2>/dev/null || true
  rm -f "$PID_FILE"
}
trap cleanup EXIT INT TERM

echo ""
echo "All services started! Logs in $LOG_DIR"
echo "  - Web App:     http://localhost:3530"
echo "  - API Status:  http://localhost:5026/api/ready"
echo "  - Stubs:       http://localhost:5119"
echo "Press Ctrl+C to stop all services."

wait

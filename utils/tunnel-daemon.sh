#!/bin/sh
# Persistent Cloudflare Tunnel daemon for LCCB Bookstore POS -> Vercel proxy.
# Runs cloudflared in the foreground (managed by systemd Type=simple) so the
# tunnel stays alive continuously and keeps the same trycloudflare.com URL
# across brief network hiccups without ever being killed by a health check.

set -eu

ECOMMERCE_VERCEL_DIR="/mnt/c/POS/Ecommerce_Bookstore"
TUNNEL_LOG="/tmp/lccb-cloudflared.log"
TARGET_URL="http://127.0.0.1:5300"

sync_vercel_tunnel() {
    tunnel_url="$1"
    [ -d "$ECOMMERCE_VERCEL_DIR" ] || return 0
    vercel_json="$ECOMMERCE_VERCEL_DIR/vercel.json"

    if [ ! -f "$vercel_json" ] || ! grep -qF "$tunnel_url" "$vercel_json" 2>/dev/null; then
        cat > "$vercel_json" <<EOF
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "${tunnel_url}/api/:path*"
    },
    {
      "source": "/uploads/:path*",
      "destination": "${tunnel_url}/uploads/:path*"
    },
    {
      "source": "/(.*)",
      "destination": "/"
    }
  ]
}
EOF
    fi

    attempt=1
    while [ "$attempt" -le 5 ]; do
        (
            cd "$ECOMMERCE_VERCEL_DIR"
            if ! git diff --quiet vercel.json 2>/dev/null; then
                echo "[tunnel-daemon] Committing $tunnel_url to vercel.json..."
                git add vercel.json
                git commit -m "Auto-sync Vercel proxy tunnel to $tunnel_url" >/dev/null 2>&1 || true
            fi
            ahead=$(git rev-list --count origin/main..HEAD 2>/dev/null || echo "0")
            if [ "$ahead" -gt 0 ]; then
                echo "[tunnel-daemon] Pushing $ahead commit(s) to GitHub/Vercel (attempt $attempt)..."
                git push origin main >/dev/null 2>&1
            else
                echo "[tunnel-daemon] vercel.json already synced with origin/main ($tunnel_url)"
                exit 0
            fi
        ) && {
            echo "[tunnel-daemon] Vercel auto-deploy triggered for $tunnel_url!"
            return 0
        }
        echo "[tunnel-daemon] git push failed (attempt $attempt), retrying in 10s..." >&2
        sleep 10
        attempt=$((attempt + 1))
    done
    echo "[tunnel-daemon] Warning: could not push $tunnel_url after 5 attempts." >&2
    return 1
}

# Clean up any stray cloudflared processes targeting port 5300
pkill -f "cloudflared tunnel --url ${TARGET_URL}" 2>/dev/null || true
rm -f "$TUNNEL_LOG"
touch "$TUNNEL_LOG"

# Wait for local backend before requesting a tunnel URL so we don't waste quick-tunnel requests
while ! curl -fsS --max-time 3 "${TARGET_URL}/api/health" >/dev/null 2>&1; do
    echo "[tunnel-daemon] Waiting for local POS backend (${TARGET_URL})..."
    sleep 5
done

# Background watcher:
# 1. Syncs the new trycloudflare.com URL to Vercel once provisioned.
# 2. Stays alive to detect permanent server-side expiry ("Unauthorized: Tunnel not found"),
#    and triggers a clean restart via systemd ONLY when Cloudflare deletes the quick tunnel.
MAIN_PID=$$
(
    synced_url=""
    while true; do
        if [ -z "$synced_url" ]; then
            url=$(grep -oE 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' "$TUNNEL_LOG" 2>/dev/null | grep -v '^https://api\.trycloudflare\.com$' | tail -n 1 || true)
            if [ -n "$url" ]; then
                echo "[tunnel-daemon] Detected active tunnel URL: $url"
                sync_vercel_tunnel "$url" || true
                synced_url="$url"
            fi
        elif grep -q "Unauthorized: Tunnel not found" "$TUNNEL_LOG" 2>/dev/null; then
            echo "[tunnel-daemon] Cloudflare permanently expired quick tunnel ($synced_url); restarting for a fresh tunnel..." >&2
            kill -TERM "$MAIN_PID" 2>/dev/null || true
            exit 0
        fi
        sleep 5
    done
) &
WATCHER_PID=$!

cleanup() {
    kill "$WATCHER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[tunnel-daemon] Launching persistent cloudflared tunnel to ${TARGET_URL}..."
exec cloudflared tunnel --url "$TARGET_URL" --protocol quic --no-autoupdate >>"$TUNNEL_LOG" 2>&1

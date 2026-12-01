#!/bin/sh
#
# Manage the self-hosted Supabase docker compose stack.
#
# Override files are layered via docker compose's native COMPOSE_FILE env
# var in .env. Format: colon-separated list with docker-compose.yml first.
#
# Examples in .env:
#   COMPOSE_FILE=docker-compose.yml
#   COMPOSE_FILE=docker-compose.yml:docker-compose.pg17.yml
#
# Manage with: sh run.sh config add <name> | config remove <name>
# (accepts either a short name like 'pg17' or 'docker-compose.pg17.yml')
#
# Usage:
#   sh run.sh start                  # docker compose up -d --wait
#   sh run.sh stop                   # docker compose down
#   sh run.sh restart [service]      # restart the stack (or named services)
#   sh run.sh restart --except <svc>...  # restart all services except the named ones
#   sh run.sh recreate [service]     # stop then start (or force-recreate one service)
#   sh run.sh recreate --except <svc>...  # force-recreate all services except the named ones
#   sh run.sh status                 # docker compose ps
#   sh run.sh logs [service]         # follow logs (all or one service)
#   sh run.sh inspect <service>      # docker inspect on a service's container
#   sh run.sh printenv <service>     # print a service's environment variables
#   sh run.sh pull                   # pull images
#   sh run.sh config                 # show the active COMPOSE_FILE list
#   sh run.sh config add <name>      # add an override to COMPOSE_FILE in .env
#   sh run.sh config remove <name>   # remove an override from COMPOSE_FILE in .env
#   sh run.sh compose-config         # dump fully-resolved docker compose config
#   sh run.sh secrets                # print key passwords and API keys from .env
#

set -e

cd "$(dirname "$0")"

if [ ! -f docker-compose.yml ]; then
    echo "ERROR: docker-compose.yml not found in $(pwd)" >&2
    exit 1
fi

# Normalize an override argument:
#   pg17                       -> docker-compose.pg17.yml
#   docker-compose.pg17.yml    -> docker-compose.pg17.yml
#   ./docker-compose.pg17.yml  -> docker-compose.pg17.yml
#   docker-compose.yml         -> error (base file, always implicit)
normalize_override() {
    arg="${1#./}"
    case "$arg" in
        docker-compose.yml)
            echo "ERROR: docker-compose.yml is the base file, always included" >&2
            return 1
            ;;
        docker-compose.*.yml)
            echo "$arg"
            ;;
        *)
            echo "docker-compose.${arg}.yml"
            ;;
    esac
}

# Read COMPOSE_FILE from .env (stripping quotes and CR).
read_compose_file() {
    [ -f .env ] || return 0
    grep '^COMPOSE_FILE=' .env | head -n1 | cut -d= -f2- | tr -d "\r\"'"
}

# Pretty-print the effective compose file list.
print_config() {
    val="$1"
    [ -z "$val" ] && val="docker-compose.yml"
    echo "COMPOSE_FILE=$val"
    echo "compose files:"
    OLD_IFS=$IFS
    IFS=:
    for f in $val; do
        echo "  $f"
    done
    IFS=$OLD_IFS
    echo ""
}

# Update or append COMPOSE_FILE in .env.
write_compose_file() {
    new_value="$1"
    if [ ! -f .env ]; then
        echo "ERROR: .env not found in $(pwd)" >&2
        exit 1
    fi
    new_line="COMPOSE_FILE=$new_value"
    if grep -q '^COMPOSE_FILE=' .env; then
        sed -i.old -e "s|^COMPOSE_FILE=.*$|$new_line|" .env
        rm -f .env.old
    else
        cat >> .env <<EOF

############
# Docker compose override files to layer on top of docker-compose.yml.
# Colon-separated list. Manage with: sh run.sh config add|remove <name>.
#
# Examples:
#   COMPOSE_FILE=docker-compose.yml
#   COMPOSE_FILE=docker-compose.yml:docker-compose.pg17.yml
############
$new_line
EOF
    fi
}

#Echoes the list of services (one per line) minus those passed as args.
# Warns on unknown names; returns 1 if no services remain.
services_except() {
    all_services=$(docker compose config --services)
    filtered="$all_services"
    for ex in "$@"; do
        echo "$all_services" | grep -qFx "$ex" \
            || echo "Warning: '$ex' is not a service in this project" >&2
        filtered=$(echo "$filtered" | grep -vFx "$ex" || true)
    done
    if [ -z "$filtered" ]; then
        echo "No services left after applying --except" >&2
        return 1
    fi
    printf '%s\n' "$filtered"
}

ECOMMERCE_VERCEL_DIR="/mnt/c/POS/Ecommerce_Bookstore"
TUNNEL_LOG="/tmp/lccb-cloudflared.log"

start_ecommerce_tunnel() {
    if ! command -v cloudflared >/dev/null 2>&1; then
        echo "Warning: cloudflared not found; skipping Vercel tunnel sync." >&2
        return 0
    fi

    # If the persistent systemd daemon is installed, let systemd manage cloudflared
    if command -v systemctl >/dev/null 2>&1 && systemctl is-enabled lccb-ecommerce-tunnel.service >/dev/null 2>&1; then
        if systemctl is-active --quiet lccb-ecommerce-tunnel.service; then
            existing_url=$(grep -oE 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' "$TUNNEL_LOG" 2>/dev/null | grep -v '^https://api\.trycloudflare\.com$' | tail -n 1 || true)
            echo "Persistent Cloudflare Tunnel service is already active${existing_url:+: $existing_url}"
            [ -n "$existing_url" ] && sync_vercel_tunnel "$existing_url"
            return 0
        fi
    fi

    # Fallback when running without systemd
    if ! curl -fsS --max-time 3 "http://127.0.0.1:5300/api/health" >/dev/null 2>&1; then
        echo "Local POS backend (127.0.0.1:5300) is not running; skipping tunnel check."
        return 0
    fi

    if pgrep -f "cloudflared tunnel --url http://127.0.0.1:5300" >/dev/null 2>&1 && [ -f "$TUNNEL_LOG" ]; then
        existing_url=$(grep -oE 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' "$TUNNEL_LOG" | grep -v '^https://api\.trycloudflare\.com$' | tail -n 1 || true)
        if [ -n "$existing_url" ]; then
            echo "Cloudflare Tunnel already active: $existing_url"
            sync_vercel_tunnel "$existing_url"
            return 0
        fi
    fi

    echo "Starting Cloudflare HTTP/2 Tunnel to http://127.0.0.1:5300 ..."
    pkill -f "cloudflared tunnel --url http://127.0.0.1:5300" 2>/dev/null || true
    rm -f "$TUNNEL_LOG"
    nohup cloudflared tunnel --url http://127.0.0.1:5300 --protocol http2 --no-autoupdate </dev/null >"$TUNNEL_LOG" 2>&1 &

    tunnel_url=""
    i=0
    while [ "$i" -lt 30 ]; do
        sleep 1
        if [ -f "$TUNNEL_LOG" ]; then
            tunnel_url=$(grep -oE 'https://[a-zA-Z0-9-]+\.trycloudflare\.com' "$TUNNEL_LOG" | grep -v '^https://api\.trycloudflare\.com$' | tail -n 1 || true)
            if [ -n "$tunnel_url" ]; then
                break
            fi
        fi
        i=$((i + 1))
    done

    if [ -z "$tunnel_url" ]; then
        echo "Warning: Could not obtain Cloudflare Tunnel URL within 30s (check $TUNNEL_LOG)." >&2
        return 0
    fi

    echo "Cloudflare Tunnel provisioned: $tunnel_url"
    sync_vercel_tunnel "$tunnel_url"
}

sync_vercel_tunnel() {
    tunnel_url="$1"
    if [ ! -d "$ECOMMERCE_VERCEL_DIR" ]; then
        return 0
    fi
    vercel_json="$ECOMMERCE_VERCEL_DIR/vercel.json"
    needs_write=1
    if [ -f "$vercel_json" ] && grep -qF "$tunnel_url" "$vercel_json" 2>/dev/null; then
        needs_write=0
    fi
    if [ "$needs_write" -eq 1 ]; then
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
    (
        cd "$ECOMMERCE_VERCEL_DIR"
        if ! git diff --quiet vercel.json 2>/dev/null; then
            echo "Committing new tunnel URL ($tunnel_url) to Git..."
            git add vercel.json
            git commit -m "Auto-sync Vercel proxy tunnel to $tunnel_url" >/dev/null 2>&1 || true
        fi
        ahead=$(git rev-list --count origin/main..HEAD 2>/dev/null || echo "0")
        if [ "$ahead" -gt 0 ]; then
            echo "Pushing $ahead pending commit(s) ($tunnel_url) to GitHub/Vercel..."
            if git push origin main >/dev/null 2>&1; then
                echo "Vercel auto-deploy triggered!"
            elif command -v git.exe >/dev/null 2>&1 && git.exe push origin main >/dev/null 2>&1; then
                echo "Vercel auto-deploy triggered via git.exe!"
            else
                echo "Warning: git push failed in $ECOMMERCE_VERCEL_DIR (will retry on next check)" >&2
            fi
        else
            echo "vercel.json already synced with origin/main ($tunnel_url)"
        fi
    )
}

CMD="${1:-help}"
[ "$#" -gt 0 ] && shift

case "$CMD" in
    start|up)
        docker compose up -d --wait "$@"
        start_ecommerce_tunnel
        ;;
    tunnel)
        start_ecommerce_tunnel
        ;;
    stop|down)
        exec docker compose down "$@"
        ;;
    restart)
        if [ "${1:-}" = "--except" ]; then
            shift
            [ $# -eq 0 ] && { echo "Usage: $(basename "$0") restart --except <svc>..." >&2; exit 1; }
            services=$(services_except "$@") || exit 1
            # shellcheck disable=SC2086
            exec docker compose restart $services
        fi
        exec docker compose restart "$@"
        ;;
    recreate)
        if [ "${1:-}" = "--except" ]; then
            shift
            [ $# -eq 0 ] && { echo "Usage: $(basename "$0") recreate --except <svc>..." >&2; exit 1; }
            services=$(services_except "$@") || exit 1
            # shellcheck disable=SC2086
            exec docker compose up -d --wait --force-recreate --no-deps $services
        fi
        if [ $# -eq 0 ]; then
            docker compose down
            exec docker compose up -d --wait
        fi
        # Single-service recreate: force-recreate the named services only,
        # leave their dependencies running.
        exec docker compose up -d --wait --force-recreate --no-deps "$@"
        ;;
    status|ps)
        exec docker compose ps "$@"
        ;;
    logs)
        exec docker compose logs -f "$@"
        ;;
    inspect)
        [ $# -eq 0 ] && { echo "Usage: $(basename "$0") inspect <service> [docker-inspect-args]" >&2; exit 1; }
        svc="$1"; shift
        cid=$(docker compose ps -q "$svc")
        [ -z "$cid" ] && { echo "Service '$svc' is not running" >&2; exit 1; }
        exec docker inspect "$cid" "$@"
        ;;
    printenv)
        [ $# -eq 0 ] && { echo "Usage: $(basename "$0") printenv <service>" >&2; exit 1; }
        svc="$1"
        cid=$(docker compose ps -q "$svc")
        [ -z "$cid" ] && { echo "Service '$svc' is not running" >&2; exit 1; }
        exec docker inspect --format='{{range .Config.Env}}{{println .}}{{end}}' "$cid"
        ;;
    pull)
        exec docker compose pull "$@"
        ;;
    compose-config)
        exec docker compose config "$@"
        ;;
    config)
        sub="${1:-show}"
        [ "$#" -gt 0 ] && shift
        current=$(read_compose_file)
        case "$sub" in
            show)
                print_config "$current"
                ;;
            add)
                [ $# -eq 0 ] && { echo "Usage: $(basename "$0") config add <name>..." >&2; exit 1; }
                new_value="${current:-docker-compose.yml}"
                changed=false
                for arg in "$@"; do
                    file=$(normalize_override "$arg") || exit 1
                    if [ ! -f "$file" ]; then
                        echo "ERROR: $file not found" >&2
                        exit 1
                    fi
                    case ":$new_value:" in
                        *":$file:"*) echo "Already present: $file" ;;
                        *) new_value="$new_value:$file"; changed=true ;;
                    esac
                done
                [ "$changed" = true ] && write_compose_file "$new_value"
                print_config "$new_value"
                ;;
            remove|rm)
                [ $# -eq 0 ] && { echo "Usage: $(basename "$0") config remove <name>..." >&2; exit 1; }
                new_value="${current:-docker-compose.yml}"
                changed=false
                for arg in "$@"; do
                    file=$(normalize_override "$arg") || exit 1
                    case ":$new_value:" in
                        *":$file:"*)
                            # Drop $file by rebuilding the colon list
                            tmp=""
                            OLD_IFS=$IFS
                            IFS=:
                            for tok in $new_value; do
                                [ "$tok" = "$file" ] || tmp="${tmp:+$tmp:}$tok"
                            done
                            IFS=$OLD_IFS
                            new_value="$tmp"
                            changed=true
                            ;;
                        *)  echo "Not present: $file" ;;
                    esac
                done
                [ "$changed" = true ] && write_compose_file "$new_value"
                print_config "$new_value"
                ;;
            *)
                echo "Unknown config subcommand: $sub" >&2
                echo "Use: config | config add <name>... | config remove <name>..." >&2
                exit 1
                ;;
        esac
        ;;
    secrets)
        if [ ! -f .env ]; then
            echo "ERROR: .env not found in $(pwd)" >&2
            exit 1
        fi
        for var in POSTGRES_PASSWORD DASHBOARD_PASSWORD \
                   SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY \
                   S3_PROTOCOL_ACCESS_KEY_ID S3_PROTOCOL_ACCESS_KEY_SECRET; do
            line=$(grep "^${var}=" .env | head -n1)
            if [ -n "$line" ]; then
                echo "$line"
            else
                echo "${var}="
            fi
        done
        echo ""
        ;;
    help|-h|--help)
        cat <<EOF
Usage: $(basename "$0") <command>

Commands:
  start                 Start the stack (docker compose up -d --wait)
  stop                  Stop the stack (docker compose down)
  restart [service]     Restart the stack (or named services)
  restart --except <svc>...
                        Restart all services except the named ones
  recreate [service]    Stop then start, or force-recreate one service (--no-deps)
  recreate --except <svc>...
                        Force-recreate all services except the named ones (--no-deps)
  status                Show service status
  logs [service]        Follow logs (optionally for a single service)
  inspect <service>     Inspect a service's container (forwards extra args to docker inspect)
  printenv <service>    Print a service's environment variables (one per line)
  pull                  Pull all images
  config                Show the active COMPOSE_FILE list
  config add <name>     Add an override to COMPOSE_FILE in .env (short name or full filename)
  config remove <name>  Remove an override from COMPOSE_FILE in .env
  compose-config        Dump the fully-resolved docker compose config
  secrets               Show key passwords and API keys from .env

EOF
        ;;
    *)
        echo "Unknown command: $CMD" >&2
        echo "Run '$0 help' for usage." >&2
        exit 1
        ;;
esac

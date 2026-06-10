#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

show_status() {
    echo ""
    echo "  DCS Services Monitoring — Container Status"
    echo "  ═══════════════════════════════════════════"
    echo ""

    for svc in backend frontend; do
        container=$(docker compose ps -a -q "$svc" 2>/dev/null)
        if [ -z "$container" ]; then
            printf "  %-12s  Not created\n" "${svc}:"
            continue
        fi
        status=$(docker inspect -f '{{.State.Status}}' "$container" 2>/dev/null)
        if [ "$status" = "running" ]; then
            ports=$(docker port "$container" 2>/dev/null | sed 's/.*://' | head -1)
            case "$svc" in
                backend)  url="http://localhost:${ports:-8005}/api" ;;
                frontend) url="http://localhost:${ports:-3000}" ;;
                *)        url="" ;;
            esac
            printf "  %-12s  ✓ Running\n" "${svc}:"
            printf "  %-12s  %s\n" "" "→ $url"
        else
            printf "  %-12s  ✗ %s\n" "${svc}:" "$status"
        fi
        echo ""
    done
    echo "  ═══════════════════════════════════════════"
    echo ""
}

show_help() {
    echo "Usage: ./manage.sh <command> [options]"
    echo ""
    echo "Commands:"
    echo "  start   Build and start containers (docker compose build && docker compose up -d)"
    echo "  stop    Stop and remove containers (docker compose down)"
    echo "  restart Stop, then build and start containers"
    echo "  status  Show container status (human-readable)"
    echo ""
    echo "Options:"
    echo "  --logs  After start/restart, follow container logs (docker compose logs -f)"
    echo ""
    echo "Examples:"
    echo "  ./manage.sh start"
    echo "  ./manage.sh start --logs"
    echo "  ./manage.sh restart --logs"
    echo "  ./manage.sh stop"
    echo "  ./manage.sh status"
}

CMD="${1:-}"
SHOW_LOGS=false

# Parse --logs flag
for arg in "$@"; do
    if [[ "$arg" == "--logs" ]]; then
        SHOW_LOGS=true
        break
    fi
done

case "$CMD" in
    start)
        echo "Building and starting containers..."
        docker compose build
        docker compose up -d
        echo "Containers started."
        if [[ "$SHOW_LOGS" == true ]]; then
            echo "Following logs (Ctrl+C to exit)..."
            docker compose logs -f
        fi
        ;;
    stop)
        echo "Stopping containers..."
        docker compose down
        echo "Containers stopped."
        ;;
    restart)
        echo "Restarting containers..."
        docker compose down
        docker compose build
        docker compose up -d
        echo "Containers restarted."
        if [[ "$SHOW_LOGS" == true ]]; then
            echo "Following logs (Ctrl+C to exit)..."
            docker compose logs -f
        fi
        ;;
    status)
        show_status
        ;;
    help|--help|-h|"")
        show_help
        ;;
    *)
        echo "Unknown command: $CMD"
        echo ""
        show_help
        exit 1
        ;;
esac

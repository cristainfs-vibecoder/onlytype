#!/bin/zsh
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
NODE="${ONLYOFFICE_NODE:-node}"

APP_DIR="${0:A:h}"
DOCKER_CONTEXT="colima-onlyoffice"
CONTAINER="onlyoffice-desktop-test"
URL="http://localhost:4351/"

case "${1:-start}" in
  start)
    if ! docker --context "$DOCKER_CONTEXT" info >/dev/null 2>&1; then
      colima start onlyoffice --activate=false --ssh-config=false
    fi
    if docker --context "$DOCKER_CONTEXT" container inspect "$CONTAINER" >/dev/null 2>&1 && \
      docker --context "$DOCKER_CONTEXT" inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$CONTAINER" | grep -qx 'EXAMPLE_ENABLED=true'; then
      docker --context "$DOCKER_CONTEXT" stop --timeout 60 "$CONTAINER" >/dev/null
      docker --context "$DOCKER_CONTEXT" rm "$CONTAINER" >/dev/null
    fi
    if docker --context "$DOCKER_CONTEXT" container inspect "$CONTAINER" >/dev/null 2>&1; then
      docker --context "$DOCKER_CONTEXT" start "$CONTAINER" >/dev/null
    else
      if [[ ! -s "$APP_DIR/.env" ]]; then
        umask 077
        printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" > "$APP_DIR/.env"
      fi
      IMAGE="$(<"$APP_DIR/image.txt")"
      docker --context "$DOCKER_CONTEXT" run --detach \
        --name "$CONTAINER" --restart unless-stopped \
        --platform linux/arm64 --publish 127.0.0.1:8102:80 \
        --env-file "$APP_DIR/.env" --env JWT_ENABLED=true \
        --env EXAMPLE_ENABLED=false --env GENERATE_FONTS=false \
        --mount type=volume,source=onlyoffice-desktop-test-data,target=/var/www/onlyoffice/Data \
        --mount type=volume,source=onlyoffice-desktop-test-lib,target=/var/lib/onlyoffice \
        --mount type=volume,source=onlyoffice-desktop-test-db,target=/var/lib/postgresql \
        --mount type=volume,source=onlyoffice-desktop-test-logs,target=/var/log/onlyoffice \
        --log-opt max-size=10m --log-opt max-file=3 \
        "$IMAGE" >/dev/null
    fi
    for attempt in {1..300}; do
      if [[ "$(curl --silent --max-time 2 http://localhost:8102/healthcheck || true)" == "true" ]] && \
        docker --context "$DOCKER_CONTEXT" exec "$CONTAINER" sh -ec \
          'test -s /var/www/onlyoffice/documentserver/sdkjs/word/sdk-all.js.gz &&
           test -s /var/www/onlyoffice/documentserver/sdkjs/word/sdk-all-min.js.gz &&
           ! pgrep -f "^(/bin/(ba)?sh )?/usr/bin/documentserver-(generate-allfonts|static-gzip)( |$)" >/dev/null'; then
        "$NODE" "$APP_DIR/scripts/service.mjs" start >/dev/null
        printf '\nONLYOFFICE pronto. Abra no navegador interno do Codex:\n%s\n' "$URL"
        exit 0
      fi
      sleep 2
    done
    printf 'O servidor ainda está iniciando. Consulte: %s status\n' "$0" >&2
    exit 1
    ;;
  stop)
    "$NODE" "$APP_DIR/scripts/service.mjs" stop
    if docker --context "$DOCKER_CONTEXT" info >/dev/null 2>&1; then
      docker --context "$DOCKER_CONTEXT" stop --timeout 60 "$CONTAINER" >/dev/null
    fi
    # Colima compartilhado permanece ativo
    ;;
  status)
    "$NODE" "$APP_DIR/scripts/service.mjs" status
    colima status onlyoffice
    docker --context "$DOCKER_CONTEXT" ps --all --filter "name=^/${CONTAINER}$" \
      --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
    ;;
  *)
    printf 'Uso: %s [start|stop|status]\n' "$0" >&2
    exit 2
    ;;
esac

#!/bin/zsh
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"
NODE="${ONLYOFFICE_NODE:-node}"

APP_DIR="${0:A:h}"
# Resolve and validate the installation before any service/container operation.
LAYOUT="$("$NODE" --input-type=module -e '
  import { pathToFileURL } from "node:url";
  const { layout, assertEngineRoot, readEngineImage } = await import(pathToFileURL(process.argv[1] + "/server/paths.mjs"));
  assertEngineRoot();
  const fields = [layout.context, layout.container, layout.bridgeOrigin + "/", layout.enginePort,
    layout.volumePrefix, layout.environmentFile, readEngineImage()];
  if (fields.some(value => !String(value) || /[\r\n]/.test(String(value)))) throw Error("Invalid launcher layout");
  console.log(fields.join("\n"));
' "$APP_DIR")" || { printf 'Não foi possível resolver a identidade da instalação.\n' >&2; exit 1; }
fields=("${(@f)LAYOUT}")
if (( ${#fields} != 7 )); then
  printf 'Identidade da instalação incompleta.\n' >&2
  exit 1
fi
DOCKER_CONTEXT="${fields[1]}"
CONTAINER="${fields[2]}"
URL="${fields[3]}"
ENGINE_PORT="${fields[4]}"
VOLUME_PREFIX="${fields[5]}"
ENV_FILE="${fields[6]}"
IMAGE="${fields[7]}"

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
      if [[ ! -s "$ENV_FILE" ]]; then
        umask 077
        printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" > "$ENV_FILE"
      fi
      docker --context "$DOCKER_CONTEXT" run --detach \
        --name "$CONTAINER" --restart unless-stopped \
        --platform linux/arm64 --publish "127.0.0.1:${ENGINE_PORT}:80" \
        --env-file "$ENV_FILE" --env JWT_ENABLED=true \
        --env EXAMPLE_ENABLED=false --env GENERATE_FONTS=false --env PLUGINS_ENABLED=false \
        --mount type=volume,source=${VOLUME_PREFIX}-data,target=/var/www/onlyoffice/Data \
        --mount type=volume,source=${VOLUME_PREFIX}-lib,target=/var/lib/onlyoffice \
        --mount type=volume,source=${VOLUME_PREFIX}-db,target=/var/lib/postgresql \
        --mount type=volume,source=${VOLUME_PREFIX}-logs,target=/var/log/onlyoffice \
        --log-opt max-size=10m --log-opt max-file=3 \
        "$IMAGE" >/dev/null
    fi
    for attempt in {1..300}; do
      if [[ "$(curl --silent --max-time 2 "http://127.0.0.1:${ENGINE_PORT}/healthcheck" || true)" == "true" ]] && \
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

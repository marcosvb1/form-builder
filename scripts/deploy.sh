#!/usr/bin/env bash
# Base dos apps (design-system/base). Não edite no app.
#
# Deploy pela nuvem, igual em todos os apps nossos. Roda checagens, pega o
# token da Cloudflare no 1Password (op) e chama `everyapp deploy` com
# --gateway, --account-id e --json.
#
#   bash scripts/deploy.sh            # deploy normal
#   bash scripts/deploy.sh --first    # primeiro deploy de um app novo
#   bash scripts/deploy.sh --skip-checks
#
# --first: o token não lê DNS, então o primeiro deploy pede --force-dns. O
# script só passa --force-dns depois de confirmar (DNS público) que o
# hostname do app ainda não existe.
#
# Mude o destino com EVERYAPP_GATEWAY, CLOUDFLARE_ACCOUNT_ID e
# CLOUDFLARE_TOKEN_REF (referência op://).
set -euo pipefail
cd "$(dirname "$0")/.."

GATEWAY="${EVERYAPP_GATEWAY:-https://apps.pontueidados.com.br}"
ACCOUNT="${CLOUDFLARE_ACCOUNT_ID:-83fcaff9dbcebeeb05adcfbc76474695}"
TOKEN_REF="${CLOUDFLARE_TOKEN_REF:-op://agents/Cloudflare Pontuei API Token/credential}"

FIRST=0; CHECKS=1
for arg in "$@"; do
  case "$arg" in
    --first) FIRST=1 ;;
    --skip-checks) CHECKS=0 ;;
    *) echo "opção desconhecida: $arg" >&2; exit 2 ;;
  esac
done

command -v op >/dev/null || { echo "falta o op (1Password CLI): rode no ambiente mv-cloud" >&2; exit 1; }

APP_ID="$(sed -nE 's/^[[:space:]]*id:[[:space:]]*"([a-z0-9-]+)".*/\1/p' everyapp.config.ts | head -1)"
[ -n "$APP_ID" ] || { echo "não achei o id em everyapp.config.ts" >&2; exit 1; }

if [ "$CHECKS" = 1 ]; then
  pnpm types:check
  pnpm test
fi

EXTRA=()
if [ "$FIRST" = 1 ]; then
  HOST="$APP_ID.$(echo "$GATEWAY" | sed -E 's#^https?://##; s#/.*$##')"
  STATUS="$(curl -s -H 'accept: application/dns-json' "https://cloudflare-dns.com/dns-query?name=$HOST&type=A" | sed -nE 's/.*"Status":([0-9]+).*/\1/p')"
  if [ "$STATUS" = "3" ]; then
    echo "$HOST ainda não existe no DNS: usando --force-dns"
    EXTRA+=(--force-dns)
  else
    echo "$HOST já responde no DNS (status $STATUS): confira antes de forçar" >&2
    exit 1
  fi
fi

CLOUDFLARE_API_TOKEN="$TOKEN_REF" CLOUDFLARE_ACCOUNT_ID="$ACCOUNT" \
  op run -- pnpm exec everyapp deploy --gateway "$GATEWAY" --account-id "$ACCOUNT" --json ${EXTRA[@]+"${EXTRA[@]}"}

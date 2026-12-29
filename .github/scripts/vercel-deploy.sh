#!/bin/bash
set -euo pipefail

# Usage: vercel-deploy.sh <environment> <alias> [--prod]
ENVIRONMENT="$1"
ALIAS="$2"
PROD_FLAG="${3:-}"

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
APP_DIR=packages/dapp
VERCEL_BIN="$REPO_ROOT/$APP_DIR/node_modules/.bin/vercel"

vcl() { "$VERCEL_BIN" -A "$REPO_ROOT/$APP_DIR/vercel.json" "$@"; }
args=()
if [ -n "$PROD_FLAG" ]; then args+=("$PROD_FLAG"); fi

vcl pull --yes --environment="$ENVIRONMENT"

# Build packages/dapp whatever the project's Root Directory setting says.
# `build` reads the setting from the pulled file. `deploy` asks Vercel for it,
# and fails if that folder is missing, though it uploads only the finished
# build.
SETTINGS="$REPO_ROOT/.vercel/project.json"
OLD_DIR="$(jq -r '.settings.rootDirectory // empty' "$SETTINGS")"
if [ "$OLD_DIR" != "$APP_DIR" ]; then
  jq --arg dir "$APP_DIR" '.settings.rootDirectory = $dir' "$SETTINGS" > "$SETTINGS.new"
  mv "$SETTINGS.new" "$SETTINGS"
  if [ -n "$OLD_DIR" ]; then mkdir -p "$REPO_ROOT/$OLD_DIR"; fi
fi

vcl build "${args[@]}"
DEPLOYMENT_URL=$(vcl deploy --prebuilt "${args[@]}")
echo "deployment_url=$DEPLOYMENT_URL" >> "$GITHUB_OUTPUT"
vcl alias set "$DEPLOYMENT_URL" "$ALIAS" --scope "$VERCEL_ORG_ID"

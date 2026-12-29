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

# The repo, not the Vercel dashboard, decides which folder to build and which
# Node version runs the functions in api/. `build` reads both from the pulled
# settings. Vercel takes a major version only.
SETTINGS="$REPO_ROOT/.vercel/project.json"
ROOT_DIR_SETTING="$(jq -r '.settings.rootDirectory // empty' "$SETTINGS")"
NODE_MAJOR="$(jq -r '.engines.node | split(".")[0]' "$REPO_ROOT/packages/package.json")"
jq --arg dir "$APP_DIR" --arg node "$NODE_MAJOR.x" \
  '.settings += { rootDirectory: $dir, nodeVersion: $node }' "$SETTINGS" > "$SETTINGS.new"
mv "$SETTINGS.new" "$SETTINGS"

# `deploy` asks Vercel for the Root Directory setting and fails if that folder
# is missing, though it uploads only the finished build.
mkdir -p "$REPO_ROOT/$ROOT_DIR_SETTING"

vcl build "${args[@]}"
DEPLOYMENT_URL=$(vcl deploy --prebuilt "${args[@]}")
echo "deployment_url=$DEPLOYMENT_URL" >> "$GITHUB_OUTPUT"
vcl alias set "$DEPLOYMENT_URL" "$ALIAS" --scope "$VERCEL_ORG_ID"

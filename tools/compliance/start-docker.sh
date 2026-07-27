#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# One-shot: clone corpus (host) + start isolated compliance runner (Docker).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DATA_DIR="${COMPLIANCE_DATA_DIR:-$HOME/compliance-data}"
CORPUS_HOST="${COMPLIANCE_CORPUS_HOST_PATH:-$DATA_DIR/reference-editor-corpus}"
COMPOSE_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "==> Compliance data directory: $DATA_DIR"
mkdir -p "$DATA_DIR"

if [[ ! -d "$CORPUS_HOST/.git" ]]; then
	echo "==> Cloning SHA-pinned ReferenceEditor corpus (first time only)…"
	"$ROOT/tools/compliance/clone-corpus.sh" "$CORPUS_HOST"
else
	echo "==> Corpus already present at $CORPUS_HOST"
	git -C "$CORPUS_HOST" rev-parse --short HEAD
fi

if ! command -v docker >/dev/null 2>&1; then
	echo "Docker is required (Docker Desktop on macOS)." >&2
	exit 1
fi

if ! docker info >/dev/null 2>&1; then
	echo "Docker daemon is not running. Start Docker Desktop and retry." >&2
	exit 1
fi

if ! command -v gh >/dev/null 2>&1; then
	echo "gh CLI is required to fetch a runner registration token." >&2
	exit 1
fi

export COMPLIANCE_CORPUS_HOST_PATH="$CORPUS_HOST"
export GITHUB_RUNNER_TOKEN
GITHUB_RUNNER_TOKEN="$(gh api -X POST repos/MantatChe/Editor-Clone/actions/runners/registration-token -q .token)"

echo ""
echo "==> Starting compliance runner container…"
echo "    Host corpus: $CORPUS_HOST  →  container: /corpus (read-only)"
echo ""
echo "Set these in GitHub → Settings → Secrets and variables → Actions:"
echo "  Variable  HAS_COMPLIANCE_RUNNER = true"
echo "  Secret    ReferenceEditor_CORPUS_PATH      = /corpus"
echo ""
echo "Then re-run PR #6 checks. Stop with Ctrl+C or:"
echo "  docker compose -f $COMPOSE_DIR/docker-compose.yml down"
echo ""

cd "$COMPOSE_DIR"
docker compose up --build

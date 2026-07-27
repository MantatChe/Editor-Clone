#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Generate Playwright visual baselines on Linux (CI truth). Requires Docker.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
docker run --rm -v "$ROOT:/work" -w /work -e CI=1 mcr.microsoft.com/playwright:v1.60.0-jammy bash -lc '
  corepack enable
  corepack prepare pnpm@10.28.2 --activate
  pnpm install --frozen-lockfile
  pnpm build
  pnpm exec playwright install --with-deps chromium
  pnpm test:regression:browser -- --update-snapshots
'
echo "Commit apps/e2e/tests/p-visual.spec.ts-snapshots/*-chromium-linux.png (not *-darwin)."

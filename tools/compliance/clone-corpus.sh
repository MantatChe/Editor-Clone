#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Clone SHA-pinned ReferenceEditor corpus for Gate 2 (host path; mount read-only into Docker).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
POLICY="$ROOT/docs/legal/ALLOWED-DEPENDENCIES.yaml"

read_pin() {
	node --input-type=module -e "
		import { readFileSync } from 'node:fs';
		import { parse } from 'yaml';
		const pin = parse(readFileSync('$POLICY', 'utf8')).similarity_corpus;
		process.stdout.write([pin.repository_url, pin.pin_label, pin.commit_sha].join('\t') + '\n');
	"
}

IFS=$'\t' read -r REPO_URL PIN_LABEL EXPECTED_SHA < <(read_pin)
TAG="${PIN_LABEL#reference-editor@}"

DEST="${1:-${ReferenceEditor_CORPUS_PATH:-}}"
if [[ -z "$DEST" ]]; then
	echo "Usage: ReferenceEditor_CORPUS_PATH=~/compliance-data/reference-editor-corpus $0" >&2
	echo "   or: $0 ~/compliance-data/reference-editor-corpus" >&2
	exit 1
fi

if [[ -d "$DEST/.git" ]]; then
	ACTUAL="$(git -C "$DEST" rev-parse HEAD)"
	if [[ "$ACTUAL" != "$EXPECTED_SHA" ]]; then
		echo "Existing corpus SHA mismatch: expected $EXPECTED_SHA got $ACTUAL" >&2
		echo "Remove $DEST and re-run, or update ALLOWED-DEPENDENCIES.yaml via policy PR." >&2
		exit 1
	fi
	echo "OK corpus already at $DEST ($PIN_LABEL)"
	exit 0
fi

mkdir -p "$(dirname "$DEST")"
git clone --depth 1 --branch "$TAG" "$REPO_URL" "$DEST"
ACTUAL="$(git -C "$DEST" rev-parse HEAD)"
if [[ "$ACTUAL" != "$EXPECTED_SHA" ]]; then
	echo "SHA mismatch: expected $EXPECTED_SHA got $ACTUAL" >&2
	exit 1
fi
echo "OK corpus at $DEST ($PIN_LABEL @ $ACTUAL)"

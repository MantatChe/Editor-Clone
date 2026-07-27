<!-- SPDX-License-Identifier: MIT -->

# @editor-clone/builder-analysis

P23-S06 build analysis reports for accepted or blocked editor builder selections. The package emits the same deterministic JSON summary used by the UI panel and `tools/scripts/builder-analyze.mjs`.

It also preserves the earlier P23-S06 compatibility helpers (`analyzeBuilderConfig`, `analyzeResolvedFeatures`) so existing local builder tests and callers do not regress.

Clean-room implementation note: this package is written from the local Editor-clone architecture and Phase 23 acceptance contracts only.

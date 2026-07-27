<!-- SPDX-License-Identifier: MIT -->

# Phase 23 / Slice 03 — Builder UI Shell

P23-S03 adds `@editor-clone/builder-ui` plus `apps/editor-builder`, a product-facing feature selection shell on top of the P23-S01 feature manifest registry and P23-S02 resolver. It is not a second editor runtime.

## Acceptance Contract

- The UI exposes searchable feature rows grouped by category.
- Search matches feature id, display name, package, description, toolbar item, browser-test tag, and docs/spec path.
- Preset selection updates the selected feature graph and visible checkboxes.
- Toggling features keeps dependency-selected features visible.
- Category select-all and clear actions route through the resolver instead of mutating checkboxes blindly.
- Invalid or conflicting configurations show actionable errors before preview.
- The shell renders analysis, export output, share state, and live preview from the same resolver state.
- Preset diff summaries identify features added to or removed from the active preset.

## Clean-room boundary

The UI shell reads only local manifest, resolver, analysis, export, and preview data. It does not inspect upstream editor sources, upstream docs, generated third-party bundles, or any restricted corpus.

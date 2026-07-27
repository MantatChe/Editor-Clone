<!-- SPDX-License-Identifier: MIT -->

# @editor-clone/builder-ui

Framework-free state, rendering, and shell helpers for the editor builder UI (P23-S03).

This package now exposes two clean-room surfaces:

- `createBuilderViewModel()`, `toggleFeature()`, `selectPreset()`, `renderFeatureTreeHtml()`, and `renderBuilderSummary()` for the app-level builder flow that combines resolver, analysis, export, share-state, and live preview.
- `createBuilderShellSnapshot()` and `renderEditorBuilderShell()` for a registry-driven product shell with searchable categories, presets, category bulk actions, preset diff summaries, and pre-preview disabled-state explanations.

Clean-room implementation note: the package is written from the local Editor-clone architecture and Phase 23 acceptance contracts only. It reads local manifest/resolver data and does not inspect restricted upstream editor sources, restricted docs, or generated third-party bundles.

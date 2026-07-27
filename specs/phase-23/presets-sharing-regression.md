<!-- SPDX-License-Identifier: MIT -->

# P23-S07 Presets, Sharing, and Regression Harness

P23-S07 finishes the editor builder product loop by making presets and selected configurations reloadable from a URL-safe state payload, then covering the builder with browser regression tests.

## Acceptance criteria

- Built-in presets include Minimal, Classic, Blog, Email, Docs, Technical Writing, Collaboration, Media-heavy, Full Featured, and AI-assisted.
- The editor-builder app emits a URL-safe `state` query parameter that preserves the active preset, search query, and resolved feature selection.
- Loading an editor-builder URL with an encoded state restores that preset/query/selection before preview, export, and analysis render.
- Rejected shared states stay rejected and show resolver/export/analysis blockers instead of silently substituting a happy-path configuration.
- Browser coverage verifies preset selection, feature toggling, dependency auto-selection, resolver errors, live preview typing, config export, and reload from a shared URL.
- Unit coverage verifies share-state round trips, URL-safe encoding, duplicate/blank normalization, malformed payload rejection, and preservation of existing URL context.
- Root browser-gate wiring includes the P23 builder regression harness so preset sharing cannot drift outside local/manual runs.
- Builder regression uses an editor-builder-specific Playwright config so it does not depend on the playground server while checking P23 sharing and preview flows.

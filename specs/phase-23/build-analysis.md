<!-- SPDX-License-Identifier: MIT -->

# P23-S06 Build Analysis Panel

P23-S06 adds deterministic build-analysis reports for editor builder selections. The analysis consumes the same resolver output used by preview/export and summarizes bundle-size estimates, package/license dependencies, test coverage tags, known conflicts, and browser-support warnings without adding an external bundle analyzer.

## Acceptance criteria

- Accepted selections produce a deterministic JSON-safe report with feature count, package count, category breakdown, dependency edges, license summary, browser-test tags, conflict notes, and per-feature bundle-size estimates.
- Rejected resolver output still produces an analysis report marked `blocked`; it must keep diagnostics/conflicts visible and must not silently analyze a happy-path replacement build.
- Experimental and server-backed features are clearly identified in the analysis warnings.
- The editor-builder UI exposes a Build analysis panel next to resolver, preview, and export information.
- `tools/scripts/builder-analyze.mjs` can generate the same analysis as JSON for CI/release-note automation.

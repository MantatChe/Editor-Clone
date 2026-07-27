<!-- SPDX-License-Identifier: MIT -->

# Phase 23 / Slice 05 — Config / Code Export

P23-S05 adds `@editor-clone/builder-export`, deterministic export helpers for selected Builder configurations.

## Acceptance Contract

- Exports TypeScript import statements, plugin array, toolbar config, feature ids, feature-specific config, package install command, CSS import list, JSON build config, and share state.
- Generated code is stable across runs for the same resolver output.
- Export uses resolver-selected dependencies instead of the raw requested list.

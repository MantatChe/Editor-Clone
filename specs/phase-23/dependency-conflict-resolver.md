<!-- SPDX-License-Identifier: MIT -->

# Phase 23 / Slice 02 — Dependency / Conflict Resolver

P23-S02 adds `@editor-clone/builder-resolver`, which turns requested feature ids and presets into a safe editor build configuration.

## Acceptance Contract

- Selecting a feature auto-selects transitive dependencies and records a human-readable trace.
- Nested preset aliases expand deterministically.
- Mutually exclusive features are rejected before preview or code export.
- Unknown feature ids are explicit validation errors, never silently dropped.
- Resolver output includes selected features, auto-selected features, packages, plugin imports, toolbar items, CSS imports, default config, conflicts, and unknowns.

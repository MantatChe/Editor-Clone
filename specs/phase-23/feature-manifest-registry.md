<!-- SPDX-License-Identifier: MIT -->

# Phase 23 / Slice 01 — Feature Manifest Registry

P23-S01 adds `@editor-clone/builder-manifest`, the typed registry that describes selectable editor features for the Builder product surface.

## Acceptance Contract

- Every Builder-visible feature has an id, package name, import/plugin name when applicable, category, toolbar items, dependencies, conflicts, size estimate, MIT license metadata, test tags, and spec/documentation pointers where available.
- Built-in presets cover Minimal, Classic, Blog, Email, Docs, Technical Writing, Collaboration, Media-heavy, Full Featured, and AI-assisted.
- State encoding is deterministic and URL-safe for share links.
- The registry rejects duplicate feature and preset ids.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.

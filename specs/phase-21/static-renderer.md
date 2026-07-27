<!-- SPDX-License-Identifier: MIT -->

# Phase 21 / Slice 04 — Static / Server Renderer

## Scope

P21-S04 adds `@editor-clone/static-renderer`, a deterministic HTML rendering facade for server, edge, export, and preview workflows.

- Package: `@editor-clone/static-renderer`.
- Entry points: `renderHtml(data, options)` and `renderEditorHtml(editor)`.
- Runtime base: `@editor-clone/headless-editor`.
- The package does not mount a live contenteditable element.

## Behavior

- `renderHtml()` creates a temporary headless editor, hydrates the supplied data, serializes it through the normal data pipeline, and destroys the editor.
- `renderEditorHtml()` serializes an already-created editor-like object through its public `getData()` method.
- Plugin sets can be supplied explicitly for host builds that need more than the default headless plugin set.
- The output is deterministic for equivalent input and plugin configuration.

## Non-goals

- No browser-only observer setup.
- No hidden toolbar/UI creation.
- No bundled remote widget renderer. Future widget/static rendering must be supplied through public integrator options instead of duplicating feature engines.

## Acceptance coverage

- Unit coverage validates deterministic HTML rendering from source data, rendering an existing headless editor without UI, and destruction of internally-created editors.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.

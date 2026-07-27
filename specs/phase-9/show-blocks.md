# P9-S02 — Show Blocks

**Status:** implemented

**Architecture:** Ch. 5.2 (UI chrome)

## Behavior

Toolbar toggle adds `editor-show-blocks` on the editing root and overlays semantic block labels (`P`, `H2`, `BLOCKQUOTE`, …) on block elements via injected CSS `::before` rules. Editing-only chrome; `getData()` output is unchanged.

## Commands

- `showBlocks` — boolean toggle for label visibility

## Out of scope

- Labels inside widget internals beyond registered block views.
- Data pipeline / export styling.

## References (Class A only)

- Architecture Ch. 5.2

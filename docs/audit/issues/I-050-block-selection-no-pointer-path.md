<!-- SPDX-License-Identifier: MIT -->

# I-050 · `block-selection` is keyboard-only — no click/tap block selection path

|               |                                                       |
| ------------- | ----------------------------------------------------- |
| Severity      | 🟧 medium (UX gap; commands exist but undiscoverable) |
| Status        | open                                                  |
| Discovered by | `docs/audit/per-package/ergonomics.md`                |
| Affects       | `@editor-clone/block-selection`                          |
| Linked spec   | _none yet_                                            |

## Observation

`BlockSelectionEditing` registers 9 commands, keyboard shortcuts (Alt+Shift+↑/↓, Ctrl+Alt+Shift+↑/↓), clipboard handlers, and delete routing — but **no `mousedown` / `click` listener** anywhere in `packages/block-selection/`.

`getSelectedRootBlocks` correctly uses engine `selection.getRanges()` to detect contiguous root-level block coverage. Selection markers render on editing downcast. Native `selectionchange` is suppressed when blocks are selected.

Users can only select blocks via:

- Keyboard shortcuts
- External `editor.execute('selectBlock', …)` calls (used by `drag-handle` on gutter click)

There is no triple-click, modifier+click, or drag-to-select-blocks UX in this package.

## Why it matters

Block selection is a discoverability feature. Without a pointer pathway, the feature is invisible except to power users who know Alt+Shift+arrow chords. `drag-handle` partially covers single-block select-on-click, but multi-block selection remains keyboard-only.

## Audit-side suggestions

1. Add modifier+click (e.g. Cmd/Ctrl+click) to extend root block selection, mirroring `getSelectedRootBlocks` range math.
2. Or document that block selection is intentionally command-driven and ensure `block-toolbar` / `drag-handle` expose the affordance consistently.
3. Integration tests simulating click sequences on root blocks.

## Out of scope

- Text-range selection inside paragraphs (typing package territory).
- Cross-editor block selection.

## Promotion path

UX slice paired with `block-toolbar` / `drag-handle` polish — pointer path should agree with handle gutter semantics.

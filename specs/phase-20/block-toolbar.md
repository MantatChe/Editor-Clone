<!-- SPDX-License-Identifier: MIT -->

# Phase 20 / Slice 02 — Block Toolbar / Left Rail

## Scope

P20-S02 adds a contextual left-rail block toolbar for the current root block.

- Package: `@editor-clone/block-toolbar`.
- Default ClassicEditor integration: enabled by default after drag-handle/block-selection features.
- The toolbar is command-backed and reuses the existing block-selection movement/delete commands where possible.

## Behavior

- Shows beside the root block under the current model selection and can also follow pointer hover over editable root blocks.
- Keeps the editable focus during normal opening and pointer interaction.
- Provides a native block-type selector for `paragraph`, `heading2`, `heading3`, and `heading4` by default when those model types are registered.
- Provides actions for select, duplicate, delete, move up, move down, and copy link to block.
- Duplicate clones the selected/current root block range, strips any previous copied-link id from the clones, inserts them after the source range, and selects the cloned range.
- Delete/move actions use the block-selection command surface so keyboard selection, drag handle, and toolbar actions share the same semantics.
- Copy link assigns a stable `editor-block-*` id to the target block, downcasts it to `id` plus `data-editor-clone-block-link-id`, writes the resulting href to the clipboard when browser permission allows it, and records the last generated href on the toolbar DOM for deterministic tests.
- Closes on Escape and returns focus to the editable.
- `Alt+F9` focuses the block toolbar for keyboard users.
- Stays closed during IME composition.

## Configuration

`blockToolbar` may be `false` or an object:

```ts
{
  enabled?: boolean;
  container?: HTMLElement | null;
  offset?: number;
  types?: readonly (string | { model: string; label: string })[];
}
```

Unsupported type names are skipped; `paragraph` is restored if the configured list omits it.

## Accessibility and keyboard

- The rail host has `role="toolbar"` and the accessible label `Block toolbar`.
- Every action is a real button with a stable accessible name.
- The block-type control is a native select labelled `Block type`.
- Buttons prevent mousedown from stealing the editable selection before executing their commands.
- Escape closes the rail and restores focus to the editable unless composition is active.

## Acceptance coverage

- Unit coverage validates duplicate selection semantics, copy-link id generation/downcast/upcast, rail opening/focus/Escape behavior, block type conversion, move/duplicate/copy-link UI actions, config parsing, and composition suppression.
- Browser coverage validates ClassicEditor integration for visible rail placement, block type conversion, move/duplicate/delete actions, and persistent copy-link anchors.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.

# P18-S03 — Placeholder + Trailing Node

Status: implemented as `@editor-clone/placeholder` and `@editor-clone/trailing-node`.

## Scope

- Adds editing-only placeholder projection for empty configured model blocks.
- Uses `data-editor-clone-placeholder`, `data-editor-clone-placeholder-empty`, and `editor-placeholder` on the editing view only.
- Supports string shorthand (`placeholder: "Write…"`), per-element config (`elements` + `elementText`), and `placeholder: false` opt-out.
- Keeps placeholder text out of the model and out of data serialization.
- Adds a model post-fixer that keeps a configured editable trailing block, default `paragraph`, after terminal root-level block objects.
- Applies the trailing-node invariant after data load, paste/model insertions, deletion, undo, and redo.
- Supports `trailingNode: false` and `trailingNode.ignore` for integrations that own a custom landing policy.

## Non-goals

- No block drag handles or multi-block selection; those are P18-S04/P18-S05.
- No placeholder text inside non-empty blocks, inline widgets, or data output.
- No synthetic DOM-only trailing block: the landing block is a real model block so keyboard input, undo/redo, paste, and serialization share one invariant.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used.

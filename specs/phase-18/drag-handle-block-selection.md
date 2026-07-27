# P18-S04 — Drag Handle + Block Selection

Status: implemented as `@editor-clone/block-selection` and `@editor-clone/drag-handle`.

## Scope

- Adds root-level block selection commands for current, previous, and next selectable blocks.
- Supports paragraphs, headings, lists, tables, images, media embeds, code blocks, and future root-level block models registered in the schema.
- Projects editing-only selection markers using `data-editor-clone-block-selected` and `editor-block-selection_selected`; markers never serialize into data output.
- Adds editing-only block handle affordances using `data-editor-clone-block-handle` and gutter hit testing.
- Clicks in the handle gutter select the corresponding block without letting native DOM selection steal the editor state.
- Exposes selected-block copy/cut/delete commands; copy/cut serialize selected blocks through the data downcast pipeline.
- Owns Backspace/Delete and `deleteContent*` for selected blocks, while leaving SelectAll root selections and table-cell selections unmarked.

## Non-goals

- No physical block reordering, drag/drop movement, or keyboard move commands; that is P18-S05.
- No table-cell selection replacement; table internals keep their own selection semantics.
- No selection markers in saved data or clipboard-internal editing classes.

## Clean-room note

No the reference editor vendor implementation, documentation, or generated bundle was used.

# P18-S05 — Block Move + Drag Reordering

Status: implemented by extending `@editor-clone/block-selection` and `@editor-clone/drag-handle`.

## Scope

- Adds selected-block move commands for moving the current block selection up, down, or to an explicit root index.
- Adds `Ctrl+Alt+Shift+ArrowUp/ArrowDown` keyboard shortcuts for selected-block reordering without colliding with S04 selection shortcuts.
- Preserves the block selection after movement so follow-up copy, cut, delete, or move commands continue to operate on the same moved blocks.
- Turns handle pointer drags into root-level block reordering with editing-only dragging and drop-target markers.
- Supports single-block drags and moving an existing multi-block selection when the dragged block is already selected.

## Non-goals

- No cross-root or nested table-cell reordering; this slice only moves selectable root-level blocks.
- No external OS drag payloads for block movement; this is in-editor pointer drag reordering.

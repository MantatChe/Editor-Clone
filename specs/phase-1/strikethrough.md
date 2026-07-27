# P1-S03 — Strikethrough

## Status

Implemented after P1-S02 Underline.

## Scope

Strikethrough adds one model text attribute, `strikethrough`, and the usual editing/UI shell:

- schema allows `strikethrough` on `$text`;
- command name: `strikethrough`;
- toolbar component name: `strikethrough`;
- keystroke: `Ctrl+Shift+X` / platform-equivalent display label;
- data/editing downcast emits `<s>`;
- upcast accepts `<s>`, legacy `<strike>`, `<del>`, and `<span style="text-decoration: line-through">`.

## Canonical data shape

The canonical output element is `<s>`. Non-canonical inputs normalize on export:

- `<strike>x</strike>` → `<s>x</s>`;
- `<del>x</del>` → `<s>x</s>`;
- `<span style="text-decoration: line-through">x</span>` → `<s>x</s>`.

## Command behavior

- Collapsed selection toggles pending `strikethrough` for the next insertion.
- Collapsed selection inside an existing strikethrough run reports command value `true`.
- Toggling off at a collapsed caret inside strikethrough stores explicit pending `strikethrough: false` so typing can exit the run.
- Non-collapsed selection applies strikethrough if any selected text is not struck; it removes strikethrough if every selected text node is struck.
- After applying/removing formatting on a range, selection collapses to the range end and carries the resulting pending attribute state.

## Out of scope

- `text-decoration: underline` / underline.
- `text-decoration: overline`.
- Rich text-decoration style/color preservation.
- Semantic preservation of deletion metadata beyond boolean visual strikethrough.

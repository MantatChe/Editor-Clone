# P1-S02 — Underline

## Status

Implemented after P1-S01 Italic.

## Scope

Underline adds one model text attribute, `underline`, and the usual editing/UI shell:

- schema allows `underline` on `$text`;
- command name: `underline`;
- toolbar component name: `underline`;
- keystroke: `Ctrl+U` / platform-equivalent display label;
- data/editing downcast emits `<u>`;
- upcast accepts `<u>` and `<span style="text-decoration: underline">`.

## Canonical data shape

The canonical output element is `<u>`. Non-canonical inputs normalize on export:

- `<span style="text-decoration: underline">x</span>` → `<u>x</u>`.

## Command behavior

- Collapsed selection toggles pending `underline` for the next insertion.
- Collapsed selection inside an existing underline run reports command value `true`.
- Toggling off at a collapsed caret inside underline stores explicit pending `underline: false` so typing can exit the run.
- Non-collapsed selection applies underline if any selected text is not underlined; it removes underline if every selected text node is underlined.
- After applying/removing formatting on a range, selection collapses to the range end and carries the resulting pending attribute state.

## Out of scope

- `text-decoration: overline`.
- `text-decoration: line-through` / strikethrough.
- Rich text-decoration style/color preservation.
- Underline package splitting outside `@editor-clone/basic-styles`.

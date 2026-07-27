# P1-S01 — Italic

## Status

Implemented as the first Phase 1 inline-formatting slice after P0-S12.

## Scope

Italic adds one model text attribute, `italic`, and the usual editing/UI shell:

- schema allows `italic` on `$text`;
- command name: `italic`;
- toolbar component name: `italic`;
- keystroke: `Ctrl+I` / platform-equivalent display label;
- data/editing downcast emits `<em>`;
- upcast accepts `<em>`, `<i>`, and `<span style="font-style: italic">`.

## Canonical data shape

The canonical output element is `<em>`. Non-canonical inputs normalize on export:

- `<i>x</i>` → `<em>x</em>`;
- `<span style="font-style: italic">x</span>` → `<em>x</em>`.

When combined with Bold, canonical nesting is italic outside bold:

```html
<p>
  <em><strong>x</strong></em>
</p>
```

The reverse order must not be emitted for the same model state:

```html
<p>
  <strong><em>x</em></strong>
</p>
```

## Command behavior

- Collapsed selection toggles pending `italic` for the next insertion.
- Collapsed selection inside an existing italic run reports command value `true`.
- Toggling off at a collapsed caret inside italic stores explicit pending `italic: false` so typing can exit the run.
- Non-collapsed selection applies italic if any selected text is not italic; it removes italic if every selected text node is italic.
- After applying/removing formatting on a range, selection collapses to the range end and carries the resulting pending attribute state.

## Out of scope

- Oblique font-style preservation.
- Font family/size/style beyond the boolean italic attribute.
- Underline, strikethrough, code, and remove-formatting.

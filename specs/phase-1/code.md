# P1-S04 — Code (inline)

## Status

Implemented after P1-S03 Strikethrough.

## Scope

Inline Code adds one model text attribute, `code`, and the usual editing/UI shell:

- schema allows `code` on `$text`;
- command name: `code`;
- toolbar component name: `code`;
- no default keystroke;
- data/editing downcast emits `<code>`;
- upcast accepts `<code>`.

## Canonical data shape

The canonical output element is `<code>`:

```html
<p><code>x</code></p>
```

Nested code normalizes to one wrapper:

```html
<p>
  <code><code>x</code></code>
</p>
<!-- exports as -->
<p><code>x</code></p>
```

## Schema / attribute interaction matrix

P1-S04 treats inline code as exclusive with visual inline styles:

| Attribute pair           | Allowed on same text? | Resolution                                                                        |
| ------------------------ | --------------------- | --------------------------------------------------------------------------------- |
| `code` + `bold`          | No                    | applying `code` removes `bold`; applying `bold` skips code text                   |
| `code` + `italic`        | No                    | applying `code` removes `italic`; applying `italic` skips code text               |
| `code` + `underline`     | No                    | applying `code` removes `underline`; applying `underline` skips code text         |
| `code` + `strikethrough` | No                    | applying `code` removes `strikethrough`; applying `strikethrough` skips code text |
| `code` + `subscript`     | No                    | applying `code` removes `subscript`; applying `subscript` skips code text         |
| `code` + `superscript`   | No                    | applying `code` removes `superscript`; applying `superscript` skips code text     |

Upcast also enforces the matrix. These inputs:

```html
<p>
  <code><strong>x</strong></code>
</p>
<p>
  <strong><code>x</code></strong>
</p>
```

both normalize to:

```html
<p><code>x</code></p>
```

## Command behavior

- Collapsed selection toggles pending `code` for the next insertion.
- Toggling code on clears pending visual style attributes.
- Collapsed selection inside an existing code run reports command value `true`.
- Toggling off at a collapsed caret inside code stores explicit pending `code: false` so typing can exit the run.
- Non-collapsed selection applies code if any selected text is not code; it removes code if every selected text node is code.
- Applying code to a range removes visual style/baseline attributes from the same target range.
- After applying/removing formatting on a range, selection collapses to the range end and carries the resulting pending attribute state.

## Out of scope

- Code blocks.
- Syntax highlighting.
- Preserving visual styles inside inline code.
- A default code keystroke.

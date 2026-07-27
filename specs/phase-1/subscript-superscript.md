# P1-S05 — Subscript & Superscript

## Status

Implemented after P1-S04 Code.

## Scope

Subscript and Superscript add two mutually-exclusive model text attributes and the usual editing/UI shells:

- schema allows `subscript` and `superscript` on `$text`;
- command names: `subscript`, `superscript`;
- toolbar component names: `subscript`, `superscript`;
- no default keystrokes;
- data/editing downcast emits `<sub>` and `<sup>`;
- upcast accepts `<sub>` and `<sup>`.

## Canonical data shape

The canonical output elements are `<sub>` and `<sup>`:

```html
<p>H<sub>2</sub>O</p>
<p>x<sup>2</sup></p>
```

Nested identical wrappers normalize to a single wrapper:

```html
<p>
  <sub><sub>x</sub></sub>
</p>
<!-- exports as -->
<p><sub>x</sub></p>
```

For nested baseline wrappers with opposite meanings, upcast keeps the innermost baseline semantic because it is the most local formatting instruction:

```html
<p>
  <sub><sup>x</sup></sub>
</p>
<!-- exports as -->
<p><sup>x</sup></p>
```

## Attribute interaction matrix

| Attribute pair              | Allowed on same text? | Resolution                                                                 |
| --------------------------- | --------------------- | -------------------------------------------------------------------------- |
| `subscript` + `superscript` | No                    | applying one removes the other from the target range and pending selection |
| `code` + `subscript`        | No                    | applying `code` removes `subscript`; `subscript` skips code text           |
| `code` + `superscript`      | No                    | applying `code` removes `superscript`; `superscript` skips code text       |

If a malformed model state carries both baseline attributes, data downcast emits superscript only. Commands and upcast helpers prevent that state during normal editing/import.

## Command behavior

- Collapsed selection toggles the pending baseline attribute for the next insertion.
- Collapsed selection inside an existing matching run reports command value `true`.
- Toggling off at a collapsed caret inside a matching run stores explicit pending `false` so typing can exit the run.
- Non-collapsed selection applies the baseline if any selected text is missing it; it removes the baseline if every selected text node has it.
- Applying subscript removes superscript from the same target text and clears pending superscript.
- Applying superscript removes subscript from the same target text and clears pending subscript.
- After applying/removing formatting on a range, selection collapses to the range end and carries the resulting pending attribute state.

## Out of scope

- CSS `vertical-align: sub/super` upcast.
- Typographic OpenType feature preservation.
- A default subscript/superscript keystroke.

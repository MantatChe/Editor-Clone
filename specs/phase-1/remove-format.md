# P1-S08 — RemoveFormat

## Status

Implemented after P1-S07 Color + Highlight.

## Scope

RemoveFormat adds one command and one toolbar button:

- command name: `removeFormat`;
- toolbar component name: `removeFormat`;
- no default keystroke;
- command removes all model text attributes whose schema attribute properties include `isFormatting: true`.

## Formatting registry

The engine schema exposes a small attribute-property registry:

```ts
schema.setAttributeProperties('bold', { isFormatting: true });
schema.isFormattingAttribute('bold');
schema.getFormattingAttributes();
```

P1 inline visual features register these attributes as formatting:

- `bold`, `italic`, `underline`, `strikethrough`;
- `code`;
- `subscript`, `superscript`;
- `fontFamily`, `fontSize`;
- `fontColor`, `fontBackgroundColor`;
- `highlight`.

Future semantic attributes such as `linkHref`, comment IDs, and suggestion IDs must not set `isFormatting: true`, so RemoveFormat preserves them automatically.

## Command behavior

- Non-collapsed selection: removes formatting attributes from every selected text range.
- Partial text selection: only the selected substring loses formatting; surrounding text keeps its attributes.
- Collapsed selection: command is disabled in P1-S08 to avoid injecting synthetic formatting-exit sentinel attributes into future typed text.
- After execution, selection collapses to the original range end and pending selection formatting attributes are cleared.
- `removeFormat` has no conversion of its own; it relies on existing feature converters re-rendering after attributes are removed.

## Canonical output examples

```html
<p><strong>x</strong></p>
<!-- select x, removeFormat -->
<p>x</p>

<p>
  <span style="font-size: 28px"
    ><s
      ><u
        ><em><strong>x</strong></em></u
      ></s
    ></span
  >
</p>
<!-- select x, removeFormat -->
<p>x</p>
```

A model text node carrying `{ bold: true, linkHref: 'https://example.test' }` keeps `linkHref` after RemoveFormat; link downcast lands in P4.

## Out of scope

- Removing block formatting such as headings, alignment, indent, lists, or table styles.
- Removing future semantic attributes such as links/comments/suggestions.
- Collapsed-caret format exit; dedicated per-command toggles already cover that behavior.

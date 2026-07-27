# P2-S08 — Named Block Styles

**Status:** retroactive (reverse-engineered from `packages/style/`)

## Behavior

Users apply predefined CSS class presets to paragraphs and headings from a toolbar dropdown. Selecting the same style again toggles it off. `"Default"` removes managed classes.

## Schema additions

- Attribute: **`htmlClasses`** (space-separated class string) on `$block`

## Conversion rules

### Upcast

- On `p`, `h1`–`h6`: upcasts only when a configured definition's **full** class set is present and `definition.element` matches the view tag.
- Stores the full normalized class string from the element.

### Downcast

- Diff-based merge: removes old managed classes, adds new, preserves unrelated classes.

## Commands

- `style`:
  - args: `{ value?: string }` — definition name or `'default'`.
  - value: active definition name for block's classes + element, else `'default'`.
  - effect: `'default'` strips managed classes; named style replaces managed classes for matching element type; toggle-off when all targets already have full class set.

## UI surfaces

- Toolbar dropdown: **`style`**, label `"Style"`, includes hardcoded `"Default"` plus one option per definition.
- Skips execute while IME composing.

## Config

```ts
style: {
  definitions: Array<{ name; element; classes; label }>;
}
```

Defaults: `lead` on `p` (`editor-style-lead`), `callout` on `p`, `heading-accent` on `h2`.

## Edge cases

- Style enabled only when block maps to a view element with at least one definition.
- Applying `h2` style to paragraph selection: filtered out (no targets).
- Mutually exclusive managed classes per element type.
- Requires `HeadingEditing` plugin.

## Out of scope

- Arbitrary user-entered class names (see P8 GHS).
- Inline span classes.

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7, Ch. 7.2 (future GHS interaction)

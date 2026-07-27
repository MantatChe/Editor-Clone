# P2-S07 — Line Height

**Status:** retroactive (reverse-engineered from `packages/line-height/`)

## Behavior

Users set line height on paragraph and heading blocks from a toolbar dropdown. `'default'` removes the attribute.

## Schema additions

- Attribute: **`lineHeight`** on `$block`

## Conversion rules

### Upcast

- On `p`, `h1`–`h6`: reads `line-height` from inline style.
- Additional path on `<pre>` when `codeBlock` registered: may set both `lineHeight` and `language` on upcast.

### Downcast

- Valid value → merges `line-height` into style.
- `'default'` or invalid → removes `line-height` from style.

## Commands

- `lineHeight`:
  - args: `{ value?: string | number }`
  - value: first block's attribute or `'default'`.
  - effect: sets attribute when value is in configured options; `'default'` removes attribute.

## UI surfaces

- Toolbar dropdown: **`lineHeight`**, label `"Line height"`.
- Skips execute while IME composing.

## Config

```ts
lineHeight: {
  options: ['default', '1', '1.15', '1.5', '2']; // plus custom safe values
}
```

Safe values match `/^(?:normal|(?:[0-9]+(?:\.[0-9]+)?)(?:%|px|em|rem)?)$/i` with numeric range `(0, 10]`.

## Edge cases

- Command value not in options → coerced to `'default'`.
- **AMBIGUOUS — needs human decision:** `<pre>` upcast via line-height plugin uses language default `'plain'` while code-block plugin uses `'plaintext'`.

## Out of scope

- Line height on inline spans.
- Per-list-item line height.

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7

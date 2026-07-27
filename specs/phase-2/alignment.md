# P2-S05 — Block Alignment

**Status:** retroactive (reverse-engineered from `packages/alignment/`)

## Behavior

Users set horizontal alignment on paragraph and heading blocks via a toolbar dropdown.

## Schema additions

- Attribute: **`alignment`** on `$block`
- Values: `left`, `right`, `center`, `justify`

## Conversion rules

### Upcast

- On `p`, `h1`–`h6`: reads `text-align` style first, then `ck-align-{value}` class.

### Downcast

- Config **`output: 'style'`** (default): writes `style="text-align:{value}"`, strips align classes.
- Config **`output: 'class'`**: writes `ck-align-{value}` class, strips `text-align` from style.
- Removed alignment strips both class and style.

## Commands

- `alignment`:
  - args: `{ value?: AlignmentValue }`
  - value: first selected block's alignment, default `left`.
  - effect: sets `alignment` on all selected blocks that allow the attribute.

## UI surfaces

- Toolbar dropdown: **`alignment`**, label `"Alignment"`.
- Skips execute while IME composing.

## Config

```ts
alignment: {
  options: ['left', 'center', 'right', 'justify'],
  output: 'style' | 'class'  // default 'style'
}
```

## Edge cases

- Invalid alignment value → no-op.
- Upcast returns null when no alignment detected (delegates to other converters).

## Out of scope

- Vertical alignment.
- Table cell alignment (P5).

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7

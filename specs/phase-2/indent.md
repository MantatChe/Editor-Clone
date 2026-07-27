# P2-S06 — Block Indentation

**Status:** retroactive (reverse-engineered from `packages/indent/`)

## Behavior

Users increase or decrease block indent level on paragraphs and headings. Indent is stored as a numeric level mapped to `margin-left` in data output.

## Schema additions

- Attribute: **`indent`** on `paragraph`, `heading1`–`heading6` (when registered)
- Value: integer `0` … `max` (level 0 removes attribute)

## Conversion rules

### Upcast

- Reads `margin-left` from inline style; converts to level via `amount / offset` with matching unit.

### Downcast

- Level > 0: `margin-left: {level * offset}{unit}` merged into style.
- Level 0: removes `margin-left` declaration.

## Commands

- `indent`: increases level by 1, clamped to `max`.
- `outdent`: decreases level by 1, clamped to 0.
- Enabled when any selected block can move in that direction.

## UI surfaces

- Toolbar buttons: **`indent`** (`"Increase indent"`), **`outdent`** (`"Decrease indent"`).
- Skips execute while IME composing.

## Config

```ts
indent: {
  offset: 40,      // default, must be > 0
  unit: 'px',      // px | em | rem
  max: 7           // integer >= 1
}
```

## Edge cases

- Schema extension runs in `init` and `afterInit` for late-registered heading plugins.
- Wrong CSS unit on upcast → level 0 → attribute not set.

## Out of scope

- List indent (P3 `listIndent` attribute).
- First-line / hanging indent.

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7

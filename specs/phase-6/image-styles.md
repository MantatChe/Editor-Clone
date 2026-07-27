# P6-S07 — Image Styles

**Status:** implemented

## Behavior

Configurable display presets (full width, side, align left/right/center) toggle a model **`imageStyle`** attribute and corresponding data/editing classes.

## Schema additions

- Attribute: **`imageStyle`** on `image` (and optionally `imageInline` — **AMBIGUOUS — needs human decision**)

## Commands

- `imageStyle` — applies named preset from config.

## Config

```ts
image: {
  styles: Array<{ name, title, className, … }>
}
```

## Interaction with P6-S03

- `width` and `imageStyle` independent; downcast merges without override.

## References (Class A only)

- Architecture: Ch. 3.7, Ch. 5.2

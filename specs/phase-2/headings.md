# P2-S01 — Headings

**Status:** retroactive (reverse-engineered from `packages/heading/`)

## Behavior

Users convert selected text blocks between paragraph and configured heading levels via a toolbar dropdown. The command renames block elements in place while preserving inline content and selection offset.

## Schema additions

- Model elements: `heading1` … `heading6` (only levels present in config), each inheriting `$block`.
- `paragraph` remains the default non-heading target (registered by Paragraph plugin, not Heading).

## Conversion rules

### Upcast (View → Model)

- Each configured `<hN>` / `<p>` maps to the corresponding model name.
- Children pass through `flattenInlineParagraphWrappers`.

### Downcast (Model → View)

- **Data:** `<option.view>` with optional `class` from config.
- **Editing:** same view name with `class: option.class ?? editor-{model}`.

## Commands

- `heading`:
  - args: `{ value?: string }` — target model name; defaults to `paragraph`.
  - isEnabled when: at least one selected text block can convert.
  - value: first selected block's model name if allowed, else `paragraph`.
  - effect: renames selected top-level text blocks; skips blocks that fail schema checks.

## UI surfaces

- Toolbar dropdown: **`heading`**, label `"Heading"`.
- Skips execute while IME composing.

## Config

```ts
heading: {
  options: Array<{ model; view; title; class? }>;
}
```

Default options: `paragraph/p`, `heading2/h2`, `heading3/h3`, `heading4/h4`. Normalization enforces matching model/view digits and deduplicates entries.

## Edge cases

- Multi-range selection: collects blocks across ranges, deduped.
- Invalid `value` → execute no-op.
- Range spanning different parents → skipped block.

## Out of scope

- Heading styles (P2-S08 `style` plugin).
- Auto-numbering or TOC.

## References (Class A only)

- Architecture: Ch. 3.2 (Model), Ch. 3.7 (Conversion)

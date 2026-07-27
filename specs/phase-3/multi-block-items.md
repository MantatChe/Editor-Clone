# P3-S02 — Multi-Block List Items

**Status:** retroactive (reverse-engineered from `packages/list/src/multiblock/`)

## Behavior

List items may contain real block elements (paragraphs, headings, code blocks, nested lists) when HTML carries explicit block children inside `<li>`. Simple inline-only items keep compact `listItem > $text` shape.

## Schema additions

- Extends **`$block`** → `allowIn: listItem`
- Extends **`list`** → `allowIn: listItem` (nested lists)

Registered via `registerListMultiblockSchema` without List depending on feature packages.

## Conversion rules

### Upcast

- `normalizeListItemChildren`: if `<li>` has explicit block tags (`p`, `h1`–`h6`, `pre`, `blockquote`, `ul`, `ol`, …), preserve blocks; adjacent inline runs wrapped in `paragraph`.

### Downcast

- Converts block children inside `listItem` through standard block downcast.

## Edge cases

- Inline-only items unchanged from P3-S01 path.
- Stranded inline text among blocks wrapped into paragraph model nodes.

## Out of scope

- Table inside list item (schema may reject until explicitly extended).

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7

# P2-S02 — Block Quote

**Status:** retroactive (reverse-engineered from `packages/block-quote/`)

## Behavior

Users wrap selected blocks in a block quote or unwrap them. Nested quotes are supported. Pressing Enter in an empty quote exits to a new paragraph after the quote.

## Schema additions

- Element: **`blockQuote`**
  - `allowIn`: `$root`, `blockQuote`
  - `allowChildren`: `paragraph`, `heading1`–`heading6`, `blockQuote`
  - `isBlock: true`

## Conversion rules

### Upcast

- `<blockquote>` → `blockQuote`; inline-only children normalized into `paragraph`.

### Downcast

- **Data:** `<blockquote>`
- **Editing:** `<blockquote class="editor-block-quote">`

## Commands

- `blockQuote`:
  - args: `{ forceValue?: boolean }`
  - value: `true` when selection is inside a quote.
  - effect: wrap, partial unwrap, or full unwrap depending on selection scope; `forceValue: true` always wraps.

## UI surfaces

- Toolbar toggle: **`blockQuote`**, label `"Block quote"`.
- Skips execute while IME composing.

## Edge cases

- Empty quote + Enter: removes empty paragraph, inserts new paragraph after quote, removes empty quote shell.
- Partial unwrap splits nested quote structure; trailing content may move to sibling quote.
- Nested quotes: `forceValue: true` wraps even when already inside a quote.

## Out of scope

- Citation metadata or attribution lines.

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7

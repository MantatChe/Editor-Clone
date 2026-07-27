# P3-S01 — Basic Lists

**Status:** retroactive (reverse-engineered from `packages/list/`)

## Behavior

Users toggle bulleted or numbered lists on selected blocks. Nested lists use flat `list` container with `listItem` children carrying indent and type attributes.

## Schema additions

- **`list`**: block container, `allowIn: $root`, children `listItem` only.
- **`listItem`**: `allowIn: list`, children `$text` and `$inlineObject`, attributes `listType`, `listIndent`.

## Conversion rules

### Upcast

- `<ul>` / `<ol>` → `list` with `listType`; `<li>` → `listItem` with nested stack normalization.

### Downcast

- Rebuilds nested `<ul>`/`<ol>` from flat items using indent stack (`listconversion.ts`).

## Commands

- `bulletedList`, `numberedList` — toggle list type on selection; merge/split list containers.

## UI surfaces

- Toolbar toggles: **`bulletedList`**, **`numberedList`**.

## Edge cases

- List post-fixer normalizes orphan items and type consistency.
- Tab/Shift+Tab adjust indent at keyboard (when registered).
- Structural render repair after model changes.

## Out of scope

- Multi-block list items (P3-S02), todo lists (P3-S03), marker styles (P3-S04), start/reversed (P3-S05), legal numbering (P3-S06).

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7

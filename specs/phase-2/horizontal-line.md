# P2-S03 — Horizontal Line

**Status:** retroactive (reverse-engineered from `packages/horizontal-line/`)

## Behavior

Users insert a horizontal rule block at the cursor. A following paragraph is always inserted for caret continuity.

## Schema additions

- Element: **`horizontalLine`**, inherits `$blockObject` (no children, no attributes).

## Conversion rules

### Upcast

- `<hr>` → `horizontalLine`

### Downcast

- **Data:** empty `<hr>`
- **Editing:** `<hr>` with `class=editor-horizontal-line`, `data-editor-clone-horizontal-line=true`, `contenteditable=false`, `role=separator`, `aria-label=Horizontal line`

## Commands

- `horizontalLine`:
  - isEnabled when: schema allows `horizontalLine` in resolved insertion parent.
  - effect: inserts `horizontalLine` after nearest top-level block (or at root offset), then inserts trailing `paragraph` and moves selection there.

## UI surfaces

- Toolbar button: **`horizontalLine`**, label `"Horizontal line"`.
- Skips execute while IME composing.

## Edge cases

- Insertion parent walks up past enclosing `paragraph` to find valid container.
- Silent abort if schema check fails.

## Out of scope

- Styled HR variants or decorative separators.

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7

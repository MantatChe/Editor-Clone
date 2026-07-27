<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/enter` — Per-file audit

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`.

## Headline

Density tier: **🟥** (66 src LOC, 6 tests, test:src 1.18). After deep-read: **🟧 — small but correct**. The package is intentionally narrow; "splits the block on Enter" is the entire responsibility.

## File-by-file inventory

| File       | LOC | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | --: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts` |   — | Re-export                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `enter.ts` |  66 | `Enter` plugin: listens to `beforeinput insertParagraph` **and** `keydown Enter`; **double-listening on purpose** because some browsers / IME paths don't dispatch `beforeinput insertParagraph` reliably. `_splitBlock` walks ancestors to find the nearest `schema.isBlock` element, **stops at `schema.isLimit`** boundaries so Enter doesn't escape a table cell or block-object. Only splits if `position.parent === block` (refuses to split when caret is inside a nested inline element). |

## Sub-feature checklist (Enter row)

| Sub-feature                            | Status       | Notes                                                   |
| -------------------------------------- | ------------ | ------------------------------------------------------- |
| Enter command (split block)            | ✅           | Conservative position check                             |
| Shift+Enter (hard break)               | ✅ delegated | Skipped by `Enter`, picked up by `hard-break` package   |
| `beforeinput insertParagraph` dispatch | ✅           | preventDefault + split                                  |
| Keydown Enter fallback                 | ✅           | For browsers / IME paths where beforeinput doesn't fire |
| IME composition guard                  | ✅           | Both `event.isComposing` and `view.isComposing` checked |
| `isLimit` boundary respected           | ✅           | Won't escape table cell                                 |

## Real gaps

1. **Enter inside a heading** — does it stay heading or become paragraph? Not handled here; depends on `heading` package to override. Verify cross-package.
2. **Enter on an empty list item** — should outdent / exit the list. Lives in `list` package.
3. **`position.parent !== block` early-return is conservative**: if the caret is at the very end of a `<paragraph>` inside a `<strong>` wrapper, `position.parent` might be `strong` not `paragraph`. May skip valid splits. Worth a test fixture.
4. **No "trailing paragraph after split"** invariant — if Enter splits the last block and the user wants a fresh trailing paragraph after a block-object that follows, the `trailing-node` package should handle, but isn't tested in tandem.

## Test coverage (6 cases)

Strong for the size: beforeinput happy path, keydown happy path, composition guard, Shift+Enter delegation, non-paragraph inputType ignored, nested non-block child early-return.

## Verdict

**🟧 — correct and small.** No action needed. Cross-package Enter-inside-heading test would close the only meaningful uncertainty.

<!-- SPDX-License-Identifier: MIT -->

# I-052 · `@editor-clone/invisible-characters`: DOM overlay controller under-tested (5 tests / 1184 LOC)

|               |                                                            |
| ------------- | ---------------------------------------------------------- |
| Severity      | 🟧 medium (visual feature; positioning regressions silent) |
| Status        | open                                                       |
| Discovered by | `docs/audit/per-package/ergonomics.md`                     |
| Affects       | `@editor-clone/invisible-characters`                          |
| Linked spec   | _none yet_                                                 |

## Observation

`packages/invisible-characters/` ships **1,184 LOC** across 10 source files and **5 unit tests**.

The package uses a **DOM overlay layer** (not the CSS Custom Highlight API):

- `InvisibleCharactersController` creates a sibling `div.editor-invisible-characters-layer`
- `collectInvisibleCharacterMarkers` walks the editable DOM
- `measureMarkerPoint` uses `Range.getClientRects()` with virtual-marker fallback when geometry is zero

Tests cover marker collection rules, style injection, and toggle without changing serialized data. **`measureMarkerPoint`, scroll/resize refresh, layer host `position: relative` injection, and classic-editable host resolution are untested.**

Ratio: ~237 LOC per test — worst in the P20 ergonomics batch after `drag-handle`.

## Why it matters

Invisible-character overlays are pure visual/debugging UX — but wrong marker positions (scroll offset bugs, virtual markers on empty lines) erode trust in the feature. Regressions in `measureMarkerPoint` would not surface in CI.

## Audit-side suggestions

1. Table-drive `measureMarkerPoint` with mocked `getBoundingClientRect` / `getClientRects`.
2. Test scroll + resize listener triggers `scheduleRefresh`.
3. Test layer teardown restores container `position` style.
4. Optional: evaluate CSS Custom Highlight API fallback for browsers that support it (separate spec).

## Out of scope

- Enabling overlays in headless editors without DOM (feature is classic-DOM scoped by design).

## Promotion path

Test-only PR — high ROI, no behavior change required.

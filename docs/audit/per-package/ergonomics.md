<!-- SPDX-License-Identifier: MIT -->

# Ergonomics — `hard-break` / `gap-cursor` / `placeholder` / `trailing-node` / `block-selection` / `details` / `admonition` / `invisible-characters` / `drag-handle`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the nine P20 ergonomics packages.

## Headline

| Package                |  Files |        LOC |  Tests | Auto | Real                                              |
| ---------------------- | -----: | ---------: | -----: | ---- | ------------------------------------------------- |
| `hard-break`           |      7 |        556 |     10 | 🟧   | 🟧 ✅                                             |
| `gap-cursor`           |      6 |      1,464 |      9 | 🟦   | **🟧** (private renderer bridge, DOM hit-testing) |
| `placeholder`          |      5 |        508 |      7 | 🟧   | 🟧 ✅                                             |
| `trailing-node`        |      4 |        340 |      8 | 🟥   | **🟧** ↑ (small but complete post-fixer)          |
| `block-selection`      |      7 |      1,676 |     11 | 🟦   | **🟧** (keyboard-first; no click path)            |
| `details`              |     10 |      1,642 |     11 | 🟦   | **🟧 leaning 🟩** ↑                               |
| `admonition`           |     10 |      2,046 |     12 | 🟦   | 🟧 ✅                                             |
| `invisible-characters` |     10 |      1,184 |      5 | 🟧   | **🟧** (overlay math; thin tests)                 |
| `drag-handle`          |      5 |      1,116 |      4 | 🟧   | **🟧** (mouse-only reorder)                       |
| **TOTAL**              | **64** | **10,532** | **77** |      |                                                   |

10,532 LOC with 77 tests ≈ one test per 137 LOC — better than the block-formatting batch average, but the three largest packages (`gap-cursor`, `block-selection`, `invisible-characters`) lean on DOM geometry and private view bridges that are under-exercised in unit tests.

## Per-package deep dive

### `hard-break` (556 LOC, 10 tests, 🟧)

**Model:** inline object `hardBreak` (`inheritTypesFrom: '$inlineObject'`, `allowIn: '$block'`). Downcast emits `<br>` on both data and editing pipelines.

**Shift+Enter / `insertLineBreak`:** Dual wiring at `priorities.highest` on `keydown` (Shift+Enter) and `beforeinput` (`insertLineBreak`). IME-safe: both handlers bail when `isComposing`. A `_suppressNextBeforeInput` flag prevents double-insert when keydown and beforeinput fire for the same gesture.

**Text split logic:** `insertHardBreakAtPosition` splits the caret text node in-place (preserves inline attributes on both sides) rather than delegating to generic typing — correct for mid-word `<br>` insertion.

**Code-block delegation:** When the caret is inside `codeBlock`, Shift+Enter routes to `insertLineBreakIntoCodeBlock` (literal `\n` text) instead of a `hardBreak` object. Prevents invalid `<pre><br></pre>` semantics.

**Command:** `InsertHardBreakCommand` mirrors the input path; `_checkEnabled` rejects code blocks and schema-denied parents.

**Gaps:** No multi-root test (only `main`). Markdown GFM `\\\n` round-trip is covered; no explicit test for consecutive hard breaks or hard break at block end before a block object.

### `gap-cursor` (1,464 LOC, 9 tests, 🟦 → 🟧)

**Purpose:** Lets the caret land in "gaps" between root-level block objects (images, tables, media embeds) where native contenteditable selection would snap into adjacent text blocks.

**Selection model:** Uses collapsed model positions on `$root` between siblings — not a separate selection type. `findGapCursorContext` resolves before/after block objects; `_activeGap` + `_preferredSide` stabilize selection when the browser echoes an adjacent text caret.

**Visual marker:** Editing-only view attributes `data-editor-clone-gap-before` / `data-editor-clone-gap-after` on the target object; refreshed on `change:range`, `change:data`, and `before:forceRender`.

**Input:** Arrow keys move between gaps and text boundaries; Enter / printable keys insert a new `paragraph` at the gap offset; pointer down/up on block objects uses vertical midpoint to pick before/after side (`POINTER_HIT_TOLERANCE_PX = 16`).

**Fragility cluster (I-049):**

- Reads `_getRenderer()`, `_getDomRoot()`, `viewElement._domElement` — underscore-prefixed view internals.
- `_setUserInitiatedSelection(false)` and `_setRendererOutput(true/false)` to fight native selection echo — same pattern as `block-selection` and `drag-handle`.
- DOM hit-testing iterates all root children on every pointer event; no spatial index.

**Compared to `code-block`'s highlight path:** also DOM-math-heavy, but gap-cursor's correctness is selection-critical (wrong echo = caret jumps).

### `placeholder` (508 LOC, 7 tests, 🟧)

**Scope:** Editing-only. Never serializes placeholder text into data HTML.

**Config surface:** `string` shorthand (paragraph only), `false` off-switch, or `{ text, elements, elementText, enabled }`. Default: `"Type here…"` on `paragraph`. Element names validated with `/^[A-Za-z][A-Za-z0-9_-]*$/`.

**Refresh strategy:** `change:data` listener walks all roots (`getRootNames()`) and recursively refreshes configured elements. Insert hooks on editing downcast for each configured model name.

**View projection:** Sets `data-placeholder`, `data-editor-clone-empty`, and toggles `editor-placeholder` class token on the mapped view element.

**Multi-root:** Code supports multiple roots; tests only exercise `main`. Nested empty blocks inside containers are refreshed recursively.

### `trailing-node` (340 LOC, 8 tests, 🟥/🟧)

**Pattern:** Classic post-fixer via `model.registerPostFixer`. Runs after every model change batch.

**Policy:** When the last child of a configured root is a terminal block object (`schema.isBlock && schema.isObject`, not in `ignore` set), append a configurable editable block (default `paragraph`). Empty roots get a paragraph + caret at offset 0.

**Selection preservation:** `shouldMoveSelectionToTrailingNode` only moves the caret when the user was inside/on the terminal object — avoids hijacking unrelated selections.

**Config:** `enabled`, `block`, `roots`, `ignore`. Validates element names with the same regex as placeholder.

**Complete for scope:** No UI; pure model hygiene. 8 tests for 340 LOC is healthy density.

### `block-selection` (1,676 LOC, 11 tests, 🟦 → 🟧)

**Selection mechanism:** Uses engine `selection.getRanges()` — not a parallel selection store. `getSelectedRootBlocks` detects when both range endpoints sit on the same `$root` and fully cover contiguous root-level blocks between offsets.

**Commands (9):** select block, previous/next adjacent, delete, copy, cut, move up/down, move to index. Clipboard writes custom HTML via a temporary model document + data downcast sync.

**Keyboard:** Alt+Shift+↑/↓ for adjacent block select; Ctrl+Alt+Shift+↑/↓ for reorder. Backspace/Delete and `beforeinput` delete types route to `deleteSelectedBlocks` when blocks are selected.

**Editing markers:** `data-editor-clone-block-selected` attribute + CSS classes on downcast; integrates `EDITOR_WIDGET_SELECTED_CLASS` for widget blocks.

**Native selection suppression:** Stops `selectionchange` when blocks are selected and the change wasn't user-initiated — prevents the browser from collapsing the fake root-level range.

**Real gap (I-050):** No `mousedown` / click handler for block selection. Users must use keyboard shortcuts or external callers (`SELECT_BLOCK_COMMAND`). Contrast with `drag-handle`, which selects on handle click. Multi-block click-drag selection is absent.

**Move/serialize:** `serializeRootBlocks` clones blocks into a throwaway document — clever, but untested against nested inline markup edge cases.

### `details` (1,642 LOC, 11 tests, 🟦 → 🟧 leaning 🟩)

**Schema:** Three model elements — `details` (block, selectable, `collapsed` attribute), `detailsSummary` (limit, inline content), `detailsContent` (limit, paragraphs + nested details). Post-fixer enforces summary+content structure.

**Collapse semantics:** Model attribute `collapsed: true` when HTML `<details>` lacks `open`. Editing downcast toggles `open` / `data-editor-clone-details-collapsed`; data downcast only emits `open` when `serializeCollapsed: true` in config.

**Upcast fidelity:** Parses native `<details><summary>` structure. Missing summary → injects `"Summary"`. Body children normalized via `normalizeBodyChildren` (inline buffer → paragraph, nested blocks pass through) — same pattern as block-quote.

**afterInit hook:** Extends every root-allowed block schema entry to also `allowIn: detailsContent` — tables, headings, etc. work inside collapsible bodies without per-plugin patches.

**Conversion split:** Data pipeline builds semantic `<details>` tree manually; editing pipeline uses editable summary/content elements with ARIA labels.

**Gaps:** No clipboard/paste test for `<details>` HTML from external sources. Toggle collapse UI exists (`DetailsUI`) but keyboard-only collapse command tested; no `<summary>` click integration test in this package.

### `admonition` (2,046 LOC, 12 tests, 🟦 → 🟧)

**Schema:** Parallel to details — `admonition` / `admonitionTitle` / `admonitionContent`. Attributes: `type`, optional `icon`. Allowed inside `$root`, nested admonition content, and `detailsContent`.

**Type system:** `readAdmonitionConfig` merges user definitions with defaults: note, tip, warning, danger, info. Types normalized to `/^[a-z][a-z0-9_-]{0,39}$/`.

**Styling (not filed):** `installAdmonitionStyles` hardcodes border-left colors per type (`--tip` green, `--warning` amber, etc.) in injected CSS — not driven by config/theme tokens. Icons are config-overridable; colors are not.

**Commands:** insert with type/title/body; setType on selected admonition. Post-fixer mirrors details structure repair.

**Conversion:** Separate data vs editing downcast with semantic class markers on editing views.

### `invisible-characters` (1,184 LOC, 5 tests, 🟧)

**Approach:** DOM overlay layer — **not** the CSS Custom Highlight API used by `code-block`. A `position: relative` host gets an absolutely positioned sibling `div.editor-invisible-characters-layer` with per-character `<span>` markers positioned via `Range.getClientRects()`.

**Detection:** `collectInvisibleCharacterMarkers` walks the editable DOM tree. Rules cover space, tab, nbsp, narrow nbsp, ZWSP/ZWNJ/ZWJ, word joiner, BOM, soft hyphen, `<br>`, and paragraph-end ¶ on `P/H1–H6/LI` and container tags.

**Controller:** Toggle command sets root class on both view root and classic editable host; schedules refresh on model/view changes. Markers are `aria-hidden`, `contenteditable=false`.

**Classic-editor coupling:** `resolveClassicEditableHost` — overlay targets the classic editable element, not a generic headless host.

**Test debt (I-052):** 5 tests for 1,184 LOC. Marker collection rules are tested; the controller's `measureMarkerPoint` / scroll / resize / virtual-marker fallback paths are not table-driven.

### `drag-handle` (1,116 LOC, 4 tests, 🟧)

**Depends on:** `BlockSelectionEditing` for `SELECT_BLOCK_COMMAND` and `MOVE_SELECTED_BLOCKS_TO_COMMAND`.

**Affordance:** Editing-only `data-editor-clone-drag-handle` attribute + CSS class on every root-level selectable block. Handle hit zone: left gutter (`gutterPx` outside, `insidePx` inside block left edge).

**Drag flow:** mousedown in gutter → track mousemove past threshold → show drop before/after markers → mouseup executes move. Escape cancels. Non-drag click selects block via command.

**Block discovery:** `rootBlockModelNames` scans all registered block schema definitions — generic, not hardcoded tag list.

**Gaps (I-051):** Mouse events only — no `pointerdown` / touch handlers. No `dataTransfer` / HTML5 DnD — cannot drop blocks across editors (same-editor reorder only, which is acceptable, but touch users get nothing). 4 tests don't simulate drag threshold or drop index math.

## Real gaps

### Cross-package

1. **Private view/renderer bridges** — `gap-cursor`, `drag-handle`, and `block-selection` all call `_getRenderer()`, `_domElement`, `_setUserInitiatedSelection`. Engine refactors will break ergonomics silently. **I-049**.
2. **`setClassToken` duplication** — placeholder, block-selection, drag-handle, and several other packages copy the same class-token merge helper. Minor; not filed separately (see I-015/I-018 cluster).

### Per-package

| Package                | Gap                                                             | Issue  |
| ---------------------- | --------------------------------------------------------------- | ------ |
| `gap-cursor`           | Private APIs + DOM hit-test loop on every pointer event         | I-049  |
| `block-selection`      | No pointer/click pathway to select blocks; keyboard-only        | I-050  |
| `drag-handle`          | Mouse-only; no touch/pointer path                               | I-051  |
| `invisible-characters` | 5 tests / 1,184 LOC; overlay positioning fragile on scroll/zoom | I-052  |
| `admonition`           | Type colors hardcoded in CSS injection, not config/theme        | _note_ |
| `details`              | No paste-from-clipboard fidelity test                           | _note_ |
| `placeholder`          | Multi-root supported in code, untested                          | _note_ |

## Sub-feature checklist

| Sub-feature                            | Package              | Status | Notes                                    |
| -------------------------------------- | -------------------- | ------ | ---------------------------------------- |
| Shift+Enter hard break                 | hard-break           | ✅     | IME-safe dual handler                    |
| `<br>` round-trip                      | hard-break           | ✅     | data + paste + Markdown                  |
| Code-block line break delegation       | hard-break           | ✅     | literal `\n`, not `<br>` object          |
| Gap caret between block objects        | gap-cursor           | ✅     | keyboard + pointer                       |
| Gap visual marker                      | gap-cursor           | ✅     | before/after attributes                  |
| Empty-editor placeholder               | placeholder          | ✅     | editing-only                             |
| Multi-root placeholder refresh         | placeholder          | ⚠️     | coded, not tested                        |
| Trailing paragraph after block objects | trailing-node        | ✅     | post-fixer                               |
| Multi-block root selection             | block-selection      | ⚠️     | ranges-based; keyboard only              |
| Block copy/cut/delete/move             | block-selection      | ✅     | 9 commands                               |
| Collapsible details                    | details              | ✅     | schema + toggle                          |
| Details paste fidelity                 | details              | ⚠️     | upcast tested via setData, not clipboard |
| Admonition type variants               | admonition           | ✅     | 5 defaults + custom config               |
| Themeable admonition colors            | admonition           | ❌     | hardcoded CSS                            |
| Show whitespace / ZWSP                 | invisible-characters | ✅     | overlay markers                          |
| CSS Custom Highlight API               | invisible-characters | ❌     | uses DOM overlay instead                 |
| Block drag reorder                     | drag-handle          | ⚠️     | mouse gutter drag only                   |
| Touch drag                             | drag-handle          | ❌     | no pointer/touch handlers                |

## Verdict

- **`hard-break`**, **`placeholder`**, **`trailing-node`**: **🟧 ✅** — focused, well-tested for their size. Trailing-node is the cleanest post-fixer in this batch.
- **`details`**, **`admonition`**: **🟧 leaning 🟩** — rich nested-block schema with post-fixers and conversion splits; admonition colors should become config-driven eventually.
- **`gap-cursor`**, **`block-selection`**, **`invisible-characters`**, **`drag-handle`**: **🟧 with real debt** — functional, but DOM/private-API coupling and thin pointer/touch/overlay test coverage. **Four issues filed: I-049 – I-052.**

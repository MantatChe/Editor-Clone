<!-- SPDX-License-Identifier: MIT -->

# Page management — `document-outline` / `table-of-contents` / `footnote` / `page-break` / `pagination` / `content-minimap`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the six P13 page-management packages.

## Headline

| Package             |  Files |       LOC |  Tests | Auto | Real                                            |
| ------------------- | -----: | --------: | -----: | ---- | ----------------------------------------------- |
| `document-outline`  |     10 |       468 |     10 | 🟧   | 🟧 ✅                                           |
| `table-of-contents` |     11 |       574 |      7 | 🟧   | 🟧 ✅ (reuses outline walker)                   |
| `footnote`          |     10 |       582 |      6 | 🟧   | 🟧 ✅ (no ref-click navigation)                 |
| `page-break`        |      8 |       283 |      5 | 🟥   | **🟧** ↑ (small, complete block object)         |
| `pagination`        |     10 |       558 |      9 | 🟧   | **🟧** ⚠️ (ignores `pageBreak` inserts — I-034) |
| `content-minimap`   |     10 |       553 |      7 | 🟧   | 🟧 ✅ (DOM-clone preview, not model headings)   |
| **TOTAL**           | **59** | **3,018** | **44** |      |                                                 |

3,018 LOC across six packages with 44 tests ≈ **0.015 tests/LOC**. The batch is functionally coherent — outline/TOC share heading projection, page-break/pagination share print metaphors — but **pagination and page-break are not wired together**, and **four packages subscribe to raw `change:data` without throttling** (I-036 cluster).

## Cross-package pattern: heading projection vs. DOM preview

Three packages surface a “document summary,” but only two share code:

| Package             | Data source                                                           | Shared walker?                              |
| ------------------- | --------------------------------------------------------------------- | ------------------------------------------- |
| `document-outline`  | Model: `collectOutlineEntries`                                        | **Exporter** — walks `heading1`–`heading6`  |
| `table-of-contents` | Model: imports `collectOutlineEntries` + `scrollModelElementIntoView` | **Consumer** — filters by `maxHeadingLevel` |
| `content-minimap`   | DOM: clones editable child nodes                                      | **Independent** — no model heading walk     |

`table-of-contents` is the good citizen: `tocentries.ts` delegates to `@editor-clone/document-outline` instead of duplicating the heading regex walker. `content-minimap` takes a different path entirely — `renderMinimapPreview` deep-clones the editable’s DOM on every layout refresh. That is appropriate for a pixel-scaled preview but means minimap content can drift from model truth when editing downcast differs from data downcast.

## Per-package deep dive

### `document-outline` (468 LOC, 10 tests, 🟧)

**Role:** Sidebar panel listing document headings with click-to-scroll navigation.

**Core utility — `collectOutlineEntries`** (`outlineentries.ts`): walks the model tree depth-first; matches `/^heading([1-6])$/`; extracts plain text recursively from child text/elements. Returns `{ level, text, element }[]` in document order. Exported for reuse by `table-of-contents`.

**Controller — `DocumentOutlineController`:** On `start()`, listens to `model.change:data` and calls `_refresh()` unconditionally (no visibility gate, no rAF coalescing). Recomputes the full heading list and notifies subscribers. Visibility is a separate flag toggled by command/UI.

**Navigation — `scrollModelElementIntoView`:** Maps model element → view → DOM, `scrollIntoView({ behavior: 'smooth' })`, then sets selection at offset 0 inside the heading. Shared export consumed by TOC click handling.

**Plugin split:** `DocumentOutlineEditing` (command + controller lifecycle), `DocumentOutlineUI` (panel view bound to controller updates), styles installer. Command toggles panel visibility via controller.

**Tests:** Cover `collectOutlineEntries` ordering/levels, style installation, command toggle, panel rendering, scroll helper. Solid for the walker size; no perf/regression tests for rapid typing.

### `table-of-contents` (574 LOC, 7 tests, 🟧)

**Model:** `$blockObject` `tableOfContents` with optional `maxHeadingLevel` attribute (1–6, default 6).

**Entry collection:** `collectTocEntries(editor, tocElement)` calls shared `collectOutlineEntries(root)`, filters out the TOC element itself (prevents self-reference if headings were nested inside — they aren’t by schema), and caps level via `readMaxHeadingLevel`.

**Reactive refresh:** `TableOfContentsEditing.afterInit` registers `change:data → refreshAllTableOfContentsWidgets`. Each refresh walks the model for TOC blocks, re-collects entries, and rewrites the editing-view `<ol>` via `appendNestedListItemsInView`. Nested list structure mirrors heading hierarchy.

**Click navigation:** `tocclick.ts` listens on editing view `click`, resolves `li` + `data-toc-entry-index`, maps back to model TOC, re-collects entries (same frame), calls shared `scrollModelElementIntoView`. Correct but re-walks headings on every click.

**Conversion:** Separate data vs. editing downcast — data emits static HTML nav; editing emits live widget with refreshable list. Upcast recognizes marker class / nav structure.

**Tests:** Insert command, nested list rendering, max-level filter, click scroll (integration). Light on conversion round-trip edge cases.

### `footnote` (582 LOC, 6 tests, 🟧)

**Schema — three elements:**

- `footnoteReference` — `$inlineObject` in `$block`, carries `footnoteId` attribute.
- `footnoteSection` — `$block` at `$root`, contains items only.
- `footnoteItem` — `$block` in section, `footnoteId` + single `paragraph` child.

**Numbering:** Document-order walk via `collectFootnoteReferenceOrder` → `resolveFootnoteNumber(id, order)` → 1-based label. **Not stored as a model attribute** — recomputed on every `change:data` in `afterInit` via `refreshFootnoteReferenceLabels`, which walks the entire document and rewrites each `<sup>` view text. Correct for insert/delete/reorder but O(n) per keystroke (I-036).

**Post-fixer — `footnotePostFixer`:** Keeps section at document end; removes orphaned items; creates missing items for referenced IDs; removes empty section. Runs on every model post-fix pass.

**Conversion:** Upcast `<sup class="footnote-ref" data-footnote-id>` and `<section class="footnotes">` with `<ol><li>`. Downcast emits numbered superscripts (editing: `contenteditable="false"`) and section/list structure. Item body via `convertChildren`.

**Command — `InsertFootnoteCommand`:** Collapsed or range (range deleted first); generates `fn-N` ID; inserts inline reference at caret; ensures section + item at end.

**Gaps:** No click handler on reference superscript to scroll to footnote item (or reverse). No duplicate-ID prevention beyond auto-generated IDs. 6 tests for postfixer + conversion + insert is thin.

### `page-break` (283 LOC, 5 tests, 🟥/🟧)

**Smallest package in the batch.** Schema: `pageBreak` inherits `$blockObject` — non-text-bearing print marker.

**Conversion:** Upcast `<div class="page-break" data-editor-clone-page-break="true">` (also accepts legacy class marker). Data downcast emits marker div; editing downcast wraps with `toWidget`, label “Page break”, `editor-page-break-widget` class.

**Command — `PageBreakCommand`:** Inserts at smart position (similar to horizontal-line pattern — finds non-paragraph block parent), creates follow-up paragraph, moves caret.

**Styles:** `installPageBreakStyles` adds print-oriented CSS (`break-after: page` semantics via class rules).

**Complete for its scope.** No interaction hooks exported for pagination (I-034).

### `pagination` (558 LOC, 9 tests, 🟧 ⚠️)

**Role:** Visual overlay showing page boundaries, margins, and printable width inside the editable.

**Layout math — pure functions in `paginationlayout.ts`:**

- `computePageBreakOffsets(contentHeight, pageHeight)` — evenly spaced Y offsets `[pageHeight, 2×pageHeight, …]`.
- `buildMarginBands` — top/bottom margin guides per virtual page.
- `buildOverlayMetrics` — bundles settings + bands + offsets.
- `renderPaginationOverlay` — creates DOM guide elements (left/right/top/bottom margins, page frame, break lines).

**Controller — `PaginationController`:** Mirrors minimap controller shape: visibility flag, rAF-scheduled `refreshLayout`, measures `editable.scrollHeight`, reads config (`pageWidth`, `pageHeight`, margins). Subscribes to `change:data` when visible.

**Critical gap:** Layout uses **only** `scrollHeight ÷ pageHeight`. A grep of `packages/pagination/` finds **zero references** to `pageBreak`, `page-break`, or `PAGE_BREAK`. Manual page-break inserts in the model do not shift overlay break lines. Pagination and page-break are independent features today (I-034).

**Tests:** Strong on pure layout functions and overlay DOM; command toggle; config read. No integration test with `PageBreak` plugin loaded.

### `content-minimap` (553 LOC, 7 tests, 🟧)

**Role:** Toggleable side panel showing a scaled-down clone of the editable content plus a viewport indicator.

**Controller — `ContentMinimapController`:** Same visibility + rAF refresh pattern as pagination. On refresh: reads editable dimensions, computes `MinimapMetrics` (`scale = panelWidth / sourceWidth`), notifies UI.

**Preview — `renderMinimapPreview`:** Clones every child node of the editable into an inner div with CSS `transform: scale(...)`. Full DOM clone on each refresh — potentially expensive for large documents (I-036).

**Scroll sync:** Binds passive `scroll` listener on editable; click on minimap maps Y position → `scrollTopFromMinimapClick` (centers viewport on click ratio).

**No model subscription for structure** — minimap reflects rendered DOM, not heading list. Headings appear because they exist in DOM, not via `collectOutlineEntries`.

**Tests:** Metrics math, scroll-from-click, command toggle, preview render smoke. No test for clone fidelity after model-only changes before render.

## Real gaps

### Cross-cutting

1. **Pagination ignores page-break inserts (I-034).** `computePageBreakOffsets` is geometric only; `pageBreak` block objects are invisible to the overlay.
2. **Unthrottled `change:data` observers (I-036).** `DocumentOutlineController`, TOC refresh, footnote label refresh, word-count (metadata batch), pagination/minimap when visible — all fire full recomputation per model transaction without rAF/throttle/debounce.
3. **Heading projection shared only between outline + TOC.** Minimap reinvents via DOM clone; no shared “document structure observer” abstraction.

### `document-outline`

1. Refreshes outline even when panel hidden — wasted work on every keystroke.
2. `collectOutlineEntries` only recognizes `heading1`–`heading6` model names — custom heading options from config would be invisible.

### `table-of-contents`

1. Re-collects all headings on every `change:data` and again on every TOC click.
2. No data-downcast refresh path — saved HTML contains snapshot at insert time unless re-exported after edits (editing widget stays live; `getData()` may stale).

### `footnote`

1. Full-document label refresh on every change — expensive for long footnoted docs.
2. No reference ↔ item click navigation.
3. 6 tests for postfixer + numbering + conversion depth is light.

### `page-break`

1. No exported hook for pagination or print pipeline to query break positions.

### `pagination`

1. Break lines are cosmetic — not tied to CSS print layout or model page breaks.
2. Uses `scrollHeight` of editable, not per-block height accumulation — tall blocks can misalign vs. real print flow.

### `content-minimap`

1. DOM clone approach can show stale or editing-only chrome in preview.
2. No heading markers or semantic overlay — purely visual scale.

## Sub-feature checklist

| Sub-feature                       | Package           | Status | Notes                         |
| --------------------------------- | ----------------- | ------ | ----------------------------- |
| Heading sidebar list              | document-outline  | ✅     | Model walker                  |
| Click heading → scroll            | document-outline  | ✅     | Shared navigation helper      |
| Insert TOC widget                 | table-of-contents | ✅     | Block object                  |
| TOC live refresh on edit          | table-of-contents | ✅     | Unthrottled                   |
| TOC click → heading               | table-of-contents | ✅     | Reuses outline scroll         |
| Insert footnote reference         | footnote          | ✅     | Inline object                 |
| Auto footnote numbering           | footnote          | ✅     | Document-order, view refresh  |
| Footnote section at end           | footnote          | ✅     | Post-fixer enforced           |
| Click footnote ref → item         | footnote          | ❌     | Not implemented               |
| Insert page break                 | page-break        | ✅     | Widget block object           |
| Print CSS hook                    | page-break        | ✅     | Styles installed              |
| Pagination overlay toggle         | pagination        | ✅     | Command + controller          |
| Pagination respects page breaks   | pagination        | ❌     | I-034                         |
| Content minimap toggle            | content-minimap   | ✅     |                               |
| Minimap scroll sync               | content-minimap   | ✅     | rAF + passive scroll          |
| Shared heading subscription layer | —                 | ⚠️     | Only outline ↔ TOC share code |

## Verdict

- **document-outline / table-of-contents:** **🟧** — Correct model-level heading projection with good reuse (`collectOutlineEntries`, `scrollModelElementIntoView`). Main debt is unthrottled refresh and outline computing while hidden.
- **footnote:** **🟧** — Sound schema (inline ref + end section), auto numbering via post-fixer, but no bidirectional navigation and heavy per-change label refresh.
- **page-break:** **🟧** — Small and complete for insert/convert/print-marker scope.
- **pagination:** **🟧 ⚠️** — Polished overlay math and tests for pure functions, but **functionally decoupled from page-break** — the most actionable defect in this batch (I-034).
- **content-minimap:** **🟧** — Works as a DOM-scale preview; intentionally separate from model heading walkers.

**2 issues filed: I-034 (pagination/page-break), I-036 (unthrottled model observers — spans this batch + metadata packages).**

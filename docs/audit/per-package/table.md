<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/table` — Per-file audit

_Generated: 2026-06-21 — manual deep-read by reviewer; complement to `docs/audit/spec-vs-implementation.md`_

## Compliance

This audit was produced without reading upstream source. Sub-feature names below are public, marketing-level identifiers already used in this repo's own README roadmap. This document is Reader-facing backlog material and must not be cited from `specs/` (see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`).

## Headline correction to the density audit

`docs/audit/spec-vs-implementation.md` tagged this package **🟥** (2,249 src LOC, 18 tests, test:src 0.26). After reading every source file, the correct tier is **🟧 with depth gaps**: most of the listed sub-features are implemented with non-trivial logic (rowspan-aware grid, rectangular merge validation, post-fixer invariants, Tab navigation, schema-driven nested content). The 🟥 tag is an artifact of "lots of pure logic, concise tests" — not of stub-level implementation.

Action: rerun the audit script with a refined rule that accounts for "logic-heavy / IO-light" packages, or accept that some 🟥 entries will need this kind of manual confirmation.

## File-by-file inventory

| File                 | LOC | Purpose                                                                                                                                                                                                              | Carries which sub-features                              |
| -------------------- | --: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `table.ts`           |  12 | Umbrella plugin (`requires = [TableEditing, TableUI]`)                                                                                                                                                               | — (composition only)                                    |
| `index.ts`           |  40 | Public exports (3 plugins, 9 commands, 14 constants, 6 option types)                                                                                                                                                 | — (surface)                                             |
| `constants.ts`       |  33 | Element + attribute name constants                                                                                                                                                                                   | —                                                       |
| `tableicons.ts`      |  69 | Clean-room inline SVG icons for 12 toolbar buttons                                                                                                                                                                   | Table toolbar                                           |
| `styleutils.ts`      |  62 | `parseStyle` / `mergeStyle` / `mergeClass` / `normalizeCssLength` / `normalizeColor`                                                                                                                                 | Properties (input sanitization)                         |
| `tableediting.ts`    | 229 | Schema registration; command wiring; **post-fixer** (empty-row, empty-cell, in-table-selection clamp); **Tab/Shift+Tab navigation** including auto-add-row; `_extendNestedContentSchema` (allow blocks inside cells) | All schema-level sub-features                           |
| `tableconversion.ts` | 358 | Upcast for `<table>/<tr>/<td>/<th>/<caption>/<tbody/thead/tfoot>` with `<tr>` fallback to empty cell; downcast for editing vs data with attribute sync                                                               | Insert; Layout vs semantic; partial paste-normalization |
| `tableutils.ts`      | 304 | `TableMap` (rowspan/colspan-aware grid); cell location; static + writer-bound factories; selection helpers                                                                                                           | Underlying primitive for every command                  |
| `tablecommands.ts`   | 652 | 9 commands: Insert, RowColumn ×6 ops, SelectCells, Merge, Split, TableProperties, CellProperties, ResizeColumn, ToggleCaption                                                                                        | All command-driven sub-features                         |
| `tableui.ts`         | 490 | 12 toolbar buttons + 4 ad-hoc form dialogs (table-props / cell-props / column-resize / caption)                                                                                                                      | UI surface                                              |

## Sub-feature checklist (real)

Sub-features from `docs/audit/spec-vs-implementation.md` Tables row, judged by reading code:

| Sub-feature                 | Status | Notes                                                                                                                                                                                                                                                                                                                                |
| --------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Insert table                | ✅     | `InsertTableCommand`, clamps rows∈[1,30], cols∈[1,20]; if inside a cell, inserts as sibling-after-outermost rather than nesting                                                                                                                                                                                                      |
| Add/remove row/col          | ✅     | 6 row/column commands; `deleteRow` correctly **decrements covering rowspans** from cells whose anchor lives in earlier rows (`tablecommands.ts` L502–516); `deleteColumn` likewise for colspan                                                                                                                                       |
| Cell selection (multi-cell) | ✅     | Marker-attribute approach (`TABLE_CELL_SELECTED`) + `SelectTableCellsCommand` with coord clamping                                                                                                                                                                                                                                    |
| Merge cells                 | ✅     | Rectangular-only via `isRectangularSelection` walk (L617–631); preserves child text and cloned elements into the anchor; recomputes col/rowspan                                                                                                                                                                                      |
| Split cell                  | ✅     | Reverses col/rowspan, inserts new cells in covered rows respecting `findInsertCellIndex` for column-correct placement                                                                                                                                                                                                                |
| Table toolbar               | ✅     | 12 buttons via `TableUI._button` + `_formButton`                                                                                                                                                                                                                                                                                     |
| Cell properties             | 🟧     | Width / background-color / header toggle only; **missing: border style/color/width, alignment, padding, vertical-align (hardcoded `top`)**                                                                                                                                                                                           |
| Table properties            | 🟧     | Width / alignment / layout / plain-output only; **missing: border, background-color, padding, caption-side**                                                                                                                                                                                                                         |
| Column resize               | 🟧     | Logic is real (`ResizeTableColumnCommand`); UI is a **dialog with a text input**, not a drag handle on column boundary. No `<colgroup>` — width lives per-anchor-cell in `TABLE_CELL_WIDTH`                                                                                                                                          |
| Caption                     | ✅     | Toggle / replace text / remove; ensures paragraph-after-table; selection lands sensibly                                                                                                                                                                                                                                              |
| Layout vs semantic tables   | ✅     | `TABLE_LAYOUT` attr, downcast emits `role="presentation"` and `editor-layout-table` class; `plainOutput` adds aria-label                                                                                                                                                                                                                |
| Paste from Office tables    | 🟧     | `<tbody>/<thead>/<tfoot>` collapsed, `<tr>` without `<td>` gets empty cell fallback, `<td>` inline children get wrapped in `<paragraph>`. **Office-specific quirks (`mso-*` styles, `<o:p>`, smart-tag namespaces, `cellpadding`/`cellspacing` attributes) are not stripped here** — would have to be handled in `paste-from-office` |

## Bonus features not on the checklist

These are real and worth recording:

- **Tab / Shift+Tab navigation** between cells (`tableediting.ts` L115–165) — including auto-creating a new row when tabbing off the last cell. Respects `isComposing` guards and skips when selection is inside a `listItem` so list-indent semantics win.
- **Model post-fixer** (`_registerPostFixer`, L167–199): tables with 0 rows get auto-repaired with row+cell; empty cells get an auto-paragraph; selection landed in `table` or `tableRow` is clamped down to the first cell.
- **`_extendNestedContentSchema`** (L99–113): after init, every block-level schema definition is granted `allowIn: tableCell` and every inline gets `allowIn: tableCaption`. This is how nested tables / lists / images / code-blocks etc. become usable inside cells without per-feature wiring.

## Real depth gaps

In priority order for any future "TableHardening" slice:

1. **No `<colgroup>`/`<col>`** — width is stored per-anchor-cell. Plain-HTML round-trip works but column-width-as-a-property doesn't (cell in row 2, column N may have a different width than row 1). Both render as `<td style="width:...">`.
2. **No border properties** — table and cell render with a fixed editing-mode `1px solid #b8c2cc`. No model attributes for border style/color/width, so a user-customized table from a paste source loses border info.
3. **Cell alignment / vertical-align** is hardcoded — `vertical-align: top` in editing-mode CSS; no per-cell horizontal alignment attribute.
4. **No `selectRow` / `selectColumn` shorthands** — `SelectTableCellsCommand` accepts coords but there's no toolbar/keyboard affordance for whole-row or whole-column selection.
5. **No "header row / header column" toggle** distinct from per-cell `<th>` flag — `TABLE_CELL_HEADER` is per-cell, no shortcut to flip the first row.
6. **Column resize UX is a dialog**, not drag-handle on the column boundary. Logic is in place; needs a `view`-layer drag observer plus a width-preview overlay.
7. **Caption position is fixed at index 0** — no `caption-side: bottom` model attribute.
8. **Office-paste normalization** is generic — needs an `paste-from-office` slice that filters `mso-*` declarations, strips `<o:p>` empties, and handles Word's nested-paragraph-in-cell shape with non-breaking-space-only text runs.
9. **Undo coverage** — there are no tests asserting that merge/split/delete-row produce a single undo step that fully reverses. ReferenceEditor batches table operations carefully; this needs explicit batch-boundary tests.
10. **Drag-and-drop reordering rows/columns** — not present.

## Test coverage breakdown

18 `it()` cases over `table.test.ts` + 1 monkey test. Coverage by area:

| Area                                                                   | Test cases | Gap                                                                                    |
| ---------------------------------------------------------------------- | ---------: | -------------------------------------------------------------------------------------- |
| Insert + round-trip                                                    |          3 | OK                                                                                     |
| Row/col insert+delete                                                  |          2 | OK at top level; covering-span branches have one happy-path each but no negative tests |
| Cell selection + clear                                                 |          2 | OK                                                                                     |
| Merge + split + non-rect rejection + nested-paragraph preserve         |          3 | OK                                                                                     |
| Properties (table, cell, column resize, caption, layout, plain-output) |          2 | One mega-case + one null-clears case; per-property edge cases not isolated             |
| Delete-table-when-last-row-or-col                                      |          1 | OK                                                                                     |
| Toolbar registration                                                   |          1 | Smoke only                                                                             |
| Tab navigation                                                         |      **0** | Implemented but not tested                                                             |
| Post-fixer triggers (empty cell, empty row, in-table selection clamp)  |      **0** | Critical correctness invariant; only exercised transitively                            |
| Undo grouping                                                          |      **0** | Not tested                                                                             |
| `_extendNestedContentSchema` (nested tables/lists/images)              |      **0** | Not tested                                                                             |
| Office-style paste fixtures                                            |      **0** | Not in this package; would belong in `paste-from-office`                               |
| Monkey property                                                        |          1 | Crash-free under random mixed ops; not behavior-asserting                              |

## Recommendation

This package is in the top quartile of real-world readiness in the repo despite the 🟥 tag. The right next investment is **adding tests, not adding code**, in this order:

1. Tab-navigation tests (cheap, catches regressions in IME-guards and shift-tab edge cases)
2. Post-fixer tests (each invariant in isolation)
3. Per-property edge cases (negative numbers, percent vs px, invalid colors, header-toggle on cell with rowspan)
4. Undo-step grouping for merge/split/delete-row/insert-row
5. Nested content in cells (table-in-table, list-in-cell, image-in-cell)

A separate "TableHardening" slice should then close the depth gaps in priority order above. Borders + colgroup are the two that block the most user-visible features and should come first.

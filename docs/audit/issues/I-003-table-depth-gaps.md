<!-- SPDX-License-Identifier: MIT -->

# I-003 — Table depth gaps

**Severity:** 🟧 medium (functional but not professional)
**Status:** open
**Discovered by:** `docs/audit/per-package/table.md`
**Density tier (rule v2):** 🟦 → reviewer verdict 🟧 _with depth gaps_
**Affects:** `@editor-clone/table` and any downstream that round-trips tables (clipboard, paste-from-office, html-comment, full-page-html, markdown-gfm).

## Observation

`@editor-clone/table` ships 9 commands and a real rowspan/colspan-aware `TableMap`. Insert / row-col / merge-split / select / caption / layout-vs-semantic all work. The package is much better than its density tier suggested; the remaining gaps are user-visible surface, not core logic.

Depth gaps in priority order:

1. **No `<colgroup>` / `<col>`** — column width is stored per-anchor-cell in `TABLE_CELL_WIDTH`. Works in editing, but plain-HTML round-trip can produce inconsistent widths across rows. Output is `<td style="width:…">` not `<col style="width:…">`.
2. **No border attributes** — cells and tables render with a fixed editing-mode `1px solid #b8c2cc`. A user-customized table from a pasted document loses border style/color/width.
3. **No background-color on table** — only on cells.
4. **No alignment on cells/rows** — `vertical-align: top` is hardcoded; no per-cell horizontal alignment attribute.
5. **Column resize UX is a dialog with a text input**, not a drag-handle on the column boundary. Underlying `ResizeTableColumnCommand` is real; only the view-layer drag observer is missing.
6. **No `selectRow` / `selectColumn` shorthands** — coordinates can be passed to `SelectTableCellsCommand`, but there's no toolbar/keyboard affordance.
7. **No "first row is header" toggle** distinct from per-cell `<th>`.
8. **Caption position is fixed top** — no `caption-side: bottom`.
9. **Office paste normalization is generic** — `<tbody>/<thead>/<tfoot>` collapsed, `<tr>` empty-cell fallback, inline children paragraph-wrapped, but `mso-*` declarations, `<o:p>` empties, and Word's "non-breaking-space-only text inside a `<td>`" pattern are untouched.
10. **No drag-and-drop reorder** for rows or columns.

## Test gaps (separately tracked but related)

- Tab / Shift+Tab navigation is implemented in `TableEditing` but has **zero tests**.
- Post-fixer invariants (empty-row repair, empty-cell repair, selection-clamp) only exercised transitively.
- Undo grouping for merge/split/delete-row not asserted.
- `_extendNestedContentSchema` (nested tables/lists/images in cells) not tested.

## Suggested resolution

Two slices:

- **P24-S0X — Table hardening** for items 1–4 (model/conversion changes for border + colgroup + bg + alignment + vertical-align).
- **P24-S0X — Table UX polish** for items 5–10 (drag-resize, row/column shorthands, header-row toggle, caption-side, Office paste filter, DnD reorder).

Test-only follow-up first if shippable: add tests for the Tab nav and post-fixer paths so the next regression doesn't slip past.

## Linked spec

_(none yet)_

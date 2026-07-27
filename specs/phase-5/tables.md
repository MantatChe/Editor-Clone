# Phase 5 — Tables Spec

Goal: add semantic table editing while preserving the clean-room model/view/DOM layering and keeping all table mutations undoable as single command batches.

## P5-S01 Table editing core

- Model elements: `table`, `tableRow`, `tableCell`, `tableCaption`.
- `table` is a block object allowed in `$root` and nested `tableCell` containers.
- `tableRow` is allowed only in `table`.
- `tableCell` is a limit/content container allowed only in `tableRow`; it allows block and block-object content.
- `tableCaption` is a limit/content inline container allowed in `table`.
- Upcast/downcast covers `<table>`, `<tbody>`, `<thead>`, `<tfoot>`, `<tr>`, `<td>`, `<th>`, and `<caption>`.
- Acceptance: `setData()` / `getData()` round-trips rectangular tables with paragraph content and header cells.

## P5-S02 Row/Column add-delete plus cell selection

- `insertTable` inserts a rectangular table and moves the caret into the first cell.
- `insertTableRowAbove` / `insertTableRowBelow` insert a full-width row around the selected cell.
- `insertTableColumnLeft` / `insertTableColumnRight` insert a cell in every row around the selected column.
- `deleteTableRow` / `deleteTableColumn` preserve a valid table or remove the table when the final row/column is deleted.
- `selectTableCells` records rectangular cell selections with editing-only selection styling.

## P5-S03 Cell merge/split

- `mergeTableCells` accepts only rectangular selected cell sets.
- Merge writes `colspan` / `rowspan` on the anchor cell and moves selected cell content into the anchor.
- `splitTableCell` restores the occupied grid with empty cells and clears span attributes.
- Empty rows covered by rowspans are valid during merge/split and must not be auto-filled by the post-fixer.

## P5-S04 Table properties

- `tableProperties` supports width, left/center/right alignment, layout-table mode, and plain-output flag.
- Data downcast emits stable style/class/role attributes:
  - width: `style="width:..."`
  - alignment: margin-left/right styles
  - layout: `class="editor-layout-table" role="presentation"`
  - plain output: `class="editor-table-plain-output" aria-label="Plain output table"`

## P5-S05 Cell properties

- `cellProperties` applies to selected cells, or the current cell when no table-cell selection exists.
- Supported properties: width, background color, and header state (`td` ↔ `th` in data output).
- Header cells downcast with `scope="col"`.

## P5-S06 Column resize

- `resizeTableColumn` writes a normalized CSS width to all anchor cells in the selected/target column.
- Spanned cells are touched once per command to avoid duplicate operations.

## P5-S07 Table captions

- `toggleTableCaption` adds/removes a `tableCaption` child.
- Adding a caption with text inserts the caption before text insertion so live editing downcast does not leak caption text outside the table.
- Acceptance: editing DOM and data output both show the caption text.

## P5-S08 Layout tables + plain output

- Layout tables are represented by a model table attribute rather than a different element type.
- Plain-output mode is a model flag that survives data downcast for export pipelines that want to treat table text as plain layout content later.
- Layout/plain flags compose with table width/alignment and captions.

## Cross-feature constraints

- Inline formatting, links, bookmarks, and lists must be allowed inside cells when their plugins are loaded.
- Tab navigates between cells; Tab in the final cell appends a row; Shift+Tab navigates backward.
- Tab inside a list item hosted by a cell remains list indentation, not table navigation.
- Every command is undoable as one model batch.
- Clean-room constraint: no Reference Editor implementation/docs consulted; use general platform specs and existing project primitives only.

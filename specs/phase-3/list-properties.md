# P3-S05 — List Properties (start, reversed)

- SPDX-License-Identifier: MIT

## Goal

Add numbered-list properties for the first marker number and reversed numbering, without changing the existing P3-S01/P3-S04 list model shape.

## Model

- `listStart` is allowed on `list` elements only.
  - Value: integer in `[1, 9999]`.
  - Missing value means browser/default numbering.
- `listReversed` is allowed on `list` elements only.
  - Value: `true`.
  - Missing/false value means normal ascending numbering.
- Both attributes apply only when the list container's effective `listType` is `numbered`.
- Bulleted and todo lists must not receive these attributes through the command/UI.

## Conversion

- Upcast:
  - `<ol start="N">` -> `listStart=N` after normalization.
  - `<ol reversed>` / `<ol reversed="reversed">` -> `listReversed=true`.
  - `<ul start>` / `<ul reversed>` are ignored.
- Data/editing downcast:
  - `listStart=N` writes `start="N"` on the root `<ol>`.
  - `listReversed=true` writes `reversed="reversed"` on the root `<ol>`.
  - Clearing either model attribute removes the corresponding DOM attribute.

## UI

- Toolbar item: `listProperties`.
- UI shape: compact button opening a small popover/dialog.
- Controls:
  - numeric input labelled `List start number`.
  - checkbox labelled `Reversed list`.
  - apply button labelled `Apply list properties`.
- The control is disabled outside numbered lists.
- Applying an empty start clears `listStart`; checkbox state writes/removes `listReversed`.

## Acceptance criteria

- Programmatic command can set `{ start: 5, reversed: true }` on selected numbered lists.
- Programmatic command can clear start and reversed.
- Bulleted and todo lists are ignored.
- `setData('<ol start="3" reversed="reversed"><li>Three</li></ol>')` round-trips.
- Browser smoke verifies toolbar UI, DOM attributes, and `editor.getData()`.

## Out of scope

- Legal-style hierarchical numbering (`P3-S06`).
- Arbitrary per-level starts in nested list containers.
- A full modal component framework; this slice uses the existing lightweight toolbar view pattern.

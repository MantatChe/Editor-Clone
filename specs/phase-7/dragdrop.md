# P7-S04 — Drag and Drop

**Status:** forward

**Architecture:** Ch. 3.6.4 (TouchObserver), Ch. 4.3, Ch. 7.1

## Behavior

- **Internal move:** drag selected content within editor; drop inserts at target with single undo batch.
- **Cross-editor copy:** drag from another editor instance inserts copy at drop target.
- **External files:** image files delegate to P6 `uploadImage` / `insertImage`; other files ignored or future Phase 15 hook.

## Pipeline

Uses HTML paste pipeline when `text/html` present on dataTransfer; plain text fallback; file list handled separately.

## P3 / P5 interactions

Dropped HTML runs through P7-S01 (+ office normalizers when detected). List/table structures must not flatten indent on internal move — model move operations preserve attributes.

## Fixture corpus

```
tests/fixtures/notion/
  drag-html-snippets/
tests/fixtures/dragdrop/
  internal-move/
  external-html/
```

## Round-trip contract

Internal move: `modelBefore` minus moved range + insert at target ≡ `modelAfter`; undo restores exact prior model JSON.

## Out of scope

- Drag-drop block reorder across roots.
- File drop for non-image binaries.

## References (Class A only)

- W3C HTML Drag and Drop API
- Architecture Ch. 3.6.4

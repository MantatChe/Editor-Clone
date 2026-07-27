# P10-S05 — Pagination (visual)

**Status:** implemented

**Architecture:** Ch. 5.3 (editing-only chrome)

## Behavior

Toggle overlays visual page boundaries on the editing surface based on configured page dimensions and margins. Horizontal break lines appear at each page boundary; vertical margin guides frame the printable width. The overlay updates when document content changes or the editable is resized. Editing-only chrome; `getData()` output is unchanged.

## Configuration

```ts
pagination: {
  pageWidth: 816,   // px, default ~8.5in @ 96dpi
  pageHeight: 1056, // px, default ~11in @ 96dpi
  marginTop: 96,
  marginBottom: 96,
  marginLeft: 96,
  marginRight: 96,
}
```

## Commands

- `pagination` — boolean toggle for overlay visibility

## Out of scope

- Print layout engine / CSS `@page` generation.
- Reflowing content across pages in the model.

## References (Class A only)

- Architecture Ch. 5.3

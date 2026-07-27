# P10-S06 — Content Minimap

**Status:** implemented

**Architecture:** Ch. 5.3 (editing-only chrome)

## Behavior

Toggle shows a sidebar panel with a scaled-down preview of the editable content. A viewport indicator tracks the visible region while scrolling. Clicking the minimap scrolls the document to the corresponding position. Updates on content changes and scroll/resize. Editing-only chrome; `getData()` output is unchanged.

## Configuration

```ts
contentMinimap: {
  panelWidth: 120, // px, default 120
}
```

## Commands

- `contentMinimap` — boolean toggle for sidebar visibility

## Out of scope

- Synchronized selection highlighting in the minimap.
- Thumbnail rendering via canvas/screenshot.

## References (Class A only)

- Architecture Ch. 5.3

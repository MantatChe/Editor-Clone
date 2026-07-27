# P6-S03 — Image Resize

**Status:** shipped (2026-06-11; see `docs/decisions/D-001-image-package-layout.md`)

**Package:** `@editor-clone/image-resize` at `packages/image-resize/` — optional feature plugin depending on `@editor-clone/image`, `@editor-clone/widget`, `@editor-clone/core`

## Behavior

When a block or inline image widget is selected, **four corner handles** appear (NW, NE, SE, SW). Dragging a corner resizes the displayed image with aspect ratio preserved (`height:auto`). On pointer/touch **release**, the final width is written to the model once. Shift+ArrowLeft/Right nudges width by configured step. Escape during an active drag reverts the editing view width without touching the model. Resize disabled while `uploadStatus="uploading"`.

There are **no edge handles** (N/E/S/W). Distortion/crop belongs in P6-S09 image-optimizer, not resize.

## Drag lifecycle (editing view only until commit)

1. **pointerdown** on handle: record start width and pointer origin; do not open a model batch yet.
2. **pointermove** / **touchmove**: update width via `editor.editing.view.change()` on the mapped `<img>` `style="width:…"` only. **No model writes.**
3. **pointerup** / **touchend**: compute final width; one `model.change()` → `writer.setAttribute('width', final, image)` (single undo step).
4. **Escape** during drag: `editing.view.change()` restores prior inline width; model unchanged.

Rationale: model stores user intent, not render transients; avoids undo/OT fragmentation and autosave reading in-flight widths.

## Schema additions

- Optional attribute **`width`** on `image` and `imageInline`: string `/^\d+(\.\d+)?(px|%)$/`
- `height` not stored; aspect ratio preserved via CSS `height:auto` on downcast

Register `width` from `@editor-clone/image-resize` via `schema.extend` and upcast handlers at `priorities.highest` (figure + inline `img`). `@editor-clone/image` keeps src/alt upcast at `priorities.high` only; without `image-resize`, pasted width is silently dropped (known degradation, not a bug).

## Conversion rules

### Upcast (in `@editor-clone/image-resize`)

- From `<img width>` or `style="width:…"`; `%` stored verbatim; unknown units stripped.

### Downcast — Data

- `style="width:{value}"` on `<img>` when set; no handle markup.

### Downcast — Editing

- Width on inner `img`; **four** corner `UIElement` handles on widget container; hidden when deselected.

## Commands

- `resizeImage({ width: string | null, image? })` — internal; null removes width. Invoked on pointerup commit and keyboard nudge.

## Configuration

```ts
image: {
  resize: {
    unit: 'px' | '%',     // default 'px'
    stepPx: 5,
    stepPercent: 1,
    minWidthPx: 20,
    minWidthPercent: 2,
  }
}
```

## Undo coherence

- **One model `AttributeOperation` per completed resize gesture** (pointerup commit).
- Keyboard nudge: one `model.change()` batch per keydown.
- Drag cancel (Escape): zero model ops.

## OT-friendliness (P14 prep)

- Only pointerup / keyboard nudge emit `AttributeOperation` on `width` — compatible with frozen OT attribute pairings (`engine.frozen.api.md` §3).
- No per-frame collaboration ops during drag.

### Known limitation for P14 (collaboration)

During an active pointer drag, `_drag.modelWidthAtStart` is snapshotted at pointerdown. Pointerup computes the final width from the drag geometry (`startWidthPx + signedDelta`) and does **not** re-read the live model width. In single-user editing this matches user intent. In collaborative editing (P14), a concurrent remote `width` change between pointerdown and pointerup can be overwritten when the local user releases the handle. Mitigation deferred to P14 (operational-transform merge policy or drag-session locking).

## Interaction with P6-S07

- `imageStyle` and `width` are independent; data downcast merges class/style with width style without conflict.

## Edge cases

- Block image inside table cell: `%` relative to cell; `max-width:100%` enforced.
- Inline image at paragraph end: caret preserved after resize.
- Code reading model `width` during drag sees pre-drag value (correct — intent not committed).
- getData → setData round-trip preserves `width`.

## Out of scope

- Edge handles and free distortion (see P6-S09).
- Height attribute, crop, rotation, multi-image resize, captioned figure structure changes (P6-S04).

## References (Class A only)

- Architecture: Ch. 3.6.1, Ch. 3.6.4 (TouchObserver), Ch. 4.3, Ch. 8.3
- Decision: `docs/decisions/D-001-image-package-layout.md`

# P11-S02 — Media Embed Resize

## Scope

Optional media-embed resize behavior for `@editor-clone/media-embed`. Per `docs/decisions/D-001-image-package-layout.md`, this ships as a separate package: `@editor-clone/media-embed-resize`.

## Behavior

- Extend the `mediaEmbed` model element with a `width` attribute when the plugin is loaded.
- Round-trip width from/to the media embed wrapper style.
- Render four corner resize handles on the selected media embed widget in the editing view.
- Dragging a handle previews width and commits a single model attribute change on pointer-up.
- `Shift+ArrowLeft` / `Shift+ArrowRight` nudges the selected embed width.
- `Escape` during a drag cancels the preview and preserves the model width.

## Configuration

```ts
mediaEmbed: {
  resize: {
    unit: 'px', // or '%'
    stepPx: 10,
    stepPercent: 2,
    minWidthPx: 160,
    minWidthPercent: 10,
  }
}
```

## Out of scope

- Display style presets (P11-S03).
- Server-side oEmbed lookup.
- Cropping or aspect-ratio editing.

## Acceptance criteria

1. Unit tests cover width upcast/downcast, command, undo, handle rendering, keyboard nudge, and drag cancellation.
2. Developer playground loads `@editor-clone/media-embed-resize` next to `@editor-clone/media-embed`.
3. P11 browser feature matrix validates resize command/handle behavior.
4. License, typecheck, API extractor, and relevant browser gates pass.

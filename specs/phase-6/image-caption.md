# P6-S04 — Image Captions

**Status:** implemented

## Behavior

Block images may include an editable caption toggled from the toolbar. Data output uses semantic `<figure><img><figcaption>` structure.

## Schema additions

- Element or nested structure for caption content under `image` — **TBD at implementation** (nested editable per Architecture Ch. 3.6.1 `EditableElement`).

## Conversion rules

- Data: `<figure class="image"><img …><figcaption>…</figcaption></figure>`
- Editing: caption region is nested editable inside widget shell.

## Commands

- `toggleImageCaption` — enable/disable caption on selected block image.

## Out of scope

- Inline image captions.
- Caption styling presets (P6-S07).

## References (Class A only)

- Architecture: Ch. 3.6.1, Ch. 3.7

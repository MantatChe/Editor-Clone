# P6-S01 — Block and Inline Images

**Status:** retroactive (split from former `images.md`; code in `packages/image/`)

## Behavior

Users insert block or inline images with normalized URLs. Images render as non-editable widgets in editing view with a selection handle. Image file paste inserts a block image (base64 fallback when no upload adapter).

## Schema additions

- Elements: **`image`** (block object), **`imageInline`** (inline object)
- Attributes: **`src`** (required), **`alt`** (optional plain text)

## Conversion rules

### Upcast

- `<figure><img>` → `image`
- Standalone `<img>` → `imageInline`

### Downcast — Data

- Block: `<figure class="image"><img src="…" alt="…"></figure>`
- Inline: `<img src="…" alt="…">` inside text blocks
- No widget classes, handles, or editing-only attributes in data output

### Downcast — Editing

- Block: widget `figure` with selection handle, `data-editor-clone-widget="true"`, intrinsic sizing on `img`
- Inline: widget `span` wrapper around `img` with handle

## Commands

- `insertImage({ src, alt?, inline? })` — block by default; inline when `inline: true`. Block insert adds trailing paragraph.

## UI surfaces

- Toolbar / insert flows as wired in `ImageUI` (prompt fallback until P6-S06).

## Edge cases

- Rejects `javascript:`, `vbscript:`, non-image data URLs; SVG data URLs excluded.
- Schema extended in `afterInit` for nested-object containers.
- Plain-text clipboard owned by clipboard package.

## Out of scope

- Upload adapter (P6-S02), resize (P6-S03), captions (P6-S04), alt UI (P6-S05).

## References (Class A only)

- Architecture: Ch. 3.6.1 (widgets), Ch. 5.5 (a11y)

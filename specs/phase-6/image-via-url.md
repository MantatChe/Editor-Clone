# P6-S06 — Image Insert via URL

**Status:** implemented

## Behavior

Toolbar dropdown with URL field inserts an image at the selection using `insertImage` / `uploadImage` as appropriate.

## Commands

- Reuses `insertImage({ src, alt?, inline? })`.

## UI surfaces

- Replace P6-S01 prompt fallback with validated URL input UI.

## Edge cases

- URL normalized through `normalizeImageSource()`; unsafe schemes rejected.

## Out of scope

- oEmbed providers (Phase 11 media embed).

## References (Class A only)

- Architecture: Ch. 5.2 (dropdown UI)

# P6-S05 — Image Alt Text

**Status:** implemented

## Behavior

Authors edit image alternative text via dialog. Optional configurable warning when alt is missing on publish/select.

## Schema additions

- Uses existing **`alt`** attribute on `image` / `imageInline` (`packages/image/src/constants.ts`).

## Commands

- `imageAltText` — opens dialog bound to selected image.

## UI surfaces

- Balloon or toolbar entry; missing-alt warning badge when configured.

## Out of scope

- Automatic alt generation (Phase 17 AI).
- Decorative image `alt=""` policy beyond normalization.

## References (Class A only)

- Architecture: Ch. 5.5 (accessibility)

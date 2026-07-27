# P6-S08 — Block Image Linking

**Status:** implemented

## Behavior

Balloon control wraps a selected block image in a link (`<a href="…">`) for banner-style navigation.

## Schema additions

- Composes with P4 link attributes on image or wrapper — **exact model shape TBD**; must not break widget selection.

## Commands

- `linkImage` / reuse `link` command with image-specific enablement.

## Out of scope

- Inline image linking (unless explicitly added later).

## References (Class A only)

- Architecture: Ch. 3.7, Ch. 5.2 (balloon UI)

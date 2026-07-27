# P9-S06 — Automatic Text Transformations

## Scope

Automatic text transformations run after user text input lands in the model and replace short plain-text triggers with typographic characters. This slice is clean-room and derived from product requirements only.

## In scope

- Text substitutions:
  - `(c)` / `(C)` → `©`
  - `(r)` / `(R)` → `®`
  - `(tm)` / `(TM)` → `™`
  - `1/2` → `½`, `1/4` → `¼`, `3/4` → `¾`
  - `...` → `…`
  - `-- ` → `– `, `--- ` → `— `
  - straight single/double quotes → curly quotes using local context.
- Configurable disabling per transformation family.
- Preserve the active text attributes on the replacement.
- Do not transform while IME composition is active.
- Do not transform inside inline code or code-block contexts.

## Out of scope

- Locale-specific quote shapes beyond default English curly quotes.
- Cross-block transformations.
- UI controls; this is an editing plugin only.

## Acceptance criteria

1. Unit tests cover each built-in transformation family.
2. Config can disable any built-in transformation.
3. The developer playground loads the plugin through `DEVELOPER_PLUGINS`.
4. P9 browser feature matrix contains at least one end-to-end probe.

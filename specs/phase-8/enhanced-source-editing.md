# P8-S06 — Enhanced Source Editing

**Status:** implemented

**Architecture:** Ch. 7.4

## Behavior

Modal source editor with HTML syntax highlighting and basic validation. Toggle applies content via `setData()`.

## Dependencies (proposal — verify transitive licenses before whitelist PR)

- `@codemirror/state@^6`, `@codemirror/view@^6`, `@codemirror/lang-html@^6` (MIT)

## Round-trip contract

Same as P8-S05 plus validation rejects fixtures marked `invalid/` in `tests/fixtures/source-editing/enhanced/`.

## Conflicts

Only one of P8-S05 / P8-S06 may be enabled.

## Out of scope

- Auto-format / Prettier integration.

## References (Class A only)

- Architecture Ch. 7.4

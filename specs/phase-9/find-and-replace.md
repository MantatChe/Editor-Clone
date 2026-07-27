# P9-S01 — Find and Replace

**Status:** implemented

**Architecture:** Ch. 3.9 (markers), Ch. 4 (commands)

## Behavior

Toolbar balloon exposes find/replace controls (Ctrl+F). Search scans model text only (not attribute values). Matches highlight via editing-only `findResult:N` markers (`affectsData: false`). Supports case-sensitive, whole-word, and regex modes. Replace single updates the active match; replace all updates every match.

## Commands

- `find` — scan document, create markers, select first match; optional `direction: next | previous`
- `replace` — replace active match
- `replaceAll` — replace every match for the current query/options

## Out of scope

- Searching/replacing inside element attributes.
- Cross-root or multi-root editing.

## References (Class A only)

- Architecture Ch. 3.9, Ch. 4

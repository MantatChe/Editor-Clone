# P8-S05 — Source Editing

**Status:** implemented

**Architecture:** Ch. 7.4

## Behavior

Toolbar toggle replaces editable with `<textarea>` showing current `getData()` output. Toggle back applies textarea content through `setData()`.

## Round-trip contract

```
getData() → source mode → apply → getData() === prior
```

for valid documents in `tests/fixtures/source-editing/`.

## Conflicts

Mutually exclusive with P8-S06 Enhanced Source Editing (only one enabled).

## Out of scope

- Syntax highlighting (P8-S06).

## References (Class A only)

- Architecture Ch. 7.4

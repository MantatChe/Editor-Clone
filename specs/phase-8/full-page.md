# P8-S07 — Full Page HTML

**Status:** implemented

**Architecture:** Ch. 7.3, Ch. 7.1

## Behavior

Distinct `DataProcessor` preserves `<html>`, `<head>`, `<body>` and head metadata. Editing pipeline mutates only `<body>` content; head round-trips unchanged.

## Schema additions

- Root handling for full-page document wrapper outside normal `$root` paragraph tree — **implementation TBD** without breaking frozen engine API.

## Round-trip contract

Fixtures in `tests/fixtures/full-page/`:

```
setData(full.html) → getData() === full.html
```

Body edits must not drop `<head>` link/meta nodes.

## P3 / P5 interactions

Body content uses same converters as P7 paste output; lists/tables in body follow native model rules.

## Out of scope

- Editing `<head>` visually.
- Server-side CSP headers.

## References (Class A only)

- Architecture Ch. 7.3

# P8-S03 — HTML Comments

**Status:** forward

**Architecture:** Ch. 7.6, Ch. 7.1 (HtmlDataProcessor hooks)

## Behavior

Preserve `<!-- … -->` as model **`HtmlComment`** inline nodes through round-trip.

## Schema additions

- Element: **`htmlComment`**, inline, stores comment text.

## Round-trip contract

```
<p>Before<!-- note -->After</p>
```

must survive `setData` → `getData()` in `tests/fixtures/html-comments/`.

## Conflicts

- P8-S04 Markdown output cannot carry comments — documented loss when switching DataProcessor.

## Out of scope

- Conditional IE comments (stripped unless fixture declares preservation).

## References (Class A only)

- Architecture Ch. 7.6

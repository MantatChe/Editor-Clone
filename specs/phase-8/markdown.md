# P8-S04 — Markdown Input and Output

**Status:** implemented

**Architecture:** Ch. 7.1, Ch. 10 **R6**

**Dependency:** `marked@^12` (MIT)

## Behavior

Optional `MarkdownDataProcessor` replaces `HtmlDataProcessor` for `getData`/`setData`. Supports GFM tables, fenced code, task lists with documented lossy mappings.

## Lossy mapping (documented)

| Markdown            | HTML/Model   | Loss                    |
| ------------------- | ------------ | ----------------------- |
| GFM table           | P5 table     | cell background partial |
| Task list           | P3 todo      | nested tasks partial    |
| Raw HTML block      | GHS or strip | depends on config       |
| Colspan > supported | P5 merge     | downgrade               |

## P3 / P5 interactions

Task lists require TodoList plugin; tables require Table plugin; otherwise downgrade per fixture metadata.

## Round-trip contract

Fixtures in `tests/fixtures/markdown-io/`:

```
setData(md) → getData() === mdExpected
```

Flag `lossy: true` fixtures where equality is intentionally one-way.

## Mutex

Incompatible with P7-S05 paste-markdown experimental mode.

## References (Class A only)

- Architecture Ch. 7.1, Ch. 10 R6

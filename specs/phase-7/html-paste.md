# P7-S01 — HTML Paste

**Status:** implemented

**Architecture:** Ch. 7.1 (DataProcessor), Ch. 3.7 (Upcast), Ch. 10 R3 (sanitization precursor)

## Behavior

Replace P0 plain-text-only clipboard stub with full HTML paste: clipboard HTML enters the upcast pipeline via `DataController`, producing model content constrained by current schema. Unknown elements stripped or deferred to P8 GHS.

## Pipeline

1. `ClipboardPipeline` reads `text/html` from `ClipboardEvent`.
2. `HtmlDataProcessor.toView()` parses HTML (DOMParser).
3. **Pre-upcast sanitizer** (dompurify, Apache-2.0 per LICENSE-POLICY §4.2) applies allowlist (see §Allowlist).
4. Upcast converts allowed view tree → model.
5. Single undo batch for entire paste operation.

## Allowlist policy (initial)

Default **deny**; permit only elements/attributes already registered in schema at paste time:

| Category    | Elements                                                                                           | Notes                                               |
| ----------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Text blocks | `p`, `h1`–`h6`, `blockquote`, `pre`/`code`                                                         | Maps to P2                                          |
| Inline      | `strong`, `em`, `u`, `s`, `sub`, `sup`, `code`, `a`, `span` (limited attrs)                        | Maps to P1/P4                                       |
| Lists       | `ul`, `ol`, `li`                                                                                   | Maps to P3; defers `todo-list` class to todo upcast |
| Tables      | `table`, `tbody`, `thead`, `tfoot`, `tr`, `td`, `th`, `caption`                                    | Maps to P5                                          |
| Images      | `figure`, `img`                                                                                    | Maps to P6                                          |
| Strip       | `script`, `style`, `iframe`, `object`, `embed`, `form`, `input` (except todo path), `meta`, `link` | Always removed                                      |

Attributes allowed: `href`, `target`, `rel`, `id`, `class` (when mapped), `style` (subset: `text-align`, `margin-left`, `line-height`, `width`, `background-color`, `color`, `font-family`, `font-size`), `colspan`, `rowspan`, `scope`, `alt`, `src`, list marker hints (`type`, `start`, `reversed`).

## Round-trip contract

For fixtures in `tests/fixtures/html-paste/`:

```
paste(input.html) → model → getData() → normalizeWhitespace(output.html)
```

must equal `expected-output.html` for schema-supported subset. Re-paste of output must reach identical model JSON (canonical form).

## P3 / P5 interactions

- Nested lists: preserve `listIndent` / `listType` via upcast stack, not HTML nesting alone.
- Tables: rectangular grid only; colspan/rowspan map to P5 cell attrs; nested tables **strip inner table** until explicitly supported.

## Fixture corpus

```
tests/fixtures/html-paste/
  basic-inline/
  block-mix/
  nested-lists/
  simple-table/
  metadata.json          # { generator, slice, license: "MIT", created }
```

## Out of scope

- MSO normalization (P7-S02).
- GHS preserve-unknown (P8-S01).

## References (Class A only)

- W3C Clipboard API
- LICENSE-POLICY §4.2 (dompurify)
- Architecture Ch. 7.1, Ch. 8.3

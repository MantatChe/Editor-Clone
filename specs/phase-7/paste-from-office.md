# P7-S02 — Paste from Office (Word + Excel)

**Status:** forward — **HIGHEST-RISK SLICE**

**Architecture:** Ch. 10 **R3**, Ch. 7.1, Ch. 3.7; Tier B similarity 8% on `packages/paste-from-office/src/normalizers/*.ts` (LICENSE-POLICY §6.2)

## Purpose

Detect Microsoft Office clipboard HTML (`mso-`, `xmlns:o`, `ProgId`, Excel markers) and normalize to schema-valid model **without reading any Class C implementation**. Derive rules only from this spec and the clean-room fixture corpus.

## Fixture corpus structure

```
tests/fixtures/word/
  lists/
    mso-list-decimal/input.html
    mso-list-decimal/expected-model.json
    mso-list-decimal/expected-output.html
    mso-list-decimal/metadata.json
  tables/
  headings/
  images/
  mixed-inline/
tests/fixtures/gdocs/          # shared shape; used heavily by P7-S03
  ...
tests/fixtures/notion/         # export HTML for drag-drop / paste edge cases
  ...
```

Each `metadata.json`:

```json
{
  "source": "word|excel|gdocs|notion",
  "generator": "human-saved-from-<app>-<version>",
  "created": "ISO-8601",
  "license": "MIT",
  "notes": "provenance only; no third-party HTML redistribution"
}
```

Fixtures synthesized by saving real documents as HTML in a controlled environment; **never** copied from GPL editor source trees.

## Detection pipeline

1. P7-S01 sanitizer output.
2. Signature match → route to `paste-from-office` normalizer chain.
3. Ordered stages (each unit-tested in isolation):
   - Strip conditional comments / VML blocks
   - Flatten redundant MSO `<span>` wrappers
   - **List reconstruction** (`mso-list:` → P3 flat list model)
   - **Table grid repair** (Excel + Word nested tables → P5 model)
   - Font/alignment/indent → P1/P2 attributes
   - Image `src` normalization → P6 rules
   - Strip unsupported MSO attrs

## Allowlist policy (post-normalization)

Same base allowlist as P7-S01 **plus** transient MSO classes only when mapped to known model attrs. All `mso-*`, `Mso*`, `WordSection*` classes **removed** unless mapped to P2 `htmlClasses` via explicit rule table in fixture metadata.

## P3 list interactions

| MSO pattern                      | Model mapping                                                                                              |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `mso-list:lN` pseudo-lists       | `list` + `listItem` with `listIndent`, `listType`                                                          |
| Mixed bullet/number in one paste | Split into separate `list` containers or unified type per post-fixer rule (**AMBIGUOUS — fixture-driven**) |
| Todo checkboxes in Word          | Strip or map to P3 todo if `todo-list` class present after normalization                                   |

Round-trip must preserve list indent stack through `getData()` → re-paste.

## P5 table interactions

| MSO pattern           | Model mapping                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------ |
| Word nested tables    | Outermost table only unless fixture declares supported nesting depth                       |
| Excel sheet paste     | Single `table` root; first row → header cells when `<th>` or bold row heuristic in fixture |
| `colspan` / `rowspan` | P5 cell attributes                                                                         |
| Cell width/color      | P5-S05 cell properties when attrs present                                                  |

## Round-trip contract

```
normalizeOffice(input) → upcast → getData() → normalizeOffice → upcast
```

Model JSON canonical equality required for every fixture. HTML byte equality required for `expected-output.html` subset.

## Performance

50 KB Word HTML normalization + upcast < 100 ms (Architecture Ch. 8.7).

## Out of scope

- Google Docs-specific rules (P7-S03).
- Macro / OLE / embedded objects (graceful strip + optional user notice).

## References (Class A only)

- Architecture Ch. 10 R3
- LICENSE-POLICY §2 Class A, §6.2 Tier B
- W3C HTML parsing

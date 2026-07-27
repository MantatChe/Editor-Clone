# P7-S03 — Paste from Google Docs

**Status:** forward

**Architecture:** Ch. 10 R3 (secondary), Ch. 7.1, Ch. 3.7

## Behavior

Normalize Google Docs export HTML (distinct class/id patterns from MSO) using a dedicated normalizer under `packages/paste-from-office/src/google-docs/`. Reuses P7-S01 pipeline and P7-S02 list/table/image mapping rules where structures align.

## Fixture corpus

```
tests/fixtures/gdocs/
  inline-styles/
  lists/
  tables/
  suggestions-stub/     # strip or downgrade; no track-changes model yet
```

Same per-fixture layout as P7-S02 (`input.html`, `expected-model.json`, `expected-output.html`, `metadata.json`).

## Allowlist policy

Inherits P7-S01 base allowlist. Strip Google-specific wrapper spans (`<b style="font-weight:normal">` id patterns) per fixture-derived rules. No `docs-internal-guid` preservation unless P8 GHS enabled.

## P3 / P5 interactions

Same round-trip contracts as P7-S02. Docs nested lists map to P3 indent model; Docs tables map to P5 with colspan support as fixtures declare.

## Round-trip contract

Identical to P7-S02: canonical model JSON equality + HTML output equality on supported subset.

## Out of scope

- Real-time Docs collaboration cursors.
- Comments imported as P14 markers.

## References (Class A only)

- Architecture Ch. 7.1, Ch. 10 R3

# P7-S05 — Paste Markdown (experimental)

**Status:** forward

**Architecture:** Ch. 7.1, Ch. 10 R6 (lossiness awareness)

**Dependency:** `marked@^12` (MIT, LICENSE-POLICY §4.2)

## Behavior

When clipboard `text/plain` matches Markdown heuristics (fenced code, headings, list markers, task `- [ ]`), parse to HTML via `marked`, then feed through P7-S01 HTML paste pipeline.

## Conflict declaration

Cannot be enabled simultaneously with P8-S04 Markdown I/O plugin (skeleton notes). Config mutex enforced at editor init.

## Allowlist

Parser output constrained by P7-S01 allowlist before upcast; unsupported Markdown constructs (tables beyond GFM subset, raw HTML blocks) stripped with documented loss.

## P3 interactions

GFM task lists `- [x]` map to P3 todo when todo plugin present; otherwise downgrade to bulleted list.

## Round-trip contract

```
paste(md) → model → getData() === htmlExpected
```

Document lossy cases in fixture `metadata.json` (`lossy: true`, `reason`).

## Fixture corpus

```
tests/fixtures/markdown-paste/
  gfm-tasks/
  fenced-code/
  mixed-inline/
```

## Out of scope

- Full GFM parity (P8-S04).
- MDX / YAML front matter.

## References (Class A only)

- marked documentation (prose only)
- Architecture Ch. 7.1, Ch. 10 R6

# P10-S03 — Footnotes

**Status:** implemented

**Architecture:** Ch. 5.3 (inline objects + end-of-document blocks)

## Behavior

Inserts an inline footnote reference marker at the caret. A `footnoteSection` block at the end of the document holds editable `footnoteItem` entries. Markers are numbered automatically by first appearance in document order. Deleting a marker removes its orphaned entry via a document post-fixer.

## Commands

- `insertFootnote` — inserts a reference marker and a matching empty entry at the end of the document.

## Data pipeline

- Reference: `<sup class="footnote-ref" data-footnote-id="fn-1">1</sup>`
- Section: `<section class="footnotes"><ol><li data-footnote-id="fn-1"><p>…</p></li></ol></section>`

## Out of scope

- Footnote editing balloon / side panel.
- Back-link from entry to reference in exported HTML.

## References (Class A only)

- Architecture Ch. 5.3

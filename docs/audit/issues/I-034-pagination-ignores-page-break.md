<!-- SPDX-License-Identifier: MIT -->

# I-034 · `@editor-clone/pagination`: overlay ignores `pageBreak` model inserts

|               |                                                                   |
| ------------- | ----------------------------------------------------------------- |
| Severity      | 🟧 medium (misleading print preview when both plugins are loaded) |
| Status        | open                                                              |
| Discovered by | `docs/audit/per-package/page-management.md`                       |
| Affects       | `@editor-clone/pagination`, `@editor-clone/page-break`                  |
| Linked spec   | _none yet_                                                        |

## Observation

`packages/pagination/` computes page boundary lines purely from geometry:

```ts
// paginationlayout.ts
export function computePageBreakOffsets(contentHeight: number, pageHeight: number): number[] {
  for (let offset = pageHeight; offset < contentHeight; offset += pageHeight) {
    offsets.push(offset);
  }
}
```

`PaginationController.refreshLayout()` feeds `editable.scrollHeight` into `buildOverlayMetrics`. A repo-wide search of `packages/pagination/` finds **zero references** to `pageBreak`, `page-break`, or `PAGE_BREAK`.

Meanwhile `packages/page-break/` registers a `$blockObject` `pageBreak` with print CSS (`break-after: page`) and widget conversion — but exports no API for other plugins to query break positions.

When both plugins are enabled, users can insert manual page breaks that affect print output but **do not move pagination overlay break lines**.

## Why it matters

Pagination is marketed as a print/page-layout aid. Manual page breaks are the primary user-controlled override for “start a new page here.” An overlay that ignores them teaches the wrong page boundaries and undermines trust in the feature pairing.

`email-helper` already lists both commands as unsupported for email mode — the features are expected to coexist in full editors.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Model-aware offset builder:** Walk the model (or mapped view positions) and insert forced breaks at each `pageBreak` element’s vertical offset, then continue fixed-height paging within each segment.
2. **Shared break registry:** Export `collectPageBreakPositions(editor)` from `page-break` (similar to `collectOutlineEntries`) for pagination to consume.
3. **Integration test:** Editor with `Paragraph`, `PageBreak`, `Pagination`; insert content + page break + more content; assert overlay break count/positions shift.
4. **CSS alignment note:** Even with model breaks, `scrollHeight`-based math is approximate for wrapped text — document limitations in README.

## Out of scope

- True WYSIWYG print pagination (browser layout engine owns that).
- Page-break inside tables/lists edge cases — handle after basic block-level integration.

## Promotion path

Natural pairing slice: wire `page-break` positions into `pagination` layout refresh. Small API surface on `page-break`, moderate change in `paginationlayout.ts` + controller measurement.

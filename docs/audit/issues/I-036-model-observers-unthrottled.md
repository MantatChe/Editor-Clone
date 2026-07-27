<!-- SPDX-License-Identifier: MIT -->

# I-036 · Page-management + metadata plugins: unthrottled `change:data` full-document recomputation

|               |                                                                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (perf/jank on large documents; no known failure yet)                                                                                                                                    |
| Status        | open                                                                                                                                                                                              |
| Discovered by | `docs/audit/per-package/page-management.md`, `metadata.md`                                                                                                                                        |
| Affects       | `@editor-clone/document-outline`, `@editor-clone/table-of-contents`, `@editor-clone/footnote`, `@editor-clone/pagination`, `@editor-clone/content-minimap`, `@editor-clone/word-count`, `@editor-clone/document-title` |
| Linked spec   | _none yet_                                                                                                                                                                                        |

## Observation

Multiple plugins subscribe to `editor.model` `change:data` and run **full-document work** on every model transaction without `requestAnimationFrame` coalescing, debounce, or dirty flags:

| Package             | Handler                              | Work per event                                               |
| ------------------- | ------------------------------------ | ------------------------------------------------------------ |
| `document-outline`  | `DocumentOutlineController`          | Walk all headings → rebuild entry list                       |
| `table-of-contents` | `TableOfContentsEditing`             | Find all TOC widgets → re-walk headings → rewrite view lists |
| `footnote`          | `FootnoteEditing.afterInit`          | Walk all refs → recompute labels → patch view `<sup>` text   |
| `pagination`        | `PaginationController` (visible)     | Measure scrollHeight → rebuild overlay                       |
| `content-minimap`   | `ContentMinimapController` (visible) | Clone editable DOM → recompute scale                         |
| `word-count`        | `WordCount._refresh`                 | Walk all text → `Intl.Segmenter` word + grapheme count       |
| `document-title`    | `_refreshAutoTitle` (auto mode)      | Walk to first heading                                        |

`pagination` and `content-minimap` at least gate on visibility and use rAF for layout refresh **after** the `change:data` trigger. The others fire synchronously on every keystroke, including when their UI is hidden (`document-outline` refreshes while panel closed).

None of the affected packages use throttle/debounce (verified via repo search).

## Why it matters

`word-count` on a 50k-word document runs two segmenter passes over the entire text tree per character typed. `footnote` rewrites every reference label in the editing view on each change. TOC re-renders nested lists. Combined with typing plugin + undo, these observers stack linearly with document size.

This is architectural debt visible in profiling long-document sessions, not a functional correctness bug today.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Shared `scheduleModelDerivedRefresh(editor, callback)`** in `@editor-clone/utils`: rAF-coalesced, skips when destroyed, optional `whenVisible` predicate.
2. **Word-count:** Recount only when text nodes change (listen to differ / mark dirty on text ops) or throttle to 100–250 ms during burst typing.
3. **Document-outline:** Skip `_refresh` when `!isVisible` unless transitioning to visible.
4. **Footnote labels:** Incremental renumber only affected refs when single ref inserted/removed; full walk on structural uncertainty.
5. **TOC:** Debounce refresh 50 ms; share heading snapshot with outline controller if both loaded.
6. **Perf test:** Synthetic 10k-paragraph fixture; assert recount handler invoked ≤ N times per second under simulated typing.

## Out of scope

- Rewriting word-count algorithm (Segmenter quality is good).
- Minimap DOM clone strategy (separate perf concern; rAF already partial).

## Promotion path

Incremental: add rAF coalescing utility + apply to `word-count` and `document-outline` first (highest impact, smallest diff). Footnote incremental numbering as follow-up.

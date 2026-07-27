# P0-S08 Self-Audit — DataController + EditingController + HtmlDataProcessor

Date: 2026-06-05  
Scope: `dataprocessor/`, `controller/`, `ViewDocument.forceRender`, conversion `bindModelToView` flush, 30 round-trip fixtures, controller tests.

## Architecture

| Item                                          | Status     | Note                                                                                                                                                                                 |
| --------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| DataController ↔ EditingController separation | DONE       | Data uses throwaway view + `dataDowncast`; editing owns long-lived view + `editingDowncast`. No cross-reference.                                                                     |
| `DataProcessor` interface (Ch. 7.1)           | DONE       | `toView` / `toData` / `registerRawContentMatcher` / `useFillerType`.                                                                                                                 |
| `HtmlDataProcessor` + `HtmlWriter`            | DONE       | DOMPurify ingest, HTML Standard serialize with entity escaping (`&nbsp;` preserved).                                                                                                 |
| `set()` transparent history batch             | DONE       | `history.markOperationsAsUndone` after load batch.                                                                                                                                   |
| `change:data` → downcast → render             | DONE       | `bindModelToView` batches one view `change()`; `forceRender()` after each model batch.                                                                                               |
| Upcast ingest path                            | WORKAROUND | Frozen `UpcastDispatcher.convert()` double-consumes `name`; DataController uses `upcastElement` + `insertUpcastResult` instead (documented in JSDoc). Conversion slice fix deferred. |
| `stylesProcessor` ctor in spec                | DEFERRED   | P0-S07 established `constructor(model, conversion)` — kept for pipeline access; no StylesProcessor type yet.                                                                         |

## Performance

| Item                                | Status     | Note                                                                                                       |
| ----------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------- |
| Throwaway view per `get()`/`set()`  | DONE       | No state carried across data calls.                                                                        |
| `forceRender` on every editing diff | ACCEPTABLE | Walking-skeleton trade-off until incremental child `_domElement` binding hardens; avoids silent DOM drift. |
| DOMPurify wrapper div               | DONE       | One extra container node during sanitize only; unwrapped before view walk.                                 |
| Forbidden-node strip walk           | DONE       | O(n) on ingest fragment; n is small for P0 fixtures.                                                       |

## A11y / IME

| Item                               | Status | Note                                                                                 |
| ---------------------------------- | ------ | ------------------------------------------------------------------------------------ |
| Composition guard untouched        | PASS   | No edits to `CompositionObserver` / `Renderer.isComposing`.                          |
| IME corpus regression              | PASS   | `pnpm test:ime` — 21 fixtures green.                                                 |
| `view/document.test.ts` regression | PASS   | Included in full engine suite (373 tests).                                           |
| Script / event-handler stripping   | DONE   | DOMPurify + explicit `FORBIDDEN_TAGS` + `on*` attr removal for incomplete DOM hosts. |

## IP / clean-room

| Item                           | Status  | Note                                                                             |
| ------------------------------ | ------- | -------------------------------------------------------------------------------- |
| No ReferenceEditor source/code references | PASS    | Citations: HTML Standard parsing/serialization, DOM Standard, Editing TF.        |
| `data-editor-clone-*` only        | PASS    | Wrapper attr `data-editor-clone-wrapper`; filler hook uses `data-editor-clone-filler`. |
| `dompurify@^3` added           | PASS    | Apache-2.0, whitelisted in `ALLOWED-DEPENDENCIES.yaml`.                          |
| Tier-B similarity              | NOT RUN | `ReferenceEditor_CORPUS_PATH` not mounted locally (same deferral as P0-S06-r2 / P0-S07).    |

## Test coverage added

- `controller.test.ts` — HtmlWriter/HtmlDataProcessor, DataController set/get/script strip/nbsp/history, EditingController mapper/DOM e2e, 30× `tests/fixtures/round-trip/*.html`
- `_helpers.ts` — schema + paragraph converter bootstrap, HTML normalizer

## Residual risks (acceptable for P0-S08)

1. **Upcast `convert()` double-consume** in frozen conversion helpers — DataController works around; feature plugins using `convert()` for paste may need the conversion-layer fix in a dedicated slice.
2. **happy-dom DOMPurify** does not fully mirror browser tag stripping — explicit `_stripForbiddenNodes` backstops script injection tests.
3. **Incremental text append** may produce multiple view text siblings; tests aggregate child text. Merge/coalesce ships with Typing (P0-S12).

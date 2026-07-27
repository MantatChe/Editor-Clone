# P0-S12 — Typing + Undo + ClassicEditor + integration self-audit

Date: 2026-06-05  
Scope: `@editor-clone/typing`, `@editor-clone/undo`, `@editor-clone/clipboard`, `@editor-clone/select-all`, `@editor-clone/enter`, `@editor-clone/classic-editor`, IME corpus (50), playground demos, regression suite.

## Gate results

| Gate                           | Status   | Notes                                                                                                                                                                                                            |
| ------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`               | **PASS** | 25/25 workspace packages.                                                                                                                                                                                        |
| `pnpm test`                    | **PASS** | engine **413**, core **35**, utils **63**, ui **33**, paragraph **21**, basic-styles **34**, typing **4**, undo **5**, classic-editor **4** (+ clipboard/select-all/enter passWithNoTests).                      |
| `pnpm test:ime`                | **PASS** | **50/50** IME fixtures via real `Typing` plugin + workspace alias dedup in `vitest.ime.config.ts`.                                                                                                               |
| `pnpm test:fixtures`           | **PASS** | paragraph + bold round-trip fixtures unchanged.                                                                                                                                                                  |
| `pnpm test:regression`         | **PASS** | 6 happy-dom integration tests (`p0-s12-integration.test.ts`, `typing-undo-integration.test.ts`). Browser Playwright specs live under `test:regression:browser` (requires `playwright install` + browser launch). |
| `pnpm build`                   | **PASS** | 13/13 packages incl. all P0-S12 feature packages.                                                                                                                                                                |
| `pnpm ci:licenses`             | **PASS** | No new runtime deps; source-import + comment scan clean.                                                                                                                                                         |
| `pnpm -w run ci:api-extractor` | **PASS** | New snapshots: typing, undo, clipboard, select-all, enter, classic-editor.                                                                                                                                       |

---

## Acceptance criteria mapping (`phase-0-walking-skeleton.md` §P0-S12)

| Spec criterion                                                       | Status | Test / demo citation                                                                                                       |
| -------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------- |
| `Typing` — `beforeinput` → `insertText` / delete ops                 | PASS   | `packages/typing/tests/typing.test.ts`                                                                                     |
| IME — defer while composing; commit on `compositionend`              | PASS   | `typing.test.ts`; IME corpus 50/50                                                                                         |
| `Undo` / `Redo` commands + Ctrl/Cmd+Z/Y                              | PASS   | `packages/undo/tests/undo.test.ts`                                                                                         |
| `ClassicEditor.create()` mounts toolbar + editable                   | PASS   | `packages/classic-editor/tests/classiceditor.test.ts`                                                                      |
| Default plugins: Paragraph, Bold, Typing, Undo (+ clipboard helpers) | PASS   | `classiceditor.ts` DEFAULT_PLUGINS                                                                                         |
| Integration demo page                                                | PASS   | `apps/playground/slices/P0-S12/index.html`                                                                                 |
| Two-`EditorState` OT merge demo                                      | PASS   | `two-state-merge.html` + `tests/regression/p0-s12-integration.test.ts` (OT convergence) + engine `two-state-merge.test.ts` |
| IME corpus ≥40 (spec: 50)                                            | PASS   | 50 JSON fixtures under `tests/ime-fixtures/`                                                                               |

---

## Four-angle self-audit

### Architecture

| Finding                                                                                             | Severity    | Treatment                                                                                            |
| --------------------------------------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------- |
| Engine lacks partial-text `RemoveOperation`; delete uses text-node replace workaround               | ACCEPTABLE  | `deleteutils.ts` replaces node data; documented in JSDoc. Phase 1 engine slice can add split-remove. |
| `getInsertionAttributes` split: `plainInsert` vs `inheritTrailing` for boundary typing              | INTENTIONAL | Matches Editing TF + IME corpus (`plain-after-bold` vs `bold-trailing`).                             |
| `ClassicEditor` implements `ui` on subclass; base `Editor` still headless                           | EXPECTED    | P0-S09/P0-S11 deferral; only ClassicEditor exposes `EditorUI`.                                       |
| Clipboard paste is plain-text only                                                                  | DEFERRED    | Phase 7 HTML paste pipeline.                                                                         |
| `Enter` plugin uses `writer.split` minimal path                                                     | ACCEPTABLE  | Full enter-key soft-break semantics deferred to block plugins in Phase 1+.                           |
| Vitest root IME runner required workspace `resolve.alias` to avoid duplicate `@editor-clone/*` classes | FIXED       | `vitest.ime.config.ts` mirrors playground Vite aliases.                                              |
| `test:regression` uses happy-dom (not Playwright) in default gate                                   | DOCUMENTED  | `test:regression:browser` retains Playwright specs for CI with browsers installed.                   |

### Performance

| Finding                                                    | Severity   | Treatment                                                            |
| ---------------------------------------------------------- | ---------- | -------------------------------------------------------------------- |
| `Intl.Segmenter` per delete call                           | ACCEPTABLE | Phase 0 doc sizes; cache segmenter in Phase 1 if profiling warrants. |
| Undo stacks clone operation batches on every `change:data` | ACCEPTABLE | Matches History slice design; collab-scale batching deferred.        |
| IME corpus 50× full editor bootstrap per test              | ACCEPTABLE | ~1s total; parallelizable in CI.                                     |

### A11y / IME

| Finding                                                            | Severity | Treatment                                                                                |
| ------------------------------------------------------------------ | -------- | ---------------------------------------------------------------------------------------- |
| Composition guard chain respected (P0-S06–S09 r2)                  | PASS     | Typing defers deletes during compose; no `DataController.set` during compose in tests.   |
| `insertCompositionText` dedup while composing                      | PASS     | Typing `_isCompositionDuplicate`; InputObserver engine dedup.                            |
| `beforeinput` + `input` double-fire suppressed                     | PASS     | `_suppressNextInput` in Typing (`safari-autocorrect` fixture).                           |
| `insertReplacementText` during open composition                    | PASS     | Dedicated branch (not blocked by `isComposing`).                                         |
| Backspace mid-composition does not mutate model                    | PASS     | Delete handlers return early when `view.isComposing`.                                    |
| Editable `data-editor-clone-editable`, toolbar buttons `aria-pressed` | PASS     | `ClassicEditorUIView`; Bold/Undo UI from prior slices.                                   |
| No `TooltipManager` / `AriaLiveAnnouncer` wired                    | DEFERRED | P0-S10 deferral.                                                                         |
| Playwright mobile IME matrix in CI                                 | DEFERRED | happy-dom corpus is Gate 6; browser IME profiles optional via `test:regression:browser`. |

### IP / clean-room

| Finding                                                                                 | Severity      | Treatment                                                       |
| --------------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------- |
| No `data-editor-*` / `reference editor errors or vendor identifiers references                                 | PASS          | Grep-verified across new packages.                              |
| Spec citations: Input Events LS, UI Events composition, Editing TF, OT transform papers | PASS          | JSDoc in `typing.ts`, `undoediting.ts`, `classiceditor.ts`.     |
| SPDX header on every new `.ts` file                                                     | PASS          | Verified on package `src/` trees.                               |
| No new runtime dependencies                                                             | PASS          | Workspace packages only; `tools/dependency-rules.json` updated. |
| `pnpm ci:similarity-check` not re-run locally                                           | DEFERRED (CI) | Tier B unchanged.                                               |

---

## Post-merge findings

| Gap                                                                                                                                                                                                                                                                                                                                     | Fix                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit/regression tests called `editor.model.change(writer => writer.insertText(...))` or asserted `getData()` only, so undo could pass while the mounted editing view stayed stale. `UndoEditing` applied history ops via bare `op._execute()`, which bypasses `Writer` batching — no `change:data`, no editing downcast, DOM unchanged. | Added `Writer.applyOperation()`, routed `UndoEditing.undo()` / `redo()` through it, and call `editing.forceRender()` after each step so the editable DOM reconciles. New `tests/regression/typing-undo-integration.test.ts` boots real `ClassicEditor`, types via `beforeinput` → `InputObserver`, and asserts model **and** `editable.textContent` after undo/redo plus Cmd+Z. |

---

## Post-merge findings round 2

| Topic                     | Detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bug**                   | After the round-1 DOM fix, chained undo still failed in the playground: first undo worked; second and later undos returned zero reverse ops from `History.getUndoableOperations(from, to)` even though the undo stack still held batches. Root cause: each undo applies inverse ops via `Writer.applyOperation`, appending new history entries and advancing `model.version`. Stack entries store static `fromVersion`/`toVersion` ranges; `getUndoableOperations` skips entries flagged `UNDONE_MARKER` and re-derives inverses from serialized history at those indices. Once prior undos insert reverse ops and mark ranges, subsequent lookups for earlier batches can return empty (version drift + undone filtering) — the probe trace’s `reversed ops count: 0` on batch `[3,4]`. |
| **Fix chosen (Option C)** | At `change:data` push time, serialize forward ops and pre-compute inverse ops (`getReversed().toJSON()`). `undo()` / `redo()` deserialize and apply stored ops — no history re-query. Still call `markOperationsAsUndone` for OT branch metadata. Added `ChangeDataPayload.isUndoable` / `Document.change({ isUndoable: false })` so `DataController.set` (initial HTML load) does not pollute the stack. Sync `_refreshUndoRedoCommands()` after each step so chained toolbar undo/redo works without extra microtask flushes.                                                                                                                                                                                                                                                          |
| **Deferred**              | Full OT transform of inverse ops against intervening concurrent edits and undo-generated ops (Option A / Sun et al. CSCW’98). Stored inverses are correct for linear typing + linear undo/redo only; concurrent remote ops or undo-then-edit-then-undo on overlapping ranges may need transform before apply.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

---

## Post-merge findings round 3

| Topic                                  | Detail                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bug (first keystroke eaten)**        | After `ClassicEditor.create()` with non-empty `initialData`, `DataController._resetSelection` collapsed the model caret at offset **0** (start of root). The browser DOM caret landed at end-of-content on focus/click, so the first `beforeinput` from `InputObserver`/`Typing` applied against model offset 0 while the user perceived end-of-document typing — the leading character was dropped (`"hello"` → `"ello"` appended after `"Hello world."`). |
| **Fix**                                | `DataController._resetSelection` now uses `writer.createPositionAt(modelRoot, 'end')` after every `set()` / `init()` load so model and DOM agree. Regression: `packages/engine/tests/controller/controller.test.ts` (`setData collapses selection at end of root content`) and `packages/classic-editor/tests/classiceditor.test.ts` (`create() with initial content places selection at end of root`).                                                     |
| **Smoke test fixes**                   | P0 browser gate (`apps/e2e/tests/p0-smoke.spec.ts`): `resetEmptyEditor()` via `setData('<p></p>')` before keyboard tests; corrected `editor.model.getRoot('main')` (was wrongly `editor.model.document.getRoot`). Two-state merge uses `window.editorA` / `window.editorB` as exposed by `two-state-merge.ts`.                                                                                                                                              |
| **macOS 26 / Node 25 Playwright arch** | `os.cpus()` returns `[]` on Darwin 25 (macOS Tahoe), so Playwright mis-detects arm64 as x64. `tools/scripts/test-browser.mjs` auto-sets `PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=mac26-arm64` when `darwin` + `release` 25.x + `arm64` and no override is set. TODO: remove when [Playwright #38043](https://github.com/microsoft/playwright/issues/38043) lands in a future Playwright release.                                                                  |

---

## Open Phase 0 deferrals (Phase 1+)

| Item                                                      | Reason                                                                                  |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `@editor-clone/theme-lark`                                   | P0-S10 deferral; demos run without theme CSS.                                           |
| `TooltipManager`, `AriaLiveAnnouncer`                     | P0-S10 UI polish.                                                                       |
| HTML clipboard / paste pipeline                           | Phase 7 scope.                                                                          |
| Partial-text `RemoveOperation` in engine                  | Typing delete workaround sufficient for walking skeleton.                               |
| `schema.getValidRanges()` for BoldCommand                 | P0-S11 deferral.                                                                        |
| Base `Editor.focus()`                                     | ClassicEditor focuses editable via DOM; abstract API deferred.                          |
| Full Playwright 5-browser regression in default gate      | Requires browser bundle download; `test:regression:browser` for CI agents with network. |
| `v0.0.0-walking-skeleton` git tag + README Phase 0 banner | Post-merge housekeeping (optional per spec footer).                                     |

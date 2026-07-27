# P0-S11 — Paragraph + Bold self-audit

Date: 2026-06-05  
Scope: `@editor-clone/paragraph`, `@editor-clone/basic-styles` — schema/conversion/commands/UI, fixtures, `paragraph.api.md`, `basic-styles.api.md`.

## Gate results

| Gate                           | Status | Notes                                                                                          |
| ------------------------------ | ------ | ---------------------------------------------------------------------------------------------- |
| `pnpm typecheck`               | PASS   | 0 errors across workspace (incl. new packages).                                                |
| `pnpm test`                    | PASS   | **586** tests — engine 413, core 35, utils 60, ui 32, paragraph **+19**, basic-styles **+27**. |
| `pnpm test:ime`                | PASS   | 21 IME fixtures green (unchanged).                                                             |
| `pnpm test:fixtures`           | PASS   | paragraph 12 + bold 12 fixture round-trips.                                                    |
| `pnpm build`                   | PASS   | paragraph ESM 5.7 KB; basic-styles ESM 6.1 KB.                                                 |
| `pnpm ci:licenses`             | PASS   | No new runtime deps; comment scan clean after icon header rephrase.                            |
| `pnpm -w run ci:api-extractor` | PASS   | Initial `paragraph.api.md` + `basic-styles.api.md`; existing snapshots unchanged.              |

---

## Acceptance criteria mapping (`phase-0-walking-skeleton.md` §P0-S11)

| Spec criterion                                           | Status | Test citation                                                   |
| -------------------------------------------------------- | ------ | --------------------------------------------------------------- |
| `setData('<p>hello</p>')` → paragraph model              | PASS   | `paragraphediting.test.ts > round-trips <p>`                    |
| `getData()` round-trips                                  | PASS   | `paragraphediting.test.ts`; `fixtures.test.ts` (12)             |
| `editor.execute('bold')` collapsed → selection attribute | PASS   | `boldediting.test.ts > pending bold at collapsed selection`     |
| `editor.execute('bold')` range → bold attribute          | PASS   | `boldediting.test.ts > command toggles bold on range selection` |
| `setData('<p><strong>hi</strong></p>')` → bold model     | PASS   | `boldediting.test.ts > upcasts <strong>`                        |
| Fixtures 10+ each round-trip                             | PASS   | paragraph 12, bold 12 under `tests/fixtures/`                   |
| Paragraph always-one-block after `setData('')`           | PASS   | `paragraphediting.test.ts > ensures always one paragraph`       |
| Bold UI toolbar toggle                                   | PASS   | `boldui.test.ts`; `integration.test.ts`                         |
| Ctrl+B keystroke                                         | PASS   | `boldediting.test.ts > Ctrl+B fires bold command`               |

---

## Four-angle self-audit

### Architecture

| Finding                                                                 | Severity    | Treatment                                                                                                                                                                                         |
| ----------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Editor` has no `ui` property yet (P0-S10 deferral)                     | EXPECTED    | `getEditorUI()` duck-types `EditorWithUI`; tests attach `HeadlessEditorUI`. ClassicEditor wires real `EditorUI` in P0-S12.                                                                        |
| Bold upcast returns temporary `paragraph` wrappers for phrasing tags    | ACCEPTABLE  | `flattenInlineParagraphWrappers` (paragraph) + `liftNestedParagraphs` post-fixer collapse to valid model; downcast emits canonical `<strong>`.                                                    |
| `BoldEditing` depends on `ParagraphEditing` for schema + flatten helper | INTENTIONAL | Feature packages compose; bold requires block context per HTML LS.                                                                                                                                |
| `schema.getValidRanges()` not implemented in engine                     | DEFERRED    | `BoldCommand` uses `writer.setAttribute`/`removeAttribute` on selection ranges directly (engine writer already splits homogeneous runs). Full `getValidRanges` lands when headings/lists need it. |
| Core `Editor` TODO for `change:attribute:*` command refresh not wired   | WORKAROUND  | `BoldEditing` listens to `change:attribute:bold` and calls `command.refresh()` locally.                                                                                                           |
| Paragraph command inserts sibling block (minimal)                       | ACCEPTABLE  | P0-S11 spec asks for insert-at-selection; Enter/split refinement deferred to P0-S12 `Enter` plugin.                                                                                               |

### Performance

| Finding                                                                     | Severity   | Treatment                                                              |
| --------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------- |
| Post-fixer scans all root paragraphs each batch                             | ACCEPTABLE | O(#blocks); typical doc has few blocks in Phase 0.                     |
| Bold upcast pre-walks children via `upcastElement` before live convert      | INHERITED  | Engine conversion design from P0-S07; acceptable for P0 fixture sizes. |
| `BoldCommand._walkRangeText` try/catch fallback for interior text positions | ACCEPTABLE | Rare path; avoids throwing during `refresh()` on edge selections.      |

### A11y / IME

| Finding                                                        | Severity | Treatment                                                                      |
| -------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------ |
| Bold toolbar uses `ToggleButtonView` with `aria-pressed`       | PASS     | `boldui.test.ts > registers bold factory entry`                                |
| Tooltip includes env-specific Ctrl/Cmd+B hint                  | PASS     | `boldui.test.ts > displays keystroke shortcut in tooltip`                      |
| Collapsed bold sets selection attribute for typing inheritance | PASS     | Per Editing TF; `boldediting.test.ts > pending bold`                           |
| IME corpus unchanged (21 green)                                | PASS     | Bold does not alter composition path (engine guard intact).                    |
| No live `TooltipManager` hover UI                              | DEFERRED | P0-S10 deferral; tooltip string + `aria-describedby` pattern ready for P0-S12. |

### IP / clean-room

| Finding                                                                  | Severity      | Treatment                                                 |
| ------------------------------------------------------------------------ | ------------- | --------------------------------------------------------- |
| No `data-editor-*` attributes                                               | PASS          | Only `data-editor-clone-*` via existing ButtonView.          |
| No `reference editor errors or vendor identifiers references                                 | PASS          | Grep-verified across new packages.                        |
| Bold icon is original inline SVG with license comment                    | PASS          | `boldicon.ts`; license gate comment scan passes.          |
| Spec citations: HTML LS `<strong>`/`<b>`, ARIA APG toggle, Editing TF    | PASS          | JSDoc in `boldediting.ts`, `boldcommand.ts`, `boldui.ts`. |
| AttributeElement priority `5` documented (W3C ascending)                 | PASS          | `BOLD_ATTR_PRIORITY` in `boldediting.ts`.                 |
| No new runtime dependencies                                              | PASS          | Workspace packages only.                                  |
| `pnpm ci:similarity-check` not re-run locally (`ReferenceEditor_CORPUS_PATH` unset) | DEFERRED (CI) | Feature plugins are not Tier B.                           |

---

## Explicit deferrals

| Item                                                      | Reason                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------- |
| `Editor.ui` accessor on core `Editor`                     | Frozen core; ClassicEditor mounts UI in P0-S12.                     |
| `schema.getValidRanges()` usage in BoldCommand            | Engine API not shipped; writer range attribute ops suffice for P0.  |
| Global `change:attribute:*` → command refresh in `Editor` | Frozen core; BoldEditing self-refreshes on `change:attribute:bold`. |
| Italic / underline / headings                             | Out of scope per §P0-S11.                                           |
| `pnpm ci:similarity-check` local run                      | CI gate; corpus path unset locally.                                 |

---

## One-line summary

**P0-S11 ships `@editor-clone/paragraph` + `@editor-clone/basic-styles` (Bold) with schema/conversion/commands/UI, 46 new tests, 24 fixtures, and locked API snapshots; `Editor.ui` wiring and `getValidRanges` remain deferred to P0-S12.**

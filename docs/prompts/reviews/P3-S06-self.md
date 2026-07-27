# P3-S06 §4A Self-Review — Multi-level Lists (legal-style 1.1.1)

Date: 2026-06-11  
Scope: new `@editor-clone/multi-level-list` package, ClassicEditor/playground toolbar integration, browser smoke coverage.  
Status: **PASS** after implementation, recompute fix, and local gates.

## Slice summary

P3-S06 adds legal-style hierarchical numbering for nested numbered lists:

- `listLegalStyle` model attribute on numbered `list` containers.
- `legalList` toggle command and toolbar button.
- downcast annotates root `<ol>` with `class="legal-list"` and `data-editor-clone-legal-list="true"`.
- downcast annotates nested `<ol>` levels with `class="editor-legal-list-level"` and `data-editor-clone-legal-list-level="true"`.
- each direct `<li>` gets a generated `data-editor-clone-list-number` path such as `1`, `1.1`, `1.1.1`.
- legal root `start` and `reversed` are honored through P3-S05 properties.
- upcast recognizes legal-list class/data hints and conservative `mso-list`/`legal-list` style hints.

## Acceptance mapping

| Requirement                                        | Status | Evidence                                                                                                    |
| -------------------------------------------------- | -----: | ----------------------------------------------------------------------------------------------------------- |
| spec exists for legal-style multi-level lists      |   PASS | `specs/phase-3/multi-level-lists.md`.                                                                       |
| model stores legal-style state                     |   PASS | `packages/multi-level-list/src/multilevellistediting.ts`; schema unit test covers `listLegalStyle`.         |
| toggle command works only for numbered lists       |   PASS | `MultiLevelListCommand` uses `getSelectedNumberedLists()`; unit test verifies disabled on bulleted list.    |
| nested output includes legal paths                 |   PASS | unit test asserts `1.1.1`; browser smoke asserts `2`, `2.1`, `2.1.1`.                                       |
| root start/reversed affect legal paths             |   PASS | unit test covers reversed start `5`, then updates start to `7` and recomputes to `7`, `8`, `8.1`.           |
| legal metadata round-trips from data HTML          |   PASS | upcast test preserves `class="legal-list"`, data attr, and `listStart`.                                     |
| toolbar surface exists in ClassicEditor/playground |   PASS | default toolbar includes `legalList`; browser smoke clicks `Legal-style list`.                              |
| start/reversed changes recompute legal markers     |   PASS | low-priority downcast refresh listener recomputes legal numbering after `listStart`/`listReversed` changes. |

## §4A Self-Review Pass

### Bloat check

PASS. The new package has a small surface: constants, numbering writer, editing plugin, command, UI plugin, aggregate plugin, tests, and API report. It reuses P3-S05 list-selection/numbered-list helpers instead of inventing another selected-list scanner.

### Restructure check

PASS. The legal-numbering writer is isolated in `legalnumbering.ts`, while `multilevellistediting.ts` handles schema/conversion and `multilevellistcommand.ts` handles model mutation. Legal upcast is registered before generic list-properties upcast in default plugin order and uses highest priority to avoid losing the `listLegalStyle` marker.

### Speed check

PASS. Legal path recomputation is action/downcast-time only. It walks affected rendered list subtrees when `listLegalStyle`, `listType`, `listStart`, or `listReversed` changes; it does not run on plain text typing unless the list subtree is re-rendered by the editor.

### Allocation check

PASS. Number path arrays are allocated per direct list item during downcast. This is proportional to list output size and bounded to conversion/render, not a keystroke parser loop.

### Correctness / safety check

PASS after fix. The first implementation did not recompute generated legal markers when P3-S05 start/reversed changed after legal mode was already enabled. The final implementation adds a low-priority refresh listener and removes stray nested `start`/`reversed` attributes when nested legal levels are regenerated. Unit tests now cover this recompute path.

## Gate evidence

| Gate                                             |            Status | Tail / note                                                                               |
| ------------------------------------------------ | ----------------: | ----------------------------------------------------------------------------------------- |
| `pnpm build`                                     |              PASS | Turbo build: `29 successful, 29 total`.                                                   |
| `pnpm typecheck`                                 |              PASS | Turbo typecheck: `57 successful, 57 total`.                                               |
| `pnpm test`                                      |              PASS | Turbo tests: `56 successful, 56 total`; `@editor-clone/multi-level-list` reports `6 passed`. |
| `pnpm --filter @editor-clone/multi-level-list test` |              PASS | Focused run: `Tests 6 passed`.                                                            |
| `pnpm test:browser`                              |              PASS | Chromium smoke: `44 passed`; includes legal-style list browser test.                      |
| `pnpm ci:api-extractor`                          |              PASS | API Extractor gate passed; `multi-level-list.api.md` updated.                             |
| `pnpm ci:licenses`                               |              PASS | License gate passed; no banned imports/suspicious markers.                                |
| `pnpm ci:similarity-check`                       | PASS (local skip) | Local skip permitted because `ReferenceEditor_CORPUS_PATH` is not mounted; CI remains fail-closed.   |

## Follow-up recommendation

The P3-S06 importer intentionally preserves only structural legal-list hints and conservative `mso-list` detection. Full Word/office numbering metadata reconstruction should be a separate import-fidelity slice, not folded into this legal-style rendering slice.

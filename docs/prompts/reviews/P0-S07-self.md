# P0-S07 Self-Audit — Conversion layer

Date: 2026-06-05  
Scope: Mapper, Upcast/Downcast dispatchers, Conversion facade, EditingController wiring, tests.

## Architecture

| Item                                           | Status   | Note                                                                                                                         |
| ---------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Bidirectional Mapper with position events      | DONE     | `modelToViewPosition` / `viewToModelPosition` hooks; WeakMap-backed element/text bindings.                                   |
| Three pipelines on `Conversion`                | DONE     | `upcast`, `dataDowncast`, `editingDowncast` + `for()` fluent helpers.                                                        |
| `change:data` → single `viewDocument.change()` | DONE     | `Conversion.bindModelToView()` batches diff application per model change set.                                                |
| DowncastWriter marks dirty via ViewDocument    | DONE     | Optional `ViewDocument` ctor; structural/attr/text mutations call `_markToSync`.                                             |
| Consumable cooperation                         | DONE     | Per-object WeakMap consumable store (fixed `[object Object]` key collision).                                                 |
| Incremental DOM on first insert                | DEFERRED | New subtrees need `forceRender()` until child `_domElement` binding is wired in P0-S08; view tree is correct after downcast. |

## Performance

| Item                                | Status | Note                                                                               |
| ----------------------------------- | ------ | ---------------------------------------------------------------------------------- |
| One view `change()` per model batch | DONE   | `bindModelToView` opens a single batch.                                            |
| Per-diff consumable instance        | DONE   | Fresh `ModelConsumable` per `createDowncastApi` call; no cross-batch leakage.      |
| Attribute wrap after append         | DONE   | `applyTextAttributes` runs post-append so converters see parented view text.       |
| Full-tree resync helper             | DONE   | `syncModelRootToView` for init / `forceRender` paths; not used on every keystroke. |

## A11y / IME

| Item                               | Status | Note                                                                                                  |
| ---------------------------------- | ------ | ----------------------------------------------------------------------------------------------------- |
| Composition guard preserved        | PASS   | No changes to `Renderer.isComposing` or observer plumbing.                                            |
| IME corpus regression              | PASS   | `pnpm test:ime` — 21 fixtures green.                                                                  |
| View document tests                | PASS   | `document.test.ts` unchanged behavior.                                                                |
| Selection/Mapper hooks for widgets | DONE   | Mapper emits position events for plugin overrides (widget cursor normalization deferred to features). |

## IP / clean-room

| Item                                  | Status  | Note                                                                                  |
| ------------------------------------- | ------- | ------------------------------------------------------------------------------------- |
| No ReferenceEditor source/code references        | PASS    | Algorithms cite W3C DOM / HTML / Editing TF URLs in JSDoc.                            |
| No `data-editor-*` (except clone prefix) | PASS    | Marker fallback uses `data-editor-clone-marker`; filler remains `data-editor-clone-filler`. |
| No new runtime dependencies           | PASS    | Conversion layer uses only `@editor-clone/utils` + existing engine modules.              |
| Tier-B similarity                     | NOT RUN | `ReferenceEditor_CORPUS_PATH` not mounted locally (same deferral as P0-S06-r2 R1).               |

## Test coverage added

- `consumable.test.ts` — atomic `consume()` / `test()` / `revert()` bookkeeping
- `conversion.test.ts` — upcast/downcast round-trips, editing class affordance, attribute wrap, marker dispatch, Mapper position RT, model→view→DOM e2e

## Residual risks (acceptable for P0-S07)

1. **Remove diff reconciliation** is best-effort (unbind + single-child removal); full incremental remove ships with EditingController hardening in P0-S08.
2. **`attributeToAttribute` upcast** registers broad fallbacks; feature plugins (P0-S11 Bold) will register precise converters.
3. **Marker downcast** fires events but does not yet materialize highlight DOM (P0-S08 + comment plugin).

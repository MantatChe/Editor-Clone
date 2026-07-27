<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/engine` — controller layer

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Sibling docs: `engine-model.md`, `engine-model-operation.md`.

## Headline

Controller scope: **5 files, 566 LOC, ~63 test cases** across `tests/controller/`. Tier in main audit: contributes to engine's 🟩. After deep-read: **🟩 — small but precise**. This is the layer `core.Editor` imports — see I-004 for the layering inversion concern.

## File-by-file inventory

| File                       |  LOC | Purpose                                                                                                                                                                                                                                             |
| -------------------------- | ---: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                 |   12 | Re-export                                                                                                                                                                                                                                           |
| `datacontroller.ts`        |  259 | `DataController` — owns the **data-pipeline** (HTML ⇄ throwaway view ⇄ upcast/downcast ⇄ model); composition-aware; input-limit enforcement; `set` (non-undoable batch) + `get` (ephemeral view + ephemeral mapper) + `insertHtml` (undoable batch) |
| `editingcontroller.ts`     |   95 | `EditingController` — **long-lived view document** synced via `Conversion.bindModelToView`; `forceRender` deferred until `compositionend` when composing                                                                                            |
| `compositionguarderror.ts` |    — | Typed error for "won't do this during IME"; carries operation name (`'set'`, `'get'`, `'execute'`)                                                                                                                                                  |
| `inserthtml.ts`            | ~170 | Smart insert-HTML-at-selection: range-replace if selection not collapsed; single-pasted-block-into-empty-same-named-block merges children; nodes intermingle with schema-respect                                                                    |

## Non-obvious correctness

- **DataController never references EditingController** — comment in source. Each `get()` uses a fresh `ViewDocument` + fresh `Mapper`, so calling `getData()` from inside a downcast handler doesn't corrupt the editing mapper.
- **Data load is non-undoable + history-cleared**: `set()` marks `versionBefore+1..versionAfter` as undone (`markOperationsAsUndone`). So you can't accidentally undo the initial editor load and end up with an empty doc.
- **Composition contracts** are explicit and asymmetric:
  - `set()` and `insertHtml()` reject during composition (throw `CompositionGuardError`).
  - `get()` defaults to `'committed'` mode (returns committed model, excluding in-progress IME text); `'throw'` mode is opt-in.
- **Input limits** are enforced in two places: parse-time (`assertHtmlInputWithinLimits`) and parsed-tree-time (`assertViewFragmentWithinLimits`). Defends against giant paste / malicious upload at the controller boundary.
- **Marker clear on `setData`**: `_clearMarkers(rootName)` wipes all markers whose `getRange().root === root` before re-upcast. So loading new HTML doesn't leave stale collaboration markers from the previous doc.
- **`useProcessor(processor)` before `init()`**: plugins (Markdown I/O) can swap the data processor during bootstrap. Throws if called after init.
- **`EditingController.forceRender` deferred-until-compositionend**: lazy `_ensureCompositionGuard` registers exactly once; on `change:isComposing → false`, the pending force render fires. Cleaner than polling.
- **`insertHtml` single-block paste smart path**:
  - If pasting a single block of the same name as the empty enclosing block → move children, set caret at end.
  - If pasting a single block of the same name as a non-empty enclosing block, and children are schema-permitted → insert children directly into the enclosing block.
  - Otherwise → normal node insertion with `resolveBlockInsertPosition` to split the enclosing block as needed.

## Sub-feature checklist (controller-related parts of `engine` row)

| Sub-feature                                | Status | Notes                                            |
| ------------------------------------------ | ------ | ------------------------------------------------ |
| `DataController`                           | ✅     |                                                  |
| `EditingController`                        | ✅     |                                                  |
| `DomConverter` _bridge for data pipeline_  | ✅     | Via `HtmlDataProcessor` (next batch will cover)  |
| `Conversion (up/downcast)` _orchestration_ | ✅     | `bindModelToView` plus the per-call sync helpers |
| Composition guard                          | ✅     | Typed error; asymmetric contract documented      |
| Input limit enforcement                    | ✅     | Two-stage                                        |

## Real gaps

1. **`CompositionGuardError` is engine-side but caught in `core.Editor.execute()`** — see I-004. The fact that controllers throw this and core catches it is the smoking gun for "controller types should live in core".
2. **No multi-root support in `set()` for non-`main` roots** — the `rootName` option exists, but the surrounding flow (`_resetSelection`, `_clearMarkers`, `_clearRoot`) only handles one root at a time. Multi-root editors will need to call `set` per root, which leaves a window where one root is empty mid-update.
3. **`insertHtml` has no explicit "don't change schema-invalid drops"** test — when a pasted block isn't schema-allowed at the position, behavior is "skip silently". A test asserting this graceful skip would be helpful.
4. **`EditingController.forceRender` race**: if `forceRender` is called twice during composition, the deferred kick-off only runs once (correct), but if it's called outside composition, then immediately inside composition, there's a window where the synchronous run already started. Probably not reachable in practice; worth a comment.
5. **`DataController` doesn't expose a "before-set / after-set" event** — plugins that need to react to data loads have to listen to `model.change:data` and filter out `isUndoable=false` batches, which is fragile.
6. **`insertHtml` always upcasts via the editing/data conversion the same way** — there's no "I'm inserting from clipboard, apply paste-specific filters" hook. Lives in the `clipboard` package separately, but the lack of a controller-level hook means each insert-from-X path re-implements its filter chain.

## Test coverage (~63 cases in `tests/controller/`)

- `controller.test.ts` (30) — DataController happy paths + composition guard + input limits
- `inserthtml.test.ts` (5) — smart-paste branches
- `marker-data-roundtrip.test.ts` (2) — marker preservation through `get`/`set`
- `inputlimits.test.ts` (5) — DoS protection
- `p0-s08-r2-regression.test.ts` (21) — regression bundle from the P0-S08 review pass

Gap: `EditingController.forceRender` deferred-until-compositionend has limited explicit tests beyond the overall composition-handling regressions.

## Verdict

**🟩.** Cleanly engineered. The one structural concern is layering (I-004), not correctness.

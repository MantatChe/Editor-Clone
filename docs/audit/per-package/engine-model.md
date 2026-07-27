<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/engine` — model layer

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. This is one of six per-submodule documents for the engine; see also `engine-model-operation.md`, `engine-controller.md`, and (next batch) `engine-view.md`, `engine-conversion.md`, `engine-dataprocessor-misc.md`.

## Headline

Model layer scope: **19 files, 3,396 LOC, 234 test cases** (engine-wide tier is **🟩** dense). After deep-read: **🟩 confirmed — this is the most thoroughly engineered part of the repo**. Nearly every subtlety that production OT editors get wrong is handled: post-fixer convergence cap, multi-root + graveyard, `enqueueChange` for nested batches, snapshot replay for collaboration, formatting-attribute taxonomy.

## File-by-file inventory

| File                   |  LOC | Purpose                                                                                                                                                                                                                                                               |
| ---------------------- | ---: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`             |   45 | Public namespace exports                                                                                                                                                                                                                                              |
| `document.ts`          |  283 | `Document` orchestrator — multi-root, `change()` / `enqueueChange()` / post-fixer convergence loop, `change:data` payload assembly, snapshot to/from, `Document.replay(snapshot, ops)` for collaboration reseed                                                       |
| `schema.ts`            | ~230 | `Schema` — 9 built-ins; lazy `_compiled` cache invalidated by `register`/`extend`; `inheritAllFrom` DAG with cycle-set during merge; `checkChild` is **bidirectional** (`parent.allowChildren ∪ child.allowIn`); `setAttributeProperties` taxonomy for `isFormatting` |
| `node.ts`              |    — | `Node` base class; parent/start-offset/offsetSize/`getPath`                                                                                                                                                                                                           |
| `text.ts`              |    — | `Text` — attribute-aware; `_clone()` returns detached copy                                                                                                                                                                                                            |
| `textproxy.ts`         |    — | `TextProxy` — proxy slice of a `Text` for range walking                                                                                                                                                                                                               |
| `element.ts`           |    — | `Element` — children + attributes + offset model; `_insertChild` etc. internal-only                                                                                                                                                                                   |
| `rootelement.ts`       |    — | `RootElement` — root + name + back-pointer to document                                                                                                                                                                                                                |
| `documentfragment.ts`  |    — | `DocumentFragment` — schema-neutral container                                                                                                                                                                                                                         |
| `position.ts`          |    — | `Position` — root + path + stickiness; comparison; arithmetic via `getShiftedBy`, `getTransformedByMove` etc.                                                                                                                                                         |
| `range.ts`             |    — | `Range` — paired positions + walker (`getWalker()` yields `elementStart/elementEnd/text` items)                                                                                                                                                                       |
| `liverange.ts`         |    — | `LiveRange` — auto-transforms when operations apply; used by Marker                                                                                                                                                                                                   |
| `selection.ts`         |    — | Free `Selection` (not bound to document) — used by clipboard / detached operations                                                                                                                                                                                    |
| `documentselection.ts` |    — | `DocumentSelection` — bound, observable, with gravity (`isGravityOverridden`); attribute mode                                                                                                                                                                         |
| `marker.ts`            |  148 | `Marker` (LiveRange-backed, `affectsData`, `managedUsingOperations`) + `MarkerCollection` (`_transformByOperation` called from Writer; observable `update:<name>` / `remove:<name>`)                                                                                  |
| `writer.ts`            |  365 | Mutation API — `_applyOperation` does execute → transform markers → push to batch → increment version; `cloneElement(deep)`; many wrapper helpers                                                                                                                     |
| `history.ts`           |  127 | Persists serialized JSON; on-demand re-hydration via `OperationFactory.fromJSON`; `undoBatchId` per entry (-1 = undone); `markOperationsAsUndone(from, to)`                                                                                                           |
| `snapshot.ts`          | ~290 | Versioned (`DOCUMENT_SNAPSHOT_VERSION = 1`); deep serialization with `__proto__/constructor/prototype` rejection; multi-root + markers                                                                                                                                |
| `differ.ts`            | ~570 | Slot-based DiffItem assembly; `DiffItem = {insert, remove, attribute, marker}`; **comment documents the M3 coordinate-frame contract**: positions reference pre-batch tree, consumers must re-resolve                                                                 |

## Non-obvious correctness

- **Post-fixer convergence cap**: `Document._runPostFixers` loops up to 50 passes, throws if not converged. Prevents an infinite loop when two fixers re-trigger each other.
- **Re-entrant `change()`**: calling `change(cb)` while a writer is already active returns the same writer (`return callback(this._activeWriter)`). So nested `model.change(...)` from inside another change just shares the batch — no new operations group is created.
- **`enqueueChange`**: when called inside an active change, callback is deferred to after the current change completes. The trailing `_flushEnqueued()` drains it.
- **Coordinate-frame contract (M3)** in `differ.ts`: documented as part of the public contract — DiffItem positions reference pre-batch tree state. Consumers (View layer, feature plugins) must re-resolve via live tree if they need post-batch coords.
- **Marker transform on each op**: `Writer._applyOperation` calls `model.markers._transformByOperation(op)` for every executed operation. So markers stay consistent even mid-batch.
- **`$graveyard` root**: removed nodes go here, not deleted. Enables reinsert operations and faithful reverse-of-remove.
- **`Document.replay(snapshot, operations)`**: full snapshot + serialized-op stream replay. The undo step skipped (`isUndoable: false`). Foundation for collaboration recovery / debugging.
- **Snapshot proto-pollution defense**: `snapshot.ts` `UNSAFE_KEYS` set blocks `__proto__/constructor/prototype` keys on hydration.
- **History undone-marker design**: rather than removing entries, sets `undoBatchId = -1`. So version offsets in subsequent ops remain stable.

## Sub-feature checklist (main audit `engine` row)

| Sub-feature                   | Status         | Notes                                                                               |
| ----------------------------- | -------------- | ----------------------------------------------------------------------------------- |
| Model tree                    | ✅             | `Node / Element / Text / TextProxy / DocumentFragment / RootElement`                |
| Position / Range / LiveRange  | ✅             | Stickiness; walker yields typed items                                               |
| Schema                        | ✅             | Built-ins, `inheritAllFrom`, `checkChild`/`checkAttribute`, `isFormattingAttribute` |
| Selection / DocumentSelection | ✅             | Observable, gravity, attribute mode                                                 |
| Differ                        | ✅             | Slot-based; documented M3 contract                                                  |
| Marker / LiveRange            | ✅             | Auto-transform via Writer                                                           |
| History / Undo basis          | ✅             | Persists serialized ops, `markOperationsAsUndone`                                   |
| Multi-root + `$graveyard`     | ✅             | Beyond the marketing checklist                                                      |
| Snapshot + replay             | ✅             | Beyond the marketing checklist; collaboration-ready                                 |
| OT transform matrix           | _separate doc_ | See `engine-model-operation.md`                                                     |

## Real gaps

1. **`DocumentFragment` doesn't enforce schema** — `$documentFragment` is in the schema, but `checkChild(fragment, child)` returns true universally only because `allowChildren` is empty (so falls back to `child.allowIn` set). This means clipboard fragments can hold anything; pasting back into a schema-constrained root needs schema-aware insertion (lives in `controller/inserthtml.ts`). Worth a test fixture asserting this isn't a foot-gun.
2. **No "schema migrations"** — `DOCUMENT_SNAPSHOT_VERSION = 1` is defined but `assertDocumentSnapshot` doesn't downgrade/upgrade. When v2 ships, every persisted snapshot becomes unreadable without an external migration tool.
3. **PostFixer 50-pass throw** has no recovery path — if a fixer loop misbehaves, the entire editor crashes. A "stop after N, log a warning, keep going" mode would be more production-friendly.
4. **`Differ`'s pre-batch coordinate contract** is correct but unforgiving — every consumer in the repo has had to learn this independently. A `differ.resolvedAt(modelVersion)` helper that re-resolves DiffItem positions against a specific version would reduce the foot-gun surface.
5. **`enqueueChange` is documented** but has no test specifically covering "queued change runs after post-fixers, with its own undoGroup". Worth a unit test.
6. **`Schema._getCompiled()` cycle detection uses a per-call `visiting` set**, but doesn't memoize the "this name has been fully compiled" result mid-recursion — a contrived schema with deep `inheritAllFrom` chains could re-walk subgraphs repeatedly. Probably never an issue in practice.

## Test coverage (234 cases in `tests/model/`)

14 files: tree / position-range / schema / history / snapshot / differ / markers-selection / marker-ot-aware / operation / operation-coverage / operationfactory-validation / operation-r2-regression / document-writer / coverage. The `coverage.test.ts` (42 cases) is again the explicit "fill the holes" file. Strong.

## Verdict

**🟩 dense and accurate.** This is the architectural backbone of the repo and it shows. The "version 1 snapshot lock-in" is the most consequential follow-up; everything else is polish.

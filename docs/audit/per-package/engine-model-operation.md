<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/engine` — model/operation layer (OT)

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Sibling docs: `engine-model.md`, `engine-controller.md`.

## Headline

OT scope: **29 files, 2,558 LOC, 70 test cases** (including a property-based test file). Tier in main audit: contributes to engine's overall 🟩. After deep-read: **🟧 _leaning 🟩_ — the matrix is functionally complete, but two of the 144 cells are covered by a generic structural fallback rather than spec-perfect per-pair handlers**. This is the **only place in the repo flagged with `NotYetImplementedError`** and the only place gated by `Tier B file` similarity rules (LICENSE-POLICY §6.2, 8% threshold).

## File-by-file inventory

| File                                | LOC | Purpose                                                                                                                                                                             |
| ----------------------------------- | --: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                          |  37 | Public exports — 12 op types + `transform()` + `OperationFactory` + `NotYetImplementedError` + serialization helpers                                                                |
| `operation.ts`                      |  55 | Abstract `Operation` base — `baseVersion`, `type`, `isDocumentOperation`, `_execute`, `getReversed`, `clone`, `toJSON`/`_extraJSON`                                                 |
| `notyetimplementederror.ts`         |  10 | Custom error thrown when a `(typeA, typeB)` cell has no registered handler. Currently **unreachable in practice** because P13 fills every cell                                      |
| `insertoperation.ts`                |   — | `insert(at, nodes)`; reverse → `RemoveOperation`                                                                                                                                    |
| `removeoperation.ts`                |   — | `remove(from, howMany)`; targets `$graveyard`; reverse → `ReinsertOperation`                                                                                                        |
| `reinsertoperation.ts`              |   — | Move from graveyard back to a position; reverse → `RemoveOperation`                                                                                                                 |
| `moveoperation.ts`                  |   — | `move(source, howMany, target)`; reverse → its mirror                                                                                                                               |
| `attributeoperation.ts`             |   — | Attribute set/unset over a `Range`; reverse swaps old/new                                                                                                                           |
| `rootattributeoperation.ts`         |   — | Attribute on `RootElement` (not a Range; one root, one key)                                                                                                                         |
| `renameoperation.ts`                |   — | Rename element at a position; reverse swaps names                                                                                                                                   |
| `splitoperation.ts`                 |   — | Split a block at `splitPosition`; tracks `insertionPosition` and optional `graveyardPosition`                                                                                       |
| `mergeoperation.ts`                 |   — | Merge sibling blocks; tracks `sourcePosition / targetPosition / deletionPosition / graveyardPosition`                                                                               |
| `markeroperation.ts`                |   — | Marker add/move/remove as an operation (when `managedUsingOperations: true`)                                                                                                        |
| `nooperation.ts`                    |   — | No-op; produced when the transformed operation degenerates to nothing                                                                                                               |
| `detachoperation.ts`                |   — | Like remove but doesn't preserve in graveyard (true delete)                                                                                                                         |
| `operationfactory.ts`               |   — | `fromJSON(serialized, document)` central deserialization                                                                                                                            |
| `operationvalidation.ts`            |   — | Schema validation for serialized ops + serializable nodes; defends against malformed external input                                                                                 |
| `serialize.ts`                      |   — | `positionToJSON / rangeToJSON / nodeToJSON / deserialize*` helpers                                                                                                                  |
| `serialization.ts`                  |   — | `OPERATION_SERIALIZATION_VERSION` constant + envelope contract                                                                                                                      |
| `transform.ts`                      | 149 | **Dispatch table** — 17 hand-written handlers + P13 generic structural fallback filling every remaining cell                                                                        |
| `transform_insert_insert.ts`        |   — | Hand-written (tie-break via `aIsStrong`)                                                                                                                                            |
| `transform_insert_remove.ts`        |   — | Hand-written (covers both directions of insert↔remove)                                                                                                                              |
| `transform_remove_remove.ts`        |   — | Hand-written (overlapping remove split + `forceWeakRemove` opt)                                                                                                                     |
| `transform_attribute_attribute.ts`  |   — | Hand-written (conflict resolve via `aIsStrong`)                                                                                                                                     |
| `transform_attribute_anything.ts`   |   — | Hand-written (4 pairs: attribute↔{insert,remove})                                                                                                                                   |
| `transform_marker_anything.ts`      |   — | Hand-written (4 pairs: marker handled both as 'a' and 'b')                                                                                                                          |
| `transform_nooperation_anything.ts` |   — | Pass-through for any pair involving noop                                                                                                                                            |
| `transform_p13_structural.ts`       | 378 | **The catch-all**. Generic by-operation position transformer with sub-handlers for InsertOp / DeletionLike / MoveLike / Attribute / Marker / Rename / Split / Merge / RootAttribute |
| `transformhelpers.ts`               |   — | Shared `transformPositionByInsertion`, `transformPositionByDeletion`, `sameParentPath`, `sameRoot`                                                                                  |

## Transform matrix coverage

12 op types × 12 op types = **144 cells**. After P0-S04b:

- 17 hand-written (specific) handlers
- Noop pairs (12 + 11 = 23 cells) pass-through

After P13 (collaboration foundations phase):

- **Every remaining cell delegates to `handleP13Structural`** — a single position-transformation function that branches on `a`'s class. So all 144 cells _have a handler_, but ~100 of them share the same code path.

`_handlerCount()` test inspector exists for asserting table size invariants.

## Bonus / non-obvious correctness

- **`TransformContext` is documented as FROZEN** as of P0-S04b. Only optional fields may be added; the function signature is locked. Real engineering discipline.
- **`Tier B file` comment** appears at the top of `transform.ts` and `transform_p13_structural.ts` — invokes LICENSE-POLICY §6.2 8% similarity threshold. Author acknowledges these are the most ReferenceEditor-shape-imitating files in the repo and accepts a stricter audit threshold.
- **`forceWeakRemove`** option in `TransformContext` — overlapping removes can either split the weaker side or force-drop it. Captures the real-world "delete-while-collab-deletes" race.
- **`identical move overlap tie-break`** in `transformMove` (lines 280–295): when both clients move the same range, the weaker client becomes a NoOperation, the stronger keeps. Without this, both would race-doubly-move and produce phantom content.
- **`operationDeletesSubtreePosition`** in P13: handles "the operation we're transforming sits inside a subtree being removed". Returns true → degenerate to NoOperation. Subtle but correct.
- **`transformedFlatWidth`**: re-projects a `(start, howMany)` flat range through any other operation — the bedrock primitive that lets a generic structural transformer work for Remove / Detach / Move / Reinsert without per-pair logic.
- **`includeMovedStart` option**: distinguishes "position at the start of a moved range" between "before the range" and "first char of the moved content". Determines tie-break of "moved-and-also-typed-at-start".
- **Property-based test** (`transform.property.test.ts`) — the only one in the repo. Validates TP1 (`transform(a, b)` then `b` ≡ apply `a` then transform-of-`b`) over randomly generated op pairs.

## Real gaps

In priority order:

1. **`handleP13Structural` is not spec-perfect for every cell**. It works because position-by-operation transformation is a sound generalization, but specific edge cases — e.g. `split` of a node simultaneously being `merge`d, or `rename` of a node simultaneously being `move`d — get treated by a fold rather than a per-pair table. ReferenceEditor has dedicated handlers for these. The clean-room equivalent would be the next ~30 hand-written `transform_*_*.ts` files.
2. **No "TP2" preservation tests** — Transform Property 2 (composing transforms is commutative-like under specific conditions) is not asserted by the property test. Worth adding.
3. **`NotYetImplementedError` is dead code**. Either remove it (the table is complete), or keep it and add a self-test asserting "no `NotYetImplementedError` is reachable from any cell". The current state — a reachable-by-design throw guard that can never fire — is misleading future readers.
4. **No "matrix completeness" test** asserting `_handlerCount() === 144`. The property is real but unasserted; if P13 wiring regresses, the matrix could silently lose cells.
5. **Rename × Move / Rename × Split / Rename × Merge** — handled by `transformRename` in P13's generic structural handler, but the "renamed element was just moved out" case (covered by `operationDeletesNodeAt`) and the "renamed element was split apart" case are not separately tested.
6. **No fuzz test for serialization round-trip** — `fromJSON(toJSON(op))` is implicitly tested per op type, but a fuzz harness that generates arbitrary op shapes and round-trips would catch regressions in `_extraJSON` fields.
7. **`forceWeakRemove`** is a `TransformContext` option, but no caller in the repo actually sets it. Either it's dead code or it's reserved for the OT scheduler layer that hasn't been wired (look in `collaboration-core` next batch).

## Test coverage (70 cases across 4 files)

- `transform.unit.test.ts` (54 cases) — per-cell happy-path + edge cases for the hand-written handlers
- `transform.p13.test.ts` (8 cases) — P13 generic structural coverage
- `transform.property.test.ts` (~2 describe blocks, internally parametrized) — **property-based TP1 check**
- `two-state-merge.test.ts` (4 cases) — merge interaction scenarios

Plus the model-layer tests (`operation.test.ts`, `operation-coverage.test.ts`, `operationfactory-validation.test.ts`, `operation-r2-regression.test.ts`) round-trip every op type.

## Verdict

**🟧 leaning 🟩 — functionally complete, architecturally a compromise.** Marketing-level "OT transform matrix" sub-feature is satisfied. The honest internal description is: "17 hand-written handlers + a generic structural fallback that covers everything else with sound but not spec-perfect semantics".

Suggested follow-up issue: an **OT matrix hardening slice** that converts ~10 of the highest-risk P13-fallback cells (split↔move, rename↔move, merge↔split, marker↔split) into hand-written handlers, plus the matrix-completeness test and the dead-`NotYetImplementedError` cleanup. Will file alongside the next batch.

# P0-S05 Audit (§4A + inline §4B)

**Slice**: `@editor-clone/engine` Differ + History
**Date**: 2026-06-05
**Reviewer**: assistant (inline adversarial pass; same session, not fresh context)
**Scope**: `differ.ts`, `history.ts`, `document.ts` integration, `differ.test.ts`, `history.test.ts`, and `specs/phase-0/differ-and-history.md`.

Each finding below was reproduced with a throwaway probe test (`tests/model/_audit-probe.test.ts`, since deleted) executed against the current commit.

---

## Verdict

Phase-0 walking-skeleton bar: **CONDITIONAL PASS — must fix B1, B2, B3 before P0-S06**.
M1, M2, M3, N1–N10 may be deferred but must be on the P0-S06 entry checklist (View consumes Differ output).

---

## BLOCKING (must fix this slice)

### B1 — `Differ` insert/remove cancel is too aggressive

**File**: `packages/engine/src/model/differ.ts` lines 122–158
**Reproduction**: confirmed.

`_processInsert` / `_processRemove` cancel whenever the two positions are `isTouching` (path-equal). The cancel ignores node widths and node identity.

**Counter-example actually observed**:

- Initial root: `[original]`
- Batch: `InsertOp(pos=[0], nodes=[A,B])` then `RemoveOp(pos=[0], howMany=1)`
- Final root state: `[B, original]` (verified, `root.childCount === 2`)
- Differ output: `[]` (empty)
- Correct output: at least one `DiffItem` describing the insert of `B` at offset 0

A view consumer subscribing to `change:data` would never refresh the DOM region containing `B`. This is a silent data-loss bug for any feature whose UX depends on Differ output (i.e. all of P0-S06 onwards).

**Root cause**: cancellation logic uses `isTouching` only; it never compares the inserted vs removed node spans.

**Fix sketch**:

1. Cancel only when `insert.totalOffsetSize === remove.howMany` AND positions match.
2. When sizes differ, split the larger op into the cancelled segment and the surviving residual segment, push the residual back as a new slot.
3. Add regression tests for: equal widths cancel; insert-wider-than-remove leaves residual insert; remove-wider-than-insert leaves residual remove; non-touching positions do not cancel.

---

### B2 — `History.markOperationAsUndone` API is undefined-by-contract

**File**: `packages/engine/src/model/history.ts` lines 103–109
**Reproduction**: confirmed.

The `undoBatchId` parameter has no derivation rule documented anywhere. `Document._recordHistory` calls `addOperation(op, this._version)` where `this._version` is the **post-batch** version. So:

- Batch with 3 ops in one `change()` → all 3 share `undoBatchId = endingVersion`.
- Batch with 1 op per `change()` × 3 → batchIds are 1, 2, 3.

A consumer calling `markOperationAsUndone(op, batchId)` has no API surface to discover the right `batchId` from the operation it received from `getOperation(version)`. `op.baseVersion` is _pre-execution_ version, which is `batchId - opsInBatch` — useful only if you know the batch size, which `History` does not expose.

**Effect**: the API is callable but only the implementer can use it correctly. External callers (and the test in `history.test.ts:103`) silently pass values that mark nothing.

**Fix sketch (pick one)**:

- **A** (preferred for P0): change signature to `markOperationsAsUndone(fromVersion: number, toVersion: number)`; the implementation walks entries and sets `undoBatchId = -1`. Drop the `_op` argument.
- **B**: expose `History.getBatchId(version: number): number | null` so callers can derive the batchId from a version they own.

Whichever fix is chosen, the test at `history.test.ts:103` must be rewritten to assert that `remaining.length === 2` (the marked op is genuinely skipped), not the current `=== 3` which only asserts the no-op fallback.

---

### B3 — `getUndoableOperations` skip is unreachable in practice

**File**: `packages/engine/src/model/history.ts` lines 85–92
**Reproduction**: subsumed by B2; the skip path `entry.undoBatchId < 0` is only reachable via `markOperationAsUndone`, which (per B2) cannot be invoked correctly by external callers, so the branch never fires in real use.

This is a coverage illusion: the line is reported as covered because the broken test exercises it, but the branch return-value is asserted against the buggy expectation. Fix B2 and the test will exercise the real skip path.

---

## MAJOR (defer, but document & track for P0-S06)

### M1 — Differ emits in INSERTION order, not document order

**File**: `differ.ts:230–250` (`_coalesceAndEmit`)
**Reproduction**: confirmed.

Batch `insert@5, insert@1, insert@3` emits diffs in order `[offset 5, offset 1, offset 3]`. The spec (`specs/phase-0/differ-and-history.md` §3) calls for "walk in document order". A naive view consumer applying diffs sequentially will compute wrong offsets after the first insert because every subsequent diff is referenced to a stale document state.

**Fix sketch**: in `_coalesceAndEmit`, sort `SlotEntry[]` by `(rootPath, startOffset)` before emit. Same-root sort is sufficient for Phase 0 (we only have one main root + graveyard).

### M2 — Move's target-side insert reports the wrong `name`

**File**: `differ.ts:185–192`
**Reproduction**: confirmed.

`_processMove` synthesises the target-side insert from `op.sourcePosition.parent.name` — i.e. the **source parent's** name, not the moved node's name. Real-world result: moving a `paragraph` element inside `$root` produces an insert diff with `name: '$root'`.

**Root cause**: Differ runs after `_execute`, so the source no longer holds the moved nodes. There is no record of the moved nodes' names anywhere on `MoveOperation` itself.

**Fix sketch**:

- **A** (architectural, preferred): make `Differ` resolve the target node from `op.targetPosition.parent.getChildAtOffset(op.targetPosition.offset)` post-execution. This is the truthful node and its `.name` is correct.
- **B**: have `MoveOperation` cache the moved node names at `_execute` time (mutates the op shape; less clean).

Choose **A** for P0-S06.

### M3 — DiffItem positions are in pre-batch coordinates

**File**: `differ.ts`, all `_emit*` methods
**Reproduction**: by inspection.

Every DiffItem's `position`/`range` is the same Position object the operation captured at op-creation time. After multiple ops in a batch, that position may resolve to a different node — or be out-of-bounds — in the post-batch document. Consumers must re-resolve. Currently undocumented.

**Fix sketch**: document the frame explicitly in `differ.ts` JSDoc and in the spec. Add a property test that asserts `position.parent` is at least non-throwing for all diff items in `tests/model/differ.test.ts`. Frame-conversion to post-batch coords can wait for P0-S07.

### M4 — `_processAttribute` only coalesces byte-identical ranges

**File**: `differ.ts:196–217`
**Reproduction**: by inspection.

Two attribute ops on overlapping (but not identical) ranges with the same key produce two separate slots and two separate diff items. This is acceptable for P0 but a view consumer will get a redundant style flicker. Lower priority than B1–B3.

---

## MINOR / NIT

| ID  | File:line                                                                            | Issue                                                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | `differ.ts:263–273`                                                                  | `_collectAttributes` loop body is a no-op stub; either implement attribute baking or remove the block. Currently dead code reported as covered.                                                             |
| N2  | `differ.ts:58`                                                                       | `type SlotNet` declared but never referenced. Remove.                                                                                                                                                       |
| N3  | `differ.ts:149–150`, `185–186`                                                       | `'name' in parent` narrowing is unsafe — `DocumentFragment` has no `name` either, the check happens to match `Element` only. Use `parent.is('element') ? parent.name : '$root'`.                            |
| N4  | `differ.ts:257–261`                                                                  | `for…break` instead of `slot.nodes[0]?.nodeName ?? slot.nodes[0]?.name`. Cosmetic.                                                                                                                          |
| N5  | `history.ts:88`                                                                      | The triple guard `!== null && !== void 0 && < 0` is redundant; storage type is `number \| null`, so `=== -1` (or `< 0`) suffices. Use a named constant `UNDONE_MARKER = -1`.                                |
| N6  | `history.ts:59–69`                                                                   | `getOperations` and `getUndoableOperations` have inconsistent argument optionality. Standardise on either both required or both optional.                                                                   |
| N7  | `differ.test.ts:'insert then attribute on same range → only insert (attr baked in)'` | Test name claims attribute is baked in; assertion actually checks for two separate diff items. Either implement baking and update the test, or rename the test to match reality.                            |
| N8  | `document.ts:96–99`                                                                  | `change:data` payload shape changed (`batch` → `{ changes, operations }`) but there is no migration note in the slice spec or in `CHANGELOG`. Anyone subscribing in P0-S06 will hit a silent type mismatch. |
| N9  | `differ.ts:14–15`                                                                    | `Position`/`Range` imports could be `import type` — minor tree-shake win.                                                                                                                                   |
| N10 | `history.ts:13`                                                                      | `HistoryEntry` is an internal type; add `/** @internal */` to keep it out of the public API surface.                                                                                                        |

---

## Gate status snapshot (re-run on this audit)

| Gate          | Status     | Notes                                                                                                                                |
| ------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| typecheck     | ✅         | unchanged from slice exit                                                                                                            |
| build         | ✅         | unchanged                                                                                                                            |
| ci:licenses   | ✅         | no new deps                                                                                                                          |
| ci:similarity | ✅         | Differ/History are original; no ReferenceEditor lookalike risk                                                                                  |
| api-extractor | ⚠          | snapshot ahead of `engine.api.md`; benign so long as B2 fix updates the signature, then snapshot must be re-generated and re-checked |
| coverage      | ✅         | 93.03% statements / 79.22% branches — **but** N1 inflates coverage on dead code, real number would be ~92%. Still above threshold.   |
| tests         | ✅ 239/239 | but `history.test.ts:103` is a false-positive (B3)                                                                                   |

---

## Recommendation

Three options:

- **A (recommended)**: fix B1 + B2 + B3 inline in this slice (≈ 1 hour). M1/M2/M3 stay as P0-S06 entry tickets in this audit file. Then re-run gates + regenerate API snapshot. Then proceed to P0-S06.
- **B**: ship as-is, file B1/B2/B3 into a `P0-S05-followup.md` ticket list, fix during P0-S06's "Differ contract hardening" stage. Risk: P0-S06 (View) will be built against broken contract.
- **C**: tear down `History` and re-design with explicit batch boundaries (e.g. `Batch` class that owns its ops + reversal logic, similar to ReferenceEditor's public docs). Significantly bigger scope; only worth it if Undo plugin is imminent.

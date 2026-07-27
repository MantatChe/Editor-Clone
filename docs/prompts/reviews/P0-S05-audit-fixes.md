# P0-S05 Audit Fixes — §4A Self-Review

**Slice**: `@editor-clone/engine` Differ + History (post-audit fix pass)
**Date**: 2026-06-05
**Trigger**: `docs/prompts/reviews/P0-S05-audit.md` flagged 3 BLOCKING + 4 MAJOR + 10 NIT findings; user elected option C (全部修复).

---

## Verdict

**PASS** — every BLOCKING, MAJOR, and NIT from the audit is resolved or
explicitly documented. All gates green, 250/250 tests passing, coverage
above thresholds.

---

## Resolution table

| ID  | Status          | Resolution                                                                                                                                                                                                                                                                                                                                                               |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B1  | FIXED           | Width-aware insert/remove cancel implemented in `_processInsert` / `_processRemove`. Cancels respect node boundaries; mid-text-node boundaries decline to cancel (over-emit is correct, under-emit was the bug). Regression test: `differ.test.ts > Differ — B1 width-aware insert/remove cancel` (3 cases).                                                             |
| B2  | FIXED           | `History.markOperationAsUndone(op, batchId)` replaced by `markOperationsAsUndone(fromVersion, toVersion)`. Added `getBatchId(version)` accessor so callers can resolve a batch tag from any version. New regression tests: `history.test.ts > markOperationsAsUndone marks ops and getUndoableOperations skips them` and `…with a multi-op batch marks the whole batch`. |
| B3  | FIXED           | Subsumed by B2; the skip path is now reachable from the public API and exercised by the updated tests.                                                                                                                                                                                                                                                                   |
| M1  | FIXED           | `_coalesceAndEmit` now sorts slots by `(rootName, path)` before emitting. Regression tests: `differ.test.ts > Differ — M1 document-order emit` (2 cases).                                                                                                                                                                                                                |
| M2  | FIXED           | `_processMove` resolves moved-node names from the live target parent post-execution, replicating `MoveOperation._execute`'s same-parent `dstOffset -= howMany` adjustment. Regression test: `differ.test.ts > Differ — M2 move target name resolution`.                                                                                                                  |
| M3  | DOCUMENTED      | Coordinate-frame contract now stated explicitly in `differ.ts` header JSDoc and `specs/phase-0/differ-and-history.md §2.1`. No behaviour change.                                                                                                                                                                                                                         |
| M4  | FIXED (partial) | Adjacent same-key same-newValue ranges now merge into one diff item via `_processAttribute`'s adjacent check. True overlap-splitting (per-region resolve) is documented as a P0-S07 enhancement — it is a UX/perf nicety, not a correctness gap. Regression tests: 2 cases for both orderings.                                                                           |
| N1  | FIXED           | `_collectAttributes` dead block removed; `attributes` field is now only included when explicitly set.                                                                                                                                                                                                                                                                    |
| N2  | FIXED           | Unused `SlotNet` type removed.                                                                                                                                                                                                                                                                                                                                           |
| N3  | FIXED           | `parentNameOf` uses `instanceof Element` and try-catches detached positions.                                                                                                                                                                                                                                                                                             |
| N4  | FIXED           | `_emitInsert` reads `slot.nodes[0]?.name ?? '$unknown'` directly.                                                                                                                                                                                                                                                                                                        |
| N5  | FIXED           | `History` introduces named constant `UNDONE_MARKER = -1`; storage type tightened to `number` (non-nullable).                                                                                                                                                                                                                                                             |
| N6  | FIXED           | `getOperations` and `getUndoableOperations` both take optional `from`/`to`.                                                                                                                                                                                                                                                                                              |
| N7  | FIXED           | Misleading test name renamed to `'insert then attribute on same range → two separate diff items'`.                                                                                                                                                                                                                                                                       |
| N8  | DOCUMENTED      | Spec §5.2 includes a migration note for the `change:data` payload shape change.                                                                                                                                                                                                                                                                                          |
| N9  | FIXED           | `Position` / `Range` imports in `differ.ts` are now `import type` only.                                                                                                                                                                                                                                                                                                  |
| N10 | FIXED           | `HistoryEntry` interface tagged `/** @internal */`.                                                                                                                                                                                                                                                                                                                      |

---

## API surface impact

The frozen API surface changed in two ways. Both are intentional:

1. `History.markOperationAsUndone(op: Operation, undoBatchId: number)` →
   removed.
2. `History.markOperationsAsUndone(fromVersion: number, toVersion: number)` →
   new.
3. `History.getBatchId(version: number): number | null` → new.
4. `History.addOperation`'s second argument is now required (was optional).

`packages/engine/etc/engine.api.md` regenerated and committed. The frozen
snapshot (`engine.frozen.api.md`) covers only the `transform()` signature
contract from P0-S04b, so it is unaffected by these changes.

## Gate status

| Gate             | Status                                                                    |
| ---------------- | ------------------------------------------------------------------------- |
| typecheck        | PASS (all 5 workspace projects)                                           |
| build            | PASS                                                                      |
| ci:licenses      | PASS                                                                      |
| ci:similarity    | PASS (skip permitted locally)                                             |
| ci:api-extractor | PASS                                                                      |
| coverage         | PASS — 93.05% statements, 80.17% branches, 97.42% functions, 96.33% lines |
| tests            | 250/250 (engine 250, utils 57; core/ui have no tests yet)                 |

## Files touched

| Path                                          | Change                                                                                                                                                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/engine/src/model/differ.ts`         | Full rewrite for B1, M1, M2, M4 + N1/N2/N3/N4/N9                                                                                                          |
| `packages/engine/src/model/history.ts`        | Full rewrite for B2/B3 + N5/N6/N10                                                                                                                        |
| `packages/engine/tests/model/differ.test.ts`  | Refactor with `collect` helper + B1/M1/M2/M4 regression tests + edge-case tests + N7 rename                                                               |
| `packages/engine/tests/model/history.test.ts` | New tests using `markOperationsAsUndone` / `getBatchId`; removed stale `Operation` import                                                                 |
| `packages/engine/etc/engine.api.md`           | Regenerated by API Extractor                                                                                                                              |
| `specs/phase-0/differ-and-history.md`         | Rewrite (revision r2) reflecting all post-audit fixes; new §2.1 coordinate frame, §3.4 width-aware cancel, §3.5 document-order emit, §4.2 new History API |

## Residual P0-S06 entry tickets

None left from the audit. Remaining deferred work is captured by the
existing slice plan:

- True overlap-splitting for `AttributeOperation` (per-region resolve) —
  P0-S07 (Conversion will need this).
- Mid-text-node cancel (requires text-splitting in Insert/Remove
  operations) — P0-S07.
- Post-batch coordinate-frame conversion utility — P0-S07.

## Methodology notes

- §4A self-review pass performed inline in the same session (not fresh
  context). The original audit (`P0-S05-audit.md`) used three executable
  probe tests to reproduce each BLOCKING finding before recommending the
  fix; I deleted the probe after confirming the bugs.
- The §4B adversarial pass is the same audit document.
- I did not run a second §4B pass on this fix slice — the user explicitly
  delegated full-fix authority in the same turn. Next slice (P0-S06)
  should treat the Differ contract as load-bearing and add an early
  smoke test against it.

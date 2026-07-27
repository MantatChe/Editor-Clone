# P0-S05: Differ + History — Specification

> **Revision r2 (post-audit).** Sections 3 and 4 below were rewritten after the
> `P0-S05-audit.md` review (see `docs/prompts/reviews/`). The shipped
> implementation matches this revision; the original draft has been replaced
> in-place. See `docs/prompts/reviews/P0-S05-audit-fixes.md` for the diff
> between the as-shipped behaviour and the original spec.

## 1. Scope

This slice implements the **diff pipeline** and **history tracking** on top of
the P0-S04 Operation algebra. No new dependencies.

## 2. DiffItem types

```ts
type DiffItem =
  | { type: 'insert'; position: Position; name: string; length: number; attributes?: Record<string, unknown> }
  | { type: 'remove'; position: Position; name: string; length: number }
  | { type: 'attribute'; range: Range; key: string; oldValue: unknown; newValue: unknown }
  | { type: 'marker'; name: string; oldRange: Range | null; newRange: Range | null; affectsData: boolean };
```

DiffItems are **informational only** — they describe what changed for UI
consumers (view layer, feature plugins). They do not represent executable
operations.

### 2.1 Coordinate frame contract

Every `position` / `range` on a DiffItem is the **original Position the
generating Operation captured at op-creation time** (pre-batch coordinates).
After multiple ops in one batch, a DiffItem's position may resolve to a
different node — or be out-of-bounds — in the post-batch document. Consumers
MUST re-resolve via the live tree if they need post-batch coordinates. Frame
conversion to post-batch coords ships in P0-S07 (Conversion).

## 3. Differ algorithm

### 3.1 Input

An ordered array of `Operation` instances (the batch from a single
`Document.change()` call). All ops have already executed against the live
document — the Differ inspects the post-execution tree for nodes it cannot
recover from the op shape alone (notably Move).

### 3.2 Slot model

Maintain an ordered array of `SlotEntry`. Each entry is one of:

```ts
type SlotEntry =
  | {
      kind: 'insert';
      position: Position;
      parentName: string;
      nodes: { name: string; offsetSize: number }[];
      shouldReceiveAttributes: boolean;
      attributes?: Record<string, unknown>;
    }
  | { kind: 'remove'; position: Position; howMany: number; parentName: string }
  | { kind: 'attribute'; range: Range; key: string; oldValue: unknown; newValue: unknown };
```

Slots are appended in operation order; the emit pass sorts by document
position before producing DiffItems.

### 3.3 Per-operation processing

For each `op`:

- **NoOperation**: skip.
- **Insert**: width-aware cancel against any pending `remove` slot at the same
  position (see §3.6). Otherwise push an `insert` slot recording one
  `{name, offsetSize}` entry per inserted node.
- **Remove**: symmetric width-aware cancel against any pending `insert` slot
  at the same position. Otherwise push a `remove` slot with `howMany` and
  the parent name.
- **Move**: treat as a remove at `sourcePosition` and an insert at the
  `effectiveTargetPosition` (replicates `MoveOperation._execute`'s
  same-parent `dstOffset -= howMany` adjustment). Cancellations on either
  side use the same path-touching rule as Insert/Remove.
- **AttributeOperation**: if there is an existing `attribute` slot with the
  same key on an `isEqual` range, last-write-wins. Otherwise, if there is a
  same-key same-`newValue` slot adjacent to `op.range` (touching boundary),
  extend the existing slot's range to the union (M4 adjacent merge).
  Otherwise push a new `attribute` slot.
- **MarkerOperation**: append directly to a separate `markers` list.

### 3.4 Width-aware cancel (B1)

When an `insert` slot and a `remove` slot meet at the same position the
two are reconciled by offset width:

```
insertWidth  = sum of insert slot's node offsetSizes
removeWidth  = remove slot's howMany
cancelAmount = min(insertWidth, removeWidth)
```

- If the cancel amount falls on an insert-side **node boundary**:
  - cancel exactly `cancelAmount` offset-units from both sides
  - any residual insert (extra nodes beyond `cancelAmount`) is emitted
  - any residual remove (`removeWidth - cancelAmount > 0`) is emitted
- If the cancel boundary lands mid-node (e.g. mid-text-node split), the
  cancel is **declined** and both slots are emitted unchanged. Over-emission
  is correct; under-emission was the B1 bug.

Text splitting that would let mid-node cancels succeed cleanly ships in
P0-S07.

### 3.5 Coalesce & emit (M1)

After all ops process, sort `SlotEntry[]` by `(rootName, path[0..])` so
DiffItems are produced in **document order**. Markers append after slot
items.

Attribute slots are skipped if `oldValue === newValue` (post-merge cancel).

### 3.6 Marker emit

Markers are emitted directly from MarkerOperations, after the slot items.
They are not subject to coalescing.

## 4. History

### 4.1 Storage model

History stores operations as **serialized JSON** (`SerializedOperation[]`)
plus an `undoBatchId: number` field. Document calls
`addOperation(op, this._version)` after each op so every op produced inside
one `change()` shares the same `undoBatchId` (= the post-batch version).
Operations are deserialized on demand via
`OperationFactory.fromJSON(serialized, document)`.

### 4.2 API (B2 fix)

```ts
class History {
  get length(): number;
  addOperation(op: Operation, undoBatchId: number): void;
  getOperation(version: number): Operation | null; // 1-indexed
  getOperations(fromVersion?: number, toVersion?: number): Operation[]; // inclusive [from, to]
  getUndoableOperations(fromVersion?: number, toVersion?: number): Operation[];
  getBatchId(version: number): number | null; // null if undone or out-of-range
  markOperationsAsUndone(fromVersion: number, toVersion: number): void;
}
```

Notes:

- `getOperation(version)`: returns the operation that moved the doc from
  `version-1` to `version`. Returns `null` if out of range.
- `getOperations`: inclusive range; both args optional (defaults walk the
  whole history).
- `getUndoableOperations`: returns each non-undone entry in the range,
  reversed via `op.getReversed()`, in **latest-first** order. Apply the
  returned ops inside a single `Document.change()` to undo the range.
- `getBatchId(version)`: exposes the batch tag for a version so callers can
  pass it (or any version inside the same batch) to
  `markOperationsAsUndone`. Returns `null` if the entry is already undone or
  out of range.
- `markOperationsAsUndone(from, to)`: marks every entry in the 1-indexed
  inclusive range as undone. Subsequent `getUndoableOperations` calls skip
  these entries. The undone sentinel is the internal constant
  `UNDONE_MARKER = -1` — callers do not see it.

### 4.3 Reversibility

All 12 operation types implement `getReversed()`. History trusts that —
`getUndoableOperations` always calls `getReversed()` and returns the
inverse ops. The consumer applies them via `Document.change()`.

## 5. Document integration

### 5.1 change() flow

```
Document.change(callback):
  1. new Writer(this, batch)
  2. result = callback(writer)  // writer ops push into batch, increment _version per op
  3. post-fixers run against writer (may add ops to batch)
  4. fire 'change'
  5. if batch.length === 0 → skip 6-8, return result
  6. _recordHistory(batch) → addOperation(op, this._version) for each
  7. _differ.diff(batch) → DiffItem[]
  8. fire 'change:data', { changes: DiffItem[], operations: batch }
  9. flush enqueued
  10. return result
```

### 5.2 Event payload

`change:data` fires with an **object** `{ changes: DiffItem[], operations: Operation[] }`.
Backward-compat note: existing test code listened for `(info, batch)` —
the second arg is now the object above. Update listeners accordingly.

### 5.3 Zero-batch

A `change()` that results in zero operations (callback empty + post-fixers
no-op) does NOT fire `change:data` and does NOT advance the version.

### 5.4 All-cancel batch

A batch where all ops cancelled each other out (insert-then-remove of the
exact same content) produces an empty `changes` array but a non-empty
`operations` array. `change:data` fires. The version has already advanced
by the operations — this is correct behaviour (ReferenceEditor parity).

## 6. File layout

```
packages/engine/src/model/differ.ts                    — Differ + DiffItem types
packages/engine/src/model/history.ts                   — History class
packages/engine/src/model/document.ts                  — modified: History field, Differ integration, event payload
packages/engine/tests/model/differ.test.ts             — unit tests + B1/M1/M2/M4 regressions
packages/engine/tests/model/history.test.ts            — unit tests + B2 regressions
packages/engine/tests/model/document-writer.test.ts    — minor: update change:data listener signatures
```

## 7. Coverage targets

Same thresholds as prior slices: statements ≥ 93, branches ≥ 75,
functions ≥ 95, lines ≥ 95.

As-shipped post-audit: statements 93.05%, branches 80.17%, functions
97.42%, lines 96.33%.

# P0-S04b: Minimum-Viable OT Transform Matrix — Specification

**Status**: FROZEN as of P0-S04b merge (no later slice may change signatures, only add handlers).
**Tier**: B (strict 8% similarity threshold).

## 1. Scope

This slice implements **6 of the 12² = 144 cells** of the operation-transform
matrix. The full matrix lands in P13-S01. The 6 cells chosen here are
sufficient to let two `Document` instances independently mutate and then merge,
which is the minimum required for the Phase-0 walking-skeleton's collaboration
demo (P0-S12).

## 2. FROZEN public surface

The following symbols are part of the **frozen public API**. Adding optional
fields to `TransformContext` is allowed in future slices; removing or renaming
anything is NOT.

### 2.1 `TransformContext`

```ts
export interface TransformContext {
  /** True iff operation `a` is from the "stronger" client in a tie-break.
   *  Caller computes this from client IDs (lexicographic compare). */
  readonly aIsStrong: boolean;
  /** Optional: when transforming overlapping removes, force the weaker
   *  side to drop completely instead of splitting. Defaults to false. */
  readonly forceWeakRemove?: boolean;
  /** Future-extensible bag. Never override existing keys; only add. */
  readonly extra?: Readonly<Record<string, unknown>>;
}
```

### 2.2 `transform()` signature

```ts
export function transform(a: Operation, b: Operation, ctx: TransformContext): Operation[];
```

Semantics: return the rewritten form of `a` such that applying it AFTER `b`
yields the same final document state as applying the original `a` then `b` in
the opposite order. Return value is an **array** because a single op may split
into multiple ops (see Remove × Remove partial overlap on both sides).

### 2.3 Dispatch table

`transform.ts` owns a private `Map<string, TransformHandler>` keyed by
`` `${typeA}|${typeB}` ``. Per-pairing modules register themselves at module-load
time via a private `register()` helper. Unregistered keys throw
`NotYetImplementedError`.

### 2.4 `NotYetImplementedError`

```ts
export class NotYetImplementedError extends EditorCloneError {
  constructor(typeA: string, typeB: string);
}
```

## 3. The 6 implemented pairings

### 3.1 `Insert × Insert`

| Case                                      | Rule                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `a.position.root !== b.position.root`     | trivially disjoint → `[a.clone()]`                                                         |
| `a.position` strictly before `b.position` | `[a.clone()]`                                                                              |
| `a.position` strictly after `b.position`  | shift `a.position` forward by total offset width of `b.nodes`                              |
| Same position                             | `aIsStrong ⟹ a` lands BEFORE `b` (no shift); else `a` lands AFTER `b` (shift by `b` width) |

**TP1**: For any `a, b`, `transform(b, a, !ctx) ∘ a == transform(a, b, ctx) ∘ b`.

### 3.2 `Insert × Remove` (and 3.3 `Remove × Insert` symmetric)

| Case                                                                            | Rule                                                                             |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Different roots                                                                 | trivially disjoint → `[a.clone()]`                                               |
| `a.position` ≤ `b.sourcePosition`                                               | `[a.clone()]`                                                                    |
| `a.position` ≥ `b.sourcePosition + b.howMany`                                   | shift `a.position` back by `b.howMany`                                           |
| `a.position` strictly inside `[b.sourcePosition, b.sourcePosition + b.howMany)` | **`a` becomes `NoOperation`** (the destination context vanished; insert is lost) |

For `Remove × Insert`: symmetric mirror. If `b.position ≤ a.sourcePosition`,
shift `a.sourcePosition` forward by `b.nodes` width; if `b.position` falls
strictly inside `a`'s source range, the remove range must **split** into
`[a₁: remove pre-insert portion, a₂: remove post-insert portion]` — but
P0-S04b folds this split into a single Remove with `howMany += b.width`
("sweep up" the just-inserted nodes) as a documented simplification.

The **Insert-becomes-NoOp / Remove-sweeps** pairing is symmetric for
convergence: in both arrangements the final document contains the post-remove
tail with nothing in the vanished window. The "preserve and place at remove
start" variant for Insert and "split into two removes" variant for Remove are
correct algebra and ship together in P13.

### 3.4 `Remove × Remove`

| Case                                    | Rule                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| Different roots                         | `[a.clone()]`                                                                                 |
| Disjoint, `a` before `b`                | `[a.clone()]` (only `a.howMany ≤ b - a.start gap` — no shift needed since `a` is earlier)     |
| Disjoint, `a` after `b`                 | shift `a.sourcePosition` back by `b.howMany`                                                  |
| `a ⊆ b` (total overlap of `a` by `b`)   | `a` becomes `NoOperation`                                                                     |
| `a ⊋ b` (a fully contains b)            | `a.howMany -= b.howMany`; `a.sourcePosition` stays                                            |
| Partial overlap, `a` extends before `b` | `a.howMany` shrinks to `b.start - a.start`                                                    |
| Partial overlap, `a` extends after `b`  | `a.sourcePosition = b.sourcePosition`; `a.howMany = (a.end - b.end)`                          |
| Partial overlap on both sides           | `a` splits into two removes: `[remove(a.start..b.start), remove(b.start..a.end - b.howMany)]` |

If `forceWeakRemove === true` and `aIsStrong === false`, on any overlap `a`
collapses to `NoOperation` instead of splitting.

### 3.5 `Attribute × Attribute`

| Case                                           | Rule                                                                                                                                |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Different roots OR disjoint ranges             | `[a.clone()]`                                                                                                                       |
| Same range, different `key`                    | `[a.clone()]` (independent)                                                                                                         |
| Same range, same `key`, same `newValue`        | `[a.clone()]` (no-op vs no-op)                                                                                                      |
| Same range, same `key`, different `newValue`   | `aIsStrong ⟹ [a.clone()]` (last-writer-wins); else `a` becomes `NoOperation`                                                        |
| Overlapping (not identical) ranges, same `key` | `a` splits into per-region ops: one for the `a-only` portion (unchanged), one for the overlap region (treated per same-range rules) |

### 3.6 `Marker × {Insert, Remove, Attribute}`

Marker ops carry a `newRange: Range | null`. The transform applies the same
position-shifting rules used by `LiveRange` to the marker's range start/end.

| Case               | Rule                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `b` is `Attribute` | `[a.clone()]` (attribute changes don't move positions)                                                                                                              |
| `b` is `Insert`    | shift each endpoint forward by `b.nodes` width if endpoint is at or after `b.position`                                                                              |
| `b` is `Remove`    | shift each endpoint back by `b.howMany` if endpoint is at or after `b.sourcePosition + b.howMany`; collapse to `b.sourcePosition` if endpoint falls strictly inside |

After transformation, if the marker's range becomes degenerate (`start === end`)
**and** the new collapse point no longer exists (root removed), return a
`MarkerOperation` with `newRange: null` (marker deletion).

### 3.7 `NoOperation × *` and `* × NoOperation`

`NoOperation` is the identity; either side passes the other through unchanged.

## 4. Out-of-scope pairings (throw `NotYetImplementedError`)

- Anything involving `Move`, `Split`, `Merge`, `Rename`, `RootAttribute`,
  `Reinsert`, `Detach` on either side.
- These ship in P13-S01 (full OT matrix).

## 5. Property tests (TP1/TP2 convergence)

`packages/engine/tests/model/operation/transform.property.test.ts` uses
`fast-check` with:

- Arbitrary generator producing 5–30-long sequences of supported ops over a
  shared initial document.
- For each pair `(seqA, seqB)`, apply `seqA` then `seqB` via transform, vs.
  apply `seqB` then `seqA` via transform; assert final document JSON equality.
- 100,000 iterations in CI; 1,000 in local fast-feedback mode.

## 6. Two-state merge integration test

`packages/engine/tests/model/operation/two-state-merge.test.ts`:

1. Create two `Document` instances with identical initial state.
2. Drive each through an independent op sequence (only the 6 supported types).
3. Merge: apply each sequence's ops to the OTHER document via transform.
4. Assert final JSON identity.

This file is reused as a fixture by P0-S12's collaboration demo.

## 7. Performance budget (informational; not enforced)

Each handler runs in O(1) time except `Remove × Remove` partial-overlap-both
which is O(1) and emits 2 ops. No allocation hotspots; clone where mutation is
required.

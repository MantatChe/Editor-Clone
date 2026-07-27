<!-- SPDX-License-Identifier: MIT -->

# I-007 · OT transform-matrix hardening

|               |                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| Severity      | 🏗️ architecture (collaboration-correctness)                                                                     |
| Status        | open                                                                                                            |
| Discovered by | `docs/audit/per-package/engine-model-operation.md`                                                              |
| Affects       | `@editor-clone/engine` (`model/operation/`), `@editor-clone/collaboration-core`, `@editor-clone/real-time-collaboration` |
| Linked spec   | _none yet_                                                                                                      |

## Observation

`packages/engine/src/model/operation/transform.ts` is the central OT dispatch table for the editor. Its current state, after P13:

- 12 OpTypes × 12 OpTypes = 144 cells, all populated (no `NotYetImplementedError` reachable in practice).
- **17 hand-written, per-pair handlers** from P0-S04b cover the most common cells (insert↔insert, insert↔remove, remove↔remove, attribute↔{attribute,insert,remove}, marker↔{insert,remove,attribute,marker}, plus anything-marker dual).
- **NoOperation pass-through** covers 23 cells.
- **Everything else (~104 cells) delegates to `handleP13Structural`** — a generic position-by-operation transformer with sub-handlers branching on `a`'s class (Insert / Deletion / Move / Attribute / Marker / Rename / Split / Merge / RootAttribute).

`handleP13Structural` is sound for most position-transform-only cases — moving a point through an insert, deletion, move, split, or merge gives a well-defined result. But specific pairs need richer semantics than "transform the position and call it done":

- **`split` × `merge`** at the same node — what does "split a block that's being merged into its previous sibling" mean? Currently goes through `transformSplit`'s `operationDeletesSubtreePosition` check, which returns `NoOperation` if the subtree is being merged away. The exact semantics ReferenceEditor wants (re-split the merged combined block? lose the split?) is not codified.
- **`rename` × `move`** — renaming a node that's being moved out from under you. `transformRename` translates the position through the move, which is fine if both clients refer to the same node — but the "renamed-node-was-moved-into-graveyard" case is treated as `NoOperation`, losing the rename.
- **`marker` × `split`/`merge`** — marker range transformation through structural ops uses generic range transformation, which can produce semantically odd "marker now spans both halves of a split block" results.

Plus: tests don't currently assert "the matrix is complete":

- `_handlerCount()` is exposed but never asserted to be 144.
- No regression test that `NotYetImplementedError` is unreachable.
- The single property-based test (`transform.property.test.ts`) checks TP1 (`transform(a, b)` after `b` ≡ original order) but not TP2 (transform-of-composition consistency).

## Why it matters

This module is what makes real-time collaboration correct. Two clients applying conflicting operations to the same model rely on `transform()` producing operations that, when applied locally, converge to the same final state. The P13 generic fallback is _conservatively correct for position semantics_ but doesn't have per-pair documented semantics for the harder cases. The first time two real users do a structural-conflict-stress-test (one types-inside-a-block while another splits-then-deletes-it), the failures will be subtle: missing rename, divergent block names, marker spanning a graveyard'd subtree.

## Audit-side suggestions

(Writer would re-derive these; this is Reader-facing only.)

1. **Targeted hand-written handlers for the highest-risk cells**:
   - `split` × `move`, `move` × `split`
   - `split` × `merge`, `merge` × `split`
   - `rename` × `move`, `move` × `rename`
   - `marker` × `split`, `marker` × `merge`
   - `attribute` × `split`, `attribute` × `merge`
     Roughly 10 cells; each is a small file under `transform_<a>_<b>.ts`.
2. **Matrix-completeness invariant test**: assert `_handlerCount() === 144` and assert no `NotYetImplementedError` is reachable by enumerating all `(OpType, OpType)` pairs.
3. **Dead-code decision on `NotYetImplementedError`**: either remove it (the matrix is complete) or keep it and codify "this is a safety net we never expect to fire" with a self-test. Current state is misleading.
4. **TP2-style property test**: extend `transform.property.test.ts` to check the harder composition properties.
5. **Document the P13 fallback semantics** — even a paragraph saying "we accept generic position semantics for these cells; if you see a structural-conflict bug, this is the first place to look" would be valuable for future Writers picking up `collaboration-core` work.
6. **Audit `forceWeakRemove` usage**: `TransformContext.forceWeakRemove` is defined but has no caller in the repo. If it's reserved for the future OT scheduler, document that. If it's dead, remove it.

## Out of scope

- The `transform.ts` `TransformContext` shape itself — comment says it's frozen as of P0-S04b, only optional fields may be added. Hardening must respect this.
- The op-type list (`OpType` enum) — frozen.
- Tier B file similarity threshold — these files are already gated by `LICENSE-POLICY.md §6.2` at the stricter 8% level. Any rewrite must stay within that.

## Promotion path

This is collaboration-core foundation work. Most natural home is a slice under `specs/phase-<N>/ot-matrix-hardening.md` once real-time collaboration moves beyond skeleton state. Until then, sits here as an issue Readers can grab.

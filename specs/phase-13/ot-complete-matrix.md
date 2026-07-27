# P13-S01: Complete OT Transform Matrix

**Status**: implemented in this repository slice.
**Clean-room boundary**: built from the project architecture/spec algebra and the existing P0-S04b engine contracts only; no Reference Editor source or package internals were consulted.

## Scope

P13-S01 fills the transform dispatch gaps left by P0-S04b without changing the frozen `transform(a, b, ctx)` signature, `TransformContext`, operation wire formats, or the existing P0 handler bodies.

The completed matrix covers:

- `Insert`, `Remove`, `Attribute`, `Marker`, and `NoOperation` handlers from P0-S04b.
- Structural operations: `Move`, `Reinsert`, `Split`, `Merge`, `Rename`, and `RootAttribute`.
- Runtime-only `Detach` cells so the dispatch table is total for every current `OpType`.

## Rules added in P13

- Structural positions are transformed by the peer operation's path effect.
- `Move`/`Reinsert` are treated as a deletion from the source followed by insertion at the post-removal target. Positions inside the moved range follow the moved content.
- Same-source `Move`/`Reinsert` conflicts use `aIsStrong`: the weaker move collapses to `NoOperation`, while the stronger move is re-anchored over the peer's moved content before applying its target.
- `Split` maps positions in the split tail into the inserted right sibling and shifts sibling-level positions after the insertion point.
- `Merge` maps positions inside the right element into the left element at the merge target, then removes the right-element slot.
- `Rename` follows moved elements, becomes `NoOperation` if the target element is removed, and uses `aIsStrong` to break rename-vs-rename conflicts on the same element.
- `RootAttribute` is path-neutral; same-root same-key conflicts use `aIsStrong` unless both sides write the same value.
- Marker and attribute ranges transform through the structural operations; collapsed marker ranges become marker removal and collapsed attribute ranges become `NoOperation`.

## Validation

- `packages/engine/tests/model/operation/transform.p13.test.ts` verifies every `OpType × OpType` dispatch cell is registered.
- Focused unit tests cover structural position rewrites for move, split, merge, rename, and root attribute conflicts.
- Existing P0 transform tests remain in place and continue to verify the original high-traffic cells.

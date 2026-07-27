<!-- SPDX-License-Identifier: MIT -->

# I-018 · `getSelectedXBlocks(document, selection)` duplicated across 7+ packages

|               |                                                                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (350+ LOC duplicated; drift risk; engine API gap)                                                                                                                             |
| Status        | open                                                                                                                                                                                    |
| Discovered by | `docs/audit/per-package/block-formatting.md`                                                                                                                                            |
| Affects       | `@editor-clone/heading`, `@editor-clone/block-quote`, `@editor-clone/code-block`, `@editor-clone/alignment`, `@editor-clone/indent`, `@editor-clone/line-height`, `@editor-clone/style`, `@editor-clone/engine` |
| Linked spec   | _none yet_                                                                                                                                                                              |

## Observation

The "iterate selection ranges, gather blocks matching predicate" pattern is reimplemented across at least 7 packages in the block-formatting batch (P2). Each copy has the same structure:

```ts
function getSelectedXBlocks(document, selection): Element[] {
  const blocks: Element[] = [];
  const seen = new Set<Element>();
  for (const range of selection.getRanges()) {
    if (range.isCollapsed) {
      const block = xBlockAtPosition(range.start, false);
      if (block && !seen.has(block)) {
        seen.add(block);
        blocks.push(block);
      }
      continue;
    }
    const startBlock = xBlockAtPosition(range.start, false);
    const endBlock = xBlockAtPosition(range.end, true) ?? startBlock;
    if (!startBlock || !endBlock || startBlock.parent !== endBlock.parent) continue;
    const parent = startBlock.parent;
    if (!(parent instanceof Element) && !(parent instanceof DocumentFragment)) continue;
    const startIndex = parent.getChildIndex(startBlock);
    const endIndex = parent.getChildIndex(endBlock);
    if (startIndex === null || endIndex === null) continue;
    for (let i = Math.min(startIndex, endIndex); i <= Math.max(startIndex, endIndex); i++) {
      const child = parent.getChild(i);
      if (child instanceof Element && isXBlock(schema, child) && !seen.has(child)) {
        seen.add(child);
        blocks.push(child);
      }
    }
  }
  return blocks;
}
```

Each package differs only in:

- The predicate (`isTextBlock`, `isAlignableBlock`, `isIndentableBlock`, `isStyleableBlock`, etc.).
- Sometimes a per-package `xBlockAtPosition` walker that searches ancestors with the predicate.

Combined, ~350 LOC of nearly-identical block-selection logic. The function is even named consistently (`getSelectedXBlocks`) across packages, signaling shared intent.

## Why it matters

- **Drift risk**: a bug fix in one copy (e.g., proper handling of multi-root selections, or backward selections with reversed start/end) won't propagate to the other 6. Already observed: some copies handle `RootElement` parent specially (heading), others don't (block-quote).
- **Layering**: every block-level command package depends on the same selection-walking primitive. The engine should provide it.
- **Test surface**: each package re-tests the same selection-walking edge cases (or — more commonly — none of them do). A single well-tested engine helper saves 7 sets of tests.
- **Pairs with I-019**: hardcoded `UPCAST_BLOCKS = ['p', 'h1'..'h6']` lists across 4 packages share the same root cause (block-formatting features make schema assumptions that should live in the engine).

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Add `Schema.getSelectedBlocks(selection: Selection, predicate?: (block: Element) => boolean): Iterable<Element>`** or `Selection.getSelectedBlocks(predicate)`. The yielded order matches the document order. Default predicate is `schema.isBlock(block)`; callers pass a stricter predicate for "alignable / indentable / styleable" blocks.
2. **Tests for the engine helper**:
   - Single collapsed selection inside a block → 1 block.
   - Range spanning two blocks at the same depth → 2 blocks.
   - Range spanning blocks at different depths with different parents → empty or "common ancestor" (define semantics).
   - Backward selection (focus < anchor) → same result as forward.
   - Multi-range selection from `select-all` plus shift-click → union, dedup.
   - Selection at `RootElement` boundary → adjacent block (the `preferPrevious` knob in current copies).
3. **Migrate the 7+ callers** to the new helper. Each call site becomes 1-3 lines instead of 30-50.
4. **Bonus**: also expose `Selection.getTopLevelBlock(side: 'first' | 'last'): Element | null` for the common "what's the block at position X" lookup. Currently 5+ packages reimplement this too.

## Out of scope

- Removing the per-package predicates (`isAlignableBlock`, etc.) — those are domain knowledge and stay in their packages.
- Defining what "the selected block" means for selections inside widgets / floating elements. Today no package handles that; engine helper should at least be consistent.

## Promotion path

Engine-side API addition with downstream migration. Most natural home: `specs/phase-<N>/schema-getselectedblocks.md`. **Pairs with I-012, I-017 as the "schema-driven engine API" cluster** — all three are about moving common feature-package logic into the engine in a generic, predicate-driven form.

<!-- SPDX-License-Identifier: MIT -->

# I-012 · Engine selection-sync hardcodes feature-package element names

|               |                                                  |
| ------------- | ------------------------------------------------ |
| Severity      | 🏗️ architecture (layering violation)             |
| Status        | open                                             |
| Discovered by | `docs/audit/per-package/engine-conversion.md`    |
| Affects       | `@editor-clone/engine` (`conversion/conversion.ts`) |
| Linked spec   | _none yet_                                       |

## Observation

The DOM↔model selection sync inside `packages/engine/src/conversion/conversion.ts` contains two helpers that check element names against literal strings owned by feature packages:

```ts
function _isModelListContainerPosition(pos: Position | null): boolean {
  if (!pos) return false;
  return pos.parent instanceof Element && pos.parent.name === 'list';
}

function _isCollapsedInlineContentRange(range: Range): boolean {
  if (!range.isCollapsed) return false;
  const parent = range.start.parent;
  if (!(parent instanceof Element)) return false;
  return parent.name === 'listItem' || parent.name === 'paragraph';
}
```

`list`, `listItem`, `paragraph` are element names defined by the `@editor-clone/list` and `@editor-clone/paragraph` feature packages. The `engine` package is structurally below them in the dependency graph — engine cannot import from these packages.

These hardcoded string comparisons mean:

- The engine layer secretly knows about specific feature packages by string identity
- A user who registers a custom block element (e.g. `customParagraph` for a domain-specific document type) will silently get different selection-sync behavior than the built-in `paragraph`
- If the `paragraph` package renames the element (say, to `block`), the engine layer's selection sync would regress without any type-system signal
- The grep-based discoverability of cross-layer coupling is broken: the engine `package.json` doesn't declare `list` or `paragraph` as runtime dependencies (correctly, since it imports nothing from them), but the runtime behavior depends on them

This is the kind of layering violation that compounds: any future selection-sync edge case found in a new feature package will be tempted to add another `parent.name === 'newFeature'` branch.

## Why it matters

- **Custom-schema regressions**: feature packages can extend the schema with their own elements. The contract that engine treats them uniformly is broken silently.
- **Refactor friction**: the `paragraph` and `list` packages cannot rename their root elements without coordinating with engine. That's a dependency direction the architecture explicitly forbids.
- **Audit signal**: this is exactly the kind of thing a clean-room implementation does on the way to "ship something that works"; the technical-debt accretion is invisible until someone tries to make the engine truly schema-agnostic.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Replace name-based checks with schema queries**. The model `Schema` exposes `isBlock`, `isInline`, `isLimit`, `isObject`, `isContent`, `isSelectable`. The intent of `_isCollapsedInlineContentRange` is "the parent is a block that holds inline content" — that's `schema.isBlock(parent) && schema.checkChild(parent, '$text')`.
2. **For `_isModelListContainerPosition`**, the intent appears to be "caret is parked on a list container (not inside a list item)". Schema-side answer: introduce a `isListContainer` schema flag, set by the `list` feature package via `Schema.setAttributeProperties` (or by adding a new `isContainerOnly: true` flag). Then engine reads the flag without knowing the element name.
3. **Audit other "string-typed" element checks in engine** — `paragraph.ts` post-fixer is allowed to know `paragraph` (it's the package that owns it), but the engine layer should not. A grep for `parent.name === '` across `packages/engine/src/` should surface every instance.
4. **Add a schema-extensibility test** — register a custom block element with the engine-only schema, then assert that selection sync treats it identically to the built-in `paragraph`. This is the regression test that pins the layering.

## Out of scope

- Inventing new schema flags solely for this issue. If a schema query already covers the intent, use it; if not, the schema layer is the right home for new flags, not the conversion layer.
- The wider question of "should features be able to extend engine behavior via dependency injection". They already can via the conversion helpers. This issue is narrower.

## Promotion path

Architectural cleanup. Most natural home: `specs/phase-<N>/engine-schema-agnostic-selection.md`. Should land before any phase that introduces custom block types (e.g. P20 ergonomics features like `details`/`admonition` which add their own block elements).

Pairs naturally with I-011 (`SelectionBridge` extraction) — easier to spot and fix these layering violations once the selection sync lives in its own focused class.

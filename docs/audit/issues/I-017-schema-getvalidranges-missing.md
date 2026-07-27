<!-- SPDX-License-Identifier: MIT -->

# I-017 · Engine `Schema.getValidRanges(selection, attributeName)` API missing

|               |                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (correctness gap in attribute commands; flagged in-source)                                          |
| Status        | open                                                                                                          |
| Discovered by | `docs/audit/per-package/text-formatting.md` (TODO in `BoldCommand`)                                           |
| Affects       | `@editor-clone/engine`, `@editor-clone/basic-styles`, `@editor-clone/font`, `@editor-clone/color`, `@editor-clone/highlight` |
| Linked spec   | _none yet_                                                                                                    |

## Observation

`packages/basic-styles/src/bold/boldcommand.ts` line 53:

```ts
// TODO(P0-S12): iterate schema.getValidRanges(selection, 'bold') once engine ships the API.
const targetRanges = getNonCodeTextRanges(selection);
```

The intended API: given a `Selection` and a model attribute name, return the sub-ranges of the selection where the attribute is _schema-allowed_. The engine currently exposes `schema.checkAttribute(node, attrName)` (single node check) and `schema.checkChild(...)` but no range-iteration helper that respects per-element schema variations.

Every attribute-toggling command in P1 — `BoldCommand`, `ItalicCommand`, `UnderlineCommand`, `StrikethroughCommand`, `CodeCommand`, `SubscriptCommand`, `SuperscriptCommand`, `FontCommand`, `ColorCommand`, `HighlightCommand` — currently uses **manual filtering** (`getNonCodeTextRanges` or equivalent) to decide where to apply the attribute. They treat code as the only exclusion case, ignoring the broader schema-allow question.

## Why it matters

- **Correctness gap when a custom element disallows an attribute**: imagine a future `<callout>` block whose `$text` schema does NOT allow `fontSize`. A user selecting "text in paragraph + text in callout" and pressing the size dropdown today: the command applies `fontSize` to every non-code text range, including the callout text. The post-fixers may or may not strip it; if they don't, the model state silently violates schema.
- **No principled way to communicate the failure**: even if post-fixers strip the disallowed attribute, the toolbar UI shows the attribute as "applied" between command exec and post-fix. UX flicker / dishonesty.
- **Performance**: each command does a manual range walk + per-text checkAttribute call. A single `getValidRanges` call could memoize per-selection.
- **DX**: every new attribute-toggling command has to reimplement the same filter pattern. Repetition = inconsistency.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Engine adds `Schema.getValidRanges(selection: Selection, attributeName: string): Iterable<Range>`**. Iterates selection ranges, walks each, and yields sub-ranges where `checkAttribute(node, attrName)` is true for every text node within. Sub-ranges are clipped at element boundaries that disallow the attribute.
2. **Tests for the contract**: a schema rule `<callout>$text doesn't allow bold` + a selection spanning paragraph and callout → `getValidRanges(sel, 'bold')` yields only the paragraph portion.
3. **Migrate the P1 commands** to use the new helper. The code-exclusion logic (`isCodeText`) becomes a schema rule: register `$text.code === true => disallow [bold, italic, ...]` via `schema.setAttributeProperties` and let `getValidRanges` enforce it naturally. This unifies the exclusion machinery currently split across `basic-styles/code/attributecompat.ts` and the various per-attribute commands.
4. **Make `setAttributeProperties` expressive enough** to declare per-value exclusions: `setAttributeProperties('code', { isFormatting: true, excludesWhenTrue: ['bold', 'italic', ...] })`.

## Out of scope

- Re-architecting how post-fixers run. The post-fixer convergence story (capped iterations, see engine audit) stays as-is.
- Solving "what does it mean to apply an attribute that's allowed on TEXT but the selection contains non-text nodes" — that's a separate question, already handled by the upcast/range walkers.

## Promotion path

Engine-side API addition. Most natural home: `specs/phase-<N>/schema-getvalidranges.md`. Pairs with **I-012** (engine hardcoded feature names) — both are about making the engine more schema-driven and less coupled to feature packages.

<!-- SPDX-License-Identifier: MIT -->

# I-019 · Block-formatting packages hardcode `UPCAST_BLOCKS = ['p', 'h1'..'h6']`

|               |                                                                                                                                     |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Severity      | 🟧 medium (schema agnosticism violation; custom blocks miss block-formatting upcasts)                                               |
| Status        | open                                                                                                                                |
| Discovered by | `docs/audit/per-package/block-formatting.md`                                                                                        |
| Affects       | `@editor-clone/alignment`, `@editor-clone/indent`, `@editor-clone/line-height`, `@editor-clone/style`, also indirectly `@editor-clone/block-quote` |
| Linked spec   | _none yet_                                                                                                                          |

## Observation

Four block-formatting packages hardcode the same view-element list in their upcast registration:

```ts
const UPCAST_BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;
```

- `packages/alignment/src/alignmentediting.ts:18`
- `packages/indent/src/indentediting.ts:22` (as `UPCAST_BLOCKS`; also a separate `INDENTABLE_MODEL_NAMES` schema-extension list)
- `packages/line-height/src/lineheightediting.ts:13`
- `packages/style/src/styleediting.ts:14` (as `UPCAST_STYLE_BLOCKS`)

Each upcasts the format attribute by walking the listed view elements and reading `style=""` / `class=""` for the relevant property.

**Consequence**: if a future feature package registers a custom text-block (e.g. `<callout>` → `calloutBlock` model) and `schema.extend('$block', {allowAttributes: 'alignment'})` allows alignment, **the alignment upcast won't fire for `<callout style="text-align:center">`**. The custom block silently loses its alignment on round-trip even though both schema and downcast would handle it.

`block-quote` has a softer version of this: `normalizeQuoteChildren` regex-tests for `/^heading[1-6]$/` model names to decide if upcast children are block content. Same hardcoding pattern, same scope of damage (a custom `myHeading` model would be treated as inline).

## Why it matters

- **Schema agnosticism**: the model layer is schema-driven and feature-extensible. The upcast layer should be too. Right now, "what counts as a text block?" is hardcoded into every block-format package independently.
- **Layering violation**: block-formatting features encode knowledge that should live in the schema (`schema.getRegisteredBlocks(predicate)` or similar). **Same root cause as I-012, I-017, I-018** — feature packages reaching into engine concerns because the engine doesn't expose a schema-driven equivalent.
- **Refactoring friction**: introducing a new block element means **opening 4+ packages and adding the view name to each list**, then re-publishing. The clean-room "feature packages are independent" contract is broken.
- **Hidden coupling**: if a host wants `<callout>` to behave like a heading for all block-formatting purposes, there's no way to opt in — the upcast lists are private constants, not config.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Engine exposes `Schema.getViewNamesForBlocks(predicate)` or `Conversion.upcastForAllBlocks(handler)`** — iterates all currently-registered model blocks that match the predicate, queries the conversion layer for their upcast view names, registers `handler` for each. New blocks registered later trigger the registration retroactively (via schema-changed event).
2. **Per-package opt-in**: each format feature registers its handler **once** with a schema-driven query; new blocks pick it up for free.
3. **Migration**:
   - `alignment`/`line-height`: `editor.conversion.upcastForAllBlocks(handler)` — universal.
   - `indent`: same, but with a predicate `schema.hasIndentSupport(model)` or `schema.checkAttribute(model, 'indent')`.
   - `style`: per-definition `element` value already targets a single view name; registration could iterate `definitions.map(d => d.element)`.
4. **Documentation**: when a feature package registers a new text-block, calling `schema.markAsBlockContainer(name)` (or similar) automatically opts it into block-format upcasts.

## Out of scope

- The block-quote `normalizeQuoteChildren` regex is a slightly different shape (test if a child name matches `heading[1-6]`) — same root cause but its fix is a separate "what is a block-level model name" predicate on schema.

## Promotion path

Engine-side API + migration of 4-5 packages. Most natural home: `specs/phase-<N>/schema-driven-block-format-upcast.md`. **Cluster issue with I-012, I-017, I-018** — should land as one consolidated "engine exposes schema-aware predicates" milestone.

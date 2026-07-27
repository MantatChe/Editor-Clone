<!-- SPDX-License-Identifier: MIT -->

# Block formatting — `heading` / `block-quote` / `horizontal-line` / `code-block` / `alignment` / `indent` / `line-height` / `style`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the eight P2 block-formatting packages.

## Headline

| Package           |  Files |       LOC |  Tests | Auto | Real                          |
| ----------------- | -----: | --------: | -----: | ---- | ----------------------------- |
| `heading`         |      7 |       433 |      6 | 🟧   | 🟧 ✅                         |
| `block-quote`     |      7 |       438 |      7 | 🟧   | 🟧 ✅                         |
| `horizontal-line` |      7 |       203 |      5 | 🟥   | **🟧** ↑ (small but complete) |
| `code-block`      |     18 |     1,872 |     14 | 🟦   | **🟧 leaning 🟩** ↑           |
| `alignment`       |      9 |       528 |      8 | 🟧   | 🟧 ✅                         |
| `indent`          |      9 |       441 |      7 | 🟧   | 🟧 ✅                         |
| `line-height`     |      9 |       545 |      7 | 🟧   | 🟧 ✅                         |
| `style`           |     11 |       671 |      8 | 🟧   | 🟧 ✅                         |
| **TOTAL**         | **77** | **5,131** | **62** |      |                               |

5,131 LOC of block-formatting logic with 62 tests = **0.012 tests/LOC**. Densest individual package is `code-block` (the only 🟦); the rest are 🟧 with thin tests against thick command/selection-walking logic.

## Cross-package pattern: `getSelectedXBlocks(document, selection)`

**This function is duplicated, with nearly-identical structure, across 7 of 8 packages** in this batch (heading, block-quote, code-block, alignment, indent, line-height, style — all but horizontal-line). The shape:

```ts
function getSelectedXBlocks(document: Document, selection: Selection): Element[] {
    const blocks: Element[] = [];
    const seen = new Set<Element>();
    for (const range of selection.getRanges()) {
        if (range.isCollapsed) {
            const block = xBlockAtPosition(...);
            if (block && !seen.has(block)) { seen.add(block); blocks.push(block); }
            continue;
        }
        const startBlock = xBlockAtPosition(range.start, false);
        const endBlock = xBlockAtPosition(range.end, true) ?? startBlock;
        if (!startBlock || !endBlock || startBlock.parent !== endBlock.parent) continue;
        const parent = startBlock.parent;
        // ... walk parent.children between startIndex and endIndex,
        //     filter via `isXBlock(schema, child)` predicate ...
    }
    return blocks;
}
```

The only delta between copies is the per-package predicate (`isTextBlock`, `isAlignableBlock`, `isIndentableBlock`, `isStyleableBlock`, …). Total duplicated code: **~350 LOC across 7 packages** for the same selection walker. **Candidate I-018** (engine should expose `Schema.getSelectedBlocks(selection, predicate)` or `Selection.getSelectedBlocks(predicate)`).

## Per-package deep dive

### `heading` (433 LOC, 6 tests, 🟧)

- **Schema**: 6 model names (`heading1` … `heading6`) all `inheritAllFrom: '$block'`. Each option's `view` is its matching `<hN>` element.
- **Default options conservative**: paragraph + h2/h3/h4 only. No h1 (a11y guidance: document title should be h1, content starts at h2), no h5/h6 (rare). DEVELOPER_HEADING_OPTIONS in classic-editor reintroduces all 6 for playground.
- **Validated config-loader (`readHeadingOptions`)**: regex-paired model+view validation, dedup by both keys, auto-injects paragraph if missing.
- **Two-tier downcast**: data emits raw `<hN>` (no class); editing adds `class="editor-headingN"` for styling hooks. Both emit `class` from `option.class` if set.
- **`HeadingCommand.execute`** uses `getSelectedBlocks` + `writer.rename(block, target)` — `paragraph` ⇄ `heading2/3/...` is a rename op, not a re-create. Cheap and preserves children + attributes.
- **Selection placement after rename**: caret offset clamped to `min(prevOffset, newBlock.maxOffset)`. Same logical-end pattern across the audit.

### `block-quote` (438 LOC, 7 tests, 🟧)

- **Nested quotes by design**: `allowIn: ['$root', BLOCK_QUOTE_MODEL]`, `allowChildren: ['paragraph', 'heading1'..'heading6', BLOCK_QUOTE_MODEL]`. Quotes inside quotes are first-class.
- **"Empty-Enter exits quote" pattern**: pressing Enter in an empty paragraph at the end of a quote removes the paragraph, creates a sibling paragraph just after the quote, and (if the quote is then empty) removes the quote too. IME-safe (skips when `isComposing`). Implemented as both `beforeinput` (`insertParagraph`) AND `keydown` (`Enter`) listeners at `priorities.high`.
- **`unwrapSelectedBlocksFromQuote` is non-trivial**: if you unquote a middle slice, the code splits the quote into two by creating a new `BLOCK_QUOTE_MODEL` after the selection and moving trailing children into it. Genuine quote-splitting, not just element removal.
- **Upcast `normalizeQuoteChildren`**: any inline content inside `<blockquote>` gets buffered and emitted as a paragraph; block content passes through. Handles mixed `<blockquote>` content.

### `horizontal-line` (203 LOC, 5 tests, 🟥/🟧)

- **Smallest, complete**. Schema: `inheritAllFrom: '$blockObject'` (not `$block`) — important distinction; HR is a block _object_, not a text-bearing block.
- **A11y attributes on editing downcast**: `contenteditable="false"`, `role="separator"`, `aria-label="Horizontal line"`, `data-editor-clone-horizontal-line="true"`.
- **Smart insertion**: `insertionParent` walks ancestors for the nearest non-paragraph block container, so HR inserts at root level even when caret is inside a paragraph. Auto-creates a follow-up paragraph + sets caret there.
- 5 tests is light but the implementation is shallow (no toggle, no exec options).

### `code-block` (1,872 LOC, 14 tests, **🟦 → 🟧 leaning 🟩**)

The most architecturally ambitious package in this batch. Highlights:

- **Two commands**: `codeBlock` (toggle/language) + `codeBlockMetadata` (title, line numbers).
- **Schema**: `inheritAllFrom: '$block'` + attributes `language` (default `'plain'`), `title`, `lineNumbers`.
- **Two-tier downcast**:
  - **data**: `<pre><code class="language-X">text</code></pre>` with optional `data-editor-clone-code-block-title` + `data-editor-clone-code-block-line-numbers` attributes on the `<pre>`.
  - **editing**: `<pre data-language="X" class="editor-code-block language-X" spellcheck="false" style="...">text</pre>` — flat structure (no `<code>` wrapper) with full inline styling (background `#0f172a`, monospace font, padding tuned by metadata combo). Style varies based on title/lineNumbers combination (4 padding combinations).
- **CSS Custom Highlight API** for syntax coloring:
  - Probes `window.CSS.highlights` + `window.Highlight` at runtime; falls back to `data-code-syntax-highlighting="unsupported"` data attribute if absent.
  - Per-editor instance unique registry namespace (`editor-code-${++counter}`) — multiple editors don't collide.
  - Injects `<style>` element with `::highlight(name) { color: ... }` rules per token kind.
  - DoS guard: `MAX_HIGHLIGHT_RANGES = 2000`.
- **Custom tokenizer** (`syntax/tokens.ts`) — not Prism. The `prismjs.d.ts` type stub is present but not currently used.
- **Metadata controller** (`metadata/codeblockmetadatacontroller.ts`): DOM-overlay UI for title bar + line-number gutter. Separate from main editing flow.
- **IME-aware**: highlighting skipped during composition; rescheduled on `change:isComposing` → false.
- **Input handling**:
  - Enter inside code block → `\n` text insertion (not paragraph split). Wired both on `beforeinput` (`insertParagraph`) AND on `keydown` (to suppress the generic Enter plugin).
  - Tab / Shift+Tab → multi-line indent/dedent (`indentCodeBlockSelection` / `dedentCodeBlockSelection`) with offset adjustment for selection bounds.
- **Async coalescing**: `queueMicrotask` for scheduling, `requestAnimationFrame` for execution. Idiomatic browser scheduling.

**Real gaps for `code-block`:**

- `codeblockediting.ts` is **513 LOC** — multiple responsibilities (schema/conversion, input handling, syntax highlighting, metadata coordination). Should be split into 3 plugins.
- **14 tests for 1872 LOC** — and most are in `codeblockediting.test.ts`. The `metadata/` subdirectory and `syntax/tokens.ts` have zero direct unit tests.
- **CSS Custom Highlight API** is Chromium 105+ / Safari 17.2+ / Firefox 140+. Substantial portion of the install base falls back to "no syntax highlighting". No alternative implementation (e.g., view-side token wrappers).
- Uses private engine APIs: `viewDocument._getRenderer?.()?._getDomRoot?.()` — relies on underscore-prefixed methods that aren't part of the engine's public surface. Brittle on engine refactors.

### `alignment` (528 LOC, 8 tests, 🟧)

- **Universal block attribute**: `schema.extend('$block', { allowAttributes: ALIGNMENT_ATTRIBUTE })` — any block, present or future, gets alignment for free.
- **Hardcoded upcast list**: `UPCAST_BLOCKS = ['p', 'h1'..'h6']`. Only these 7 elements check for alignment on upcast — custom blocks like `<callout>` won't pick it up even when the schema would allow it. **Candidate I-019** (block-formatting upcasts hardcode the view names).
- **Two output modes**: `'class'` (`ck-align-left`) vs `'style'` (`text-align: left`). Host-configurable via `editor.config.set('alignment.output', 'class' | 'style')`.
- **Style preservation**: `mergeTextAlignStyle` / `removeTextAlignStyle` preserve other declarations in `style=""` — won't clobber colors / fonts that share the attribute.

### `indent` (441 LOC, 7 tests, 🟧)

- **Per-model schema extension**: `INDENTABLE_MODEL_NAMES = ['paragraph', 'heading1'..'heading6']`. NOT universal — different from alignment. Same hardcoding smell. **Same root cause as I-019.**
- **Defensive `afterInit()`**: re-extends schema after init in case a late plugin registered a new heading variant.
- **Two commands**: `indent` and `outdent` — same `IndentCommand` class, two instances with `direction: 'increase' | 'decrease'`. Clean.
- **Bounded levels**: 0 to `config.max` (default in `DEFAULT_INDENT_MAX`). Removes the attribute when level returns to 0.
- **Config-driven unit / offset**: `{ offset: 40, unit: 'px', max: 10 }` defaults — downcast renders as inline style `padding-inline-start: 40px` (or `2em` for em-based hosts).

### `line-height` (545 LOC, 7 tests, 🟧)

- **Universal block attribute**: `schema.extend('$block', { allowAttributes: LINE_HEIGHT_ATTRIBUTE })`.
- **Same hardcoded upcast list as alignment**: `UPCAST_BLOCKS = ['p', 'h1'..'h6']`.
- **Default-skip on downcast**: when the value equals `DEFAULT_LINE_HEIGHT_VALUE`, the downcast emits `null` (removes the attribute entirely from the view). Keeps the document HTML clean.
- **Cross-package coordination with code-block**: an `afterInit()` registers a separate `<pre>` upcast that fires only if `schema.isRegistered('codeBlock')`. Handles `<pre style="line-height:1.5">` round-trip for codeBlock. A nice example of soft cross-package integration without a hard `requires` edge.

### `style` (671 LOC, 8 tests, 🟧)

- **Named-style feature**: host configures definitions like `{name: 'Side note', element: 'p', classes: ['side-note', 'side-note--info']}`. The toolbar dropdown then applies these as a unit.
- **Schema**: `$block.allowAttributes: htmlClasses` — single string attribute holding the model's managed classes.
- **Per-element-name targeting**: a definition for `p` won't apply to `h2` blocks in the selection. Different definitions for different block kinds.
- **`getManagedClasses(definitions, element)`** — set of ALL classes EVER managed by ANY definition for a given element. Used to fully clear before applying a new style. Prevents class accumulation when switching styles.
- **Default vs explicit value**: `DEFAULT_STYLE_VALUE` toggle clears all managed classes; non-default applies the named definition.
- **Toggle behavior**: if every target block already has the definition's classes, executing toggles them OFF; otherwise applies.

## Real gaps (cross-package)

1. **`getSelectedXBlocks` duplicated 7+ times** — single biggest code duplication in the audit so far. **Candidate I-018.**
2. **Hardcoded upcast block lists** (`UPCAST_BLOCKS = ['p', 'h1'..'h6']`) in `alignment`, `indent`, `line-height`, `style`, and partially `block-quote`. Custom block elements registered by future feature packages don't get block-formatting upcasts. **Candidate I-019** (block-formatting upcasts hardcode view names).
3. **62 tests / 5,131 LOC** — block-formatting commands have non-trivial selection logic deserving table-driven tests covering: multiple non-contiguous ranges, ranges spanning different schema-allow boundaries, partial-block selections at root vs nested.
4. **`code-block` is 1872 LOC in 18 files** — should be split. Suggested boundaries: `codeblock-editing` (schema + conversion + commands), `codeblock-syntax-highlight` (CSS Custom Highlight API + tokenizer), `codeblock-metadata` (title + line numbers DOM overlays).
5. **`block-quote`'s empty-Enter-exits pattern reimplemented** instead of using `Enter` package primitives. The `enter` package has shrink/exit-block conventions; block-quote rolls its own.
6. **No cross-feature interaction tests** asserting heading + alignment + indent + line-height + style all coexist correctly on the same paragraph. With universal `$block.allowAttributes`, the interactions are easy in code but untested.
7. **`code-block` uses private engine APIs** (`viewDocument._getRenderer?.()._getDomRoot?.()`). Brittle. Should expose a public `editing.view.getDomRoot()` helper.

## Sub-feature checklist (main audit `Block formatting` row)

| Sub-feature                     | Package         | Status        | Notes                                                              |
| ------------------------------- | --------------- | ------------- | ------------------------------------------------------------------ |
| Heading (h2–h4 default)         | heading         | ✅            | h1/h5/h6 opt-in via config                                         |
| Block quote (incl. nested)      | block-quote     | ✅            | Empty-Enter-exits, nestable                                        |
| Horizontal line                 | horizontal-line | ✅            | A11y `role="separator"`                                            |
| Code block with language        | code-block      | ✅            | Default language `'plain'`                                         |
| Code block syntax highlighting  | code-block      | ✅ (degrades) | CSS Custom Highlight API; falls back silently on Firefox <140 etc. |
| Code block title / line numbers | code-block      | ✅            | Metadata overlay                                                   |
| Alignment (4 values)            | alignment       | ✅            | class OR style mode                                                |
| Indent / Outdent                | indent          | ✅            | Configurable unit/max                                              |
| Line height                     | line-height     | ✅            | Codeblock support via afterInit                                    |
| Named styles                    | style           | ✅            | Per-element targeting                                              |

## Verdict

P2 layer is feature-complete with strong code quality (especially `code-block`) but **structurally suffers from the cross-package selection-walker duplication and view-name hardcoding**. Both are architectural debt that grows as more block plugins are added.

3 candidate new issues queued: I-018 (`getSelectedBlocks` duplication), I-019 (hardcoded upcast view names), one more about `code-block` size/private-API leak (will file as I-020).

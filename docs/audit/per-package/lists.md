<!-- SPDX-License-Identifier: MIT -->

# Lists — `list` / `list-properties` / `multi-level-list` / `todo-list`

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`. Combined audit of the four P3 list packages.

## Headline

| Package            |  Files |       LOC |  Tests | Auto | Real                      |
| ------------------ | -----: | --------: | -----: | ---- | ------------------------- |
| `list`             |     11 |     1,146 |     10 | 🟦   | **🟦 / 🟧 leaning 🟩** ✅ |
| `list-properties`  |     16 |     1,009 |     12 | 🟦   | 🟦 ✅                     |
| `multi-level-list` |      7 |       364 |      6 | 🟧   | 🟧 ✅                     |
| `todo-list`        |      8 |       706 |      5 | 🟧   | 🟧 ✅                     |
| **TOTAL**          | **42** | **3,225** | **33** |      |                           |

The list layer is one of the most complex P-layers in the audit (3.2 kLOC, multi-block listItems, post-fixer normalization, multi-level numbering, todo checkboxes). The two 🟦 packages (`list`, `list-properties`) genuinely need eyes — their LOC density is real engineering, not bloat.

## The bright spot: schema-driven multi-block items

`packages/list/src/multiblock/listmultiblockschema.ts`:

```ts
export function registerListMultiblockSchema(schema: model.Schema): void {
  schema.extend('$block', { allowIn: LIST_ITEM_MODEL });
  schema.extend(LIST_MODEL, { allowIn: LIST_ITEM_MODEL });
}
```

**Two lines that earn the schema-driven design points the rest of the repo is losing in I-012/I-018/I-019.** Every existing block (paragraph, heading, codeBlock, blockQuote, …) becomes legal inside `listItem` **without `list` having a `requires` edge or `import` to any of them.** Nested lists work for free. Code blocks inside list items work for free. Future block plugins work for free.

This is the pattern the rest of the block-formatting layer (alignment / indent / line-height / style — see I-019) should adopt.

## Per-package deep dive

### `list` (1,146 LOC, 10 tests, 🟦)

**Schema:**

- `LIST_MODEL` (`allowIn: '$root'`, `allowChildren: LIST_ITEM_MODEL`, `isBlock: true`).
- `LIST_ITEM_MODEL` (`allowIn: LIST_MODEL`, `allowChildren: ['$text', '$inlineObject']`, `allowAttributes: [type, indent]`, `isBlock: true`, `isContent: true`).
- Multi-block extension as above.

**Conversion:**

- Upcast: `<ul>`/`<ol>` → list with appropriate `listType`. `normalizeUpcastListItems` (in `listconversion.ts`, not shown here but exported) handles nested lists, indent inference from nesting depth.
- Two-tier downcast: data and editing pipelines, with editing pipeline adding `class="editor-list"` for styling.

**Commands:**

- `bulletedList` (`ListCommand(BULLETED_LIST)`).
- `numberedList` (`ListCommand(NUMBERED_LIST)`).
- Both share `ListCommand` class with `_type` constructor param.

**Keyboard handlers** (priority high, IME-safe):

- Enter on empty list item → exit list (unwrap item to paragraph after list, remove empty list if then empty).
- Enter inside non-empty list item → split into new sibling item (preserves type + indent).
- Backspace at offset 0 of empty list item → same exit pattern.
- Tab / Shift+Tab → adjust `listIndent` attribute by ±1, clamped to `[0, MAX_LIST_INDENT]`.

**Post-fixer (`_registerListPostFixer`):**

- Registered against `model.registerPostFixer`.
- Pre-filter: `hasListRelatedPendingOperation(model)` walks `model.getPendingOperations()` checking for list-attribute keys or list-related positions. Avoids running on every change.
- On every list child of `$root`, calls `normalizeListContainer`:
  - Caps indent jumps: `indent = Math.min(rawIndent, previousIndent + 1, MAX_LIST_INDENT)` — prevents list items from "skipping" indent levels (e.g., direct jump from 0 to 3 isn't valid).
  - Normalizes list type: first child's type wins; subsequent items get retyped to match.
  - Removes empty lists.
- **`listNormalizationInspectionCount` exported** for tests to assert post-fixer efficiency. Minor smell: production code exporting test hooks.

**Structural render repair (`_registerStructuralRenderRepair`):**

- Listens to `model.change:data`, filters for changes touching list-related elements/attributes.
- Coalesces multiple changes into one `forceRender()` via `queueMicrotask`.
- Works around view-render edge cases when lists are restructured during a single change batch.

**`unwrapListItems` is non-trivial:**

- For each list item being unwrapped:
  - If single-block (just text/inline children) → rename to `paragraph`.
  - If multi-block → move root-block children to parent, wrap orphan inline children in synthetic paragraphs.
- Removes the surrounding list if it becomes empty.
- Returns the paragraphs/blocks for caller to set selection.

**`wrapOrRetypeBlocks` is the toggle's positive path:**

- Existing list items → just retype attribute (and propagate to parent list).
- Root-level paragraphs → group consecutive blocks, create a new `LIST_MODEL`, move them in as `LIST_ITEM_MODEL` children.

### `list-properties` (1,009 LOC, 12 tests, 🟦)

Three plugins in one package:

1. **`ListPropertiesEditing`**: numbered-list `start` and `reversed` attributes.
2. **`ListStyleEditing`**: CSS `list-style-type` (decimal, upper-roman, lower-alpha, disc, square, circle, etc.).
3. **`ListProperties`**: aggregate.

**Conversion** for `start` / `reversed`:

- Downcast writes to `<ol start="N">` / `<ol reversed>` on data pipeline; editing pipeline mirrors.
- Per-attribute `dispatcher.onAttribute` listeners filter on `data.item.name === LIST_MODEL` and consult the list's type before applying.

**Commands:**

- `listProperties`: applies `{start?, reversed?, clearStart?}` to **all numbered lists in selection**.
- `listStyle`: changes CSS list-style-type (uses `LIST_STYLE_ATTRIBUTE`).

**Type-aware:**

- `getSelectedNumberedLists` filters by `isNumberedList(list)`.
- `isListStyleCompatibleWithType(style, type)`: enforces that `upper-roman` doesn't apply to bulleted lists, etc.

**UI:**

- `listpropertiesdialogview.ts`: dialog for start-number and reversed-toggle inputs.
- `liststyledropdownview.ts`: dropdown for the 8+ CSS style values.

**`isNumberedList` precedence ambiguity:**

```ts
function isNumberedList(list: model.Element): boolean {
  for (const child of list.getChildren()) {
    if (isListItem(child)) return getListItemType(child) === NUMBERED_LIST;
  }
  return list.getAttribute('listType') === NUMBERED_LIST;
}
```

The **first list item's type wins** over the list's own `listType` attribute. If those disagree (which a post-fixer normalizes away, but transiently they may), the answer comes from the child. Not wrong, but worth documenting.

### `multi-level-list` (364 LOC, 6 tests, 🟧)

"Legal-style" numbered lists — `1`, `1.1`, `1.1.1`, etc. — emitted as `data-editor-legal-number="1.1.1"` per item, rendered via `::before { content: attr(...) }` CSS.

**Highlights:**

- **Recursive `annotateList`** walks the view tree, assigning path-based numbers. Each `<ol>` child gets its parent's path concatenated with its own index. `reversed` decrements, `start` chooses the initial index.
- **Word / MS Office upcast detection** (`isLegalListViewElement`):
  - `class` contains `editor-legal-list`, OR
  - `data-editor-legal-list="true"` attribute, OR
  - `data-editor-legal-number` attribute present, OR
  - `style="mso-list: ..."` (Word's signal), OR
  - `style="legal-list ..."`.
- **Stylesheet injection**: `installLegalListStyles()` writes `<style id="editor-clone-legal-list-styles">` to `document.head` once. Process-global; multiple editor instances share.

### `todo-list` (706 LOC, 5 tests, 🟧)

**Schema:** extends both `LIST_ITEM_MODEL` and `LIST_MODEL` with `TODO_LIST_CHECKED_ATTRIBUTE`.

**Conversion:**

- Upcast: `<ul class="todo-list">` → `LIST_MODEL` with `TODO_LIST_CHECKED_ATTRIBUTE: true`. Items get checkbox state from `<input checked>`.
- Downcast: editing pipeline emits `<li data-editor-clone-todo-list-item="true">` containing `<input type="checkbox">` + `<label>` + the item's text content.

**Interactions:**

- **Ctrl/Cmd+Enter** keyboard toggle (priority highest).
- **DOM `click` listener** attached directly to the editable element (not the view bus):
  - Listens for `click` on `input[type="checkbox"], label` within `li[data-editor-clone-todo-list-item="true"]`.
  - Maps clicked `<li>` to model item by **index**: `collectTodoListItems(root)[index]` where `index = Array.from(querySelectorAll(...)).indexOf(li)`.
  - **This index mapping is fragile** (see Real gaps).

**Structural render repair** (same pattern as `list`, duplicated).

## Real gaps

1. **`getSelectedListBlocks` is the 8th confirmed copy of the duplicated selection walker** (`list/listutils.ts`, lines 49-80). Strengthens **I-018**'s case.
2. **`todo-list` DOM click handler maps `<li>` to model item by index** — fragile. If a non-todo `<li>` is in the editable, or if conversion produces fewer/more items than the model walk yields, or if nested todo lists order differently, the wrong item gets toggled. Should use `mapper.toModelElement(viewLi)`. **Candidate I-021.**
3. **`todo-list` attaches DOM listener bypassing view bus** — same anti-pattern as I-009 (mobile observer wiring): a click-driven model change shouldn't go through `editable.addEventListener('click', …)`; it should be a view-level event so the click observer + selection sync run normally.
4. **`structural render repair` pattern duplicated** between `list` (lines 199-219) and `todo-list` (lines 79-98). Same `change:data` filter + microtask + `forceRender`. Candidate consolidation in engine.
5. **`MAX_LIST_INDENT` is a hardcoded constant** with no per-editor configurability. Some hosts (legal documents, deep TOCs) may want >10 levels.
6. **`installLegalListStyles()` is process-global** — multiple editor instances on the page share one stylesheet. No per-instance opt-out path. Same pattern as `code-block`'s metadata styles, but more visible because it's literally `document.head.appendChild`.
7. **`listNormalizationInspectionCount` exported** for tests — production code exposing internal counters. Minor; should be feature-flagged or behind `if (process.env.NODE_ENV === 'test')`.
8. **Test density low for complexity**: 33 tests for 3,225 LOC. The post-fixer convergence guarantees, multi-block unwrap edge cases, multi-level numbering recursion, todo click-mapping fragility — none of these are exhaustively tested.
9. **`list-properties`'s `isNumberedList` first-child-wins precedence** isn't documented and isn't tested for the disagreement case.

## Architectural strengths

1. **Multi-block listItem via schema extension** (`registerListMultiblockSchema`) is the gold-standard schema-driven pattern. Should be cited in I-018/I-019 as the target shape.
2. **Pending-operation pre-filter in post-fixer** (`hasListRelatedPendingOperation`) — only runs normalization when list-related ops are present, avoiding O(N) walks of the document on every keystroke. Smart optimization.
3. **`isListConvertibleBlock` is genuinely schema-driven**: `block.name === LIST_ITEM_MODEL || (schema.isBlock(block) && schema.checkChild(block, '$text'))`. No hardcoded model names. **Counterexample to I-019**.
4. **`unwrapListItemToBlocks` correctly handles the multi-block case** — distinguishes inline children (synthesize paragraph wrapper) from root-block children (move out as-is). Subtle, deserves more tests.
5. **`registerListUpcast` (in `listconversion.ts`) walks nested `<ul>`/`<ol>` and computes indent from nesting depth** — the natural HTML-to-flat-list conversion.

## Sub-feature checklist (main audit `Lists` row)

| Sub-feature                                                       | Package          | Status | Notes                                     |
| ----------------------------------------------------------------- | ---------------- | ------ | ----------------------------------------- |
| Bulleted list                                                     | list             | ✅     | Toggle command                            |
| Numbered list                                                     | list             | ✅     | Toggle command                            |
| Multi-block list item (paragraph/heading/codeBlock inside `<li>`) | list             | ✅     | Schema-driven; cross-package agnostic     |
| Nested lists (indent up to MAX_LIST_INDENT)                       | list             | ✅     | Tab/Shift+Tab                             |
| Enter to split, empty Enter to exit                               | list             | ✅     | beforeinput + keydown                     |
| Backspace at offset 0 to exit                                     | list             | ✅     | Empty item only                           |
| Numbered list `start`                                             | list-properties  | ✅     |                                           |
| Numbered list `reversed`                                          | list-properties  | ✅     |                                           |
| CSS `list-style-type` per list                                    | list-properties  | ✅     | 8+ values                                 |
| Multi-level legal numbering (1.1.1)                               | multi-level-list | ✅     | `::before content: attr()`                |
| Multi-level upcast from Word/MS Office                            | multi-level-list | ✅     | `mso-list` style detection                |
| Todo list with checkboxes                                         | todo-list        | ✅     |                                           |
| Todo click to toggle                                              | todo-list        | ⚠️     | DOM listener, index-based mapping (I-021) |
| Todo Ctrl+Enter toggle                                            | todo-list        | ✅     |                                           |

## Verdict

The list packages are **the most architecturally interesting block-level layer audited so far**. The multi-block schema extension is exemplary; the post-fixer normalization is genuinely needed and well-pruned; the multi-level legal numbering is a real production feature. The 🟦 tier on `list` and `list-properties` is earned — these are logic-dense packages whose density warrants the human read.

Real gap is the **todo-list DOM-index mapping** (I-021) — fragile click handling that should use the view-DOM round-trip. Otherwise, the layer's main improvement opportunity is **test density**, not feature gaps.

1 new candidate issue: I-021 (todo-list DOM-index mapping fragility).

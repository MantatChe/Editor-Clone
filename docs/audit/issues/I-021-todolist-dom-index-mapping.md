<!-- SPDX-License-Identifier: MIT -->

# I-021 · `todo-list` click handler maps DOM `<li>` to model item by index — fragile

|               |                                                                                |
| ------------- | ------------------------------------------------------------------------------ |
| Severity      | 🟧 medium (correctness; can toggle wrong item under edge cases)                |
| Status        | open                                                                           |
| Discovered by | `docs/audit/per-package/lists.md`                                              |
| Affects       | `@editor-clone/todo-list`, indirectly `@editor-clone/engine` (mapper public surface) |
| Linked spec   | _none yet_                                                                     |

## Observation

`packages/todo-list/src/todolistediting.ts` lines 117-143 — when the user clicks a checkbox, the handler maps the DOM `<li>` to a model element by **counting its index among siblings**:

```ts
const index = Array.from(editable.querySelectorAll('li[data-editor-clone-todo-list-item="true"]')).indexOf(li);
if (index < 0) return;
const root = this.editor.model.getRoot('main');
if (!root) return;
const item = collectTodoListItems(root)[index];
if (!item) return;
```

The mapping assumes the DOM order of `<li data-editor-clone-todo-list-item="true">` elements **exactly mirrors** the model walk order of todo-list items. This breaks when:

1. **Non-todo `<li>` elements coexist** in the editable from other plugins (e.g., a stray HTML import via `general-html-support` that includes `<li>` without the data attribute, but with a CSS class match — the querySelector filter only checks for the attribute, but its presence in DOM order is sensitive to extra elements).
2. **Transient pre-paint state**: between a model change and the next render flush, the DOM may have stale `<li>` elements. The click during this window resolves to a stale index.
3. **Nested todo lists where DOM walk order ≠ model walk order**: `querySelectorAll` produces document order (depth-first), `collectTodoListItems` (utils) walks model order. If multi-block list items contain non-todo blocks with their own nested `<ol>`/`<ul>` (which the schema allows), traversal orderings can diverge.
4. **Multiple editable roots**: if a future feature adds a second main root, the click handler is still tied to a single `_clickTarget`. Cross-root index calculations would produce nonsensical numbers.
5. **DOM modifications by other plugins**: e.g., a `find-and-replace` highlight might wrap the checkbox in a temporary `<mark>`. While unlikely to affect the `<li>` containing it, the principle holds — any plugin that mutates the DOM tree between paint and click can shift the indices.

## Why it matters

- **Silent wrong-item toggling**: the user clicks one checkbox, a different item gets checked. UX bug that may be hard to reproduce.
- **Architectural smell**: the engine has a `Mapper` that maintains bidirectional bindings between model elements and view elements (and view elements have known DOM bindings through the `DomConverter`). The mapping `viewLi → modelItem` should be one line. The index-counting workaround suggests the public API isn't easily reachable from feature packages.
- **Pairs with I-009** (mobile observers not wired): both are signs that feature packages reach around the view bus when they need to know which model element a DOM event corresponds to. The view layer should be the single source of truth.

## Audit-side suggestions

(Writer would re-derive these; Reader-facing only.)

1. **Use the mapper for the lookup**:
   - From the click target's DOM element, get the corresponding view element via `editor.editing.view.domConverter.mapDomToView(domLi)` (or equivalent public API — see I-011's call for cleaner public surface on `editing.view`).
   - From the view element, get the model element via `editor.editing.mapper.toModelElement(viewLi)`.
   - No index counting. O(1) per click.
2. **Or — replace the DOM listener with a view observer**:
   - Register a custom `ClickObserver` (or use `MouseObserver`).
   - The view's click event fires with `target` pointing to a view element directly.
   - Same `mapper.toModelElement` call, but the DOM step is gone.
3. **Tests for the click handler**:
   - Two todo lists in the editable, click an item in the second list → correct item toggled.
   - Todo list with multi-block items containing nested non-todo content → click after stale paint still resolves correctly.
   - Click on a `<li>` that has no model binding (e.g., transient state) → no-op, no exception.
4. **Move the click handler from `init()` to wait on `editor.editing.view.attachRenderer` event** so the editable element is guaranteed present. Current `_tryAttachClickHandler` on `ready` is close but `ready` fires after `init()` regardless of render state.

## Out of scope

- The Ctrl/Cmd+Enter keyboard toggle in the same plugin — that one uses `findTodoListItemAtSelection(editor.model.selection)` which is correctly model-driven. No change needed.
- Whether todo items should have their own model name (`todoListItem`) instead of `listItem` with a `checked` attribute. That's a schema design question, not a correctness one.

## Promotion path

Fix is local to the `todo-list` package once the engine exposes the right Mapper / DomConverter helpers publicly. Most natural home: `specs/phase-<N>/todolist-mapper-click.md`. **Depends on I-011** (selection bridge / engine public-view-API surfacing) for a clean fix.

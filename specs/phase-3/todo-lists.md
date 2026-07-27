# P3-S03 — Todo Lists

**Status:** retroactive (reverse-engineered from `packages/todo-list/`)

## Behavior

Users create checkbox task lists. Items toggle checked state via command, keyboard, or clicking the checkbox in editing view.

## Schema additions

- Extends **`listItem`** and **`list`** with attribute **`todoChecked`** (boolean).

## Conversion rules

### Upcast

- `<ul class="todo-list">` → `list` with `listType: bulleted` and todo marker; reads checkbox state from `<input type="checkbox">`.

### Downcast

- **Data:** `<ul class="todo-list"><li class="todo-list__item[_checked]"><label><input …>…</label></li></ul>`
- **Editing:** checkbox UI with click handler on editable root.

## Commands

- **`todoList`** — toggle/create todo list on selection.

## Edge cases

- Requires `ListEditing` plugin.
- Click handler attached on editor `ready`; structural render repair for todo DOM.
- Nested todo lists follow list indent stack rules.

## Out of scope

- Due dates, assignees, or task metadata.

## References (Class A only)

- Architecture: Ch. 3.2, Ch. 3.7, Ch. 5.5

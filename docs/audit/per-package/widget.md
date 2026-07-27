<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/widget` — Per-file audit

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`.

## Headline

Density tier in main audit: **🟥** (92 src LOC, 2 tests, test:src 0.69). After deep-read: **🟥 confirmed — genuine skeleton**. Only the editing-view marker helpers are here. Every feature that needs widget semantics (`image`, `table`, `html-embed`, `media-embed`, `horizontal-line`, `page-break`, `block-quote` for blockObject mode, etc.) is currently using these primitives directly and re-inventing widget interaction one feature at a time.

## File-by-file inventory

| File        | LOC | Purpose                                                                                                                                                                                                                                                                                        |
| ----------- | --: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`  |   — | Re-exports the 3 helpers + constants                                                                                                                                                                                                                                                           |
| `widget.ts` |  79 | `toWidget(writer, element, options)` sets editing-view class + `data-editor-clone-widget="true"` + `contenteditable="false"` + `role="group"` or `"img"` (inline); `createWidgetSelectionHandle(writer, label)` creates the small grab-handle UIElement; `isWidgetViewElement(element)` predicate |

That's the entire package.

## Sub-feature checklist (Tables/Images/Embeds row — widget semantics)

| Sub-feature                                                                             | Status | Notes                                                                                                                                           |
| --------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Mark element as editing-view widget                                                     | ✅     | `toWidget`                                                                                                                                      |
| Widget selection handle (visual grab affordance)                                        | ✅     | `createWidgetSelectionHandle`                                                                                                                   |
| Widget element predicate                                                                | ✅     | `isWidgetViewElement`                                                                                                                           |
| **WidgetToolbarRepository** (selection-aware contextual toolbar)                        | ❌     | Each widget-bearing feature (image, table) rolls its own UI registration                                                                        |
| **WidgetTypeAround** (insert paragraph above/below by typing/clicking near widget)      | ❌     | Critical UX feature in ReferenceEditor: lets users escape "trapped before/after a block widget" states                                                     |
| **Widget keystroke handling** (Enter / Backspace / Arrow keys when widget is selected)  | ❌     | Widgets currently rely on the default selection / removal paths; e.g. Backspace removes a widget but doesn't always position the caret sensibly |
| **WidgetResize** (drag-to-resize for resizable widgets)                                 | ❌     | `image-resize` package exists but doesn't share a generic resize layer                                                                          |
| **Block widget vs inline widget unified UX**                                            | ❌     | `role` is set ("group" vs "img") but no editor-level wiring around inline-widget selection edges                                                |
| **Fake selection over widget** (drawing a selection ring around a non-editable element) | ❌     | Engine view has `setFakeSelection` concept; widget package doesn't compose it                                                                   |
| **Cross-widget arrow navigation**                                                       | ❌     | E.g. ↓ from end of paragraph into an image, ↓ again past the image; no shared logic                                                             |

## Real gaps (priority for a hardening slice)

This package is the **most under-resourced primitive in the repo**. The 9 missing capabilities above are not optional add-ons; they are the difference between "displays an image" and "feels like an editor that has images". Suggested P24 slice:

1. **`WidgetTypeAround`** (highest user-visible impact) — when caret approaches a block widget, show a tiny "insert paragraph here" affordance above/below. Insert-on-click and insert-on-arrow-then-type.
2. **`WidgetToolbarRepository`** — register a name + items + condition predicate; the repository owns positioning and shows/hides as selection enters/leaves a matching widget.
3. **`WidgetKeystrokes`** — Backspace/Delete on a selected widget removes it and places caret in the right neighbor; Enter inserts a paragraph after; arrow-key behavior across widget boundaries.
4. **Fake selection integration** — when a block widget is "selected", set fake selection so visual UA selection draws around the widget; commands and `selection.getSelectedElement()` work naturally.
5. **Inline widget edge handling** — caret at the boundary between regular text and an inline widget; left/right arrows traverse the boundary correctly.

## Test coverage (2 cases)

Both tests are smoke-level: marks element as widget, creates a selection handle. No tests for widget selection behavior, because there's no widget selection behavior to test.

## Verdict

**🟥 — genuinely skeletal.** Estimated cost to bring to a production baseline: 800–1,200 LOC + 60–100 tests, but high-leverage — fixes UX simultaneously in 8+ feature packages. Recommend P24-S0X "Widget hardening" as one of the first slices after the audit work.

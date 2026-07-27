<!-- SPDX-License-Identifier: MIT -->

# I-001 — Widget framework is a 90-LOC skeleton

**Severity:** 🚨 critical (blocks UX in 8+ packages)
**Status:** open
**Discovered by:** `docs/audit/per-package/widget.md`
**Density tier (rule v2):** 🟥 confirmed
**Affects:** `image`, `table`, `html-embed`, `media-embed`, `horizontal-line`, `page-break`, `details`, `admonition`, and any future block-/inline-object feature.

## Observation

`@editor-clone/widget` contains 3 source helpers (`toWidget` / `createWidgetSelectionHandle` / `isWidgetViewElement`) and 2 smoke tests. Every package that needs widget semantics either uses these helpers directly and re-invents the rest, or works around the absence by leaving a sharp UX edge.

The following capabilities are absent at the package level:

1. **`WidgetTypeAround`** — caret-adjacent "insert paragraph here" affordances above/below a block widget. Without this, users get trapped immediately before/after a leading or trailing block-object widget.
2. **`WidgetToolbarRepository`** — declarative registration of selection-aware contextual toolbars. Each feature currently registers its own panel and re-implements positioning.
3. **`WidgetKeystrokes`** — Enter / Backspace / Delete / Arrow when a widget is selected: remove + caret-placement, paragraph insertion, cross-widget navigation. Today each feature handles a subset.
4. **`WidgetResize`** — generic drag-to-resize layer. `image-resize` rolls its own; future resizable widgets (media embed, embedded diagram) would have to copy it.
5. **Fake-selection integration** — visually selecting a non-editable widget; surfacing `selection.getSelectedElement()` consistently.
6. **Inline-widget edge handling** — caret at the boundary between inline text and an inline widget (e.g. mention chip).
7. **Cross-widget arrow navigation** — Up/Down across mixed paragraph + widget content.
8. **`WidgetSelectionObserver` integration** — synchronizing model selection with the visual widget-selected state on click.
9. **Widget label / aria-roledescription propagation** — `toWidget` sets one role at creation time; updates aren't observed.

## Why it matters

The 8+ widget-bearing features in the repo each duplicate the same patterns at lower fidelity. A single hardening slice unlocks parallel quality improvements in all of them.

## Suggested resolution

A P24 slice **"Widget framework hardening"**, sized at roughly 800–1,200 LOC + 60–100 tests, owning items 1–5 above. Items 6–9 may be a follow-up slice.

Cross-package tests should live in `apps/e2e` (block-widget Tab/Backspace/Enter scenarios, image+table+caption interleaving).

## Don't do

Don't promote this file into `specs/` verbatim. The slice spec must be Reader-authored, public-marketing-language only, per ADR D-003.

## Linked spec

_(none yet)_

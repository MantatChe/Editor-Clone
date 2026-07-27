<!-- SPDX-License-Identifier: MIT -->

# `@editor-clone/ui` — Per-file audit

_Generated: 2026-06-21_

## Compliance

Internal-evidence audit; see `docs/decisions/D-003-audit-artifacts-clean-room-boundary.md`.

## Headline

Density tier: **🟧** (2,228 src LOC, 41 tests, test:src 0.49). After deep-read: confirmed **🟧 — strong on what's implemented, but the public UI surface is intentionally small**. Production editors need 4–6 more view classes (Dropdown, ListView, Dialog/Modal, BalloonPanel, ContextualToolbar host, ColorPicker / FontSizeView). None of them exist here.

## File-by-file inventory

| File                      | LOC | Purpose                                                                                                                                                                                                                                                                                                       |
| ------------------------- | --: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `index.ts`                |  44 | Public exports                                                                                                                                                                                                                                                                                                |
| `view.ts`                 | 105 | `View` abstract: idempotent `render()`, child registration tracked in module-level `WeakMap`, destroy detaches from DOM + drops template                                                                                                                                                                      |
| `template.ts`             | 299 | Declarative DSL (`bind.to / bind.if`); subscribes to observable `change:*` events per attribute/class/text/event; **only mutates affected DOM nodes** — no string templating or full-tree re-render                                                                                                           |
| `viewcollection.ts`       |   — | Ordered collection of child views with O(K) add per architecture audit P1                                                                                                                                                                                                                                     |
| `iconview.ts`             |   — | **SVG sanitizer**: rejects `<script>` injection, rejects external paint/clip URLs (`url(http://…)`), allows local fragment URLs (`url(#foo)`); skips re-sanitize on unchanged content (audit M6)                                                                                                              |
| `buttonview.ts`           | 239 | Full ARIA: `aria-label` (icon-only) or visible label; `aria-pressed` when `isToggleable`; `aria-disabled`; `aria-keyshortcuts` via `getEnvKeystroke`; **throws if rendered icon-only without accessible name**; mouseDown.preventDefault to retain editable selection; keyboard activation on Enter and Space |
| `togglebuttonview.ts`     |  40 | Non-optimistic toggle: `isOn` flips from external binding (`bind('isOn').to(command, 'value')`) by default; `optimisticToggle: true` opt-in                                                                                                                                                                   |
| `toolbarview.ts`          | 485 | **ARIA APG toolbar** with roving tabindex; arrow / Home / End navigation; `Escape` fires for editor focus-return; **ResizeObserver-driven overflow menu** (items overflow into a `…` button region); separators (`'                                                                                           | '`) and line-break rows (`'-'`); destroy clears `FocusTracker` document listeners |
| `editorui.ts`             |  30 | Abstract bridge: `editor`, `componentFactory`, `focusTracker`, `view`                                                                                                                                                                                                                                         |
| `editoruiview.ts`         |   — | Abstract container view paired with `EditorUI`                                                                                                                                                                                                                                                                |
| `componentfactory.ts`     |  43 | Named registry of view factories; throws on duplicate-add and missing-name                                                                                                                                                                                                                                    |
| `toolbarbuttonhelpers.ts` |   — | `applyCompactToolbarButtonStyles` / `styleToolbarButtonIcon` / `createVisuallyHiddenButtonLabel` for ad-hoc inline toolbar buttons                                                                                                                                                                            |
| `i18n/catalogs.ts`        |   — | `UI_EN_MESSAGES` + `UI_ZH_CN_MESSAGES` (English + Simplified Chinese)                                                                                                                                                                                                                                         |
| `i18n/translate.ts`       |   — | Locale-aware translate helper                                                                                                                                                                                                                                                                                 |
| `i18n/direction.ts`       |   — | `applyUiLanguageAttributes` / `applyContentLanguageAttributes` (RTL support)                                                                                                                                                                                                                                  |
| `i18n/index.ts`           |   — | Re-export                                                                                                                                                                                                                                                                                                     |

## Sub-feature checklist

Main audit `ui` row sub-features:

| Sub-feature                            | Status | Notes                                                                                                                                                                              |
| -------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Template DSL (binding)                 | ✅     | Real: textNode binds, class array tokens, conditional `if` bindings, attribute bindings, event handlers (function OR observable.fire); unsubscribe tracked in `_unsubscribe` queue |
| ButtonView                             | ✅     | Full ARIA + accessible-name guard + keyboard activation                                                                                                                            |
| ToggleButtonView                       | ✅     | Non-optimistic by default; correct binding doctrine                                                                                                                                |
| ToolbarView                            | ✅     | Roving tabindex + overflow menu + multi-row + Escape event                                                                                                                         |
| ComponentFactory                       | ✅     | Real                                                                                                                                                                               |
| EditorUI scaffolding                   | ✅     | Abstract; concrete UI lives in `classic-editor`                                                                                                                                    |
| ListView / Dropdown                    | ❌     | **Missing**. ReferenceEditor-style dropdown menus (font family, heading, alignment) cannot be built from this package alone                                                                   |
| Dialog / Modal                         | ❌     | **Missing**. Link-edit, image-properties, find-replace dialogs are each rolled per-feature with ad-hoc panels                                                                      |
| BalloonPanel / Contextual toolbar host | ❌     | **Missing**. Contextual toolbars (link hover, image select) cannot be a centralized panel from here                                                                                |
| FocusCycler integration                | ✅     | (via utils)                                                                                                                                                                        |
| i18n (en + zh-CN)                      | ✅     | Real catalogs                                                                                                                                                                      |
| RTL direction attributes               | ✅     | `applyUiLanguageAttributes`                                                                                                                                                        |
| Icon sanitization                      | ✅     | Beyond-baseline: external-URL paint rejected                                                                                                                                       |

## Bonus / non-obvious correctness

- `View` keeps `_unboundChildren` in a module-private `WeakMap` so api-extractor doesn't expose internal lifecycle bookkeeping.
- `Template._watchBinding` queues an unsubscribe closure per binding, then calls the callback once during setup — so the very first render goes through the same code path as later updates. Predictable.
- `IconView` rejects `url(http://…)` paint references — this is a real CSP-y attack surface and the test asserts it.
- `ToolbarView._refreshFocusables` walks every item view's element for focusable descendants (button / select / input / role=button / `[tabindex]`) — so a custom `View` that wraps a `<select>` (e.g. heading dropdown) participates in roving tabindex correctly.
- ToolbarView uses `tabindex='-1'` for non-active items and `'0'` for active — strict ARIA APG conformance.
- `ButtonView._scheduleSyncDomState` coalesces multiple property changes (icon + isOn + label + isEnabled fired together) into a single microtask sync.

## Real gaps (in priority order for a hardening slice)

1. **No `DropdownView`** — every dropdown in the repo (alignment, heading, font, list-style) currently rolls its own ad-hoc menu. Concentrating into a `DropdownView` + `ListItemView` + `ListView` triplet would eliminate hundreds of lines of duplication and centralize keyboard-nav correctness.
2. **No `DialogView` / `ModalView`** — link-edit / image-properties / find-replace all open their own panels with bespoke focus-trapping. Centralizing would let `Escape`-to-close and inert-background be one implementation.
3. **No `BalloonPanelView`** — for selection-aware floating panels (image toolbar, link hover). Today's contextual toolbars roll their own positioning.
4. **No `LabeledFieldView` / form widgets** — text inputs, checkboxes, color pickers are inlined in each feature.
5. **Tooltip system is deferred** — `ButtonView`'s `tooltip` prop is observed but not surfaced visually. Per ButtonView docstring "TooltipManager / `aria-describedby` / hover-focus display is deferred to P0-S12" — that slice is done according to the README but the manager is not in this package.
6. `Template` doesn't support `repeat` / `if-else` blocks — only attribute-level `if` bindings. Iterating over a collection requires manual `ViewCollection` plumbing.
7. **No theming surface** — all colors are inline `Object.assign(style, ...)` literals. Light/dark or custom-brand theming would need a refactor.

## Test coverage (41 cases)

- `view.test.ts` (3): idempotent render, render-after-destroy throws, idempotent destroy
- `template.test.ts` (4): static tree, text+attribute bindings, stops updating after destroy, event-to-observable.fire
- `buttonview.test.ts` (4): label+icon+accessible name, compact styles, execute on click, no-execute when disabled
- `togglebuttonview.test.ts` (2): non-optimistic default, opt-in optimistic toggle
- `toolbarview.test.ts` (3): items+separators, roving tabindex cycle, native select included in cycle
- `componentfactory.test.ts` (3): register+create, duplicate throws, missing throws
- `iconview.test.ts` (4): sanitization, script injection rejected, external paint rejected, local fragment allowed
- `i18n.test.ts` (3): en/zh-CN, RTL applied without changing content direction, toolbar uses catalog
- `toolbarbuttonhelpers.test.ts` (1): inline button icon sizing
- `p0-s10-r2-regression.test.ts` (14): a11y / perf / arch regression bundle — most impressive: aria-pressed flips on isOn change, escape event fires, roving tabindex re-applied after overflow reparent, destroy clears document listeners (leak audit)

Coverage gap: no tests for `Template.if` binding (only `to`).

## Verdict

**🟧 — implemented well, but small surface.** The dropdown/dialog/balloon trio is the big P24 hardening slice for this package. Estimated 1.5–2k LOC + 50–80 tests to bring this layer to production-grade.

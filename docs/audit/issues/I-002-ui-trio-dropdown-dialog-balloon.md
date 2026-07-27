<!-- SPDX-License-Identifier: MIT -->

# I-002 — UI lacks Dropdown / Dialog / BalloonPanel

**Severity:** 🚨 critical (highest cross-feature leverage)
**Status:** open
**Discovered by:** `docs/audit/per-package/ui.md`
**Density tier (rule v2):** 🟧
**Affects:** essentially every feature with interactive UI.

## Observation

`@editor-clone/ui` ships a solid `View` / `Template` / `ButtonView` / `ToolbarView` foundation, but three categories of composite controls are missing:

1. **`DropdownView` + `ListView` + `ListItemView`**
   Today's dropdowns (heading picker, font family, font size, alignment, list style, color picker) each roll their own ad-hoc menu. Each implementation re-derives ARIA APG menu/listbox keyboard semantics, click-outside dismissal, and focus-return-on-close.

2. **`DialogView` / `ModalView`**
   The link-edit panel, image-properties dialog, and find-and-replace bar each open their own panels. Each re-implements focus trapping, `Escape`-to-close, and `inert` of the rest of the page.

3. **`BalloonPanelView`** (selection-aware floating panel host)
   Contextual toolbars (link hover, image select, table column resize) each compute their own positioning relative to the viewport, the scroll container, and the selection rect.

Adjacent gaps surfaced in the audit:

- `LabeledFieldView` / generic form widgets (text input + label + error + a11y wiring).
- `Tooltip` system — `ButtonView.tooltip` prop is observed but not surfaced visually. Per the `ButtonView` source comment, tooltip work was "deferred to P0-S12", but that slice closed without it.
- `Template` DSL has `bind.if` but no `repeat` / `if-else` block — iterating over a `ViewCollection` requires manual plumbing.
- No theming layer — colors are inline `Object.assign(style, …)` literals.

## Why it matters

This is the **single highest-leverage UI investment** in the repo. Building the trio once centralizes:

- ARIA conformance audits (every menu / dialog gets the same shape)
- Click-outside / Escape behavior
- Focus trapping and focus-return
- Positioning math (anti-clip against viewport / scrollparent)

Currently each of the ~12+ feature panels in the repo has slight differences in these behaviors, each tested only at the feature level. Migrating them to shared primitives will both shrink the repo and lift the floor on accessibility.

## Suggested resolution

A P24 phase, broken into 3 slices:

- **P24-S0X — Dropdown family** (`DropdownView` + `ListView` + `ListItemView`). Migrate at least one existing dropdown (heading) as a proof.
- **P24-S0X — Dialog & focus management** (`DialogView` + focus-trap helpers). Migrate the link-edit panel.
- **P24-S0X — BalloonPanel & contextual toolbars** (`BalloonPanelView` + positioning). Migrate the image-select toolbar.

Theming, tooltips, and form widgets are smaller follow-ups; track separately.

## Linked spec

_(none yet)_

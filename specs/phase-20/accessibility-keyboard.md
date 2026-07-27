<!-- SPDX-License-Identifier: MIT -->

# P20-S06 — Accessibility and Keyboard Matrix

## Goal

P20-S06 formalizes keyboard-only access and lightweight accessibility checks for editor chrome from P0 through P20 without adding `axe-core` or another legal-review dependency.

## Scope

- Package: `@editor-clone/accessibility`.
- A documented keyboard matrix covers the static editor toolbar, floating toolbar, block toolbar, contextual widget toolbar, command palette, dialogs/forms, and editable content focus-return behavior.
- Toolbars use the ARIA toolbar roving `tabindex` pattern for both buttons and native dropdown/select controls.
- Icon-only buttons and form controls expose deterministic accessible names.
- Playwright coverage verifies keyboard-only access to P20 command surfaces and audits the visible P0-P20 editor chrome.

## Keyboard matrix

| Surface                   | Entry shortcut                          | Navigation                                              | Execute                                                    | Exit / focus return                                             | Notes                                                                      |
| ------------------------- | --------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Static editor toolbar     | Tab from page chrome                    | ArrowLeft/ArrowRight/ArrowUp/ArrowDown, Home, End       | Enter/Space on buttons; native select change for dropdowns | Tab leaves the toolbar                                          | Covers P0-P19 toolbar items contributed by `ComponentFactory`.             |
| Floating inline toolbar   | Alt+F10 when a text selection exists    | Arrow keys, Home, End                                   | Enter/Space                                                | Escape closes and returns focus to editable                     | Opening never steals focus during selection/IME.                           |
| Block toolbar / left rail | Alt+F9 on current block                 | Arrow keys, Home, End across type/select/action buttons | Enter/Space or select change                               | Escape closes and returns focus to editable                     | The block-type select participates in the same roving set as icon buttons. |
| Contextual widget toolbar | Alt+F8 on selected/surrounding widget   | Arrow keys, Home, End                                   | Enter/Space or native select change                        | Escape closes and returns focus to widget/editable              | Applies to table/image/media/details/math local controls.                  |
| Command palette           | Ctrl+K / Cmd+K                          | ArrowUp/ArrowDown through result list                   | Enter or click active result                               | Escape or execute closes and returns focus to editable          | Search input is a combobox with `aria-activedescendant`.                   |
| Dialogs and compact forms | Trigger-specific toolbar/palette action | Tab/Shift+Tab, native form semantics                    | Enter/Space/apply buttons                                  | Cancel/apply returns focus to origin                            | Every visible control must have an accessible name.                        |
| Editable content          | Normal text/selection shortcuts         | Browser/contenteditable semantics                       | Feature keystrokes delegated through editor keystrokes     | Contextual UI Escape returns focus to editable unless composing | Content `lang`/`dir` remains independent from UI `lang`/`dir`.             |

The same data is exported by `@editor-clone/accessibility` as `P20_KEYBOARD_MATRIX` and can be rendered with `formatKeyboardMatrixMarkdown()`.

## Homegrown accessibility audit

The audit intentionally checks deterministic acceptance criteria rather than relying on external accessibility engines:

1. Visible interactive controls (`button`, `input`, `select`, `textarea`, links, and ARIA button/option/combobox/menuitem roles) must have an accessible name from `aria-label`, `aria-labelledby`, native label, `title`, or visible text.
2. Visible dialogs must have an accessible name.
3. Visible toolbars must have an accessible name and `aria-orientation`.
4. Visible toolbars with multiple controls must have exactly one `tabindex="0"` control and all other toolbar controls must have `tabindex="-1"`.

## Acceptance coverage

- Unit coverage in `packages/accessibility/tests/accessibility.test.ts` validates the homegrown audit and keyboard matrix exports.
- Unit coverage in `packages/ui/tests/toolbarview.test.ts` covers native select controls participating in toolbar roving focus.
- Unit coverage in `packages/block-toolbar/tests/blocktoolbar.test.ts` covers block-toolbar roving focus across the native select and icon-only buttons.
- Browser coverage in `apps/e2e/tests/p20-accessibility.spec.ts` audits visible editor chrome, exercises Alt+F10/Alt+F9/Alt+F8/Ctrl+K keyboard routes, and checks translated RTL chrome still passes the accessibility contract.

## Clean-room notes

This slice uses only local project abstractions and WAI-ARIA/APG concepts. No Reference Editor or CKSource source, generated bundles, or documentation were inspected.

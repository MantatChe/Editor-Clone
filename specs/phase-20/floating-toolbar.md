<!-- SPDX-License-Identifier: MIT -->

# Phase 20 / Slice 01 — Floating / Bubble Inline Toolbar

## Scope

P20-S01 adds a reusable floating inline toolbar that appears for non-collapsed text selections and reuses existing toolbar components for inline formatting.

- Package: `@editor-clone/floating-toolbar`.
- Default ClassicEditor integration: enabled by default with inline items `bold`, `italic`, `underline`, `strikethrough`, `code`, and `link` when those component factories are present.
- The package does not duplicate formatting commands; it renders extra instances of existing UI components and leaves command ownership with the original feature packages.

## Behavior

- Opens only for non-collapsed selections that touch model text.
- Stays closed for collapsed selections, root-only block selections, and IME composition.
- Reads the native selection rectangle when available and falls back to the editable rectangle for programmatic/model-only selections.
- Positions itself relative to the editor UI container and clamps to the viewport.
- Uses top placement by default and flips below the selection when there is not enough room above.
- Closes on Escape from either the editable or the floating toolbar.
- `Alt+F10` focuses the first floating-toolbar control when the toolbar is open/re-openable.
- Opening or repositioning the toolbar never focuses it automatically, so the editable keeps focus during normal selection and composition flows.

## Configuration

`floatingToolbar` may be `false` or an object:

```ts
{
  enabled?: boolean;
  items?: readonly string[];
  container?: HTMLElement | null;
  offset?: number;
}
```

Missing component factory names are skipped, allowing host builds with smaller plugin sets.

## Accessibility and keyboard

- The floating host is labelled `Floating inline toolbar` and contains a `ToolbarView` labelled `Floating inline toolbar`.
- The inner toolbar keeps the existing roving-tabindex and arrow-key behavior from `@editor-clone/ui`.
- Escape closes the toolbar and returns focus to the editable unless the editing view is composing.
- `Alt+F10` gives keyboard users a deterministic path from the editable to the floating inline controls.

## Acceptance coverage

- Unit coverage validates collision-aware positioning, config parsing, text-selection detection, opening for text selections, configured component rendering, keyboard focus, Escape close/focus return, collapsed-selection close, and IME-composition suppression.
- Browser coverage validates ClassicEditor integration with real inline formatting controls, editable focus preservation, `Alt+F10` access, Escape close, bold execution from the bubble, and IME-composition suppression.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was inspected for this slice.

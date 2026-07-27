<!-- SPDX-License-Identifier: MIT -->

# Phase 20 / Slice 03 — Contextual Widget Toolbars

## Scope

P20-S03 adds a selected-widget contextual toolbar that reuses existing feature UI
controls near table, image, media embed, details, and math widgets.

- Package: `@editor-clone/contextual-toolbar`.
- Default ClassicEditor integration: enabled after P20-S02 block toolbar and before
  the inline floating toolbar.
- The package does not duplicate table/image/media/details/math command logic. It
  detects the active widget and renders component-factory controls already
  registered by those feature packages.

## Behavior

- Opens when the model selection selects or is inside a supported widget:
  `table`, `image`, `imageInline`, `mediaEmbed`, `details`, `mathBlock`, or
  `mathInline`.
- Normalizes nested widget content to its owning widget: table cells resolve to
  the table, image captions resolve to the image, and details summary/content
  resolve to the details section.
- Positions itself above the widget when room allows, flips below when necessary,
  and clamps to the editor container.
- Skips configured controls whose component factories are absent, allowing host
  builds with smaller plugin sets.
- Buttons/dialogs reflect the live command enabled/value state through their
  existing component bindings.
- Actions keep or restore focus to the selected widget or editable after command
  execution.
- Closes on Escape and returns focus to the selected widget or editable.
- `Alt+F8` focuses the contextual widget toolbar for keyboard users.
- Stays closed during IME composition.

## Configuration

`contextualToolbar` may be `false` or an object:

```ts
{
  enabled?: boolean;
  container?: HTMLElement | null;
  offset?: number;
  items?: Partial<Record<'table' | 'image' | 'mediaEmbed' | 'details' | 'math', readonly (string | '|' | '-')[]>>;
}
```

Default item groups:

- `table`: row/column insert/delete, merge/split, table/cell properties, caption.
- `image`: caption, alt text, style, link, optimizer.
- `mediaEmbed`: edit URL and media style.
- `details`: toggle collapse state.
- `math`: edit formula source/display mode.

## Accessibility and keyboard

- The host is labelled `Contextual widget toolbar`.
- The inner toolbar reuses `ToolbarView`, including roving tabindex and Escape
  behavior.
- `Alt+F8` gives keyboard users a deterministic route from the editable to local
  widget tools.
- Dialog controls remain native form controls; after applying a dialog action,
  focus returns to the selected widget or editable.

## Acceptance coverage

- Unit coverage validates target detection for table/image/media/details/math,
  config parsing, command-enabled rendering, Escape/focus return, and
  composition suppression.
- Browser coverage validates ClassicEditor/playground integration for table and
  image widget toolbars plus keyboard access/IME suppression.
- Clean-room note: no the reference editor vendor source, docs, or generated bundle was
  inspected for this slice.

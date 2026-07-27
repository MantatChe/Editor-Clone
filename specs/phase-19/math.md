<!-- SPDX-License-Identifier: MIT -->

# Phase 19 / Slice 03 — Formula / Mathematics

## Scope

P19-S03 adds TeX-backed formulas for technical writing:

- inline formulas inside text flow;
- block formulas between block elements;
- a TeX source editing command and toolbar dialog;
- KaTeX-powered editing/data preview markup with recoverable invalid-TeX state;
- Markdown I/O for `$...$` and `$$...$$` delimiters.

## Model and data

- Inline model element: `mathInline`.
- Block model element: `mathBlock`.
- Shared attribute: `mathSource`, normalized TeX source.
- HTML data shape:
  - inline: `<span data-editor-clone-math="inline" data-editor-clone-math-source="…">…preview…</span>`;
  - block: `<div data-editor-clone-math="block" data-editor-clone-math-source="…">…preview…</div>`.
- Upcast reads `data-editor-clone-math-source`; when missing it falls back to element text.
- Downcast always carries the TeX source attribute and rendered/escaped preview fallback.

## Editing behavior

- Editing view renders formulas as non-editable widgets.
- Valid TeX renders through KaTeX with `trust: false` and `throwOnError: true`.
- Invalid TeX remains in the model and renders an error preview with
  `data-editor-clone-math-status="error"`; users can recover by editing the source.
- Formula widgets do not expose preview markup as editable model text.

## Commands and UI

- `math` command inserts or updates formulas:
  - `{ source, display: 'inline' }` inserts/updates `mathInline`;
  - `{ source, display: 'block' }` inserts/updates `mathBlock`.
- Toolbar component `math` opens a compact TeX source editor with inline/block mode.

## Markdown I/O

- Markdown ingest maps `$...$` to inline formula HTML.
- Markdown ingest maps `$$...$$` fenced blocks to block formula HTML.
- HTML-to-Markdown egress maps math data attributes back to `$...$` / `$$...$$`.
- Fenced code blocks are skipped by the math preprocessor.

## Acceptance coverage

- Unit coverage:
  - source normalization and invalid TeX error state;
  - inline/block schema and command registration;
  - HTML round-trip for inline and block formulas;
  - command insert/update behavior;
  - TeX source editor component;
  - Markdown parse/serialize mapping.
- Browser coverage:
  - Classic editor loads Math by default;
  - command inserts inline and block formulas with semantic data output;
  - editing view shows KaTeX previews;
  - invalid formulas show recoverable error state;
  - Markdown processor round-trips formula delimiters when enabled.

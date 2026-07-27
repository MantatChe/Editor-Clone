<!-- SPDX-License-Identifier: MIT -->

# Phase 19 / Slice 04 — Diagram Block

## Scope

P19-S04 adds a block object for technical diagrams without bundling a network or third-party diagram renderer:

- stores a diagram language identifier and plain source text;
- inserts and updates diagram blocks through the `diagram` command;
- renders a default editing source/preview split;
- accepts an integrator-supplied synchronous renderer function;
- serializes to safe fallback HTML that preserves source text.

## Model and data

- Model element: `diagramBlock`.
- Attributes:
  - `diagramLanguage` — normalized language id such as `mermaid`, `graphviz`, or `plantuml`;
  - `diagramSource` — normalized plain source text.
- HTML data shape:
  - `<pre data-diagram-language="mermaid">graph TD;\nA-->B;</pre>`.
- Upcast reads `data-diagram-language` from `<pre>` and uses the element text content as source.
- Downcast never emits editing-only preview markup into data output.

## Editing behavior

- Editing view represents diagrams as a non-editable widget.
- Widget content is split into a source pane and a preview pane.
- The built-in preview is a local fallback that shows the source and states that no renderer is configured.
- Configured renderers run synchronously and are sanitized before entering the editing preview.
- Renderer failures keep the model intact and show a recoverable error preview.

## Commands and UI

- `diagram` command inserts or updates a diagram block.
- Options: `{ language?: string; source?: string }`.
- Toolbar component `diagram` opens a compact language/source editor.

## Acceptance coverage

- Unit coverage:
  - source/language normalization and renderer sanitization;
  - schema and command registration;
  - HTML round-trip through `<pre data-diagram-language>` fallback;
  - command insert/update behavior;
  - injectable renderer in editing view;
  - toolbar source editor component.
- Browser coverage:
  - Classic editor loads Diagram by default;
  - command inserts a diagram block with model attributes and safe data output;
  - editing view shows the source/preview split;
  - renderer errors/sanitized preview states do not corrupt source data.

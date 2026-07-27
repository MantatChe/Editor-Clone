# P3-S04 — List Styles

- SPDX-License-Identifier: MIT

## Goal

Add a per-list marker-style attribute and toolbar dropdown for bulleted and numbered lists.

## Model

- `listStyle` is allowed on `list` elements only.
- `default` removes the attribute.
- Supported values: `disc`, `circle`, `square`, `decimal`, `lower-roman`, `upper-roman`, `lower-latin`, `upper-latin`.

## Conversion

- Data/editing downcast writes `style="list-style-type:<value>"` on `<ul>` / `<ol>`.
- Upcast preserves `list-style-type` and common `<ol type>` / `<ul type>` marker hints.

## UI

- Toolbar item: `listStyle`.
- The dropdown is disabled outside lists and applies to each selected list container.

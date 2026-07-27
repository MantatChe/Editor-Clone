# Phase 18 / S06 — Details / Collapsible Sections

## Scope

Implement semantic collapsible sections without copying or inspecting the reference editor vendor sources. The feature owns a model structure that is stable for collaboration, copy/paste, and later admonition/technical-writing extensions.

## Model

- `details` is a selectable root/block container and may also nest inside `detailsContent`.
- `detailsSummary` is required as the first child and is editable inline text content.
- `detailsContent` is required as the second child and holds normal block content.
- `detailsCollapsed` is a model attribute used by the editing view. It is not serialized unless the editor configuration explicitly enables `details.serializeCollapsed`.

## Data conversion

- Import accepts `<details><summary>Summary</summary><p>Body</p></details>`.
- Missing summaries are repaired with an editable default summary.
- Body nodes are normalized into `detailsContent` in the model.
- Export writes direct semantic HTML: `<details><summary>Summary</summary><p>Body</p></details>`.
- When `details.serializeCollapsed` is false, neither `open` nor editing metadata is written to data.
- When `details.serializeCollapsed` is true, expanded details serialize with `open="open"`; collapsed details omit `open`.

## UI / commands

- `insertDetails` inserts a fully valid section with editable summary and body content.
- `toggleDetailsCollapse` toggles the selected/enclosing details section.
- The toolbar exposes an `insertDetails` button.

## Acceptance checks

- Unit tests cover schema registration, command insertion, normalization, toolbar registration, and serialization modes.
- Browser smoke covers command insertion round-trip plus editing-only collapse state.

# @editor-clone/details

Semantic details/summary collapsible sections for the clean-room editor.

- Adds `details`, `detailsSummary`, and `detailsContent` model elements.
- Round-trips standard `<details><summary>…</summary>…</details>` data.
- Keeps collapse state editing-only by default; set `details.serializeCollapsed: true` to serialize the `open` state.
- Registers `insertDetails` and `toggleDetailsCollapse` commands plus an `insertDetails` toolbar button.

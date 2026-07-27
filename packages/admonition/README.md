# @editor-clone/admonition

Semantic admonition/callout blocks for the clean-room editor.

- Adds `admonition`, `admonitionTitle`, and `admonitionContent` model elements.
- Supports `note`, `tip`, `warning`, `danger`, and `info` variants by default.
- Round-trips semantic HTML through `class="admonition admonition-<type>"` and `data-admonition-type`.
- Provides `insertAdmonition` and `setAdmonitionType` commands plus an `insertAdmonition` toolbar button.
- Works with Markdown GFM I/O via `:::warning Title` fenced admonition syntax.

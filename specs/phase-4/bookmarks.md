# P4-S04 — Bookmarks

- SPDX-License-Identifier: MIT

## Goal

Add insertable in-document anchors and let the link dialog target existing bookmarks through `#id` hrefs.

## Model

- Inline object element: `bookmark`.
- Attribute: `bookmarkId`.
- `bookmark` is allowed wherever inline content is allowed in text blocks.
- Bookmark ids are normalized to `[A-Za-z][A-Za-z0-9_-]{0,127}`; leading `#` is stripped, whitespace becomes `-`, and numeric-leading ids are prefixed with `b-`.

## Conversion

- Upcast: `<a id="…" class="ck-bookmark"></a>` becomes a `bookmark` model element.
- Downcast: `bookmark` becomes `<a id="…" class="ck-bookmark"></a>` in data and editing pipelines.
- Bookmark anchors are semantic zero-width anchors and do not own textual children.

## UI

- Toolbar item: `bookmark`.
- Dialog field: `Bookmark name`.
- The Link dialog scans current model bookmarks and exposes them through `Link bookmark`; selecting one writes `#bookmarkId` into the URL input.

## Acceptance criteria

- The Bookmark dialog inserts an anchor at the current caret.
- Bookmark data round-trips through `setData()`/`getData()`.
- Link dialog can create a hash link to an existing bookmark.
- Browser smoke covers insert bookmark + link to bookmark through UI controls.

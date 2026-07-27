# P4-S01 — Basic Link

- SPDX-License-Identifier: MIT

## Goal

Add a clean-room inline link feature that stores URLs in the model, serializes safe anchors, and exposes a compact create/edit/unlink UI.

## Model

- `$text` allows `linkHref`.
- `linkHref` is a semantic attribute, not a formatting attribute, so Remove Format must not erase links.
- Values are normalized through `normalizeLinkHref()`:
  - allowed: `http:`, `https:`, `mailto:`, `tel:`, root-relative paths, dot-relative paths, and `#bookmark-id` fragments;
  - bare domains are normalized to `https://…`;
  - executable or ambiguous schemes such as `javascript:`, `data:`, and protocol-relative URLs are rejected.
- Inline code remains exclusive: link command skips text carrying `code`.

## Conversion

- Upcast: `<a href="…">` maps textual descendants to `linkHref` when the normalized URL is safe.
- Downcast: `linkHref` maps to `<a href="…">…</a>` in data and editing pipelines.
- Link wraps the formatting stack so `<a>` remains outside bold/italic/decoration wrappers when applied after formatting.

## UI

- Toolbar item: `link`.
- Dialog fields:
  - `Link URL` input.
  - `Apply link` button.
  - `Unlink` button.
- Ctrl+K opens the link dialog without disturbing the current model selection.

## Acceptance criteria

- Selecting text and applying `example.com` serializes as `<a href="https://example.com">…</a>` plus configured decorators.
- Unsafe hrefs are dropped during upcast.
- Unlink removes only link attributes, preserving text and other inline styling.
- Browser smoke covers create/edit plus selection preservation through the toolbar dialog.

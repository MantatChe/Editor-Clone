# P4-S02 — Link Decorators

- SPDX-License-Identifier: MIT

## Goal

Support automatic and manual link decorators without leaking decorator state into unrelated text attributes.

## Configuration

`link.decorators` accepts keyed definitions:

```ts
{
  external: {
    mode: 'automatic',
    callback: href => /^https?:\/\//.test(href),
    attributes: { target: '_blank', rel: 'noopener noreferrer' }
  },
  openInNewTab: {
    mode: 'manual',
    label: 'Open in new tab',
    attributes: { target: '_blank', rel: 'noopener noreferrer' }
  }
}
```

## Model

- Automatic decorators are computed at downcast time from `linkHref` and do not add model attributes.
- Manual decorators use boolean attributes named `linkDecorator:<id>` on `$text`.
- Manual decorator attributes are removed with unlink.

## UI

- Manual decorators appear as checkboxes in the Link dialog.
- The default manual decorator is `openInNewTab`, off by default.
- The default automatic decorator marks `http:`/`https:` links with `target="_blank" rel="noopener noreferrer"`.

## Acceptance criteria

- Automatic external links get target/rel in data and editing output.
- Manual decorator toggles are persisted as model attributes and downcast to configured attributes.
- `rel` tokens merge without duplicates when more than one decorator contributes them.
- Decorator changes refresh existing link wrappers incrementally.

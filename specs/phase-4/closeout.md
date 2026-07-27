# Phase 4 Closeout — Links and Bookmarks

- SPDX-License-Identifier: MIT

## Delivered slices

- P4-S01 Basic Link: `@editor-clone/link` core model/conversion/command/UI.
- P4-S02 Link Decorators: automatic and manual decorator config plus Link dialog checkboxes.
- P4-S03 AutoLink: URL token conversion on whitespace and Backspace-only unwrap affordance.
- P4-S04 Bookmarks: `@editor-clone/bookmark` inline anchor model/conversion/UI and link-dialog bookmark targeting.

## Gates

- Unit coverage: `packages/link/tests/link.test.ts`, `packages/bookmark/tests/bookmark.test.ts`.
- Browser coverage: `apps/e2e/tests/p0-smoke.spec.ts` Phase 4 link/autolink/bookmark flow.
- Package integration: ClassicEditor default plugin list and toolbar include `link` + `bookmark`; playground Vite aliases include both packages.

## Deferred to later phases

- A richer contextual balloon positioned at the selection geometry.
- Link preview/open-on-modifier-click.
- Cross-document bookmark validation.
- Table cell links/bookmarks interaction, covered by Phase 5 table specs.

# P12-S03 — Document Title

## Goal

Provide clean-room document-title metadata for editor integrations that need a page/document name outside the editable body.

## Scope

- `@editor-clone/document-title` package with editing, command, UI, and data-processor wrapper exports.
- Observable `DocumentTitleEditing#title` state.
- `documentTitle` command accepts a string, `null`, or `{ title }` payload.
- Toolbar input named `documentTitle` with `aria-label="Document title"`.
- Full-page HTML synchronization: when full-page I/O is active and data contains an HTML envelope, `getData()` replaces/inserts/removes `<head><title>` from the current title metadata.
- Auto-title mode: when no manual or full-page title is present, the first model heading supplies the title.

## Non-goals

- No browser `document.title` mutation.
- No slug, filename, SEO, or collaboration metadata schema.
- No dependency on Reference Editor/Editor upstream implementation or documentation.

## Acceptance

- Unit tests cover title normalization, full-page `<title>` replacement/removal, command updates, heading inference, and UI execution.
- API Extractor report is generated for the package.
- P12 Playwright matrix covers toolbar input state and full-page head synchronization.

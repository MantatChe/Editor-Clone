# Phase 21 Slice 05 — JSON Document Data

## Scope

Expose a deterministic JSON data format for the P21 headless runtime. The format serializes model roots, model text/element attributes, and data markers without using HTML parsing, then hydrates an existing headless editor through model operations so rendering, subscriptions, and history policy remain consistent.

## Public contract

- `editorToJson(editor, options)` serializes selected non-internal roots to a `editor-clone.document-json` envelope.
- `loadEditorFromJson(editor, json, options)` validates and loads JSON into an existing `HeadlessEditor` without requiring `DOMParser`.
- `createEditorFromJson(json, options)` creates a temporary or host-owned headless editor from JSON using caller-provided plugins.
- `renderJsonToStaticHtml(json, options)` renders JSON through the P21-S04 static renderer.
- `parseJsonDocument`, `assertJsonDocument`, and `stringifyJsonDocument` provide validated IO helpers with stable key ordering.
- Loading JSON is non-undoable data loading and rejects invalid envelopes before mutating the target editor.

## Non-goals

- No collaboration journal, OT history stream, or incremental patch format.
- No schema migration beyond the explicit `schemaVersion` gate.
- No plugin-specific data transforms; plugins continue to own model schema and converters.

## Acceptance checks

- Serialize ordinary rich text data to deterministic JSON.
- Load JSON into an existing editor and recover equivalent HTML data without DOM parsing.
- Preserve extra roots and data marker metadata.
- Reject malformed, unsupported-version, and prototype-polluting JSON before mutation.
- Render JSON to static HTML via the existing static renderer.

# @editor-clone/clipboard

## 0.1.0

### Minor Changes

- Add a modern browser Clipboard API `paste` command and toolbar button. Rich HTML and plain text share the
  native paste sanitization path; denied or unavailable access returns a structured result and opens an
  accessible permission/keyboard-shortcut recovery dialog.
- c184831: Route clipboard HTML through DataController insertHtml with DOMPurify allowlist sanitization for P7-S01.
- 939d8bf: Add drag-and-drop HTML import, internal text move, and image file delegation tracer for P7-S04.
- 59f1876: Add experimental Markdown paste detection, marked parsing, and P7-S01 HTML import routing for P7-S05.

### Patch Changes

- 8aff3da: Add Office HTML detection, MSO list reconstruction tracer, and clipboard prepareOfficeHtml hook for P7-S02.
- bd1092a: Add Google Docs HTML detection, wrapper normalization, and prepareGoogleDocsHtml clipboard hook for P7-S03 tracer.
- Updated dependencies [c184831]
- Updated dependencies [8aff3da]
- Updated dependencies [bd1092a]
- Updated dependencies [9941917]
- Updated dependencies [fed1a3a]
- Updated dependencies [638c404]
  - @editor-clone/engine@0.1.0
  - @editor-clone/core@0.0.1
  - @editor-clone/paragraph@0.0.1
  - @editor-clone/typing@0.0.1

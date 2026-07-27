# P16-S01 Export to Word

- Adds `@editor-clone/export-word`, a client adapter/plugin that posts serialized editor HTML to a configured export endpoint or injected client and returns a `.docx` Blob.
- Adds `@editor-clone/export-server`, a reference clean-room export server with `/word/docx` and `/export/word` endpoints.
- The Word path creates an OOXML `.docx` package with paragraphs/headings, bold/italic runs, bullet/numbered lists, tables, and embedded data-image media.
- Fidelity tests inspect the generated package for `w:b`, `w:i`, numbering, table markup, image relationships, and media files.
